import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  ExternalLink,
  FileText,
  Lock,
  Paperclip,
  Plus,
  Trash2,
  Unlock,
} from "lucide-react";
import { ActionDrawer, Confirm, DField, DGrid, DSection } from "./ActionDrawer";
import { useToast } from "./Toast";
import { useSession } from "../providers/SessionProvider";
import { ApiError } from "../api/client";
import {
  facultyMaterialCreate,
  facultyMaterialDelete,
  facultyMaterialsMe,
  facultyMaterialUpload,
  formatMaterialType,
  type FacultyMaterialDto,
  type FacultyMaterialType,
} from "../api/facultyApi";

const MATERIAL_TYPES: { value: FacultyMaterialType; label: string }[] = [
  { value: "PAPER", label: "Research Paper" },
  { value: "LAB_GUIDE", label: "Lab Guide / Protocol" },
  { value: "PREPRINT", label: "Preprint" },
  { value: "SYLLABUS", label: "Course Syllabus" },
  { value: "READING_LIST", label: "Reading List" },
];

interface MaterialFormState {
  title: string;
  materialType: FacultyMaterialType;
  publicationYear: string;
  venue: string;
  estimatedReadMinutes: string;
  summary: string;
  keyTakeaways: string;
  contentText: string;
  externalUrl: string;
  requiredForContact: boolean;
  file: File | null;
}

const EMPTY_FORM: MaterialFormState = {
  title: "",
  materialType: "PAPER",
  publicationYear: String(new Date().getFullYear()),
  venue: "",
  estimatedReadMinutes: "7",
  summary: "",
  keyTakeaways: "",
  contentText: "",
  externalUrl: "",
  requiredForContact: true,
  file: null,
};

export function FacultyMaterialsManager() {
  const { session } = useSession();
  const toast = useToast();

  const [materials, setMaterials] = useState<FacultyMaterialDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<MaterialFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FacultyMaterialDto | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadMaterials = useCallback(async () => {
    if (!session.signedIn) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const list = await facultyMaterialsMe();
      setMaterials(list);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load uploaded works.");
    } finally {
      setLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const requiredCount = materials.filter((m) => m.requiredForContact).length;
  const optionalCount = materials.length - requiredCount;

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast("Title is required", "err");
      return;
    }
    if (!form.summary.trim()) {
      toast("Summary is required", "err");
      return;
    }
    if (!form.contentText.trim() && !form.file) {
      toast("Provide readable content text or attach a document", "err");
      return;
    }

    setSaving(true);
    try {
      const yearNum = form.publicationYear.trim() ? parseInt(form.publicationYear, 10) : undefined;
      const minsNum = form.estimatedReadMinutes.trim()
        ? parseInt(form.estimatedReadMinutes, 10)
        : undefined;

      if (form.file) {
        const fd = new FormData();
        fd.append("title", form.title.trim());
        fd.append("materialType", form.materialType);
        if (yearNum && !Number.isNaN(yearNum)) fd.append("publicationYear", String(yearNum));
        if (form.venue.trim()) fd.append("venue", form.venue.trim());
        fd.append("summary", form.summary.trim());
        if (form.keyTakeaways.trim()) fd.append("keyTakeaways", form.keyTakeaways.trim());
        if (form.contentText.trim()) fd.append("contentText", form.contentText.trim());
        if (form.externalUrl.trim()) fd.append("externalUrl", form.externalUrl.trim());
        fd.append("requiredForContact", String(form.requiredForContact));
        if (minsNum && !Number.isNaN(minsNum)) fd.append("estimatedReadMinutes", String(minsNum));
        fd.append("file", form.file);
        await facultyMaterialUpload(fd);
      } else {
        await facultyMaterialCreate({
          title: form.title.trim(),
          materialType: form.materialType,
          publicationYear: yearNum && !Number.isNaN(yearNum) ? yearNum : null,
          venue: form.venue.trim() || undefined,
          summary: form.summary.trim(),
          keyTakeaways: form.keyTakeaways.trim() || undefined,
          contentText: form.contentText.trim(),
          externalUrl: form.externalUrl.trim() || undefined,
          requiredForContact: form.requiredForContact,
          estimatedReadMinutes: minsNum && !Number.isNaN(minsNum) ? minsNum : null,
        });
      }

      toast("Material published to your Faculty Hub", "ok");
      setDrawerOpen(false);
      setForm(EMPTY_FORM);
      await loadMaterials();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not publish material.", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await facultyMaterialDelete(deleteTarget.id);
      toast("Material removed", "info");
      setDeleteTarget(null);
      await loadMaterials();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not delete material.", "err");
    }
  };

  return (
    <section aria-label="Faculty uploaded materials manager" className="space-y-6">
      <header className="flex items-end justify-between pb-4 border-b border-[var(--rule)] gap-4 flex-wrap">
        <div className="space-y-1">
          <div className="flex items-baseline gap-3">
            <span className="section-index">GATE</span>
            <h2 className="serif" style={{ fontWeight: 300 }}>
              Prerequisite readings &amp; uploaded works
            </h2>
          </div>
          <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
            Students must read your required works before direct messaging you. These texts also ground your AI Interview Simulator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {session.user?.id && (
            <a href={`#/faculty/${session.user.id}`} className="btn-ink btn-ghost">
              <span className="inline-flex items-center gap-1.5">
                Preview public hub
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </a>
          )}
          <button
            onClick={() => {
              setForm(EMPTY_FORM);
              setDrawerOpen(true);
            }}
            className="btn-ink btn-gold"
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Upload work / reading
            </span>
          </button>
        </div>
      </header>

      {/* Summary metrics */}
      <div
        className="grid grid-cols-3 gap-px border border-[var(--rule)]"
        style={{ background: "var(--rule)" }}
      >
        <div className="p-4" style={{ background: "var(--paper-raised)" }}>
          <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
            TOTAL WORKS
          </div>
          <div className="serif tabular mt-1" style={{ fontSize: "1.65rem" }}>
            {loading ? "…" : materials.length}
          </div>
        </div>
        <div className="p-4" style={{ background: "var(--paper-raised)" }}>
          <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
            REQUIRED FOR DM
          </div>
          <div className="serif tabular mt-1" style={{ fontSize: "1.65rem" }}>
            {loading ? "…" : requiredCount}
          </div>
        </div>
        <div className="p-4" style={{ background: "var(--paper-raised)" }}>
          <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
            OPTIONAL READS
          </div>
          <div className="serif tabular mt-1" style={{ fontSize: "1.65rem" }}>
            {loading ? "…" : optionalCount}
          </div>
        </div>
      </div>

      {/* Loading / Error / Empty */}
      {loading && (
        <div className="py-4 space-y-3">
          {[80, 65, 55].map((w, i) => (
            <div
              key={i}
              className="h-4 rounded"
              style={{ width: `${w}%`, background: "var(--rule-strong)", opacity: 0.55 }}
            />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="py-6 space-y-3">
          <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
            {error}
          </div>
          <button onClick={loadMaterials} className="btn-ink btn-ghost">
            <span>Retry</span>
          </button>
        </div>
      )}

      {!loading && !error && materials.length === 0 && (
        <div
          className="border border-[var(--rule)] p-8 text-center space-y-3"
          style={{ background: "var(--paper-raised)" }}
        >
          <BookOpen className="w-6 h-6 mx-auto" style={{ color: "var(--gold)" }} />
          <div className="serif" style={{ fontSize: "1.15rem" }}>
            No prerequisite readings uploaded yet
          </div>
          <p className="text-sm max-w-[52ch] mx-auto" style={{ color: "var(--ink-soft)" }}>
            Upload a key paper, lab guide, or reading syllabus so prospective students come prepared before sending direct messages.
          </p>
        </div>
      )}

      {/* List */}
      {!loading && !error && materials.length > 0 && (
        <ul className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
          {materials.map((m, idx) => {
            const expanded = expandedId === m.id;
            return (
              <li key={m.id} className="py-5 space-y-3">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span className="mono tabular mt-1 shrink-0" style={{ color: "var(--gold)" }}>
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="serif" style={{ fontSize: "1.125rem", lineHeight: 1.25 }}>
                          {m.title}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mono" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
                        <span
                          className="px-2 py-0.5 border border-[var(--rule-strong)]"
                          style={{ color: "var(--ink)" }}
                        >
                          {formatMaterialType(m.materialType)}
                        </span>
                        {m.requiredForContact ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 border"
                            style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
                          >
                            <Lock className="w-3 h-3" />
                            REQUIRED FOR DM
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--rule)]"
                            style={{ color: "var(--ink-faint)" }}
                          >
                            <Unlock className="w-3 h-3" />
                            OPTIONAL
                          </span>
                        )}
                        {m.venue && <span>{m.venue}</span>}
                        {m.publicationYear && <span>· {m.publicationYear}</span>}
                        <span>· {m.estimatedReadMinutes} MIN READ</span>
                        {m.fileName && (
                          <span className="inline-flex items-center gap-1" style={{ color: "var(--oxford)" }}>
                            <Paperclip className="w-3 h-3" />
                            {m.fileName}
                          </span>
                        )}
                      </div>
                      <p className="text-sm pt-1" style={{ color: "var(--ink-soft)" }}>
                        {m.summary}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 mono" style={{ fontSize: 10 }}>
                    <button
                      onClick={() => setExpandedId(expanded ? null : m.id)}
                      className="px-3 py-1.5 border border-[var(--rule-strong)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
                    >
                      {expanded ? "HIDE TEXT" : "PREVIEW"}
                    </button>
                    <button
                      onClick={() => setDeleteTarget(m)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[var(--rule-strong)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
                    >
                      <Trash2 className="w-3 h-3" />
                      DELETE
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div
                    className="ml-0 md:ml-8 p-4 border border-[var(--rule)] space-y-3"
                    style={{ background: "var(--paper-raised)" }}
                  >
                    {m.keyTakeaways && (
                      <div>
                        <div className="mono mb-1" style={{ fontSize: 10, color: "var(--gold)" }}>
                          KEY TAKEAWAYS
                        </div>
                        <p className="text-sm whitespace-pre-line" style={{ color: "var(--ink)" }}>
                          {m.keyTakeaways}
                        </p>
                      </div>
                    )}
                    <div>
                      <div className="mono mb-1" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                        ON-PLATFORM READABLE CONTENT (INGESTED BY AI INTERVIEW SIMULATOR)
                      </div>
                      <p className="text-sm whitespace-pre-line leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                        {m.contentText}
                      </p>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Upload / Add Material Drawer */}
      <ActionDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        kicker="PREREQUISITE READING · NEW WORK"
        title="Publish paper or lab reading"
        footer={
          <>
            <button onClick={() => setDrawerOpen(false)} className="btn-ink btn-ghost">
              <span>Cancel</span>
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="btn-ink btn-gold"
              style={{ opacity: saving ? 0.65 : 1 }}
            >
              <span>{saving ? "Publishing…" : "Publish to Faculty Hub"}</span>
            </button>
          </>
        }
      >
        <DSection title="Work metadata" index="01">
          <DField
            label="Title"
            value={form.title}
            onChange={(v) => setForm({ ...form, title: v })}
            placeholder="e.g. Calibrated Concept Bottlenecks under Distribution Shift"
          />

          <DGrid>
            <div className="field-underline has-value">
              <label>Material type</label>
              <select
                value={form.materialType}
                onChange={(e) =>
                  setForm({ ...form, materialType: e.target.value as FacultyMaterialType })
                }
              >
                {MATERIAL_TYPES.map((t) => (
                  <option
                    key={t.value}
                    value={t.value}
                    style={{ background: "var(--paper-raised)", color: "var(--ink)" }}
                  >
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <DField
              label="Publication year"
              type="number"
              value={form.publicationYear}
              onChange={(v) => setForm({ ...form, publicationYear: v })}
              placeholder="2026"
            />
          </DGrid>

          <DGrid>
            <DField
              label="Venue / journal / handbook"
              value={form.venue}
              onChange={(v) => setForm({ ...form, venue: v })}
              placeholder="e.g. NeurIPS, Nature, Lab Handbook"
            />
            <DField
              label="Estimated read (minutes)"
              type="number"
              value={form.estimatedReadMinutes}
              onChange={(v) => setForm({ ...form, estimatedReadMinutes: v })}
              placeholder="7"
            />
          </DGrid>

          <label
            className="flex items-start gap-3 p-4 border cursor-pointer"
            style={{
              borderColor: form.requiredForContact ? "var(--gold)" : "var(--rule-strong)",
              background: "var(--paper-raised)",
            }}
          >
            <input
              type="checkbox"
              checked={form.requiredForContact}
              onChange={(e) => setForm({ ...form, requiredForContact: e.target.checked })}
              className="mt-1 accent-[var(--gold)]"
            />
            <span className="space-y-0.5">
              <span className="mono block" style={{ fontSize: 10, color: "var(--gold)" }}>
                REQUIRED FOR DIRECT MESSAGING GATE
              </span>
              <span className="text-xs block" style={{ color: "var(--ink-soft)" }}>
                When enabled, students must read and mark this work complete before sending you a direct message.
              </span>
            </span>
          </label>
        </DSection>

        <DSection title="Readable content & AI grounding" index="02">
          <DField
            label="Executive summary"
            value={form.summary}
            onChange={(v) => setForm({ ...form, summary: v })}
            textarea
            placeholder="2–3 sentences summarizing the core problem, method, and outcome."
          />
          <DField
            label="Key takeaways (one bullet per line)"
            value={form.keyTakeaways}
            onChange={(v) => setForm({ ...form, keyTakeaways: v })}
            textarea
            placeholder="• Main methodological contribution&#10;• Empirical result or failure mode&#10;• What incoming students should note"
          />
          <DField
            label="Full readable text or structured excerpts"
            value={form.contentText}
            onChange={(v) => setForm({ ...form, contentText: v })}
            textarea
            placeholder="Paste the full text or detailed excerpts students will read on-platform and Gemini will use to interview prospective collaborators."
          />
        </DSection>

        <DSection title="Optional link or file attachment" index="03">
          <DField
            label="External URL (DOI / arXiv / PDF)"
            value={form.externalUrl}
            onChange={(v) => setForm({ ...form, externalUrl: v })}
            placeholder="https://arxiv.org/abs/..."
          />
          <div className="space-y-2">
            <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
              ATTACH FILE (OPTIONAL · PDF, DOC, DOCX, PPT, TXT, MD · MAX 20MB)
            </div>
            <label
              className="flex items-center gap-3 p-3.5 border border-dashed border-[var(--rule-strong)] cursor-pointer hover:border-[var(--gold)]"
              style={{ background: "var(--paper-raised)" }}
            >
              <FileText className="w-4 h-4 shrink-0" style={{ color: "var(--gold)" }} />
              <span className="text-sm truncate" style={{ color: "var(--ink-soft)" }}>
                {form.file ? form.file.name : "Choose a paper or lab guide file…"}
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md"
                className="hidden"
                onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
              />
            </label>
          </div>
        </DSection>
      </ActionDrawer>

      {/* Delete confirmation */}
      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete uploaded work?"
        body={
          <>
            This will permanently remove <strong>{deleteTarget?.title}</strong> and any student reading records associated with it.
          </>
        }
        confirmLabel="Yes — delete"
        danger
      />
    </section>
  );
}

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Lock,
  Paperclip,
  Plus,
  Trash2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "./DesignPrimitives";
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
  { value: "LAB_GUIDE", label: "Lab Guide" },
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
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FacultyMaterialDto | null>(null);
  const [deleting, setDeleting] = useState(false);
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
      setError(e instanceof ApiError ? e.message : "Failed to load uploaded readings.");
    } finally {
      setLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  // Escape handling & body scroll lock for drawer or confirm dialog
  useEffect(() => {
    if (!drawerOpen && !deleteTarget) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteTarget) setDeleteTarget(null);
        else if (drawerOpen) setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, deleteTarget]);

  const requiredCount = materials.filter((m) => m.requiredForContact).length;
  const optionalCount = materials.length - requiredCount;

  const openUploadDrawer = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!form.title.trim()) {
      setFormError("Please enter a title for this reading.");
      return;
    }
    if (!form.summary.trim()) {
      setFormError("Please add a brief summary.");
      return;
    }
    if (!form.contentText.trim() && !form.file) {
      setFormError("Provide readable text or attach a document file.");
      return;
    }

    setSaving(true);
    try {
      const yearNum = form.publicationYear.trim()
        ? parseInt(form.publicationYear, 10)
        : undefined;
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
        if (minsNum && !Number.isNaN(minsNum)) {
          fd.append("estimatedReadMinutes", String(minsNum));
        }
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

      toast("Reading published to your Faculty Hub.", "ok");
      setDrawerOpen(false);
      setForm(EMPTY_FORM);
      await loadMaterials();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not publish reading.";
      setFormError(msg);
      toast(msg, "err");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await facultyMaterialDelete(deleteTarget.id);
      toast("Reading removed from your Faculty Hub.", "info");
      setDeleteTarget(null);
      await loadMaterials();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not delete reading.", "err");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-label="Faculty readings manager" className="space-y-6">
      {/* Compact Header & Controls */}
      <BezelCard innerClassName="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--ink)] tabular-nums">
                {loading ? "Loading..." : `${materials.length} total`}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold tabular-nums"
                style={{
                  background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                  color: "var(--oxford)",
                }}
              >
                <Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                {loading ? "..." : `${requiredCount} required for DM`}
              </span>
              <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)] tabular-nums">
                {loading ? "..." : `${optionalCount} optional`}
              </span>
            </div>
            <p className="text-sm text-[var(--ink-soft)]">
              Students read your required works before messaging you directly. These texts also ground your mock interview sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {session.user?.id && (
              <PillLink href={`#/faculty/${session.user.id}`} variant="ghost">
                <span className="inline-flex items-center gap-1.5">
                  Preview hub
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </PillLink>
            )}
            <PillButton variant="accent" withIcon={false} onClick={openUploadDrawer}>
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Upload reading
              </span>
            </PillButton>
          </div>
        </div>
      </BezelCard>

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4" aria-busy="true" aria-label="Loading readings">
          {[1, 2].map((i) => (
            <BezelCard key={i} innerClassName="p-6 space-y-3 animate-pulse">
              <div className="h-5 w-1/2 rounded-lg bg-[var(--paper-deep)]" />
              <div className="h-3.5 w-1/3 rounded-lg bg-[var(--paper-deep)]" />
              <div className="h-10 w-full rounded-lg bg-[var(--paper-deep)]" />
            </BezelCard>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <CleanEmptyState
          title="Could not load your readings"
          description={error}
          action={
            <PillButton variant="ghost" onClick={loadMaterials}>
              Try again
            </PillButton>
          }
        />
      )}

      {/* Empty State */}
      {!loading && !error && materials.length === 0 && (
        <CleanEmptyState
          title="No readings uploaded yet"
          description="Add a foundational paper, preprint, or lab guide so prospective students arrive prepared before messaging you."
          action={
            <PillButton variant="accent" onClick={openUploadDrawer}>
              Upload your first reading
            </PillButton>
          }
        />
      )}

      {/* Double-Bezel List of Uploaded Works */}
      {!loading && !error && materials.length > 0 && (
        <div className="space-y-4">
          {materials.map((m) => {
            const expanded = expandedId === m.id;
            const metaParts = [
              formatMaterialType(m.materialType),
              m.venue,
              m.publicationYear ? String(m.publicationYear) : null,
              `${m.estimatedReadMinutes} min read`,
            ].filter(Boolean);

            return (
              <article key={m.id}>
                <BezelCard innerClassName="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {m.requiredForContact ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                            style={{
                              background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                              color: "var(--oxford)",
                            }}
                          >
                            <Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            Required for DM
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-soft)]">
                            <Unlock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            Optional
                          </span>
                        )}

                        <span className="text-xs text-[var(--ink-faint)]">
                          {metaParts.join(" · ")}
                        </span>

                        {m.fileName && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--paper)] px-2.5 py-0.5 text-xs font-medium text-[var(--oxford)] ring-1 ring-[var(--rule)]">
                            <Paperclip className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            <span className="max-w-[180px] truncate">{m.fileName}</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--ink)] leading-snug">
                        {m.title}
                      </h3>

                      <p className="max-w-[68ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                        {m.summary}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : m.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] ring-1 ring-[var(--rule-strong)] hover:bg-[var(--paper-deep)] transition-colors whitespace-nowrap"
                      >
                        {expanded ? (
                          <>
                            Hide text
                            <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </>
                        ) : (
                          <>
                            Preview
                            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
                        aria-label={`Delete ${m.title}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper)] px-3.5 py-2 text-xs font-semibold ring-1 ring-[var(--rule-strong)] hover:bg-[color-mix(in_srgb,var(--oxblood)_8%,var(--paper))] transition-colors whitespace-nowrap"
                        style={{ color: "var(--oxblood)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="rounded-2xl bg-[var(--paper)] p-5 ring-1 ring-[var(--rule)] space-y-4">
                      {m.keyTakeaways && (
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-[var(--oxford)]">
                            Key takeaways
                          </div>
                          <p className="max-w-[65ch] text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
                            {m.keyTakeaways}
                          </p>
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-[var(--ink-faint)]">
                          Full readable text
                        </div>
                        <p className="max-w-[65ch] text-sm leading-7 text-[var(--ink-soft)] whitespace-pre-line">
                          {m.contentText}
                        </p>
                      </div>
                    </div>
                  )}
                </BezelCard>
              </article>
            );
          })}
        </div>
      )}

      {/* ─── UPLOAD READING SLIDE-OVER DRAWER ─── */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[80] flex justify-end bg-black/55 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-reading-title"
            className="w-full max-w-xl h-full flex flex-col bg-[var(--paper-raised)] shadow-2xl ring-1 ring-[var(--rule-strong)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[var(--rule)]">
              <div className="space-y-1">
                <h2
                  id="upload-reading-title"
                  className="text-xl font-bold tracking-tight text-[var(--ink)]"
                >
                  Upload reading
                </h2>
                <p className="text-xs text-[var(--ink-soft)]">
                  Publish a paper, preprint, or guide to your public Faculty Hub.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close upload drawer"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Drawer Scrollable Form */}
            <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto ledger-scroll px-6 sm:px-8 py-6 space-y-6">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl px-4 py-3 text-xs font-medium"
                    style={{
                      background: "color-mix(in srgb, var(--oxblood) 10%, var(--paper))",
                      color: "var(--oxblood)",
                    }}
                  >
                    {formError}
                  </div>
                )}

                {/* Title */}
                <div className="space-y-2">
                  <label htmlFor="mat-title" className="block text-sm font-medium text-[var(--ink)]">
                    Title
                  </label>
                  <input
                    id="mat-title"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Calibrated Concept Bottlenecks under Distribution Shift"
                    className="w-full rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                  />
                </div>

                {/* Type + Year */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="mat-type" className="block text-sm font-medium text-[var(--ink)]">
                      Reading type
                    </label>
                    <select
                      id="mat-type"
                      value={form.materialType}
                      onChange={(e) =>
                        setForm({ ...form, materialType: e.target.value as FacultyMaterialType })
                      }
                      className="w-full rounded-xl bg-[var(--paper)] px-3.5 py-2.5 text-sm text-[var(--ink)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                    >
                      {MATERIAL_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="mat-year" className="block text-sm font-medium text-[var(--ink)]">
                      Publication year
                    </label>
                    <input
                      id="mat-year"
                      type="number"
                      value={form.publicationYear}
                      onChange={(e) => setForm({ ...form, publicationYear: e.target.value })}
                      placeholder="2026"
                      className="w-full rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                    />
                  </div>
                </div>

                {/* Venue + Read time */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="mat-venue" className="block text-sm font-medium text-[var(--ink)]">
                      Venue or handbook
                    </label>
                    <input
                      id="mat-venue"
                      value={form.venue}
                      onChange={(e) => setForm({ ...form, venue: e.target.value })}
                      placeholder="e.g. NeurIPS, Nature, Lab Handbook"
                      className="w-full rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="mat-mins" className="block text-sm font-medium text-[var(--ink)]">
                      Estimated read (minutes)
                    </label>
                    <input
                      id="mat-mins"
                      type="number"
                      value={form.estimatedReadMinutes}
                      onChange={(e) => setForm({ ...form, estimatedReadMinutes: e.target.value })}
                      placeholder="7"
                      className="w-full rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                    />
                  </div>
                </div>

                {/* Required for DM toggle */}
                <label className="flex items-start gap-3 rounded-2xl bg-[var(--paper)] p-4 cursor-pointer ring-1 ring-[var(--rule-strong)] has-[:checked]:ring-[var(--oxford)] transition-shadow">
                  <input
                    type="checkbox"
                    checked={form.requiredForContact}
                    onChange={(e) => setForm({ ...form, requiredForContact: e.target.checked })}
                    className="mt-1 h-4 w-4 rounded accent-[var(--oxford)]"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-sm font-semibold text-[var(--ink)]">
                      Required for direct messaging
                    </span>
                    <span className="block text-xs text-[var(--ink-soft)] leading-relaxed">
                      Students must read and mark this work complete before sending you a direct message.
                    </span>
                  </span>
                </label>

                {/* Summary */}
                <div className="space-y-2">
                  <label htmlFor="mat-summary" className="block text-sm font-medium text-[var(--ink)]">
                    Summary
                  </label>
                  <textarea
                    id="mat-summary"
                    rows={3}
                    value={form.summary}
                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                    placeholder="Two or three sentences covering the problem, method, and core result."
                    className="w-full resize-y rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                  />
                </div>

                {/* Key takeaways */}
                <div className="space-y-2">
                  <label htmlFor="mat-takeaways" className="block text-sm font-medium text-[var(--ink)]">
                    Key takeaways (optional)
                  </label>
                  <textarea
                    id="mat-takeaways"
                    rows={3}
                    value={form.keyTakeaways}
                    onChange={(e) => setForm({ ...form, keyTakeaways: e.target.value })}
                    placeholder="List the core ideas, empirical results, or open questions students should notice."
                    className="w-full resize-y rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                  />
                </div>

                {/* Full readable text */}
                <div className="space-y-2">
                  <label htmlFor="mat-content" className="block text-sm font-medium text-[var(--ink)]">
                    Readable text or excerpts
                  </label>
                  <textarea
                    id="mat-content"
                    rows={5}
                    value={form.contentText}
                    onChange={(e) => setForm({ ...form, contentText: e.target.value })}
                    placeholder="Paste the reading text students view on-platform. Optional if you attach a file below."
                    className="w-full resize-y rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                  />
                </div>

                {/* External URL */}
                <div className="space-y-2">
                  <label htmlFor="mat-url" className="block text-sm font-medium text-[var(--ink)]">
                    External link (optional)
                  </label>
                  <input
                    id="mat-url"
                    value={form.externalUrl}
                    onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                    placeholder="https://arxiv.org/abs/..."
                    className="w-full rounded-xl bg-[var(--paper)] px-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none"
                  />
                </div>

                {/* File Attachment */}
                <div className="space-y-2">
                  <span className="block text-sm font-medium text-[var(--ink)]">
                    Attach document (optional)
                  </span>
                  {form.file ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--paper)] px-4 py-3 ring-1 ring-[var(--oxford)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate text-sm font-medium text-[var(--ink)]">
                          {form.file.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, file: null })}
                        aria-label="Remove attached file"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-3.5 cursor-pointer hover:border-[var(--oxford)] transition-colors">
                      <Upload className="h-4 w-4 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                      <div className="min-w-0">
                        <span className="block text-sm font-medium text-[var(--ink)]">
                          Choose a file to upload
                        </span>
                        <span className="block text-xs text-[var(--ink-faint)]">
                          PDF, DOC, DOCX, PPT, TXT, or MD up to 20 MB
                        </span>
                      </div>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md"
                        className="hidden"
                        onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="flex items-center justify-end gap-3 px-6 sm:px-8 py-4 border-t border-[var(--rule)] bg-[var(--paper-raised)]">
                <PillButton variant="ghost" onClick={() => setDrawerOpen(false)}>
                  Cancel
                </PillButton>
                <PillButton
                  type="submit"
                  variant="accent"
                  withIcon={false}
                  disabled={saving}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {saving ? "Publishing..." : "Publish reading"}
                  </span>
                </PillButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── DELETE CONFIRMATION DIALOG ─── */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-reading-title"
            className="w-full max-w-md rounded-[24px] bg-[var(--paper-raised)] p-6 sm:p-7 shadow-2xl ring-1 ring-[var(--rule-strong)] space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-2">
              <h3 id="delete-reading-title" className="text-lg font-bold text-[var(--ink)]">
                Delete this reading?
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
                This will permanently remove <strong className="text-[var(--ink)]">{deleteTarget.title}</strong> and any student reading records linked to it.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <PillButton variant="ghost" onClick={() => setDeleteTarget(null)}>
                Cancel
              </PillButton>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-300 active:scale-[0.98] disabled:opacity-50"
                style={{
                  background: "var(--oxblood)",
                  color: "var(--destructive-foreground)",
                }}
              >
                {deleting ? "Deleting..." : "Delete reading"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

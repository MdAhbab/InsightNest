import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Download,
  FileText,
  Lock,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { ActionDrawer, DField, DGrid, DSection } from "../components/ActionDrawer";
import { ApiError } from "../api/client";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  resourcesList,
  resourcesUpload,
  resourceDownload,
  resourceDownloadUrl,
  type ResourceDto,
} from "../api/endpoints";

const TYPES = ["All", "PDF", "DATASET", "VIDEO", "PAPER", "BOOK"] as const;

function fmtSize(bytes: number | null | undefined): string {
  if (bytes == null) return "Size unknown";
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1_024) return `${Math.round(bytes / 1_024)} KB`;
  return `${bytes} B`;
}

function Skeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <BezelCard key={i} innerClassName="p-6">
          <div className="h-4 w-24 rounded-full bg-[var(--paper-deep)] motion-safe:animate-pulse" />
          <div className="mt-4 h-5 w-3/4 rounded-full bg-[var(--paper-deep)] motion-safe:animate-pulse" />
          <div className="mt-3 h-4 w-1/2 rounded-full bg-[var(--paper-deep)] motion-safe:animate-pulse" />
        </BezelCard>
      ))}
    </div>
  );
}

export default function Resources() {
  const { session } = useSession();
  const toast = useToast();
  const [activeType, setActiveType] = useState<string>("All");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ResourceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  // Upload drawer (backend allows LEARNER and FACULTY)
  const canUpload =
    session.signedIn && (session.role === "Learner" || session.role === "Faculty");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState<{
    title: string;
    description: string;
    author: string;
    year: string;
    pages: string;
    field: string;
    publicAccess: boolean;
    file: File | null;
  }>({
    title: "",
    description: "",
    author: "",
    year: String(new Date().getFullYear()),
    pages: "",
    field: "Computer Science",
    publicAccess: true,
    file: null,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await resourcesList({ page: 0, size: 100 });
      setItems(data.content);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load resources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = items.filter((r) => {
    const matchesType = activeType === "All" || r.resourceType === activeType;
    const term = q.trim().toLowerCase();
    const matchesQuery =
      !term ||
      r.title.toLowerCase().includes(term) ||
      (r.author ?? "").toLowerCase().includes(term) ||
      (r.field ?? "").toLowerCase().includes(term) ||
      (r.description ?? "").toLowerCase().includes(term);
    return matchesType && matchesQuery;
  });

  const handleDownload = async (r: ResourceDto) => {
    if (!session.signedIn && r.publicAccess === false) {
      window.location.hash = `#/login?next=/resources/${r.id}`;
      return;
    }
    setDownloadingId(r.id);
    try {
      const blobUrl = await resourceDownload(r.id);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = r.fileName ?? r.title;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
      try {
        const fallback = resourceDownloadUrl(r.id);
        const a = document.createElement("a");
        a.href = fallback;
        a.download = r.fileName ?? r.title;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.click();
      } catch {
        toast("Unable to download file right now.", "err");
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleUploadSubmit = async () => {
    if (!form.title.trim()) {
      toast("Please enter a resource title.", "err");
      return;
    }
    if (!form.file) {
      toast("Please select a file to upload.", "err");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title.trim());
      if (form.description.trim()) fd.append("description", form.description.trim());
      fd.append("publicAccess", String(form.publicAccess));
      if (form.author.trim()) fd.append("author", form.author.trim());
      if (form.year.trim() && !isNaN(Number(form.year))) fd.append("year", form.year.trim());
      if (form.pages.trim() && !isNaN(Number(form.pages))) fd.append("pages", form.pages.trim());
      if (form.field.trim()) fd.append("field", form.field.trim());
      fd.append("file", form.file);

      await resourcesUpload(fd);
      toast("Resource uploaded to the library", "ok");
      setUploadOpen(false);
      setForm({
        title: "",
        description: "",
        author: "",
        year: String(new Date().getFullYear()),
        pages: "",
        field: "Computer Science",
        publicAccess: true,
        file: null,
      });
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upload failed.", "err");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <PageIntro
        index="Library"
        kicker="Open Academic Archive"
        title={<>Research guides, papers, and datasets.</>}
        lede="Download curated study materials with ready-to-use citations, or ask the Research Librarian across the collection."
        meta={loading ? "Loading..." : `${items.length} resources`}
      />

      <section className="mx-auto max-w-[1280px] px-5 pb-24 sm:px-8">
        {/* Search & Action Bar */}
        <BezelCard className="mb-8" innerClassName="p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} />
              <input
                aria-label="Search resources"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by title, author, or discipline..."
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <PillLink href="#/resources/librarian" variant="ghost">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} />
                  Ask Librarian
                </span>
              </PillLink>
              <PillLink href="#/publishing" variant="ghost">
                Publishing Studio
              </PillLink>
              {canUpload && (
                <PillButton
                  variant="accent"
                  withIcon={false}
                  onClick={() => setUploadOpen(true)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Upload resource
                  </span>
                </PillButton>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--rule)] pt-4">
            {TYPES.map((t) => {
              const active = activeType === t;
              const count =
                t === "All"
                  ? items.length
                  : items.filter((r) => r.resourceType === t).length;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveType(t)}
                  className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                  style={{
                    background: active ? "var(--ink)" : "var(--paper-deep)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                  }}
                >
                  <span>{t === "All" ? "All formats" : t}</span>
                  <span className="tabular opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
        </BezelCard>

        {loading && <Skeleton />}

        {!loading && error && (
          <CleanEmptyState
            title="Could not load the resource library"
            description={error}
            action={
              <PillButton variant="ghost" onClick={load}>
                Retry
              </PillButton>
            }
          />
        )}

        {!loading && !error && filtered.length === 0 && (
          <CleanEmptyState
            title="No matching resources"
            description="Try a different format filter or search keyword, or contribute a study guide to the archive."
            action={
              <PillButton
                variant="ghost"
                withIcon={false}
                onClick={() => {
                  setActiveType("All");
                  setQ("");
                }}
              >
                Reset filters
              </PillButton>
            }
          />
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filtered.map((r) => (
              <BezelCard key={r.id} interactive innerClassName="flex h-full flex-col p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
                      <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {r.resourceType ?? "FILE"}
                    </span>
                    {r.field && (
                      <span className="rounded-full bg-[var(--paper)] px-2.5 py-1 text-xs text-[var(--ink-soft)]">
                        {r.field}
                      </span>
                    )}
                  </div>
                  {r.publicAccess === false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                      <Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      Members
                    </span>
                  )}
                </div>

                <h2 className="mt-4 !text-lg !font-bold !leading-snug text-[var(--ink)]">
                  <a
                    href={`#/resources/${r.id}`}
                    className="transition-colors hover:text-[var(--oxford)]"
                  >
                    {r.title}
                  </a>
                </h2>

                <div className="mt-1.5 text-xs text-[var(--ink-soft)]">
                  {[
                    r.author || "InsightNest Library",
                    r.year != null ? String(r.year) : null,
                    r.pages ? `${r.pages} pages` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>

                {r.description && (
                  <p className="mt-3 line-clamp-2 !text-sm text-[var(--ink-soft)]">
                    {r.description}
                  </p>
                )}

                <div className="mt-auto pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] pt-4">
                    <a
                      href={`#/resources/${r.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
                    >
                      <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Details &amp; citation
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      disabled={downloadingId === r.id}
                      onClick={() => handleDownload(r)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--oxford)] hover:text-[var(--oxford)] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{downloadingId === r.id ? "Downloading..." : fmtSize(r.fileSize)}</span>
                    </button>
                  </div>
                </div>
              </BezelCard>
            ))}
          </div>
        )}
      </section>

      {/* Upload Resource Drawer for Learners & Faculty */}
      <ActionDrawer
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        kicker="Contribute to Archive"
        title="Upload a resource"
        footer={
          <>
            <button type="button" onClick={() => setUploadOpen(false)} className="btn-ink btn-ghost">
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={handleUploadSubmit}
              className="btn-ink btn-gold"
            >
              <span>{uploading ? "Uploading..." : "Publish resource"}</span>
            </button>
          </>
        }
      >
        <DSection title="Resource metadata" index="01">
          <DField
            label="Title"
            value={form.title}
            onChange={(t) => setForm({ ...form, title: t })}
            placeholder="Quantitative Research Methods Primer"
          />
          <DGrid>
            <DField
              label="Author"
              value={form.author}
              onChange={(t) => setForm({ ...form, author: t })}
              placeholder={session.name || "Author name"}
            />
            <DField
              label="Discipline / Field"
              value={form.field}
              onChange={(t) => setForm({ ...form, field: t })}
              options={[
                "Computer Science",
                "Life Sciences",
                "Engineering",
                "Earth Sciences",
                "Humanities",
                "Social Sciences",
                "General",
              ]}
            />
          </DGrid>
          <DGrid>
            <DField
              label="Year"
              value={form.year}
              onChange={(t) => setForm({ ...form, year: t })}
              type="number"
            />
            <DField
              label="Pages (optional)"
              value={form.pages}
              onChange={(t) => setForm({ ...form, pages: t })}
              type="number"
            />
          </DGrid>
          <DField
            label="Description"
            value={form.description}
            onChange={(t) => setForm({ ...form, description: t })}
            textarea
            placeholder="Brief overview of what readers will learn from this resource."
          />
        </DSection>

        <DSection title="Attachment & visibility" index="02">
          <div>
            <label htmlFor="res-upload-file" className="block text-xs font-semibold text-[var(--ink)]">
              File (PDF, dataset, paper, or media)
            </label>
            <input
              id="res-upload-file"
              type="file"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
              className="mt-2 block w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-3 text-xs text-[var(--ink)]"
            />
          </div>
          <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper-raised)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
            <span>Public access (allow downloads without sign-in)</span>
            <input
              type="checkbox"
              checked={form.publicAccess}
              onChange={(e) => setForm({ ...form, publicAccess: e.target.checked })}
              className="h-4 w-4 accent-[var(--oxford)]"
            />
          </label>
        </DSection>
      </ActionDrawer>
    </>
  );
}

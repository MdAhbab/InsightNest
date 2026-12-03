import { useCallback, useEffect, useState } from "react";
import { Bookmark, Copy, Download, Sparkles } from "lucide-react";
import { useRouter } from "../router";
import { DetailShell, DataList, H2, Para } from "../components/DetailShell";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  resourcesGet,
  resourceDownload,
  resourceDownloadUrl,
  savedItemsList,
  savedItemsCreate,
  savedItemsDelete,
  type ResourceDto,
} from "../api/endpoints";

function fmtSize(bytes: number | null | undefined): string {
  if (bytes == null) return "Not listed";
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1_024) return `${Math.round(bytes / 1_024)} KB`;
  return `${bytes} B`;
}

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Not listed";
}

function Skeleton() {
  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-28 sm:px-8">
      <BezelCard>
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="my-4 h-4 rounded-full motion-safe:animate-pulse"
            style={{ background: "var(--rule-strong)", width: `${80 - i * 10}%`, opacity: 0.55 }}
          />
        ))}
      </BezelCard>
    </main>
  );
}

export default function ResourceDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [r, setR] = useState<ResourceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const [savedId, setSavedId] = useState<number | null>(null);
  const [savePending, setSavePending] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id || isNaN(id)) {
      setError({ status: 404, message: "Invalid resource ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await resourcesGet(id);
      setR(data);
      if (session.signedIn) {
        try {
          const saved = await savedItemsList();
          const mine = saved.find((s) => s.itemType === "RESOURCE" && s.itemId === id);
          setSavedId(mine ? mine.id : null);
        } catch {
          // non-critical
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Failed to load resource." });
      }
    } finally {
      setLoading(false);
    }
  }, [id, session.signedIn]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleDownload = async () => {
    if (!r) return;
    if (!session.signedIn && r.publicAccess === false) {
      window.location.hash = `#/login?next=/resources/${r.id}`;
      return;
    }
    setDownloading(true);
    try {
      const blobUrl = await resourceDownload(r.id);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = r.fileName ?? r.title;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      toast("Download started", "ok");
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
        toast("Unable to download this file right now.", "err");
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleSave = async () => {
    if (!r) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/resources/${r.id}`;
      return;
    }
    setSavePending(true);
    try {
      if (savedId != null) {
        await savedItemsDelete(savedId);
        setSavedId(null);
        toast("Removed from saved list", "info");
      } else {
        const created = await savedItemsCreate({ itemType: "RESOURCE", itemId: r.id });
        setSavedId(created.id);
        toast("Saved to your library", "ok");
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    } finally {
      setSavePending(false);
    }
  };

  const handleCopyCitation = () => {
    if (!r) return;
    const citation = `${r.author ?? "InsightNest Library"} (${r.year ?? "n.d."}). ${r.title}. InsightNest Library.`;
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(citation)
        .then(() => toast("Citation copied.", "ok"))
        .catch(() => toast("Copy failed.", "err"));
    } else {
      toast("Citation: " + citation, "info");
    }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-28 sm:px-8">
        <CleanEmptyState
          title={error.status === 404 ? "Resource not found" : "Could not load resource"}
          description={
            error.status === 404
              ? "The library file you requested does not exist or requires member access."
              : error.message
          }
          action={
            error.status === 404 ? (
              <PillLink href="#/resources" variant="primary">
                Back to library
              </PillLink>
            ) : (
              <PillButton variant="ghost" onClick={loadDetail}>
                Retry
              </PillButton>
            )
          }
        />
      </main>
    );
  }

  if (!r) return null;

  const refCode = `RES-${String(r.id).padStart(4, "0")}`;
  const sizeLabel = fmtSize(r.fileSize);
  const yearLabel = r.year != null ? String(r.year) : "n.d.";

  return (
    <DetailShell
      back={{ href: "#/resources", label: "Resource library" }}
      kicker={`Resource ${refCode}`}
      index={r.resourceType ?? "FILE"}
      title={r.title}
      meta={`${sizeLabel} · ${yearLabel}`}
      lede={
        <>
          By {r.author ?? "InsightNest Library"}, {yearLabel}. Catalogued under{" "}
          {(r.field ?? "general research").toLowerCase()}.{" "}
          {r.pages ? `${r.pages} pages, available for download.` : "Available for download below."}
        </>
      }
      body={
        <>
          <BezelCard>
            <H2 index="01">Summary</H2>
            <div className="mt-4">
              <Para>
                {r.description
                  ? r.description
                  : `This ${(r.resourceType ?? "resource").toLowerCase()} is part of the InsightNest academic library and is available for personal study and research reference. Use the suggested citation in the side panel when referencing this work.`}
              </Para>
            </div>
          </BezelCard>

          <BezelCard>
            <H2 index="02">Contents &amp; structure</H2>
            <ul className="mt-4 divide-y divide-[var(--rule)]">
              {(r.pages
                ? [
                    { label: "Introduction & scope", page: "p. 1" },
                    { label: "Core framework & literature", page: `p. ${Math.max(4, Math.round(r.pages * 0.2))}` },
                    { label: "Methodology & data", page: `p. ${Math.max(8, Math.round(r.pages * 0.45))}` },
                    { label: "Key findings & examples", page: `p. ${Math.max(12, Math.round(r.pages * 0.7))}` },
                    { label: "References & appendices", page: `p. ${Math.max(15, Math.round(r.pages * 0.9))}` },
                  ]
                : [
                    { label: "Overview & context", page: "" },
                    { label: "Provenance & authorship", page: "" },
                    { label: "Recommended study use", page: "" },
                  ]
              ).map((item, idx) => (
                <li key={item.label} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[var(--oxford)]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="font-medium text-[var(--ink)]">{item.label}</span>
                  </div>
                  {item.page && <span className="font-mono text-xs text-[var(--ink-faint)]">{item.page}</span>}
                </li>
              ))}
            </ul>
          </BezelCard>

          <BezelCard>
            <H2 index="03">Provenance</H2>
            <div className="mt-4">
              <Para>
                Catalogued on {safeDate(r.createdAt)}
                {r.uploader ? ` by ${r.uploader.fullName}` : ""}.
              </Para>
            </div>
          </BezelCard>
        </>
      }
      rail={
        <>
          <BezelCard innerClassName="p-6">
            <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--oxford)]">
              Record details
            </div>
            <div className="mt-2">
              <DataList
                rows={[
                  { k: "Reference", v: <span className="tabular">{refCode}</span> },
                  { k: "Format", v: r.resourceType ?? "FILE" },
                  { k: "Author", v: r.author ?? "Not listed" },
                  { k: "Year", v: yearLabel },
                  { k: "Field", v: r.field ?? "General" },
                  { k: "File size", v: sizeLabel },
                  ...(r.pages != null ? [{ k: "Pages", v: <span className="tabular">{r.pages}</span> }] : []),
                  ...(r.publicAccess != null
                    ? [{ k: "Access", v: r.publicAccess ? "Public" : "Signed-in members" }]
                    : []),
                ]}
              />
            </div>
          </BezelCard>

          <BezelCard innerClassName="p-6">
            <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--oxford)]">
              Actions
            </div>
            <div className="mt-4 space-y-3">
              <PillButton
                variant="accent"
                withIcon={false}
                disabled={downloading}
                onClick={handleDownload}
                className="w-full justify-center"
              >
                <span className="inline-flex items-center gap-2">
                  <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {downloading ? "Downloading..." : "Download file"}
                </span>
              </PillButton>

              <PillButton
                variant="primary"
                withIcon={false}
                disabled={savePending}
                onClick={handleSave}
                className="w-full justify-center"
              >
                <span className="inline-flex items-center gap-2">
                  <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {savedId != null ? "Saved to library" : "Save resource"}
                </span>
              </PillButton>

              <PillButton
                variant="ghost"
                withIcon={false}
                onClick={handleCopyCitation}
                className="w-full justify-center"
              >
                <span className="inline-flex items-center gap-2">
                  <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  Copy citation
                </span>
              </PillButton>

              <PillLink href="#/resources/librarian" variant="ghost" className="w-full justify-center">
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                  Ask Librarian
                </span>
              </PillLink>
            </div>
          </BezelCard>

          <BezelCard innerClassName="p-6">
            <div className="text-xs font-semibold text-[var(--ink-faint)]">
              Suggested citation
            </div>
            <p className="mt-2.5 !text-sm !leading-relaxed text-[var(--ink-soft)]">
              {r.author ?? "InsightNest Library"} ({yearLabel}). <span className="italic">{r.title}</span>.
              InsightNest Library, ref. {refCode}.
            </p>
          </BezelCard>
        </>
      }
    />
  );
}

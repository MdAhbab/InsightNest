import type { ReactNode } from "react";

const PRESERVED_ACRONYMS = new Set([
  "AI",
  "ML",
  "FAQ",
  "Q&A",
  "CV",
  "PDF",
  "PhD",
  "MSc",
  "BSc",
  "SOP",
  "GPA",
  "IELTS",
  "TOEFL",
]);

function toCalmSentenceCase(raw: string): string {
  const cleaned = raw.replace(/[\u2014\u2013]/g, "-").trim();
  if (!cleaned) return "";
  const isAllCaps = cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned);
  if (!isAllCaps) return cleaned;

  const words = cleaned.split(/\s+/);
  return words
    .map((word, idx) => {
      const stripped = word.replace(/[^A-Za-z&]/g, "");
      if (PRESERVED_ACRONYMS.has(stripped)) return word;
      const lower = word.toLowerCase();
      if (idx === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
      return lower;
    })
    .join(" ");
}

function formatCategoryPill(kicker: string): string | null {
  const cleaned = kicker
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\s*·\s*beta\b/gi, "")
    .replace(/\s*·\s*-\s*$/, "")
    .trim();
  if (!cleaned) return null;
  const candidate =
    cleaned.length > 42 && cleaned.includes("·")
      ? cleaned.split("·")[0].trim()
      : cleaned;
  if (!candidate || candidate.length > 42) return null;
  return toCalmSentenceCase(candidate);
}

/** Airy, uncluttered page header matching Soft Structuralism tokens. */
export function PageIntro({
  index: _index,
  kicker,
  title,
  lede,
  meta,
}: {
  index?: string;
  kicker: string;
  title: ReactNode;
  lede?: ReactNode;
  meta?: ReactNode;
}) {
  const category = formatCategoryPill(kicker);
  const displayMeta = typeof meta === "string" ? toCalmSentenceCase(meta) : meta;

  return (
    <section className="mx-auto max-w-[1280px] px-5 pt-28 pb-10 sm:px-8">
      {(category || displayMeta) && (
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          {category && (
            <span className="inline-flex items-center rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 py-1 text-xs font-medium tracking-normal text-[var(--ink-soft)]">
              {category}
            </span>
          )}
          {displayMeta && (
            <span className="text-[13px] font-medium text-[var(--ink-faint)] tabular">
              {displayMeta}
            </span>
          )}
        </div>
      )}

      <h1 className="max-w-[24ch] pb-1 text-balance text-3xl font-bold leading-[1.1] tracking-tight text-[var(--ink)] sm:text-5xl sm:leading-[1.08]">
        {title}
      </h1>

      {lede && (
        <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-[var(--ink-soft)]">
          {lede}
        </p>
      )}
    </section>
  );
}

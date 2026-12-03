import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, MapPin, Search, X } from "lucide-react";
import { ApiError } from "../api/client";
import {
  DiscoveryEntityType,
  discoverySearch,
  DiscoverySearchResponseDto,
  DiscoverySearchResultDto,
} from "../api/discoveryApi";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
} from "../components/DesignPrimitives";
import { useRouter } from "../router";

type FilterType = "ALL" | DiscoveryEntityType;

const FILTER_OPTIONS: { id: FilterType; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "UNIVERSITY", label: "Universities" },
  { id: "LAB", label: "Labs" },
  { id: "PERSON", label: "People" },
  { id: "RESEARCH", label: "Research" },
];

const SUGGESTED_QUERIES = [
  "University of Cambridge",
  "machine learning climate",
  "public health equity",
] as const;

const EASE_FLUID = [0.32, 0.72, 0, 1] as const;

function parseFilterType(raw: string | null): FilterType {
  const upper = (raw ?? "ALL").toUpperCase();
  if (upper === "UNIVERSITY" || upper === "LAB" || upper === "PERSON" || upper === "RESEARCH") {
    return upper;
  }
  return "ALL";
}

function entityLabel(entityType: DiscoveryEntityType): string {
  switch (entityType) {
    case "UNIVERSITY":
      return "University";
    case "PROGRAM":
      return "Programme";
    case "LAB":
      return "Lab";
    case "PERSON":
      return "Faculty";
    case "RESEARCH":
      return "Research";
    case "SCHOLARSHIP":
      return "Scholarship";
    case "FUNDING":
      return "Funding";
  }
}

function cleanLine(item: DiscoverySearchResultDto): string {
  if (item.subtitle) {
    // Limit middle dots to at most one concise pair for scannability
    const parts = item.subtitle
      .split("·")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.slice(0, 2).join(" · ");
    }
  }
  if (item.location) return item.location;
  if (item.institution && item.institution !== item.title) return item.institution;
  return "";
}

function topKeywords(item: DiscoverySearchResultDto): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...(item.matchedKeywords ?? []), ...(item.tags ?? [])]) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length === 3) break;
  }
  return out;
}

export default function Explore() {
  const { query: routeQuery } = useRouter();
  const reduceMotion = useReducedMotion();

  const initialQ = routeQuery.get("q") ?? "";
  const initialType = parseFilterType(routeQuery.get("type"));

  const [inputValue, setInputValue] = useState(initialQ);
  const [activeQuery, setActiveQuery] = useState(initialQ);
  const [activeType, setActiveType] = useState<FilterType>(initialType);
  const [response, setResponse] = useState<DiscoverySearchResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const qParam = routeQuery.get("q") ?? "";
    const tParam = parseFilterType(routeQuery.get("type"));
    setInputValue(qParam);
    setActiveQuery(qParam);
    setActiveType(tParam);
  }, [routeQuery]);

  const updateUrlHash = useCallback((nextQ: string, nextType: FilterType) => {
    const sp = new URLSearchParams();
    if (nextQ.trim()) sp.set("q", nextQ.trim());
    if (nextType !== "ALL") sp.set("type", nextType);
    const qs = sp.toString();
    const targetHash = `#/explore${qs ? `?${qs}` : ""}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, "", targetHash);
    }
  }, []);

  const executeSearch = useCallback(async (q: string, type: FilterType) => {
    setLoading(true);
    setError("");
    try {
      const data = await discoverySearch({ q: q.trim(), type, limit: 36 });
      setResponse(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load search results right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    executeSearch(activeQuery, activeType);
  }, [activeQuery, activeType, executeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    setActiveQuery(cleaned);
    updateUrlHash(cleaned, activeType);
  };

  const applyQuickQuery = (q: string) => {
    setInputValue(q);
    setActiveQuery(q);
    updateUrlHash(q, activeType);
  };

  const applyType = (nextType: FilterType) => {
    setActiveType(nextType);
    updateUrlHash(activeQuery, nextType);
  };

  const clearAll = () => {
    setInputValue("");
    setActiveQuery("");
    setActiveType("ALL");
    updateUrlHash("", "ALL");
  };

  const counts = response?.countsByType ?? {};
  const allCount =
    (counts.UNIVERSITY ?? 0) +
    (counts.LAB ?? 0) +
    (counts.PERSON ?? 0) +
    (counts.RESEARCH ?? 0);
  const results = response?.results ?? [];

  return (
    <main className="min-h-[100dvh] bg-[var(--paper)] pb-24 text-[var(--ink)]">
      {/* Centered Google-calm Search Header */}
      <section className="mx-auto max-w-3xl px-5 pt-28 pb-8 text-center sm:px-8">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE_FLUID }}
        >
          <h1 className="text-3xl font-bold tracking-[-0.03em] leading-[1.08] text-[var(--ink)] sm:text-5xl">
            Explore InsightNest
          </h1>
          <p className="mx-auto mt-3 max-w-[48ch] text-base leading-relaxed text-[var(--ink-soft)]">
            Search universities, labs, faculty, and open research from one calm place.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-7 rounded-full bg-[var(--bezel-shell)] p-1.5 shadow-[inset_0_0_0_1px_var(--rule)] transition-shadow duration-300 focus-within:shadow-[inset_0_0_0_1.5px_var(--oxford)]"
          >
            <div className="flex items-center gap-2 rounded-full bg-[var(--paper-raised)] py-1.5 pl-4 pr-1.5 shadow-[var(--bezel-shadow)]">
              <Search
                className="h-4 w-4 shrink-0 text-[var(--ink-faint)]"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <label htmlFor="explore-search-input" className="sr-only">
                Search universities, labs, professors, and research
              </label>
              <input
                id="explore-search-input"
                type="search"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Search by university, topic, lab, or professor..."
                className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:outline-none sm:text-base"
              />
              {inputValue && (
                <button
                  type="button"
                  onClick={clearAll}
                  aria-label="Clear search"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                </button>
              )}
              <PillButton type="submit" variant="accent" withIcon={false} className="shrink-0">
                Search
              </PillButton>
            </div>
          </form>

          {/* 3 clean plain-text suggestion links */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-sm text-[var(--ink-soft)]">
            <span className="text-xs font-medium text-[var(--ink-faint)]">Try:</span>
            {SUGGESTED_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => applyQuickQuery(sample)}
                className="cursor-pointer font-medium text-[var(--ink-soft)] underline-offset-4 transition-colors hover:text-[var(--oxford)] hover:underline"
              >
                {sample}
              </button>
            ))}
          </div>

          {/* Compact inline segmented filter pills */}
          <div className="mt-6 flex justify-center">
            <div
              role="tablist"
              aria-label="Filter results by category"
              className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1"
            >
              {FILTER_OPTIONS.map((opt) => {
                const isSelected = activeType === opt.id;
                const badgeCount = opt.id === "ALL" ? allCount : (counts[opt.id] ?? 0);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => applyType(opt.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300 sm:text-sm ${
                      isSelected
                        ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm"
                        : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="tabular text-xs text-[var(--ink-faint)]">
                      {loading ? "..." : badgeCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </section>

      {/* Results Area */}
      <section className="mx-auto max-w-[1280px] px-5 pt-4 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <p className="text-sm text-[var(--ink-soft)]" aria-live="polite">
            {loading
              ? "Finding the best matches..."
              : error
                ? "Search is temporarily unavailable"
                : activeQuery
                  ? `${response?.totalResults ?? 0} ${(response?.totalResults ?? 0) === 1 ? "result" : "results"} for "${activeQuery}"`
                  : `Showing ${results.length} highlights across universities, labs, people, and research`}
          </p>

          {(activeQuery || activeType !== "ALL") && (
            <button
              type="button"
              onClick={clearAll}
              className="text-sm font-medium text-[var(--oxford)] underline-offset-4 hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2" role="status" aria-label="Loading search results">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <BezelCard key={i}>
                <div className="space-y-3.5 motion-safe:animate-pulse">
                  <div className="h-5 w-24 rounded-full bg-[var(--paper-deep)]" />
                  <div className="h-6 w-3/4 rounded-lg bg-[var(--paper-deep)]" />
                  <div className="h-4 w-1/2 rounded-lg bg-[var(--paper-deep)]" />
                  <div className="h-10 w-full rounded-lg bg-[var(--paper-deep)]" />
                </div>
              </BezelCard>
            ))}
          </div>
        ) : error ? (
          <CleanEmptyState
            title="Could not run your search"
            description={error}
            action={
              <PillButton onClick={() => executeSearch(activeQuery, activeType)} variant="ghost">
                Try again
              </PillButton>
            }
          />
        ) : results.length === 0 ? (
          <CleanEmptyState
            title="No matching results found"
            description="Try broader keywords, switch back to All categories, or pick one of the suggestions above."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                {activeType !== "ALL" && (
                  <PillButton onClick={() => applyType("ALL")} variant="accent" withIcon={false}>
                    Search all categories
                  </PillButton>
                )}
                <PillButton onClick={clearAll} variant="ghost">
                  Reset search
                </PillButton>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {results.map((item) => (
              <DiscoveryCard key={`${item.entityType}-${item.id}`} item={item} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function DiscoveryCard({ item }: { item: DiscoverySearchResultDto }) {
  const subtitle = cleanLine(item);
  const keywords = topKeywords(item);

  return (
    <article className="h-full">
      <BezelCard interactive className="h-full" innerClassName="flex h-full flex-col p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
            {entityLabel(item.entityType)}
          </span>
          {item.exactKeywordMatch && (
            <span className="inline-flex items-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
              Exact match
            </span>
          )}
        </div>

        <h2 className="mt-3.5 text-xl font-semibold leading-snug tracking-tight text-[var(--ink)]">
          <a href={item.route} className="transition-colors hover:text-[var(--oxford)]">
            {item.title}
          </a>
        </h2>

        {subtitle && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--ink-faint)]">
            {item.entityType === "UNIVERSITY" && item.location && (
              <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.65} aria-hidden="true" />
            )}
            <span className="truncate">{subtitle}</span>
          </div>
        )}

        {item.summary && (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
            {item.summary}
          </p>
        )}

        {keywords.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {keywords.map((kw) => (
              <span
                key={kw}
                className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs text-[var(--ink-soft)]"
              >
                {kw}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-end border-t border-[var(--rule)] pt-4">
            <a
              href={item.route}
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)]"
            >
              <span>Open</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                strokeWidth={1.65}
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </BezelCard>
    </article>
  );
}

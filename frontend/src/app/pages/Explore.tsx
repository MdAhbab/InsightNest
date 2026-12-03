import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Cpu,
  FlaskConical,
  MapPin,
  Microscope,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { ApiError } from "../api/client";
import {
  DiscoveryEntityType,
  discoverySearch,
  DiscoverySearchResponseDto,
  DiscoverySearchResultDto,
} from "../api/discoveryApi";
import { PageIntro } from "../components/PageIntro";
import { useRouter } from "../router";

type FilterType = "ALL" | DiscoveryEntityType;

const FILTER_OPTIONS: { id: FilterType; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "UNIVERSITY", label: "Universities" },
  { id: "LAB", label: "Labs" },
  { id: "PERSON", label: "People" },
  { id: "RESEARCH", label: "Research" },
];

const EXAMPLE_QUERIES = [
  "University of Oxford",
  "Cambridge",
  "machine learning climate sensors",
  "computer vision robotics lab",
  "public health digital epidemiology",
  "distributed systems cloud",
];

function parseFilterType(raw: string | null): FilterType {
  const upper = (raw ?? "ALL").toUpperCase();
  if (upper === "UNIVERSITY" || upper === "LAB" || upper === "PERSON" || upper === "RESEARCH") {
    return upper;
  }
  return "ALL";
}

function entityBadgeMeta(entityType: DiscoveryEntityType) {
  switch (entityType) {
    case "UNIVERSITY":
      return { label: "University", cta: "Open university", Icon: Building2, accent: "var(--oxford)" };
    case "LAB":
      return { label: "Research Lab", cta: "Explore lab", Icon: FlaskConical, accent: "var(--gold)" };
    case "PERSON":
      return { label: "Faculty & People", cta: "Faculty hub", Icon: UserCheck, accent: "var(--moss)" };
    case "RESEARCH":
      return { label: "Research Project", cta: "Inspect research", Icon: Microscope, accent: "var(--oxford)" };
  }
}

export default function Explore() {
  const { query: routeQuery } = useRouter();
  const initialQ = routeQuery.get("q") ?? "";
  const initialType = parseFilterType(routeQuery.get("type"));

  const [inputValue, setInputValue] = useState(initialQ);
  const [activeQuery, setActiveQuery] = useState(initialQ);
  const [activeType, setActiveType] = useState<FilterType>(initialType);
  const [response, setResponse] = useState<DiscoverySearchResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Sync if user navigates via external link with new hash query params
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
      setError(e instanceof ApiError ? e.message : "Could not reach the Classical ML Discovery Engine.");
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
    <main className="pb-24">
      <PageIntro
        index="01 · DISCOVERY"
        kicker="CLASSICAL ML UNIFIED SEARCH · TF-IDF · BM25 · KEYWORD PRIORITY"
        title="Search universities, labs, professors, and active research in one pass."
        lede="Ask naturally or search an exact institution, lab, or scholar. Local TF-IDF cosine similarity and Okapi BM25 rank topical fit while keyword priority pins exact matches directly to the top."
        meta={response?.engine ?? "Classical ML (TF-IDF + BM25 + Keyword Priority)"}
      />

      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-10">
        {/* Search bar panel */}
        <div className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5 sm:p-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-4 focus-within:border-[var(--gold)]">
              <Search className="h-5 w-5 shrink-0 text-[var(--gold)]" aria-hidden="true" />
              <input
                aria-label="Search universities, labs, professors, and research"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Try 'University of Oxford', 'machine learning climate sensors', or a professor's name…"
                className="min-h-12 min-w-0 flex-1 text-sm sm:text-base outline-none"
              />
              {inputValue && (
                <button
                  type="button"
                  onClick={clearAll}
                  aria-label="Clear search"
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--ink-faint)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded bg-[var(--ink)] px-6 text-sm font-semibold text-[var(--paper)] transition-opacity hover:opacity-90"
            >
              <span>Search catalog</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </form>

          {/* Example query chips */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
              Try queries:
            </span>
            {EXAMPLE_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => applyQuickQuery(sample)}
                className="rounded border border-[var(--rule)] bg-[var(--paper)] px-3 py-1 text-xs text-[var(--ink-soft)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
              >
                {sample}
              </button>
            ))}
          </div>

          {/* Entity filter pills */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--rule)] pt-4">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by entity type">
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
                    className="inline-flex min-h-10 items-center gap-2 rounded border px-3.5 text-xs font-semibold transition-colors"
                    style={{
                      background: isSelected ? "var(--oxford)" : "var(--paper)",
                      color: isSelected ? "var(--paper)" : "var(--ink-soft)",
                      borderColor: isSelected ? "var(--oxford)" : "var(--rule-strong)",
                    }}
                  >
                    <span>{opt.label}</span>
                    <span className="font-mono text-[10px] tabular opacity-85">
                      {loading ? "…" : badgeCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" aria-hidden="true" />
              <span className="font-mono text-[11px]">{response?.engine ?? "Classical ML Engine"}</span>
            </div>
          </div>
        </div>

        {/* Query telemetry / normalized tokens */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[var(--ink-soft)]" aria-live="polite">
            {loading
              ? "Scoring catalog with TF-IDF + BM25 + keyword priority…"
              : error
              ? "Search temporarily unavailable"
              : activeQuery
              ? `${response?.totalResults ?? 0} ranked match${(response?.totalResults ?? 0) === 1 ? "" : "es"} for “${activeQuery}”`
              : `Showing ${results.length} featured catalog entries across universities, labs, faculty, and research`}
          </div>

          {response && response.normalizedTokens.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                Query tokens:
              </span>
              {response.normalizedTokens.map((tok) => (
                <span
                  key={tok}
                  className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-soft)]"
                >
                  {tok}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="mt-6">
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="Loading search results">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-52 rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-5 motion-safe:animate-pulse"
                >
                  <div className="h-4 w-1/3 bg-[var(--paper-deep)]" />
                  <div className="mt-4 h-6 w-3/4 bg-[var(--paper-deep)]" />
                  <div className="mt-4 h-16 bg-[var(--paper-deep)]" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-8" role="alert">
              <div className="mono text-[var(--oxblood)]">DISCOVERY ENGINE ERROR</div>
              <h2 className="serif mt-2 !text-2xl">We couldn’t run your discovery query.</h2>
              <p className="mt-2 !text-sm text-[var(--ink-soft)]">{error}</p>
              <button
                type="button"
                onClick={() => executeSearch(activeQuery, activeType)}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded border border-[var(--rule-strong)] px-4 text-xs font-medium"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry query
              </button>
            </div>
          ) : results.length === 0 ? (
            <div className="rounded border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-10 text-center">
              <Search className="mx-auto h-8 w-8 text-[var(--ink-faint)]" aria-hidden="true" />
              <h2 className="serif mt-4 !text-2xl">No exact or semantic matches found.</h2>
              <p className="mx-auto mt-2 max-w-[52ch] !text-sm text-[var(--ink-soft)]">
                Try broader academic keywords, switch back to “All” entity types, or pick one of the curated queries below.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {activeType !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => applyType("ALL")}
                    className="rounded bg-[var(--ink)] px-4 py-2 text-xs font-semibold text-[var(--paper)]"
                  >
                    Search across all entity types
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearAll}
                  className="rounded border border-[var(--rule-strong)] px-4 py-2 text-xs font-semibold text-[var(--ink)]"
                >
                  Reset search
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {results.map((item) => (
                <DiscoveryCard key={`${item.entityType}-${item.id}`} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function DiscoveryCard({ item }: { item: DiscoverySearchResultDto }) {
  const { label, cta, Icon, accent } = entityBadgeMeta(item.entityType);
  const scoreColor =
    item.score >= 82 ? "var(--moss)" : item.score >= 58 ? "var(--gold)" : "var(--oxford)";

  return (
    <article className="flex min-w-0 flex-col rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-5 transition-colors hover:border-[var(--rule-strong)]">
      {/* Top badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]"
            style={{ borderColor: "var(--rule-strong)", color: accent }}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {label}
          </span>
          {item.exactKeywordMatch && (
            <span
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]"
              style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
            >
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              Keyword Priority
            </span>
          )}
        </div>

        <span
          className="rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular"
          style={{ borderColor: scoreColor, color: scoreColor }}
        >
          {item.score}% fit
        </span>
      </div>

      {/* Title + subtitle */}
      <h2 className="serif mt-3.5 !text-xl sm:!text-2xl !leading-snug">
        <a href={item.route} className="hover:text-[var(--gold)]">
          {item.title}
        </a>
      </h2>

      {item.subtitle && (
        <div className="mt-1 text-xs font-medium text-[var(--ink-soft)]">{item.subtitle}</div>
      )}

      {(item.institution || item.location) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--ink-faint)]">
          {item.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {item.location}
            </span>
          )}
          {item.institution && item.institution !== item.title && item.institution !== item.location && (
            <span>{item.institution}</span>
          )}
        </div>
      )}

      {/* Summary */}
      <p className="mt-3 line-clamp-3 !text-sm leading-relaxed text-[var(--ink-soft)]">
        {item.summary}
      </p>

      {/* Matched keywords + tags */}
      {(item.matchedKeywords.length > 0 || item.tags.length > 0) && (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {item.matchedKeywords.slice(0, 4).map((kw) => (
            <span
              key={`m-${kw}`}
              className="rounded border border-[var(--gold)] bg-[var(--paper)] px-2 py-0.5 font-mono text-[10px] text-[var(--gold)]"
            >
              {kw}
            </span>
          ))}
          {item.tags
            .filter((t) => !item.matchedKeywords.some((m) => m.toLowerCase() === t.toLowerCase()))
            .slice(0, 3)
            .map((tag) => (
              <span
                key={`t-${tag}`}
                className="rounded border border-[var(--rule)] bg-[var(--paper-deep)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-soft)]"
              >
                {tag}
              </span>
            ))}
        </div>
      )}

      {/* Match explanation + CTA */}
      <div className="mt-auto pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] pt-3">
          <span className="min-w-0 flex-1 text-xs text-[var(--ink-faint)]">{item.matchReason}</span>
          <a
            href={item.route}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
          >
            {cta}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

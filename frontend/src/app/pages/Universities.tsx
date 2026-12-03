import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Bookmark, ChevronDown, MapPin, Search, X } from "lucide-react";
import { useSavedItems } from "../hooks/useSavedItems";
import { ApiError } from "../api/client";
import { universitiesList, UniversityDto } from "../api/endpoints";
import {
  discoverySearch,
  DiscoverySearchResponseDto,
  DiscoverySearchResultDto,
} from "../api/discoveryApi";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { useRouter } from "../router";

const SUGGESTED_SEARCHES = [
  "Cambridge",
  "climate machine learning",
  "Switzerland",
] as const;

const EASE_FLUID = [0.32, 0.72, 0, 1] as const;

type DisplayUniversityRow = {
  university: UniversityDto;
  searchHit?: DiscoverySearchResultDto;
};

function isExactNameMatch(name: string, query: string): boolean {
  const n = name.trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return n === q || n.includes(q);
}

export default function Universities() {
  const { query } = useRouter();
  const reduceMotion = useReducedMotion();
  const { isSaved, toggle } = useSavedItems();

  const [q, setQ] = useState(query.get("q") ?? "");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [items, setItems] = useState<UniversityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchResponse, setSearchResponse] = useState<DiscoverySearchResponseDto | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchFallback, setSearchFallback] = useState(false);

  useEffect(() => {
    setQ(query.get("q") ?? "");
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await universitiesList({ page: 0, size: 100 });
      setItems(data.content);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load universities right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Debounced smart discovery search (~250ms) when query is non-empty
  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSearchResponse(null);
      setSearching(false);
      setSearchFallback(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchFallback(false);

    const timer = window.setTimeout(async () => {
      try {
        const res = await discoverySearch({ q: trimmed, type: "UNIVERSITY", limit: 30 });
        if (!cancelled) {
          setSearchResponse(res);
          setSearchFallback(false);
        }
      } catch {
        if (!cancelled) {
          setSearchResponse(null);
          setSearchFallback(true);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q]);

  const countries = useMemo(() => {
    const unique = new Set<string>();
    for (const u of items) {
      const c = u.country?.trim();
      if (c) unique.add(c);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const itemsById = useMemo(() => {
    const map = new Map<number, UniversityDto>();
    for (const u of items) map.set(u.id, u);
    return map;
  }, [items]);

  const rows: DisplayUniversityRow[] = useMemo(() => {
    const trimmed = q.trim();
    let list: DisplayUniversityRow[];

    if (!trimmed) {
      list = [...items]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((university) => ({ university }));
    } else if (searchResponse && !searchFallback) {
      const seen = new Set<number>();
      const ranked: DisplayUniversityRow[] = [];

      for (const hit of searchResponse.results) {
        if (hit.entityType !== "UNIVERSITY") continue;
        seen.add(hit.id);
        const existing = itemsById.get(hit.id);
        const [cityPart = "", countryPart = ""] = (hit.location ?? "")
          .split(",")
          .map((s) => s.trim());
        const university: UniversityDto = existing ?? {
          id: hit.id,
          name: hit.title,
          city: cityPart || hit.subtitle || "",
          country: countryPart || "",
          description: hit.summary,
          tags: hit.tags,
        };
        ranked.push({ university, searchHit: hit });
      }

      for (const u of items) {
        if (!seen.has(u.id) && isExactNameMatch(u.name, trimmed)) {
          ranked.push({ university: u });
        }
      }

      ranked.sort((a, b) => {
        const aExact = Number(
          Boolean(a.searchHit?.exactKeywordMatch || isExactNameMatch(a.university.name, trimmed))
        );
        const bExact = Number(
          Boolean(b.searchHit?.exactKeywordMatch || isExactNameMatch(b.university.name, trimmed))
        );
        if (aExact !== bExact) return bExact - aExact;
        return (b.searchHit?.score ?? 0) - (a.searchHit?.score ?? 0);
      });

      list = ranked;
    } else {
      const lq = trimmed.toLowerCase();
      const tokens = lq.split(/\s+/).filter(Boolean);
      const filtered = items.filter((u) => {
        const hay = `${u.name} ${u.country} ${u.city ?? ""} ${(u.tags ?? []).join(" ")} ${u.description ?? ""}`.toLowerCase();
        return hay.includes(lq) || tokens.every((tok) => hay.includes(tok));
      });

      list = [...filtered]
        .sort((a, b) => {
          const aExact = Number(isExactNameMatch(a.name, trimmed));
          const bExact = Number(isExactNameMatch(b.name, trimmed));
          if (aExact !== bExact) return bExact - aExact;
          return a.name.localeCompare(b.name);
        })
        .map((university) => ({ university }));
    }

    if (countryFilter !== "ALL") {
      return list.filter(
        (row) => row.university.country?.trim().toLowerCase() === countryFilter.toLowerCase()
      );
    }

    return list;
  }, [countryFilter, items, itemsById, q, searchFallback, searchResponse]);

  const trimmedQ = q.trim();
  const exploreHref = trimmedQ ? `#/explore?q=${encodeURIComponent(trimmedQ)}` : "#/explore";

  return (
    <main className="min-h-[100dvh] bg-[var(--paper)] pb-24 text-[var(--ink)]">
      <section className="mx-auto max-w-[1280px] px-5 pt-28 pb-8 sm:px-8">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE_FLUID }}
        >
          <h1 className="text-3xl font-bold leading-[1.08] tracking-[-0.03em] text-[var(--ink)] sm:text-5xl">
            Universities
          </h1>
          <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-[var(--ink-soft)]">
            Search by institution name, country, or research focus, then open any university for personalized picks.
          </p>

          {/* Search Bar + Country Filter Pill */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1 rounded-full bg-[var(--bezel-shell)] p-1.5 shadow-[inset_0_0_0_1px_var(--rule)] transition-shadow duration-300 focus-within:shadow-[inset_0_0_0_1.5px_var(--oxford)]">
              <div className="flex items-center gap-2.5 rounded-full bg-[var(--paper-raised)] py-1.5 pl-4 pr-2 shadow-[var(--bezel-shadow)]">
                <Search
                  className="h-4 w-4 shrink-0 text-[var(--ink-faint)]"
                  strokeWidth={1.65}
                  aria-hidden="true"
                />
                <label htmlFor="universities-search-input" className="sr-only">
                  Search universities by name, country, or research topic
                </label>
                <input
                  id="universities-search-input"
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by name, country, or research topic..."
                  className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:outline-none sm:text-base"
                />
                {q && (
                  <button
                    type="button"
                    onClick={() => setQ("")}
                    aria-label="Clear search"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]"
                  >
                    <X className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="relative shrink-0">
              <label htmlFor="universities-country-filter" className="sr-only">
                Filter universities by country
              </label>
              <select
                id="universities-country-filter"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="min-h-[54px] w-full appearance-none rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] py-2 pl-5 pr-11 text-sm font-medium text-[var(--ink)] shadow-[var(--bezel-shadow)] transition-colors hover:border-[var(--oxford)] focus:outline-none sm:w-auto sm:min-w-[190px]"
              >
                <option value="ALL">All countries</option>
                {countries.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-soft)]"
                strokeWidth={1.65}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Calm status & cross-link row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[var(--ink-soft)]">
              <span aria-live="polite">
                {loading
                  ? "Loading universities..."
                  : searching
                    ? "Updating results..."
                    : `${rows.length} ${rows.length === 1 ? "university" : "universities"}`}
              </span>

              {!trimmedQ && !loading && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-faint)]">
                  <span>Try:</span>
                  {SUGGESTED_SEARCHES.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setQ(sample)}
                      className="cursor-pointer font-medium text-[var(--ink-soft)] underline-offset-4 transition-colors hover:text-[var(--oxford)] hover:underline"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              )}

              {(trimmedQ || countryFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setCountryFilter("ALL");
                  }}
                  className="text-xs font-medium text-[var(--oxford)] underline-offset-4 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            <a
              href={exploreHref}
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)]"
            >
              <span>Search labs &amp; professors too</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                strokeWidth={1.65}
                aria-hidden="true"
              />
            </a>
          </div>
        </motion.div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 pt-2 sm:px-8">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2" role="status" aria-label="Loading universities">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <BezelCard key={i}>
                <div className="space-y-4 motion-safe:animate-pulse">
                  <div className="h-40 w-full rounded-[14px] bg-[var(--paper-deep)]" />
                  <div className="h-6 w-2/3 rounded-lg bg-[var(--paper-deep)]" />
                  <div className="h-4 w-1/2 rounded-lg bg-[var(--paper-deep)]" />
                  <div className="h-10 w-full rounded-lg bg-[var(--paper-deep)]" />
                </div>
              </BezelCard>
            ))}
          </div>
        ) : error ? (
          <CleanEmptyState
            title="Could not load universities"
            description={error}
            action={
              <PillButton onClick={load} variant="ghost">
                Try again
              </PillButton>
            }
          />
        ) : rows.length === 0 ? (
          <CleanEmptyState
            title="No matching universities found"
            description={
              trimmedQ
                ? `We could not find a university matching "${trimmedQ}". Try adjusting your search or exploring labs and faculty instead.`
                : "No universities match the selected country filter."
            }
            action={
              <div className="flex flex-wrap justify-center gap-3">
                {trimmedQ && (
                  <PillLink href={exploreHref} variant="accent">
                    Search labs &amp; research
                  </PillLink>
                )}
                <PillButton
                  onClick={() => {
                    setQ("");
                    setCountryFilter("ALL");
                  }}
                  variant="ghost"
                >
                  Reset filters
                </PillButton>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {rows.map(({ university, searchHit }) => {
              const exact = Boolean(
                trimmedQ &&
                  (searchHit?.exactKeywordMatch || isExactNameMatch(university.name, trimmedQ))
              );
              return (
                <UniversityDirectoryCard
                  key={university.id}
                  university={university}
                  exactMatch={exact}
                  saved={isSaved("UNIVERSITY", university.id)}
                  onToggleSave={() => toggle("UNIVERSITY", university.id)}
                />
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function UniversityDirectoryCard({
  university: u,
  exactMatch,
  saved,
  onToggleSave,
}: {
  university: UniversityDto;
  exactMatch: boolean;
  saved: boolean;
  onToggleSave: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const location = [u.city, u.country].filter(Boolean).join(", ");
  const metaParts = [
    u.ranking != null ? `Rank #${u.ranking}` : null,
    u.foundedYear ? `Founded ${u.foundedYear}` : null,
  ].filter(Boolean);

  return (
    <article className="h-full">
      <BezelCard interactive className="h-full" innerClassName="flex h-full flex-col p-5 sm:p-6">
        {u.imageUrl && !imgFailed && (
          <a
            href={`#/universities/${u.id}`}
            className="mb-4 block overflow-hidden rounded-[14px] bg-[var(--paper-deep)]"
            aria-label={`View ${u.name}`}
          >
            <img
              src={u.imageUrl}
              alt={`${u.name} campus`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="aspect-[16/9] w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.02]"
            />
          </a>
        )}

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {location && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-faint)]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                  <span>{location}</span>
                </span>
              )}
              {exactMatch && (
                <span className="inline-flex items-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--oxford)]">
                  Exact match
                </span>
              )}
            </div>

            <h2 className="mt-2 text-xl font-semibold leading-snug tracking-tight text-[var(--ink)]">
              <a href={`#/universities/${u.id}`} className="transition-colors hover:text-[var(--oxford)]">
                {u.name}
              </a>
            </h2>
          </div>

          <button
            type="button"
            onClick={onToggleSave}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${u.name} from saved universities` : `Save ${u.name}`}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
              saved
                ? "border-[var(--oxford)] bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] text-[var(--oxford)]"
                : "border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-soft)] hover:border-[var(--rule-strong)] hover:text-[var(--ink)]"
            }`}
          >
            <Bookmark
              className="h-4 w-4"
              strokeWidth={1.65}
              fill={saved ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </button>
        </div>

        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
          {u.description || "Explore academic programs, active labs, and personalized recommendations."}
        </p>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-[var(--rule)] pt-4">
            <span className="tabular text-xs font-medium text-[var(--ink-faint)]">
              {metaParts.length > 0 ? metaParts.join(" · ") : (u.tags?.[0] ?? "Academic institution")}
            </span>
            <a
              href={`#/universities/${u.id}`}
              className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-[var(--oxford)]"
            >
              <span>View university</span>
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

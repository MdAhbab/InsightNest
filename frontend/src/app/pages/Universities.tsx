import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Search, Sparkles, X } from "lucide-react";
import { useSavedItems } from "../hooks/useSavedItems";
import { PageIntro } from "../components/PageIntro";
import { LedgerRow, RowBadge } from "../components/LedgerRow";
import { ApiError } from "../api/client";
import { universitiesList, UniversityDto } from "../api/endpoints";
import {
  discoverySearch,
  DiscoverySearchResponseDto,
  DiscoverySearchResultDto,
} from "../api/discoveryApi";
import { useRouter } from "../router";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const EXAMPLE_SEARCHES = [
  "Cambridge",
  "machine learning climate oxford",
  "engineering switzerland",
  "public health medicine",
];

type DisplayUniversityRow = {
  university: UniversityDto;
  mlMatch?: DiscoverySearchResultDto;
};

function Skeleton() {
  return (
    <div className="py-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="my-4 h-4 rounded"
          style={{ background: "var(--rule-strong)", width: `${85 - i * 8}%`, opacity: 0.5 }}
        />
      ))}
    </div>
  );
}

function isExactNameMatch(name: string, query: string): boolean {
  const n = name.trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return n === q || n.includes(q);
}

export default function Universities() {
  const { query } = useRouter();
  const { isSaved, toggle } = useSavedItems();
  const [active, setActive] = useState(0);
  const [q, setQ] = useState(query.get("q") ?? "");
  const [items, setItems] = useState<UniversityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Local Classical ML Discovery state
  const [mlResponse, setMlResponse] = useState<DiscoverySearchResponseDto | null>(null);
  const [mlLoading, setMlLoading] = useState(false);
  const [mlFallback, setMlFallback] = useState(false);

  // Sync URL ?q= when user navigates directly with a search param
  useEffect(() => {
    const paramQ = query.get("q") ?? "";
    setQ(paramQ);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await universitiesList({ page: 0, size: 100 });
      setItems(data.content);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load universities.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Debounced Classical ML discovery search (~250ms) when q is non-empty
  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setMlResponse(null);
      setMlLoading(false);
      setMlFallback(false);
      return;
    }

    let cancelled = false;
    setMlLoading(true);
    setMlFallback(false);

    const timer = window.setTimeout(async () => {
      try {
        const res = await discoverySearch({ q: trimmed, type: "UNIVERSITY", limit: 30 });
        if (!cancelled) {
          setMlResponse(res);
          setMlFallback(false);
          setActive(0);
        }
      } catch {
        if (!cancelled) {
          setMlResponse(null);
          setMlFallback(true);
        }
      } finally {
        if (!cancelled) {
          setMlLoading(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q]);

  const itemsById = useMemo(() => {
    const map = new Map<number, UniversityDto>();
    for (const u of items) map.set(u.id, u);
    return map;
  }, [items]);

  const rows: DisplayUniversityRow[] = useMemo(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      return [...items]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((university) => ({ university }));
    }

    // Use Classical ML ranking when available
    if (mlResponse && !mlFallback) {
      const seen = new Set<number>();
      const ranked: DisplayUniversityRow[] = [];

      for (const hit of mlResponse.results) {
        if (hit.entityType !== "UNIVERSITY") continue;
        seen.add(hit.id);
        const existing = itemsById.get(hit.id);
        const [cityPart = "", countryPart = ""] = (hit.location ?? "").split(",").map((s) => s.trim());
        const university: UniversityDto = existing ?? {
          id: hit.id,
          name: hit.title,
          city: cityPart || hit.subtitle || "",
          country: countryPart || "",
          description: hit.summary,
          tags: hit.tags,
        };
        ranked.push({ university, mlMatch: hit });
      }

      // Guarantee exact/substring local university matches aren't missed if ML returned fewer
      for (const u of items) {
        if (!seen.has(u.id) && isExactNameMatch(u.name, trimmed)) {
          ranked.push({ university: u });
        }
      }

      // Prioritize exact matches first, preserving ML score order within exact/non-exact groups
      ranked.sort((a, b) => {
        const aExact = Number(Boolean(a.mlMatch?.exactKeywordMatch || isExactNameMatch(a.university.name, trimmed)));
        const bExact = Number(Boolean(b.mlMatch?.exactKeywordMatch || isExactNameMatch(b.university.name, trimmed)));
        if (aExact !== bExact) return bExact - aExact;
        return (b.mlMatch?.score ?? 0) - (a.mlMatch?.score ?? 0);
      });

      return ranked;
    }

    // Graceful client-side fallback when ML API is unavailable or while pending
    const lq = trimmed.toLowerCase();
    const tokens = lq.split(/\s+/).filter(Boolean);
    const list = items.filter((u) => {
      const hay = `${u.name} ${u.country} ${u.city ?? ""} ${(u.tags ?? []).join(" ")} ${u.description ?? ""}`.toLowerCase();
      return hay.includes(lq) || tokens.every((tok) => hay.includes(tok));
    });

    return [...list]
      .sort((a, b) => {
        const aExact = Number(isExactNameMatch(a.name, trimmed));
        const bExact = Number(isExactNameMatch(b.name, trimmed));
        if (aExact !== bExact) return bExact - aExact;
        return a.name.localeCompare(b.name);
      })
      .map((university) => ({ university }));
  }, [items, itemsById, mlFallback, mlResponse, q]);

  const presentLetters = new Set(rows.map((r) => r.university.name[0]?.toUpperCase()));
  const trimmedQ = q.trim();
  const exploreHref = trimmedQ ? `#/explore?q=${encodeURIComponent(trimmedQ)}` : "#/explore";
  const isMlActive = Boolean(trimmedQ && mlResponse && !mlFallback);

  return (
    <>
      <PageIntro
        index="01"
        kicker="UNIVERSITY DISCOVERY · CLASSICAL ML"
        title={
          <>
            Find your place.<br />
            <em>Shape your future.</em>
          </>
        }
        lede="Search by institution name, country, or natural-language research interests — powered by local classical ML (TF-IDF + BM25 + keyword priority). Open any university for personalized subject, research, and professor recommendations."
        meta={loading ? "LOADING…" : mlLoading ? "RANKING…" : `${rows.length} ${rows.length === 1 ? "ENTRY" : "ENTRIES"}`}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-32">
        <div className="grid grid-cols-12 gap-6">
          {/* Letter rail (active for alphabetical browse) */}
          <aside className="hidden md:block col-span-1 sticky top-28 self-start">
            <ul className="mono space-y-1" style={{ fontSize: 12 }}>
              {LETTERS.map((L) => {
                const has = presentLetters.has(L);
                const isActive = rows[active]?.university.name[0]?.toUpperCase() === L;
                return (
                  <li key={L}>
                    <button
                      type="button"
                      disabled={!has}
                      onClick={() => {
                        const i = rows.findIndex((r) => r.university.name[0]?.toUpperCase() === L);
                        if (i >= 0) {
                          setActive(i);
                          document
                            .getElementById(`u-${rows[i].university.id}`)
                            ?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }
                      }}
                      className="tabular block"
                      style={{
                        color: isActive ? "var(--gold)" : has ? "var(--ink)" : "var(--ink-faint)",
                        opacity: has ? 1 : 0.4,
                      }}
                    >
                      {L}
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Main list column */}
          <div className="relative col-span-12 md:col-span-11">
            {/* Giant founding-year backdrop */}
            <div
              aria-hidden
              className="hidden md:block absolute right-0 top-24 select-none pointer-events-none tabular"
              style={{
                fontFamily: "var(--font-serif)",
                fontWeight: 300,
                fontSize: "clamp(8rem, 24vw, 20rem)",
                color: "var(--paper-deep)",
                lineHeight: 0.85,
                letterSpacing: "-0.04em",
              }}
            >
              {rows[active]?.university.foundedYear ?? ""}
            </div>

            <div className="relative">
              {/* Enhanced Natural-Language + Keyword Search Bar */}
              <div className="mb-6 rounded-lg border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-[var(--rule-strong)] pb-2 focus-within:border-[var(--gold)]">
                    <Search className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" />
                    <input
                      aria-label="Search universities by name, country, or research topic"
                      placeholder='Search e.g. "Cambridge", "machine learning climate oxford", or a country…'
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      className="min-w-0 flex-1 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none sm:text-lg"
                    />
                    {q && (
                      <button
                        type="button"
                        onClick={() => setQ("")}
                        aria-label="Clear search"
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--ink-soft)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <a
                    href={exploreHref}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded bg-[var(--oxford)] px-4 text-xs font-semibold text-[var(--paper)] transition-opacity hover:opacity-90 sm:text-sm"
                  >
                    Search across labs, professors &amp; research
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                </div>

                {/* Status / example chips row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {trimmedQ ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 mono text-[10px] text-[var(--oxford)]">
                        <Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                        {mlLoading
                          ? "SCORING WITH CLASSICAL ML…"
                          : isMlActive
                            ? mlResponse?.engine || "CLASSICAL ML · TF-IDF + BM25"
                            : "LOCAL CATALOGUE FILTER"}
                      </span>
                      {isMlActive && mlResponse && mlResponse.normalizedTokens.length > 0 && (
                        <span className="text-[var(--ink-soft)]">
                          Tokens:{" "}
                          {mlResponse.normalizedTokens.slice(0, 5).map((tok) => (
                            <span
                              key={tok}
                              className="mr-1 inline-block rounded bg-[var(--paper-deep)] px-1.5 py-0.5 mono text-[10px] text-[var(--ink)]"
                            >
                              {tok}
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mono text-[10px] text-[var(--ink-faint)]">TRY ML QUERY:</span>
                      {EXAMPLE_SEARCHES.map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => setQ(sample)}
                          className="rounded border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {loading && <Skeleton />}

              {!loading && error && (
                <div className="py-10 flex flex-col items-center gap-4">
                  <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
                    {error}
                  </div>
                  <button type="button" onClick={load} className="btn-ink btn-ghost">
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {!loading && !error && rows.length === 0 && (
                <div className="rounded-lg border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-10 text-center">
                  <div className="mono" style={{ color: "var(--ink-faint)" }}>
                    No universities found{trimmedQ ? ` matching "${trimmedQ}"` : ""}.
                  </div>
                  {trimmedQ && (
                    <div className="mt-4 flex flex-wrap justify-center gap-3">
                      <a
                        href={exploreHref}
                        className="inline-flex min-h-10 items-center gap-2 rounded bg-[var(--oxford)] px-4 text-xs font-semibold text-[var(--paper)]"
                      >
                        Try Unified Explorer for labs &amp; research <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setQ("")}
                        className="inline-flex min-h-10 items-center rounded border border-[var(--rule-strong)] px-4 text-xs font-semibold"
                      >
                        Reset search
                      </button>
                    </div>
                  )}
                </div>
              )}

              <ul>
                {rows.map(({ university: u, mlMatch }, i) => {
                  const exact = Boolean(mlMatch?.exactKeywordMatch || (trimmedQ && isExactNameMatch(u.name, trimmedQ)));
                  const matchedKeywords = mlMatch?.matchedKeywords ?? [];
                  const locationStr = [u.city, u.country].filter(Boolean).join(" · ");

                  return (
                    <li id={`u-${u.id}`} key={u.id} onMouseEnter={() => setActive(i)}>
                      <LedgerRow
                        index={String(i + 1).padStart(3, "0")}
                        title={<>{u.name}</>}
                        subtitle={
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span>{locationStr || "Institution"}</span>
                            {mlMatch?.matchReason && (
                              <span className="opacity-80">· {mlMatch.matchReason}</span>
                            )}
                            {matchedKeywords.length > 0 && (
                              <span className="inline-flex flex-wrap items-center gap-1">
                                {matchedKeywords.slice(0, 4).map((kw) => (
                                  <span
                                    key={kw}
                                    className="rounded border border-[var(--rule-strong)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider"
                                  >
                                    {kw}
                                  </span>
                                ))}
                              </span>
                            )}
                          </span>
                        }
                        meta={
                          <>
                            FOUNDED · {u.foundedYear ?? "—"} · {u.ranking != null ? `#${u.ranking}` : "—"}
                          </>
                        }
                        href={`#/universities/${u.id}`}
                        saved={isSaved("UNIVERSITY", u.id)}
                        onToggleSave={() => toggle("UNIVERSITY", u.id)}
                        badges={
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {exact && trimmedQ && (
                              <span
                                className="px-2 py-1 mono font-semibold"
                                style={{
                                  fontSize: 9,
                                  border: "1px solid var(--moss)",
                                  color: "var(--moss)",
                                }}
                              >
                                EXACT MATCH
                              </span>
                            )}
                            {mlMatch && (
                              <span
                                className="px-2 py-1 mono font-semibold tabular"
                                style={{
                                  fontSize: 9,
                                  border: "1px solid var(--gold)",
                                  color: "var(--gold)",
                                }}
                              >
                                ML {Math.round(mlMatch.score)}%
                              </span>
                            )}
                            {!mlMatch &&
                              (u.tags ?? []).slice(0, 1).map((t) => <RowBadge key={t}>{t}</RowBadge>)}
                          </div>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

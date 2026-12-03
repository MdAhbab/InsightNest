import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Bookmark, Search } from "lucide-react";
import { ApiError } from "../api/client";
import { ScholarshipDto, scholarshipsList } from "../api/endpoints";
import { fmtDate, fmtMoney } from "../api/format";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useSavedItems } from "../hooks/useSavedItems";
import { useRouter } from "../router";

const BASE_REGIONS = [
  "Worldwide",
  "United Kingdom",
  "United States",
  "Europe",
  "Canada",
  "Germany",
  "Switzerland",
  "Singapore",
  "Australia",
  "Asia",
];

const LEVELS = ["Undergraduate", "Masters", "PhD"];

export default function Scholarships() {
  const { query } = useRouter();
  const { isSaved, toggle } = useSavedItems();
  const reduceMotion = useReducedMotion();

  const [text, setText] = useState(query.get("q") ?? "");
  const [search, setSearch] = useState(query.get("q") ?? "");
  const [region, setRegion] = useState("");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState<"deadline" | "title">("deadline");
  const [items, setItems] = useState<ScholarshipDto[]>([]);
  const [knownRegions, setKnownRegions] = useState<string[]>(BASE_REGIONS);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await scholarshipsList({
        page,
        size: 12,
        q: search || undefined,
        region: region || undefined,
        level: level || undefined,
      });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPages(data.page.totalPages);

      const discovered = data.content
        .map((item) => item.region?.trim())
        .filter((r): r is string => Boolean(r));
      if (discovered.length > 0) {
        setKnownRegions((prev) => {
          const merged = Array.from(new Set([...prev, ...discovered]));
          return merged.length === prev.length ? prev : merged;
        });
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the scholarship catalogue.");
    } finally {
      setLoading(false);
    }
  }, [page, search, region, level]);

  useEffect(() => {
    load();
  }, [load]);

  const displayed = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const regionLower = region.trim().toLowerCase();
    const levelLower = level.trim().toLowerCase();

    const filtered = items.filter((s) => {
      if (qLower) {
        const hay = [s.title, s.funder, s.region, s.level, s.description, s.eligibility]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      if (regionLower && !(s.region ?? "").toLowerCase().includes(regionLower)) {
        return false;
      }
      if (levelLower && !(s.level ?? "").toLowerCase().includes(levelLower)) {
        return false;
      }
      return true;
    });

    return filtered.sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : (a.deadline ? new Date(a.deadline).getTime() : Infinity) -
          (b.deadline ? new Date(b.deadline).getTime() : Infinity)
    );
  }, [items, search, region, level, sort]);

  const hasActiveFilters = Boolean(text.trim() || search.trim() || region || level);

  const reset = () => {
    setText("");
    setSearch("");
    setRegion("");
    setLevel("");
    setPage(0);
  };

  return (
    <main className="pb-24 overflow-x-hidden">
      <PageIntro
        index="03"
        kicker="Scholarships"
        title="Scholarships for your next degree."
        lede="Discover international fellowships, compare eligibility criteria, and bookmark awards before deadlines close."
        meta={loading ? "Loading awards..." : error ? "Catalogue unavailable" : `${total} awards`}
      />

      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 md:px-10">
        {/* Decluttered Single Filter Bar */}
        <BezelCard innerClassName="p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(text.trim());
              setPage(0);
            }}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
          >
            <div className="md:col-span-5">
              <label htmlFor="scholarship-search" className="sr-only">
                Search scholarships
              </label>
              <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-[var(--paper-deep)] px-3.5 min-h-11 focus-within:ring-2 focus-within:ring-[var(--oxford)]">
                <Search className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" strokeWidth={1.75} aria-hidden="true" />
                <input
                  id="scholarship-search"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Search scholarships, funders, or fields..."
                  className="w-full min-w-0 bg-transparent py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="scholarship-region" className="sr-only">
                Filter by region
              </label>
              <select
                id="scholarship-region"
                value={region}
                onChange={(e) => {
                  setRegion(e.target.value);
                  setPage(0);
                }}
                className="w-full min-h-11 rounded-xl bg-[var(--paper-deep)] px-3.5 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
              >
                <option value="">All regions</option>
                {knownRegions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="scholarship-level" className="sr-only">
                Filter by degree level
              </label>
              <select
                id="scholarship-level"
                value={level}
                onChange={(e) => {
                  setLevel(e.target.value);
                  setPage(0);
                }}
                className="w-full min-h-11 rounded-xl bg-[var(--paper-deep)] px-3.5 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
              >
                <option value="">All levels</option>
                {LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <PillButton type="submit" variant="accent" withIcon={false} className="w-full">
                Search
              </PillButton>
            </div>
          </form>
        </BezelCard>

        {/* Results Meta & Sort Row */}
        <div className="mt-6 mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--ink-soft)]">
            <span aria-live="polite" className="tabular">
              {loading
                ? "Finding scholarships..."
                : error
                ? "Scholarship data unavailable"
                : `${displayed.length} shown of ${total} awards`}
            </span>
            <a
              href="#/dashboard?tab=applications"
              className="inline-flex items-center gap-1 font-semibold text-[var(--oxford)] hover:underline whitespace-nowrap"
            >
              My applications
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>

          <div className="flex items-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={reset}
                className="text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
              >
                Clear filters
              </button>
            )}
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-soft)]">
              <span>Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "deadline" | "title")}
                className="min-h-9 rounded-full bg-[var(--paper-deep)] px-3.5 text-xs font-semibold text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
              >
                <option value="deadline">Soonest deadline</option>
                <option value="title">Award title</option>
              </select>
            </label>
          </div>
        </div>

        {/* Scholarship Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" role="status" aria-label="Loading scholarships">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <BezelCard key={i} innerClassName="p-6 motion-safe:animate-pulse space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-5 w-24 rounded-full bg-[var(--paper-deep)]" />
                  <div className="h-9 w-9 rounded-full bg-[var(--paper-deep)]" />
                </div>
                <div className="h-6 w-4/5 rounded-lg bg-[var(--paper-deep)]" />
                <div className="h-4 w-3/5 rounded-lg bg-[var(--paper-deep)]" />
                <div className="h-8 w-36 rounded-lg bg-[var(--paper-deep)]" />
                <div className="h-10 w-full rounded-lg bg-[var(--paper-deep)]" />
              </BezelCard>
            ))}
          </div>
        ) : error ? (
          <div role="alert">
            <CleanEmptyState
              title="Could not load scholarships"
              description={error}
              action={
                <PillButton onClick={load} withIcon={false}>
                  Retry connection
                </PillButton>
              }
            />
          </div>
        ) : displayed.length === 0 ? (
          <CleanEmptyState
            title="No scholarships match your search"
            description="Try a broader keyword, choose another region, or clear your degree level filter."
            action={
              <PillButton variant="accent" onClick={reset} withIcon={false}>
                Clear all filters
              </PillButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayed.map((s, idx) => {
              const saved = isSaved("SCHOLARSHIP", s.id);
              const amountText =
                s.amount != null && s.currency ? fmtMoney(s.amount, s.currency) : "See funding details";
              const deadlineText = s.deadline ? `Due ${fmtDate(s.deadline)}` : "Rolling deadline";

              return (
                <motion.article
                  key={s.id}
                  className="h-full"
                  initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.45,
                    delay: Math.min(idx * 0.035, 0.2),
                    ease: [0.32, 0.72, 0, 1],
                  }}
                >
                  <BezelCard interactive className="h-full" innerClassName="p-6 flex flex-col">
                    {/* Top Row: Level + Bookmark */}
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className="rounded-full px-3 py-1 text-xs font-semibold"
                        style={{
                          background: "color-mix(in srgb, var(--oxford) 10%, transparent)",
                          color: "var(--oxford)",
                        }}
                      >
                        {s.level ?? "Scholarship"}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggle("SCHOLARSHIP", s.id)}
                        aria-label={`${saved ? "Remove bookmark for" : "Bookmark"} ${s.title}`}
                        aria-pressed={saved}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-300"
                        style={{
                          background: saved
                            ? "color-mix(in srgb, var(--oxford) 12%, transparent)"
                            : "var(--paper-deep)",
                          color: saved ? "var(--oxford)" : "var(--ink-soft)",
                          transitionTimingFunction: "var(--ease-fluid)",
                        }}
                      >
                        <Bookmark
                          className={`h-4 w-4 ${saved ? "fill-current" : ""}`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {/* Title & Funder */}
                    <h2 className="mt-4 text-xl font-bold tracking-tight leading-snug text-[var(--ink)]">
                      <a href={`#/scholarships/${s.id}`} className="hover:text-[var(--oxford)] transition-colors">
                        {s.title}
                      </a>
                    </h2>

                    <div className="mt-1.5 text-xs font-medium text-[var(--ink-soft)] truncate">
                      {s.funder ?? "Awarding Trust"}
                      {s.region ? ` · ${s.region}` : ""}
                    </div>

                    {/* Amount */}
                    <div className="mt-5 text-2xl font-bold tracking-tight tabular text-[var(--ink)]">
                      {amountText}
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                      {s.eligibility ?? s.description ?? "Review full eligibility criteria and application steps."}
                    </p>

                    {/* Footer: Deadline & View details */}
                    <div className="mt-auto pt-6">
                      <div className="pt-4 border-t border-[var(--rule)] flex items-center justify-between gap-3">
                        <span className="text-xs tabular text-[var(--ink-soft)] whitespace-nowrap">
                          {deadlineText}
                        </span>
                        <PillLink href={`#/scholarships/${s.id}`} variant="ghost">
                          View details
                        </PillLink>
                      </div>
                    </div>
                  </BezelCard>
                </motion.article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && pages > 1 && (
          <nav aria-label="Scholarship pagination" className="mt-8 flex items-center justify-between gap-4">
            <PillButton
              variant="ghost"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </PillButton>
            <span className="text-sm tabular text-[var(--ink-soft)]">
              Page {page + 1} of {pages}
            </span>
            <PillButton
              variant="ghost"
              disabled={page + 1 >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </PillButton>
          </nav>
        )}

        {/* Calm Cross-Link Banner to Research Funding */}
        <aside className="mt-12" aria-label="Research funding marketplace">
          <BezelCard innerClassName="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-[62ch]">
              <div className="text-xs font-semibold text-[var(--oxford)]">Research funding</div>
              <h2 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
                Looking to back or fund active research projects?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                Explore InsightNest&apos;s disclosure-driven funding marketplace to compare lab transparency scores,
                itemized budgets, NDA technical dossiers, and milestone tranches alongside degree scholarships.
              </p>
            </div>
            <div className="shrink-0">
              <PillLink href="#/funding" variant="accent">
                Explore research funding
              </PillLink>
            </div>
          </BezelCard>
        </aside>
      </section>
    </main>
  );
}

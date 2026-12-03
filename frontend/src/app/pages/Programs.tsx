import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { LedgerRow, RowBadge } from "../components/LedgerRow";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { useRouter } from "../router";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useSavedItems } from "../hooks/useSavedItems";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  programsFacets,
  universitiesGet,
  programsList,
  type ProgramDto,
} from "../api/endpoints";

const ALL = "All";
const SORT_BY_DEADLINE = "applicationDeadline,asc";

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Rolling";
}

function Skeleton() {
  return (
    <BezelCard innerClassName="p-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="my-5 h-4 rounded-full motion-safe:animate-pulse"
          style={{ background: "var(--rule-strong)", width: `${80 - i * 7}%`, opacity: 0.55 }}
        />
      ))}
    </BezelCard>
  );
}

export default function Programs() {
  const { query } = useRouter();
  const { isSaved, toggle } = useSavedItems();
  const universityId = Number(query.get("universityId")) || undefined;
  const [universityName, setUniversityName] = useState("");
  const [disc, setDisc] = useState(ALL);
  const [level, setLevel] = useState(ALL);
  const [q, setQ] = useState(query.get("q") ?? "");
  const search = useDebouncedValue(q.trim());
  const [disciplines, setDisciplines] = useState<string[]>([ALL]);
  const [levels, setLevels] = useState<string[]>([ALL]);
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<ProgramDto[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setUniversityName("");
    if (universityId == null) return;
    universitiesGet(universityId)
      .then((u) => setUniversityName(u.name))
      .catch(() => {});
  }, [universityId]);

  useEffect(() => {
    programsFacets()
      .then((f) => {
        setDisciplines([ALL, ...f.departments]);
        setLevels([ALL, ...f.types]);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(
    async (p: number, discipline: string, lv: string, text: string) => {
      setLoading(true);
      setError("");
      try {
        const data = await programsList({
          page: p,
          size: 20,
          q: text || undefined,
          department: discipline !== ALL ? discipline : undefined,
          type: lv !== ALL ? lv : undefined,
          universityId,
          sort: SORT_BY_DEADLINE,
        });
        setItems(data.content);
        setTotalPages(data.page.totalPages);
        setTotalElements(data.page.totalElements);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load programmes.");
      } finally {
        setLoading(false);
      }
    },
    [universityId]
  );

  useEffect(() => {
    setPage(0);
    load(0, disc, level, search);
  }, [disc, level, search, load]);

  const goToPage = useCallback(
    (p: number) => {
      setPage(p);
      load(p, disc, level, search);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [disc, level, search, load]
  );

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let i = 0; i < Math.min(totalPages, 7); i++) pages.push(i);
    return pages;
  }, [totalPages]);

  return (
    <>
      <PageIntro
        index="Catalogue"
        kicker="Graduate & Degree Programmes"
        title={<>Explore degree programmes by deadline.</>}
        lede="Filter by academic discipline and degree level, save favourites to your workspace, and apply directly."
        meta={loading ? "Loading..." : `${totalElements} programmes`}
      />

      <section className="mx-auto max-w-[1280px] px-5 pb-24 sm:px-8">
        {universityId != null && (
          <div className="mb-5 flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-semibold text-[var(--ink-soft)]">Filtered by university:</span>
            <a
              href="#/programs"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--oxford)] bg-[var(--paper-raised)] px-3.5 py-1.5 font-semibold text-[var(--oxford)] transition-colors hover:bg-[var(--paper-deep)]"
              aria-label="Clear university filter"
            >
              <span>{universityName || `University #${universityId}`}</span>
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>
        )}

        {/* Filter & Search Shell */}
        <BezelCard className="mb-8" innerClassName="p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} />
              <label htmlFor="program-search" className="sr-only">
                Search programmes
              </label>
              <input
                id="program-search"
                type="search"
                placeholder="Search programme, department, or keyword..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-soft)]">
                <span>Level</span>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] focus:border-[var(--oxford)] focus:outline-none"
                >
                  {levels.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>

              <span className="rounded-full bg-[var(--paper-deep)] px-3 py-2 text-xs font-medium text-[var(--ink-soft)]">
                Sorted by deadline
              </span>

              <PillLink href="#/faculty" variant="ghost">
                Faculty Directory
              </PillLink>
              <PillLink href="#/funding" variant="ghost">
                Research Funding
              </PillLink>
            </div>
          </div>

          <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto border-t border-[var(--rule)] pt-4">
            {disciplines.map((d) => {
              const active = disc === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDisc(d)}
                  className="shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
                  style={{
                    background: active ? "var(--ink)" : "var(--paper-deep)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </BezelCard>

        {loading && <Skeleton />}

        {!loading && error && (
          <CleanEmptyState
            title="Could not load programmes"
            description={error}
            action={
              <PillButton variant="ghost" onClick={() => load(page, disc, level, q)}>
                Retry
              </PillButton>
            }
          />
        )}

        {!loading && !error && items.length === 0 && (
          <CleanEmptyState
            title="No programmes match your filters"
            description="Try clearing the discipline filter, switching degree levels, or searching with a broader keyword."
            action={
              <PillButton
                variant="ghost"
                withIcon={false}
                onClick={() => {
                  setDisc(ALL);
                  setLevel(ALL);
                  setQ("");
                }}
              >
                Reset filters
              </PillButton>
            }
          />
        )}

        {!loading && !error && items.length > 0 && (
          <BezelCard innerClassName="p-2 sm:p-4">
            <ul>
              {items.map((p, i) => (
                <li key={p.id}>
                  <LedgerRow
                    index={String(page * 20 + i + 1).padStart(3, "0")}
                    title={<>{p.name}</>}
                    subtitle={
                      <>
                        {p.university?.name ?? "University"} · {p.university?.country ?? "Global"}
                      </>
                    }
                    meta={<>Deadline: {safeDate(p.applicationDeadline)}</>}
                    href={`#/programs/${p.id}`}
                    saved={isSaved("PROGRAM", p.id)}
                    onToggleSave={() => toggle("PROGRAM", p.id)}
                    badges={[<RowBadge key="l">{p.type ?? "Degree"}</RowBadge>]}
                  />
                </li>
              ))}
            </ul>
          </BezelCard>
        )}

        {totalPages > 1 && (
          <nav
            aria-label="Programmes pagination"
            className="mt-8 flex items-center justify-center gap-2 text-xs font-semibold"
          >
            <button
              type="button"
              disabled={page === 0}
              onClick={() => goToPage(page - 1)}
              className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-4 py-2 text-[var(--ink)] disabled:opacity-40"
            >
              Previous
            </button>
            {pageNumbers.map((n) => (
              <button
                type="button"
                key={n}
                onClick={() => goToPage(n)}
                className="h-9 w-9 rounded-full tabular transition-colors"
                style={{
                  background: n === page ? "var(--oxford)" : "var(--paper-raised)",
                  color: n === page ? "var(--primary-foreground)" : "var(--ink-soft)",
                  boxShadow: n === page ? "none" : "inset 0 0 0 1px var(--rule)",
                }}
              >
                {n + 1}
              </button>
            ))}
            {totalPages > 7 && <span className="px-1 text-[var(--ink-faint)]">...</span>}
            <button
              type="button"
              disabled={page >= totalPages - 1}
              onClick={() => goToPage(page + 1)}
              className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-4 py-2 text-[var(--ink)] disabled:opacity-40"
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </>
  );
}

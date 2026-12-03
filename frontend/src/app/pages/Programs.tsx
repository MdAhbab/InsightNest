import { useCallback, useEffect, useMemo, useState } from "react";
import { PageIntro } from "../components/PageIntro";
import { LedgerRow, RowBadge } from "../components/LedgerRow";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { useRouter } from "../router";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useSavedItems } from "../hooks/useSavedItems";
import {
  programsFacets,
  universitiesGet,
  programsList,
  ProgramDto,
} from "../api/endpoints";

const ALL = "All";
const SORT_BY_DEADLINE = "applicationDeadline,asc";

function Skeleton() {
  return (
    <div className="py-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="my-5 h-4 rounded" style={{ background: "var(--rule-strong)", width: `${80 - i * 8}%`, opacity: 0.5 }} />
      ))}
    </div>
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
    universitiesGet(universityId).then((u) => setUniversityName(u.name)).catch(() => {});
  }, [universityId]);

  // Filter options come from the live catalogue so every option returns results.
  useEffect(() => {
    programsFacets()
      .then((f) => { setDisciplines([ALL, ...f.departments]); setLevels([ALL, ...f.types]); })
      .catch(() => {});
  }, []);

  const load = useCallback(async (p: number, discipline: string, lv: string, text: string) => {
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
  }, [universityId]);


  // Reload when filters change (reset to page 0)
  useEffect(() => {
    setPage(0);
    load(0, disc, level, search);
  }, [disc, level, search, load]);

  // Reload when page changes
  const goToPage = useCallback((p: number) => {
    setPage(p);
    load(p, disc, level, search);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [disc, level, search, load]);


  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let i = 0; i < Math.min(totalPages, 7); i++) pages.push(i);
    return pages;
  }, [totalPages]);

  return (
    <>
      <PageIntro
        index="02"
        kicker="THE COURSE CATALOGUE"
        title={<>Programmes, set as a prospectus.</>}
        lede="Filterable by discipline and level — read across to the deadline column, as you would in a printed schedule."
        meta={loading ? "LOADING…" : `${totalElements} RESULTS`}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-32">
        {universityId != null && (
          <div className="mb-8 flex items-center gap-3 mono" style={{ fontSize: 11 }}>
            <span style={{ color: "var(--ink-faint)" }}>FILTER · UNIVERSITY</span>
            <a href="#/programs" className="inline-flex items-center gap-2 px-3 py-2 border border-[var(--gold)]" aria-label="Clear university filter">
              <span>{universityName || `#${universityId}`}</span>
              <span aria-hidden style={{ color: "var(--gold)" }}>×</span>
            </a>
          </div>
        )}

        {/* Horizontal discipline track */}
        <div className="relative mb-12">
          <div className="mono mb-3" style={{ color: "var(--ink-faint)" }}>FILTER · DISCIPLINE</div>
          <div className="flex gap-px no-scrollbar overflow-x-auto" style={{ background: "var(--rule)" }}>
            {disciplines.map((d) => (
              <button
                key={d}
                onClick={() => setDisc(d)}
                className="px-5 py-4 mono whitespace-nowrap transition-colors"
                style={{
                  background: disc === d ? "var(--ink)" : "var(--paper)",
                  color: disc === d ? "var(--paper)" : "var(--ink-soft)",
                  fontSize: 11,
                }}
              >{d}</button>
            ))}
          </div>
        </div>

        {/* Sticky toolbar */}
        <div className="sticky top-24 z-10 grid grid-cols-12 gap-4 py-4" style={{ background: "var(--paper)", borderBottom: "1px solid var(--rule-strong)" }}>
          <div className="col-span-12 md:col-span-6 field-underline" style={{ paddingTop: 0 }}>
            <label htmlFor="program-search" className="sr-only">Search programmes</label>
            <input id="program-search" type="search" placeholder="Search programme, department or description" value={q} onChange={(e) => setQ(e.target.value)} style={{ fontSize: "1.0625rem" }} />
          </div>
          <div className="col-span-6 md:col-span-3 flex items-center gap-2 mono" style={{ fontSize: 11 }}>
            <span style={{ color: "var(--ink-faint)" }}>LEVEL</span>
            <select value={level} onChange={(e) => setLevel(e.target.value)} className="ml-auto bg-transparent border-b border-[var(--rule-strong)] pb-1 py-1">
              {levels.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
          <div className="col-span-6 md:col-span-3 flex items-center gap-2 mono justify-end" style={{ fontSize: 11, color: "var(--ink-faint)" }}>
            <span>SORT — DEADLINE</span>
          </div>
        </div>

        {loading && <Skeleton />}

        {!loading && error && (
          <div className="py-10 flex flex-col items-center gap-4">
            <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>{error}</div>
            <button onClick={() => load(page, disc, level, q)} className="btn-ink btn-ghost"><span>Retry</span></button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="py-12 text-center mono" style={{ color: "var(--ink-faint)" }}>
            No programmes found.
          </div>
        )}

        <ul>
          {items.map((p, i) => (
            <li key={p.id}>
              <LedgerRow
                index={String(page * 20 + i + 1).padStart(3, "0")}
                title={<>{p.name}</>}
                subtitle={<>{p.university?.name ?? "—"} · {p.university?.country ?? "—"}</>}
                meta={<>DEADLINE · {fmtDate(p.applicationDeadline)}</>}
                href={`#/programs/${p.id}`}
                saved={isSaved("PROGRAM", p.id)}
                onToggleSave={() => toggle("PROGRAM", p.id)}
                badges={[<RowBadge key="l">{p.type ?? "—"}</RowBadge>]}
              />
            </li>
          ))}
        </ul>

        {totalPages > 1 && (
          <nav className="mt-12 flex items-center justify-center gap-4 mono" style={{ fontSize: 11 }}>
            <button
              disabled={page === 0}
              onClick={() => goToPage(page - 1)}
              className="px-3 py-2 border border-[var(--rule-strong)]"
              style={{ opacity: page === 0 ? 0.4 : 1 }}
            >‹</button>
            {pageNumbers.map((n) => (
              <button
                key={n}
                onClick={() => goToPage(n)}
                className="w-8 h-8 tabular"
                style={{
                  color: n === page ? "var(--gold)" : "var(--ink-soft)",
                  borderBottom: n === page ? "1px solid var(--gold)" : "none",
                }}
              >{String(n + 1).padStart(2, "0")}</button>
            ))}
            {totalPages > 7 && <span style={{ color: "var(--ink-faint)" }}>…</span>}
            <button
              disabled={page >= totalPages - 1}
              onClick={() => goToPage(page + 1)}
              className="px-3 py-2 border border-[var(--rule-strong)]"
              style={{ opacity: page >= totalPages - 1 ? 0.4 : 1 }}
            >›</button>
          </nav>
        )}
      </section>
    </>
  );
}

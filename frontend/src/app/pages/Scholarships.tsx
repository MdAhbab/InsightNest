import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Bookmark, GraduationCap, Search } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { ApiError } from "../api/client";
import { fmtDate, fmtMoney } from "../api/format";
import { scholarshipsList, ScholarshipDto } from "../api/endpoints";
import { useSavedItems } from "../hooks/useSavedItems";
import { useRouter } from "../router";

export default function Scholarships() {
  const { query } = useRouter();
  const { isSaved, toggle } = useSavedItems();
  const [text, setText] = useState(query.get("q") ?? "");
  const [search, setSearch] = useState(query.get("q") ?? "");
  const [region, setRegion] = useState("");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState("deadline");
  const [items, setItems] = useState<ScholarshipDto[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await scholarshipsList({ page, size: 12, q: search || undefined, region: region || undefined, level: level || undefined });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPages(data.page.totalPages);
    } catch (e) { setError(e instanceof ApiError ? e.message : "We couldn’t reach the scholarship catalogue."); }
    finally { setLoading(false); }
  }, [page, search, region, level]);
  useEffect(() => { load(); }, [load]);
  const sorted = [...items].sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity));
  const reset = () => { setText(""); setSearch(""); setRegion(""); setLevel(""); setPage(0); };
  return (
    <main className="overflow-x-hidden">
      <PageIntro index="03" kicker="SCHOLARSHIPS & FUNDING" title={<>Your ambition.<br /><em>A world of possibility.</em></>} lede="Discover scholarships, understand eligibility, and plan your next application. Clear information for a more confident academic journey." meta={loading ? "CONNECTING TO CATALOGUE…" : error ? "CATALOGUE UNAVAILABLE" : `${total} MATCHING SCHOLARSHIPS`} />
      <section className="mx-auto max-w-[1440px] px-4 pb-20 sm:px-6 md:px-10">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border border-[var(--rule)] bg-[var(--paper-raised)] p-5">
          <div className="flex items-start gap-3"><GraduationCap className="mt-1 h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><div><div className="text-sm font-medium">Funding that fits your next step</div><p className="mt-1 !text-sm text-[var(--ink-soft)]">Compare individual awards. Amounts are shown in their original currencies.</p></div></div>
          <a href="#/dashboard?tab=applications" className="inline-flex min-h-11 items-center gap-3 text-sm">My applications <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
        </div>
        <form onSubmit={e => { e.preventDefault(); setSearch(text.trim()); setPage(0); }} className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_180px_auto]">
          <div className="flex min-w-0 items-center gap-3 border border-[var(--rule-strong)] px-4"><Search className="h-5 w-5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" /><input aria-label="Search scholarships" value={text} onChange={e => setText(e.target.value)} placeholder="Search scholarships or research interests" className="min-h-12 min-w-0 flex-1 text-sm" /></div>
          <input aria-label="Filter by region" placeholder="Region or country" value={region} onChange={e => { setRegion(e.target.value); setPage(0); }} className="min-h-12 min-w-0 border border-[var(--rule-strong)] px-4 text-sm" />
          <select aria-label="Filter by degree level" value={level} onChange={e => { setLevel(e.target.value); setPage(0); }} className="min-h-12 border border-[var(--rule-strong)] px-4 text-sm"><option value="">All degree levels</option><option>Undergraduate</option><option>Masters</option><option>PhD</option></select>
          <button className="min-h-12 bg-[var(--ink)] px-6 text-sm text-[var(--paper)] focus-visible:ring-2">Find scholarships</button>
        </form>
        <div className="my-6 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[var(--ink-soft)]" aria-live="polite">{loading ? "Finding scholarships…" : error ? "Scholarship data unavailable" : `${total} matching awards · ${items.length} on this page`}</span>
          <label className="flex items-center gap-2 text-sm">Sort page<select value={sort} onChange={e => setSort(e.target.value)} className="min-h-11 border border-[var(--rule)] px-3"><option value="deadline">Deadline</option><option value="title">Award title</option></select></label>
        </div>
        {loading ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading scholarships">{[0, 1, 2].map(i => <div key={i} className="h-64 border border-[var(--rule)] bg-[var(--paper-raised)] p-6 motion-safe:animate-pulse"><div className="h-5 w-1/2 bg-[var(--paper-deep)]" /><div className="mt-6 h-24 bg-[var(--paper-deep)]" /></div>)}</div>
          : error ? <div className="border border-dashed border-[var(--rule-strong)] p-8" role="alert"><h2 className="!text-2xl">We couldn’t load scholarships.</h2><p className="mt-3 !text-sm text-[var(--ink-soft)]">{error}</p><button onClick={load} className="mt-4 min-h-11 border border-[var(--rule-strong)] px-5 text-sm">Retry connection</button></div>
            : sorted.length === 0 ? <div className="border border-dashed border-[var(--rule-strong)] p-10 text-center"><h2 className="!text-2xl">No scholarships match your search.</h2><p className="mt-3 !text-sm text-[var(--ink-soft)]">Try a broader subject, region, or degree level.</p><button onClick={reset} className="mt-4 min-h-11 text-sm underline">Clear all filters</button></div>
              : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{sorted.map(s => <article key={s.id} className="flex min-w-0 flex-col border border-[var(--rule)] bg-[var(--paper-raised)] p-6">
                <div className="flex items-center justify-between gap-3"><span className="text-xs text-[var(--ink-soft)]">{s.level ?? "Scholarship"}</span><button onClick={() => toggle("SCHOLARSHIP", s.id)} aria-label={`${isSaved("SCHOLARSHIP", s.id) ? "Unsave" : "Save"} ${s.title}`} aria-pressed={isSaved("SCHOLARSHIP", s.id)} className="flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--rule)] focus-visible:ring-2"><Bookmark className={`h-4 w-4 shrink-0 ${isSaved("SCHOLARSHIP", s.id) ? "fill-current" : ""}`} aria-hidden="true" /></button></div>
                <h2 className="mt-4 !text-2xl !leading-tight"><a href={`#/scholarships/${s.id}`} className="focus-visible:ring-2">{s.title}</a></h2><div className="mt-3 text-sm text-[var(--ink-soft)]">{s.funder ?? "Funder not specified"}{s.region ? ` · ${s.region}` : ""}</div>
                <div className="serif mt-5 text-3xl">{s.amount != null && s.currency ? fmtMoney(s.amount, s.currency) : "See funding details"}</div>
                <p className="my-4 line-clamp-3 !text-sm text-[var(--ink-soft)]">{s.eligibility ?? s.description ?? "Review the scholarship’s full eligibility and application requirements."}</p>
                <div className="mt-auto border-t border-[var(--rule)] pt-4"><div className="text-xs text-[var(--ink-soft)]">{s.deadline ? `Application deadline · ${fmtDate(s.deadline)}` : "Deadline not provided"}</div><a href={`#/scholarships/${s.id}`} className="mt-3 flex min-h-11 items-center justify-between text-sm focus-visible:ring-2">Review eligibility & apply<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a></div>
              </article>)}</div>}
        {!loading && !error && pages > 1 && <nav aria-label="Scholarship pagination" className="mt-7 flex items-center justify-between"><button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="min-h-11 border border-[var(--rule)] px-4 text-sm disabled:cursor-not-allowed">Previous</button><span className="text-sm">Page {page + 1} of {pages}</span><button disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)} className="min-h-11 border border-[var(--rule)] px-4 text-sm disabled:cursor-not-allowed">Next</button></nav>}
        <aside className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-6">
          <div>
            <div className="mono text-[10px] text-[var(--gold)]">DISCLOSURE-DRIVEN RESEARCH FUNDING · LIVE</div>
            <h2 className="mt-2 !text-xl">Looking for research project funding or want to sponsor a lab?</h2>
            <p className="mt-2 max-w-[74ch] !text-sm text-[var(--ink-soft)]">
              Explore InsightNest&apos;s Disclosure-Driven Research Funding hub to compare transparency scores,
              itemized budgets, NDA technical dossiers, and milestone-backed pledges alongside degree scholarships.
            </p>
          </div>
          <a
            href="#/funding"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded bg-[var(--oxford)] px-5 text-sm font-semibold text-[var(--paper)] transition-opacity hover:opacity-90"
          >
            Explore Research Funding <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </aside>
      </section>
    </main>
  );
}

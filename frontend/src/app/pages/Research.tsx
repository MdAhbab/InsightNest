import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Filter, Microscope, Search, Users } from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { researchList, ResearchProjectDto } from "../api/endpoints";
import { InsightChart } from "../components/AcademicInsights";
import { useRouter } from "../router";
import { ResearchVisual } from "../components/ResearchVisual";

export default function Research() {
  const { query: routeQuery } = useRouter();
  const [query, setQuery] = useState(routeQuery.get("q") ?? "");
  const [search, setSearch] = useState(routeQuery.get("q") ?? "");
  const [field, setField] = useState(routeQuery.get("field") ?? "All domains");
  const [status, setStatus] = useState("OPEN");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<ResearchProjectDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await researchList({ page, size: 12, q: search, status: status || undefined, field: field !== "All domains" ? field : undefined });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setTotalPages(data.page.totalPages);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "We couldn’t reach the research catalogue.");
    } finally { setLoading(false); }
  }, [page, search, status, field]);
  useEffect(() => { load(); }, [load]);
  const domains = Array.from(new Set(items.map(r => r.field).filter((v): v is string => Boolean(v)))).sort();
  const visible = items.filter(r => field === "All domains" || r.field === field).sort((a, b) =>
    sort === "title" ? a.title.localeCompare(b.title) :
      sort === "deadline" ? (a.deadline ? new Date(a.deadline).getTime() : Infinity) - (b.deadline ? new Date(b.deadline).getTime() : Infinity) :
        new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  const investigators = Array.from(new Map(items.filter(r => r.createdBy).map(r => [r.createdBy!.id, r])).values()).slice(0, 3);
  const reset = () => { setQuery(""); setSearch(""); setField("All domains"); setStatus("OPEN"); setPage(0); };

  return (
    <main className="mx-auto max-w-[1440px] overflow-x-hidden px-5 pb-20 pt-32 sm:px-8 lg:px-12">
      <div className="flex items-center gap-2 text-xs tracking-widest text-[var(--ink-soft)]"><Microscope className="h-4 w-4 shrink-0" aria-hidden="true" /> RESEARCH & COLLABORATION</div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-[680px]"><h1 className="!text-[clamp(2.5rem,4.5vw,4rem)] !leading-[1.1]">Find the work.<br /><em>Meet your people.</em></h1><p className="mt-5 max-w-[60ch] !text-base text-[var(--ink-soft)]">Explore research projects, connect with academics, and put your interests to work. Meaningful research starts with the right collaboration.</p></div>
        <a href="#/research/matchmaker" className="inline-flex min-h-12 items-center gap-6 border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-5 text-sm focus-visible:ring-2">Find my research matches <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
      </div>
      <div className="mt-8 grid gap-px border border-[var(--rule)] bg-[var(--rule)] sm:grid-cols-3">
        {[
          { label: "Matching catalogue projects", value: total },
          { label: "Open projects on this page", value: items.filter(r => r.status === "OPEN").length },
          { label: "Research domains on this page", value: domains.length },
        ].map(s => <div key={s.label} className="flex items-center gap-4 bg-[var(--paper-raised)] p-5"><span className="serif text-3xl tabular-nums">{loading ? "…" : error ? "—" : s.value}</span><span className="text-sm text-[var(--ink-soft)]">{s.label}</span></div>)}
      </div>
      <div className="mt-9 grid items-start gap-7 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-5">
          <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5">
            <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-medium"><Filter className="h-4 w-4 shrink-0" aria-hidden="true" />Refine discovery</span><button onClick={reset} className="min-h-11 text-xs underline focus-visible:ring-2">Reset</button></div>
            <label className="mt-4 block text-sm" htmlFor="project-status">Availability</label>
            <select id="project-status" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }} className="mt-2 min-h-11 w-full border border-[var(--rule-strong)] px-3 text-sm"><option value="OPEN">Open for collaboration</option><option value="">All projects</option><option value="CLOSED">Closed projects</option><option value="ARCHIVED">Archived projects</option></select>
            <label className="mt-5 block text-sm" htmlFor="research-domain">Research domain</label>
            <select id="research-domain" value={field} onChange={e => { setField(e.target.value); setPage(0); }} className="mt-2 min-h-11 w-full border border-[var(--rule-strong)] px-3 text-sm"><option>All domains</option>{field !== "All domains" && !domains.includes(field) && <option>{field}</option>}{domains.map(d => <option key={d}>{d}</option>)}</select>
            <p className="mt-3 !text-xs text-[var(--ink-soft)]">Domain filters apply to the current page of results.</p>
          </div>
          <div className="border border-[var(--rule)] p-5"><BookOpen className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><h2 className="mt-4 !text-xl">Build your research foundation.</h2><p className="mt-3 !text-sm text-[var(--ink-soft)]">Explore literature and academic materials before reaching out.</p><a href="#/resources/librarian" className="mt-4 inline-flex min-h-11 items-center gap-3 text-sm underline underline-offset-4">Ask the Librarian <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a></div>
          <div className="border-t border-[var(--rule)] pt-5"><div className="text-xs tracking-widest text-[var(--ink-soft)]">ON THE HORIZON</div><h3 className="mt-3 !text-xl">Research Idea Assistant</h3><p className="mt-2 !text-sm text-[var(--ink-soft)]">Research questions, literature exploration, and methodology guidance. A future concept, not currently available.</p></div>
        </aside>
        <div className="min-w-0">
          <form onSubmit={e => { e.preventDefault(); setSearch(query.trim()); setPage(0); }} className="flex flex-wrap gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3 border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-4"><Search className="h-5 w-5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" /><input aria-label="Search research projects" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by topic, skill, or research interest" className="min-h-12 min-w-0 flex-1 text-sm outline-none" /></div>
            <button className="min-h-12 bg-[var(--ink)] px-5 text-sm text-[var(--paper)] focus-visible:ring-2">Search projects</button>
          </form>
          <div className="my-5 flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-[var(--ink-soft)]" aria-live="polite">{loading ? "Finding projects…" : error ? "Catalogue unavailable" : `${visible.length} projects on this page · ${total} total results`}</span><label className="flex items-center gap-2 text-sm">Sort page<select value={sort} onChange={e => setSort(e.target.value)} className="min-h-11 border border-[var(--rule)] px-2"><option value="recent">Recently added</option><option value="deadline">Deadline</option><option value="title">Project title</option></select></label></div>
          {loading ? <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="Loading research projects">{[0, 1, 2, 3].map(i => <div key={i} className="h-64 border border-[var(--rule)] bg-[var(--paper-raised)] p-5 motion-safe:animate-pulse"><div className="h-4 w-1/2 bg-[var(--paper-deep)]" /><div className="mt-6 h-20 bg-[var(--paper-deep)]" /></div>)}</div>
            : error ? <div className="border border-dashed border-[var(--rule-strong)] p-8" role="alert"><h2 className="!text-2xl">We couldn’t load research projects.</h2><p className="mt-3 !text-sm text-[var(--ink-soft)]">{error}</p><button onClick={load} className="mt-4 min-h-11 border border-[var(--rule-strong)] px-5 text-sm focus-visible:ring-2">Retry connection</button></div>
              : visible.length === 0 ? <div className="border border-dashed border-[var(--rule-strong)] p-10 text-center"><Microscope className="mx-auto h-8 w-8 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" /><h2 className="mt-4 !text-2xl">No projects match these filters.</h2><p className="mt-3 !text-sm text-[var(--ink-soft)]">Try another research interest or broaden your filters.</p><button onClick={reset} className="mt-4 min-h-11 text-sm underline focus-visible:ring-2">Clear search and filters</button></div>
                : <div className="grid gap-4 md:grid-cols-2">{visible.map(r => <ProjectCard key={r.id} project={r} />)}</div>}
          {!loading && !error && totalPages > 1 && <nav aria-label="Research pagination" className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--rule)] pt-4"><button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="min-h-11 border border-[var(--rule)] px-4 text-sm disabled:cursor-not-allowed disabled:text-[var(--ink-soft)]">Previous</button><span className="text-sm">Page {page + 1} of {totalPages}</span><button disabled={page + 1 >= totalPages} onClick={() => setPage(p => p + 1)} className="min-h-11 border border-[var(--rule)] px-4 text-sm disabled:cursor-not-allowed disabled:text-[var(--ink-soft)]">Next</button></nav>}
          <div className="mt-8 grid gap-5 xl:grid-cols-2">
            <InsightChart title="Domains in view" description="Project distribution on the current page." data={Array.from(new Set(items.map(r => r.field ?? "Other"))).slice(0, 6).map(label => ({ label, value: items.filter(r => (r.field ?? "Other") === label).length }))} loading={loading} error={error} onRetry={load} />
            <section className="border border-[var(--rule)] bg-[var(--paper-raised)] p-6"><div className="flex items-center gap-2"><Users className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><h2 className="!text-2xl">People behind the projects</h2></div><p className="mt-3 !text-sm text-[var(--ink-soft)]">Meet researchers from the current results.</p>{!loading && !error && investigators.map(r => <a key={r.createdBy!.id} href={`#/profile/${r.createdBy!.id}`} className="mt-4 flex min-h-16 items-center gap-3 border-t border-[var(--rule)] pt-4 focus-visible:ring-2"><div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[var(--rule-strong)] serif">{r.createdBy!.fullName.charAt(0)}</div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{r.createdBy!.fullName}</div><div className="text-xs text-[var(--ink-soft)]">{r.institution ?? "View academic profile"}</div></div><ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>)}{!loading && (error || investigators.length === 0) && <p className="mt-6 !text-sm text-[var(--ink-soft)]">{error ? "Researcher profiles will appear when the catalogue reconnects." : "No researcher profiles are attached to these results."}</p>}</section>
          </div>
        </div>
      </div>
    </main>
  );
}

function ProjectCard({ project: r }: { project: ResearchProjectDto }) {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded border border-[var(--rule)] bg-[var(--paper-raised)]">
      <a href={`#/research/${r.id}`} aria-label={`View ${r.title}`}><ResearchVisual variant={r.id - 1} /></a>
      <div className="flex flex-1 flex-col p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-[var(--ink-soft)]">{r.field ?? "Research project"}</span><span className="border border-[var(--rule-strong)] px-2 py-1 text-xs">{r.status === "OPEN" ? "Open to collaborate" : r.status ?? "View availability"}</span></div>
      <h2 className="mt-5 !text-2xl !leading-tight"><a href={`#/research/${r.id}`} className="focus-visible:ring-2">{r.title}</a></h2>
      <div className="mt-3 text-sm text-[var(--ink-soft)]">{r.institution ?? r.lab ?? "Institution not provided"}</div>
      <p className="mt-4 line-clamp-3 !text-sm text-[var(--ink-soft)]">{r.description ?? "View the project for research requirements and collaboration details."}</p>
      <div className="my-4 flex flex-wrap gap-2">{(r.tags ?? "").split(",").map(t => t.trim()).filter(Boolean).slice(0, 3).map(t => <span key={t} className="bg-[var(--paper-deep)] px-2 py-1 text-xs">{t}</span>)}</div>
      <div className="mt-auto border-t border-[var(--rule)] pt-4">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--ink-soft)]"><span>{r.pi ?? r.createdBy?.fullName ?? "Research team"}</span><span>{r.deadline ? `Apply by ${fmtDate(r.deadline)}` : "No deadline listed"}</span></div>
        <a href={`#/research/${r.id}`} className="mt-3 flex min-h-11 items-center justify-between text-sm focus-visible:ring-2">View project & collaboration details<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
      </div>
      </div>
    </article>
  );
}

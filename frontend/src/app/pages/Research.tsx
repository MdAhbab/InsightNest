import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Coins,
  FileText,
  Filter,
  GraduationCap,
  Search,
  Users,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { researchList, type ResearchProjectDto } from "../api/endpoints";
import { InsightChart } from "../components/AcademicInsights";
import { useRouter } from "../router";
import { ResearchVisual } from "../components/ResearchVisual";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Rolling";
}

export default function Research() {
  const { query: routeQuery } = useRouter();
  const [query, setQuery] = useState(routeQuery.get("q") ?? "");
  const [search, setSearch] = useState(routeQuery.get("q") ?? "");
  const [field, setField] = useState(routeQuery.get("field") ?? "All domains");
  const [status, setStatus] = useState("OPEN");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<ResearchProjectDto[]>([]);
  const [knownDomains, setKnownDomains] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const qParam = routeQuery.get("q");
    const fieldParam = routeQuery.get("field");
    if (qParam != null) {
      setQuery(qParam);
      setSearch(qParam);
    }
    if (fieldParam) {
      setField(fieldParam);
    }
  }, [routeQuery]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await researchList({
        page,
        size: 12,
        q: search,
        status: status || undefined,
        field: field !== "All domains" ? field : undefined,
      });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setTotalPages(data.page.totalPages);
      const observed = data.content.map((r) => r.field).filter((v): v is string => Boolean(v));
      if (observed.length > 0) {
        setKnownDomains((prev) => Array.from(new Set([...prev, ...observed])).sort());
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach the research catalogue.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status, field]);

  useEffect(() => {
    load();
  }, [load]);

  const domains = knownDomains;
  const visible = items
    .filter((r) => field === "All domains" || r.field === field)
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "deadline"
        ? (a.deadline ? new Date(a.deadline).getTime() : Infinity) -
          (b.deadline ? new Date(b.deadline).getTime() : Infinity)
        : new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
    );

  const investigators = Array.from(
    new Map(items.filter((r) => r.createdBy).map((r) => [r.createdBy!.id, r])).values()
  ).slice(0, 3);

  const reset = () => {
    setQuery("");
    setSearch("");
    setField("All domains");
    setStatus("OPEN");
    setPage(0);
  };

  const selectClass =
    "mt-2 min-h-11 w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm text-[var(--ink)] focus:border-[var(--oxford)] focus:outline-none";

  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-24 sm:px-8 md:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-[660px]">
          <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
            Research &amp; Collaboration
          </span>
          <h1 className="mt-4 !text-[clamp(2.2rem,4.2vw,3.5rem)] !font-bold !leading-[1.06] text-[var(--ink)]">
            Find active lab projects and meet your collaborators.
          </h1>
          <p className="mt-3 max-w-[56ch] !text-sm text-[var(--ink-soft)] sm:!text-base">
            Explore open research positions, read supervisor prerequisite works, rehearse interviews, and discover disclosed funding campaigns.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <PillLink href="#/funding" variant="ghost">
            Research Funding
          </PillLink>
          <PillLink href="#/research/matchmaker" variant="accent">
            Match my profile
          </PillLink>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Matching projects", value: total },
          { label: "Open on this page", value: items.filter((r) => r.status === "OPEN").length },
          { label: "Research domains", value: domains.length },
        ].map((s) => (
          <BezelCard key={s.label} innerClassName="flex items-center justify-between p-5">
            <span className="text-sm font-medium text-[var(--ink-soft)]">{s.label}</span>
            <span className="tabular text-3xl font-bold text-[var(--ink)]">
              {loading ? "..." : error ? "N/A" : s.value}
            </span>
          </BezelCard>
        ))}
      </div>

      <div className="mt-9 grid items-start gap-7 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Sidebar */}
        <aside className="sticky-rail min-w-0 space-y-5">
          <BezelCard innerClassName="p-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Filter className="h-4 w-4 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                Refine projects
              </span>
              <button
                type="button"
                onClick={reset}
                className="text-xs font-semibold text-[var(--oxford)] hover:underline"
              >
                Reset
              </button>
            </div>

            <label className="mt-4 block text-xs font-semibold text-[var(--ink-soft)]" htmlFor="project-status">
              Availability
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
              className={selectClass}
            >
              <option value="OPEN">Open for collaboration</option>
              <option value="">All projects</option>
              <option value="CLOSED">Closed projects</option>
              <option value="ARCHIVED">Archived projects</option>
            </select>

            <label className="mt-5 block text-xs font-semibold text-[var(--ink-soft)]" htmlFor="research-domain">
              Research domain
            </label>
            <select
              id="research-domain"
              value={field}
              onChange={(e) => {
                setField(e.target.value);
                setPage(0);
              }}
              className={selectClass}
            >
              <option>All domains</option>
              {field !== "All domains" && !domains.includes(field) && <option>{field}</option>}
              {domains.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </BezelCard>

          <BezelCard innerClassName="p-5">
            <BookOpen className="h-5 w-5 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="mt-3 !text-base !font-bold text-[var(--ink)]">Prepare before reaching out</h2>
            <p className="mt-1.5 !text-xs !leading-relaxed text-[var(--ink-soft)]">
              Read each supervisor&apos;s uploaded works to unlock direct messaging and practice with the Interview Simulator.
            </p>
            <a
              href="#/faculty"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
            >
              Open Faculty Directory <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          </BezelCard>

          <BezelCard innerClassName="p-5 space-y-3">
            <h3 className="!text-base !font-bold text-[var(--ink)]">Funding &amp; Publishing</h3>
            <p className="!text-xs !leading-relaxed text-[var(--ink-soft)]">
              Match your manuscript to Q1/A* journals and conferences, or explore disclosure-scored funding campaigns.
            </p>
            <div className="divide-y divide-[var(--rule)] pt-1 text-xs font-semibold">
              <a
                href="#/publishing"
                className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                  Publishing Studio
                </span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
              <a
                href="#/funding"
                className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Coins className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                  Research Funding
                </span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </BezelCard>
        </aside>

        {/* Main listing */}
        <div className="min-w-0">
          <BezelCard innerClassName="p-3 sm:p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(query.trim());
                setPage(0);
              }}
              className="flex flex-wrap items-center gap-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-2.5">
                <Search className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} />
                <input
                  aria-label="Search research projects"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by topic, skill, or research interest..."
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
                />
              </div>
              <PillButton type="submit" variant="primary" withIcon={false}>
                Search
              </PillButton>
            </form>
          </BezelCard>

          <div className="my-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--ink-soft)]" aria-live="polite">
              {loading
                ? "Finding projects..."
                : error
                ? "Catalogue unavailable"
                : `${visible.length} shown · ${total} total results`}
            </span>
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-soft)]">
              <span>Sort by</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] focus:border-[var(--oxford)] focus:outline-none"
              >
                <option value="recent">Recently added</option>
                <option value="deadline">Deadline</option>
                <option value="title">Project title</option>
              </select>
            </label>
          </div>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2" role="status" aria-label="Loading research projects">
              {[0, 1, 2, 3].map((i) => (
                <BezelCard key={i} innerClassName="h-64 p-5 motion-safe:animate-pulse">
                  <div className="h-4 w-1/2 rounded-full bg-[var(--paper-deep)]" />
                  <div className="mt-6 h-24 rounded-xl bg-[var(--paper-deep)]" />
                </BezelCard>
              ))}
            </div>
          ) : error ? (
            <CleanEmptyState
              title="Could not load research projects"
              description={error}
              action={
                <PillButton variant="ghost" onClick={load}>
                  Retry
                </PillButton>
              }
            />
          ) : visible.length === 0 ? (
            <CleanEmptyState
              title="No projects match these filters"
              description="Try another research interest or broaden your availability and domain filters."
              action={
                <PillButton variant="ghost" withIcon={false} onClick={reset}>
                  Clear search and filters
                </PillButton>
              }
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {visible.map((r) => (
                <ProjectCard key={r.id} project={r} />
              ))}
            </div>
          )}

          {!loading && !error && totalPages > 1 && (
            <nav
              aria-label="Research pagination"
              className="mt-8 flex items-center justify-between gap-3 border-t border-[var(--rule)] pt-5 text-xs font-semibold"
            >
              <PillButton
                variant="ghost"
                withIcon={false}
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </PillButton>
              <span className="text-[var(--ink-soft)]">
                Page {page + 1} of {totalPages}
              </span>
              <PillButton
                variant="ghost"
                withIcon={false}
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </PillButton>
            </nav>
          )}

          <div className="mt-8 grid gap-5 xl:grid-cols-2">
            <InsightChart
              title="Domains in view"
              description="Project distribution on the current page."
              data={Array.from(new Set(items.map((r) => r.field ?? "Other")))
                .slice(0, 6)
                .map((label) => ({
                  label,
                  value: items.filter((r) => (r.field ?? "Other") === label).length,
                }))}
              loading={loading}
              error={error}
              onRetry={load}
            />

            <BezelCard innerClassName="p-6">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="!text-lg !font-bold text-[var(--ink)]">Supervisors on this page</h2>
              </div>
              <p className="mt-1.5 !text-xs text-[var(--ink-soft)]">
                Open a supervisor&apos;s Faculty Hub to inspect prerequisite readings and practice interviews.
              </p>

              {!loading && !error && investigators.length > 0 ? (
                <div className="mt-4 divide-y divide-[var(--rule)]">
                  {investigators.map((r) => (
                    <a
                      key={r.createdBy!.id}
                      href={`#/faculty/${r.createdBy!.id}`}
                      className="flex items-center gap-3 py-3.5 transition-colors hover:text-[var(--oxford)]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-deep)] text-sm font-bold text-[var(--oxford)]">
                        {r.createdBy!.fullName.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[var(--ink)]">
                          {r.createdBy!.fullName}
                        </div>
                        <div className="truncate text-xs text-[var(--ink-soft)]">
                          {r.institution ?? "Faculty Hub"} · Readings &amp; Interview
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} />
                    </a>
                  ))}
                </div>
              ) : (
                !loading && (
                  <p className="mt-5 !text-sm text-[var(--ink-soft)]">
                    {error
                      ? "Researcher profiles will appear when the catalogue reconnects."
                      : "No supervisor profiles are attached to these results."}
                  </p>
                )
              )}
            </BezelCard>
          </div>
        </div>
      </div>
    </main>
  );
}

function ProjectCard({ project: r }: { project: ResearchProjectDto }) {
  return (
    <BezelCard interactive innerClassName="flex h-full flex-col overflow-hidden p-0">
      <a href={`#/research/${r.id}`} aria-label={`View ${r.title}`}>
        <ResearchVisual variant={r.id - 1} />
      </a>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
            {r.field ?? "Research project"}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              color: r.status === "OPEN" ? "var(--moss)" : "var(--ink-soft)",
              background:
                r.status === "OPEN"
                  ? "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))"
                  : "var(--paper-deep)",
            }}
          >
            {r.status === "OPEN" ? "Open" : r.status ?? "Active"}
          </span>
        </div>

        <h2 className="mt-3.5 !text-lg !font-bold !leading-snug text-[var(--ink)]">
          <a
            href={`#/research/${r.id}`}
            className="transition-colors hover:text-[var(--oxford)]"
          >
            {r.title}
          </a>
        </h2>

        <div className="mt-1.5 text-xs font-medium text-[var(--ink-soft)]">
          {r.institution ?? r.lab ?? "Research Laboratory"}
        </div>

        <p className="mt-2.5 line-clamp-3 !text-sm text-[var(--ink-soft)]">
          {r.description ?? "Open the project to inspect requirements, deliverables, and collaboration steps."}
        </p>

        <div className="my-4 flex flex-wrap gap-1.5">
          {(r.tags ?? "")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 3)
            .map((t) => (
              <span
                key={t}
                className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]"
              >
                {t}
              </span>
            ))}
        </div>

        <div className="mt-auto space-y-3 border-t border-[var(--rule)] pt-4">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--ink-soft)]">
            <span>{r.pi ?? r.createdBy?.fullName ?? "Research team"}</span>
            <span>{r.deadline ? `Deadline ${safeDate(r.deadline)}` : "Rolling intake"}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {r.createdBy?.id && (
              <a
                href={`#/faculty/${r.createdBy.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-1 text-[var(--oxford)] hover:border-[var(--oxford)]"
              >
                <GraduationCap className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Faculty Hub
              </a>
            )}
            <a
              href="#/funding"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-1 text-[var(--ink-soft)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
            >
              <Coins className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Funding
            </a>
          </div>

          <a
            href={`#/research/${r.id}`}
            className="flex items-center justify-between border-t border-[var(--rule)] pt-3 text-xs font-semibold text-[var(--oxford)] hover:underline"
          >
            <span>View project details</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </a>
        </div>
      </div>
    </BezelCard>
  );
}

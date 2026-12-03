import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  Coins,
  Compass,
  FileText,
  GraduationCap,
  Microscope,
  Newspaper,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { roleHome, useSession } from "../providers/SessionProvider";
import { AcademicTools, InsightChart } from "../components/AcademicInsights";
import { ResearchAvatar, ResearchVisual } from "../components/ResearchVisual";
import { fmtDate } from "../api/format";
import { PROTOTYPE_MODE } from "../api/prototype";
import PrototypeLanding from "./PrototypeLanding";
import {
  universitiesList,
  programsList,
  scholarshipsList,
  researchList,
  webinarsList,
  UniversityDto,
  ScholarshipDto,
  ResearchProjectDto,
  WebinarDto,
} from "../api/endpoints";

const SEARCH_SCOPES = [
  { key: "ALL", label: "All entities" },
  { key: "UNIVERSITY", label: "Universities" },
  { key: "LAB", label: "Labs" },
  { key: "PERSON", label: "Professors" },
  { key: "RESEARCH", label: "Research" },
] as const;

const EXAMPLE_QUERIES = [
  "machine learning climate oxford",
  "University of Cambridge",
  "public health digital equity",
  "remote sensing water sensors",
];

const PLATFORM_SHOWCASE = [
  {
    eyebrow: "CLASSICAL ML · LOCAL IR",
    title: "Unified ML Discovery",
    copy: "Search universities, labs, professors, and open projects with local TF-IDF + BM25 + keyword-priority ranking and personalized university picks.",
    href: "#/explore",
    cta: "Open Explorer",
    Icon: Compass,
  },
  {
    eyebrow: "READING GATE + GEMINI AI",
    title: "Faculty Hub & Interview Prep",
    copy: "Read a professor's uploaded papers to unlock direct messaging, then practice multi-turn interviews grounded in their real work.",
    href: "#/faculty",
    cta: "Browse Faculty",
    Icon: GraduationCap,
  },
  {
    eyebrow: "4-LEVEL TRANSPARENCY",
    title: "Disclosure-Driven Funding",
    copy: "Evaluate research campaigns by disclosure score, inspect itemized budgets, unlock NDA technical dossiers, and back milestones directly.",
    href: "#/funding",
    cta: "Explore Funding",
    Icon: Coins,
  },
  {
    eyebrow: "COMMUNITY & LAB NOTES",
    title: "Academic Blogs & Network",
    copy: "Read methodology notes and lab stories, follow active investigators, join topic circles, and debate questions across the community.",
    href: "#/blogs",
    cta: "Read Blogs",
    Icon: Newspaper,
  },
  {
    eyebrow: "32 Q1 / A* VENUES",
    title: "Publishing & Venue Studio",
    copy: "Match your manuscript abstract to journals and conferences, generate 7-step submission plans, and run cover-letter or reviewer audits.",
    href: "#/publishing",
    cta: "Open Studio",
    Icon: FileText,
  },
] as const;

const ROLE_CARDS = [
  {
    title: "Learner & Applicant",
    label: "DISCOVER & PREPARE",
    copy: "Search universities with ML picks, complete faculty readings, rehearse interviews with Gemini, and track applications.",
    href: "#/register",
    cta: "Start as Learner",
    Icon: GraduationCap,
  },
  {
    title: "Faculty & Principal Investigator",
    label: "LEAD & PUBLISH",
    copy: "Publish open projects, gate DMs behind prerequisite papers, match target journals, and pitch funded labs.",
    href: "#/faculty",
    cta: "Explore Faculty Hub",
    Icon: Microscope,
  },
  {
    title: "Research Funder & Sponsor",
    label: "BACK DISCLOSED SCIENCE",
    copy: "Filter campaigns by disclosure transparency, unlock confidential technical dossiers, and fund milestones transparently.",
    href: "#/funding",
    cta: "Browse Disclosed Funding",
    Icon: Coins,
  },
  {
    title: "University Representative",
    label: "REPRESENT & ADMIT",
    copy: "Maintain institutional programmes, scholarships, open-office webinars, and direct applicant correspondence.",
    href: "#/universities",
    cta: "View Institutions",
    Icon: Building2,
  },
] as const;

const DISCOVERY_TABS = ["Research", "Universities", "Scholarships"] as const;

export default function Home() {
  return PROTOTYPE_MODE ? <PrototypeLanding /> : <LiveHome />;
}

function LiveHome() {
  const { session } = useSession();
  const reduceMotion = useReducedMotion();

  const [tab, setTab] = useState<(typeof DISCOVERY_TABS)[number]>("Research");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<(typeof SEARCH_SCOPES)[number]["key"]>("ALL");

  const [universities, setUniversities] = useState<UniversityDto[]>([]);
  const [scholarships, setScholarships] = useState<ScholarshipDto[]>([]);
  const [research, setResearch] = useState<ResearchProjectDto[]>([]);
  const [webinars, setWebinars] = useState<WebinarDto[]>([]);
  const [counts, setCounts] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string[]>([]);
  const [updated, setUpdated] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      universitiesList({ size: 3 }),
      scholarshipsList({ size: 3 }),
      researchList({ size: 3, status: "OPEN" }),
      programsList({ size: 1 }),
      webinarsList({ size: 20 }),
    ]);
    const errors: string[] = [];
    const names = ["Universities", "Scholarships", "Research", "Programs", "Webinars"];
    results.forEach((result, i) => {
      if (result.status === "rejected") errors.push(names[i]);
    });
    if (results[0].status === "fulfilled") setUniversities(results[0].value.content);
    if (results[1].status === "fulfilled") setScholarships(results[1].value.content);
    if (results[2].status === "fulfilled") setResearch(results[2].value.content);
    if (results[4].status === "fulfilled") {
      setWebinars(
        results[4].value.content
          .filter(
            (w) =>
              w.scheduledAt &&
              new Date(w.scheduledAt).getTime() > Date.now() &&
              !["CANCELED", "COMPLETED", "PAST"].includes(w.status ?? "")
          )
          .slice(0, 3)
      );
    }
    setCounts(results.slice(0, 4).map((r) => (r.status === "fulfilled" ? r.value.page.totalElements : -1)));
    setFailed(errors);
    setLoading(false);
    setUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (scope !== "ALL") params.set("type", scope);
    window.location.hash = `#/explore${params.size ? `?${params}` : ""}`;
  };

  const statItems = [
    { label: "Universities", count: counts[0], note: "With personalized ML picks", href: "#/universities" },
    { label: "Scholarships", count: counts[1], note: "Fellowships & degree awards", href: "#/scholarships" },
    { label: "Open research", count: counts[2], note: "Active labs & supervisors", href: "#/research" },
    { label: "Academic programs", count: counts[3], note: "Postgraduate & honours", href: "#/programs" },
  ];

  const destination = tab === "Universities" ? "universities" : tab === "Scholarships" ? "scholarships" : "research";

  return (
    <main className="overflow-x-hidden bg-[var(--paper)] text-[var(--ink)]">
      {/* ── HERO: Research Network Aesthetic + Unified Natural-Language ML Search ── */}
      <section className="relative isolate overflow-hidden border-b border-[var(--rule)] pb-14 pt-24 lg:pb-16 lg:pt-28">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 mx-auto grid max-w-[1440px] items-center gap-8 px-5 sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10 lg:px-12"
        >
          <motion.div
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
            }}
            className="flex min-w-0 flex-col justify-center py-6 lg:py-10"
          >
            <motion.div
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 py-1.5 text-[11px] font-bold tracking-[.12em] text-[var(--oxford)]"
            >
              <motion.span
                animate={reduceMotion ? undefined : { scale: [1, 1.4, 1] }}
                transition={{ duration: 2.2, repeat: Infinity }}
                className="h-2 w-2 rounded-full bg-[var(--moss)]"
              />
              RESEARCH NETWORK · LIVE PLATFORM v2
            </motion.div>

            <motion.h1
              variants={{ hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }}
              className="mt-6 max-w-[15ch] !text-[clamp(2.5rem,4.9vw,4.6rem)] !leading-[1.03] !tracking-[-.04em]"
            >
              Build better research, <em className="text-[var(--oxford)]">together.</em>
            </motion.h1>

            <motion.p
              variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
              className="mt-5 max-w-[54ch] !text-base text-[var(--ink-soft)]"
            >
              Search universities, labs, professors, and open projects with local classical ML.
              Prepare for faculty outreach through required readings and Gemini interviews, back
              disclosed research, and match your manuscript to top journals.
            </motion.p>

            {/* Prominent Unified Natural-Language Search Bar in Hero */}
            <motion.div
              variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
              className="mt-7"
            >
              <div className="mb-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Search entity scope">
                {SEARCH_SCOPES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setScope(s.key)}
                    aria-pressed={scope === s.key}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      scope === s.key
                        ? "border-[var(--oxford)] bg-[var(--oxford)] text-[var(--paper)]"
                        : "border-[var(--rule-strong)] bg-[var(--paper-raised)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={submitSearch}
                className="grid overflow-hidden rounded-lg border-2 border-[var(--oxford)] bg-[var(--paper-raised)] shadow-sm outline outline-4 outline-[color-mix(in_srgb,var(--oxford)_10%,transparent)] transition-[outline-color] focus-within:outline-[color-mix(in_srgb,var(--oxford)_22%,transparent)] sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <label className="flex min-w-0 items-center gap-3 px-4 py-1">
                  <Search className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" />
                  <span className="sr-only">Search universities, labs, professors, and research</span>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Try “machine learning climate oxford”, “Cambridge”, or a lab topic…"
                    className="min-h-13 min-w-0 flex-1 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none"
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex min-h-13 items-center justify-center gap-2 bg-[var(--oxford)] px-6 text-sm font-bold text-[var(--paper)] transition-opacity hover:opacity-90"
                >
                  Search all
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </form>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="mono text-[10px] text-[var(--ink-faint)]">TRY:</span>
                {EXAMPLE_QUERIES.map((sample) => (
                  <a
                    key={sample}
                    href={`#/explore?q=${encodeURIComponent(sample)}`}
                    className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] px-2.5 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:border-[var(--gold)] hover:text-[var(--ink)]"
                  >
                    {sample}
                  </a>
                ))}
              </div>
            </motion.div>

            <motion.div
              variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
              className="mt-7 flex flex-wrap gap-3"
            >
              <a
                href={session.signedIn ? roleHome(session.role) : "#/register"}
                className="inline-flex min-h-11 items-center gap-3 rounded-md bg-[var(--ink)] px-5 text-sm font-bold text-[var(--paper)] transition-opacity hover:opacity-90"
              >
                {session.signedIn ? "Open my workspace" : "Create free account"}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
              <a
                href="#/faculty"
                className="inline-flex min-h-11 items-center gap-2.5 rounded-md border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-5 text-sm font-bold text-[var(--ink)] hover:border-[var(--gold)]"
              >
                <GraduationCap className="h-4 w-4 text-[var(--oxford)]" aria-hidden="true" />
                Faculty &amp; Interviews
              </a>
              <a
                href="#/funding"
                className="inline-flex min-h-11 items-center gap-2.5 rounded-md border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-5 text-sm font-bold text-[var(--ink)] hover:border-[var(--gold)]"
              >
                <Coins className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                Disclosed Funding
              </a>
            </motion.div>

            <motion.div
              variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }}
              className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--ink-soft)]"
            >
              {["Local ML discovery", "Faculty reading gates", "Disclosure-scored funding", "Venue publishing studio"].map(
                (item) => (
                  <span key={item} className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--moss)]" aria-hidden="true" />
                    {item}
                  </span>
                )
              )}
            </motion.div>
          </motion.div>

          {/* Right column: Hamim's 3D rotating research network canvas wired with live status */}
          <ResearchNetworkVisual
            reduceMotion={Boolean(reduceMotion)}
            universitiesCount={counts[0]}
            openResearchCount={counts[2]}
            loading={loading}
          />
        </motion.div>
      </section>

      {/* ── LIVE CATALOGUE SNAPSHOT STRIP ── */}
      <section className="mx-auto max-w-[1440px] px-5 pt-10 pb-6 sm:px-8 lg:px-12">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          <span className="mono tracking-widest">LIVE ACADEMIC CATALOGUE</span>
          <span>
            {loading
              ? "Connecting to Spring Boot API…"
              : failed.length
                ? "Some catalogue endpoints are temporarily unavailable"
                : `Live API snapshot · ${updated}`}
          </span>
        </div>
        <div className="github-glow grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--rule)] bg-[var(--rule)] lg:grid-cols-4">
          {statItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="group min-w-0 bg-[var(--paper-raised)] p-5 transition-colors hover:bg-[var(--paper-deep)] sm:p-6 focus-visible:ring-2"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="serif text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                  {loading ? "…" : item.count === -1 || item.count === undefined ? "—" : item.count.toLocaleString()}
                </span>
                <ArrowUpRight
                  className="h-4 w-4 shrink-0 text-[var(--ink-soft)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 text-sm font-semibold text-[var(--ink)]">{item.label}</div>
              <div className="mt-1 text-xs text-[var(--ink-soft)]">{item.note}</div>
            </a>
          ))}
        </div>
      </section>

      {/* ── PLATFORM v2 LIVE SHOWCASE: 5 NEW CAPABILITIES ── */}
      <section className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-12">
        <SectionHeading
          eyebrow="01 / INSIGHTNEST PLATFORM v2"
          title="Five live research hubs, built for real academic workflows."
          copy="Every module runs against live platform data — from classical TF-IDF + BM25 search and faculty reading gates to disclosure-scored funding and venue matching."
          action={{ label: "Open Unified Explorer", href: "#/explore" }}
        />

        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_SHOWCASE.map(({ eyebrow, title, copy, href, cta, Icon }, index) => (
            <motion.a
              key={title}
              href={href}
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, delay: reduceMotion ? 0 : index * 0.06 }}
              className={`group flex min-w-0 flex-col rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6 transition-colors hover:border-[var(--gold)] focus-visible:ring-2 ${
                index === 0 ? "md:col-span-2 lg:col-span-2" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-md border border-[var(--rule-strong)] bg-[var(--paper)]">
                  <Icon className="h-5 w-5 text-[var(--oxford)]" aria-hidden="true" />
                </span>
                <span className="mono rounded border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 text-[10px] text-[var(--gold)]">
                  {eyebrow}
                </span>
              </div>
              <h3 className="mt-5 !text-2xl">{title}</h3>
              <p className="mt-2.5 flex-1 !text-sm text-[var(--ink-soft)]">{copy}</p>
              <div className="mt-6 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-sm font-semibold text-[var(--ink)]">
                <span>{cta}</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[var(--oxford)] transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </motion.a>
          ))}
        </div>
      </section>

      {/* ── LIVE OPPORTUNITY DESK (WIRED TO REAL API) ── */}
      <section className="border-y border-[var(--rule)] bg-[var(--paper-deep)]">
        <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
          <SectionHeading
            eyebrow="02 / LIVE OPPORTUNITY DESK"
            title="Active research, institutions, and scholarships."
            copy="Directly streamed from the live InsightNest catalogue. Open any entry for personalized recommendations, faculty readings, or application workflows."
          />

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)]">
            <div className="flex gap-5" role="tablist" aria-label="Featured live category">
              {DISCOVERY_TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  aria-controls="opportunity-panel"
                  id={`tab-${t}`}
                  onClick={() => setTab(t)}
                  className={`min-h-12 border-b-2 text-sm transition-colors focus-visible:ring-2 ${
                    tab === t
                      ? "border-[var(--gold)] font-bold text-[var(--ink)]"
                      : "border-transparent font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <a href={`#/${destination}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--oxford)]">
              View all {tab.toLowerCase()}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <div id="opportunity-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6 grid gap-4 lg:grid-cols-3">
            {loading ? (
              [0, 1, 2].map((i) => (
                <div
                  key={i}
                  aria-label="Loading live listing"
                  className="h-64 rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6 motion-safe:animate-pulse"
                >
                  <div className="h-4 w-2/3 rounded bg-[var(--paper-deep)]" />
                  <div className="mt-6 h-20 rounded bg-[var(--paper-deep)]" />
                  <div className="mt-6 h-4 w-1/2 rounded bg-[var(--paper-deep)]" />
                </div>
              ))
            ) : failed.includes(tab) ? (
              <div className="col-span-full rounded-lg border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-8">
                <h3 className="!text-xl">The live catalogue is temporarily unavailable.</h3>
                <p className="mt-2 !text-sm text-[var(--ink-soft)]">
                  We could not reach the Spring Boot API for {tab.toLowerCase()}. No fake entries are being substituted.
                </p>
                <button type="button" onClick={load} className="mt-4 min-h-11 rounded border border-[var(--rule-strong)] px-4 text-sm font-semibold">
                  Retry live connection
                </button>
              </div>
            ) : tab === "Research" ? (
              research.length === 0 ? (
                <p className="col-span-full py-8 !text-sm text-[var(--ink-soft)]">No open research projects found in the catalogue yet.</p>
              ) : (
                research.map((project, idx) => (
                  <article
                    key={project.id}
                    className="github-glow flex min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)]"
                  >
                    <a href={`#/research/${project.id}`} aria-label={`Inspect ${project.title}`}>
                      <ResearchVisual variant={idx} />
                    </a>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--oxford)]">{project.field ?? "Open research"}</span>
                        <span className="inline-flex items-center gap-1.5 text-[var(--ink-soft)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--moss)]" />
                          {project.status ?? "OPEN"}
                        </span>
                      </div>
                      <h3 className="mt-3 !text-xl !leading-snug">
                        <a href={`#/research/${project.id}`} className="hover:text-[var(--oxford)]">
                          {project.title}
                        </a>
                      </h3>
                      <p className="mt-2.5 line-clamp-2 !text-sm text-[var(--ink-soft)]">
                        {project.description ?? "Explore collaboration requirements, required readings, and lab details."}
                      </p>
                      <div className="mt-4 flex items-center gap-2.5">
                        <ResearchAvatar name={project.pi ?? project.createdBy?.fullName ?? "PI"} small />
                        <div className="min-w-0 flex-1">
                          {project.createdBy?.id ? (
                            <a
                              href={`#/faculty/${project.createdBy.id}`}
                              className="block truncate text-sm font-semibold text-[var(--ink)] hover:text-[var(--gold)]"
                            >
                              {project.pi ?? project.createdBy.fullName}
                            </a>
                          ) : (
                            <div className="truncate text-sm font-semibold text-[var(--ink)]">
                              {project.pi ?? "Research team"}
                            </div>
                          )}
                          <div className="truncate text-xs text-[var(--ink-soft)]">
                            {project.institution ?? project.lab ?? "Partner lab"}
                          </div>
                        </div>
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--rule)] pt-3.5 text-xs font-semibold">
                        <a href={`#/research/${project.id}`} className="inline-flex items-center gap-1.5 text-[var(--ink)] hover:text-[var(--oxford)]">
                          View project <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        {project.createdBy?.id && (
                          <a href={`#/faculty/${project.createdBy.id}`} className="text-[var(--gold)] hover:underline">
                            PI Readings &amp; Interview →
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                ))
              )
            ) : tab === "Universities" ? (
              universities.length === 0 ? (
                <p className="col-span-full py-8 !text-sm text-[var(--ink-soft)]">No universities listed yet.</p>
              ) : (
                universities.map((u) => (
                  <a
                    key={u.id}
                    href={`#/universities/${u.id}`}
                    className="flex min-w-0 flex-col rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6 transition-colors hover:border-[var(--gold)] focus-visible:ring-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
                      <span className="mono text-[10px] text-[var(--oxford)]">
                        {u.ranking != null ? `RANK #${u.ranking}` : "INSTITUTION"}
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 !text-2xl">{u.name}</h3>
                    <div className="mt-1.5 text-sm text-[var(--ink-soft)]">
                      {[u.city, u.country].filter(Boolean).join(", ")}
                    </div>
                    <p className="my-4 line-clamp-2 !text-sm text-[var(--ink-soft)]">
                      {u.description ?? "Explore programmes, active labs, and personalized ML recommendations."}
                    </p>
                    <div className="mt-auto border-t border-[var(--rule)] pt-4 text-xs font-semibold text-[var(--gold)]">
                      Open personalized ML recommendations →
                    </div>
                  </a>
                ))
              )
            ) : scholarships.length === 0 ? (
              <p className="col-span-full py-8 !text-sm text-[var(--ink-soft)]">No scholarships listed yet.</p>
            ) : (
              scholarships.map((s) => (
                <a
                  key={s.id}
                  href={`#/scholarships/${s.id}`}
                  className="flex min-w-0 flex-col rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6 transition-colors hover:border-[var(--gold)] focus-visible:ring-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
                    <span className="mono text-[10px] text-[var(--oxford)]">{s.level ?? "SCHOLARSHIP"}</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 !text-2xl">{s.title}</h3>
                  <div className="mt-1.5 text-sm text-[var(--ink-soft)]">
                    {s.funder ?? s.region ?? "Scholarship opportunity"}
                  </div>
                  <p className="my-4 line-clamp-2 !text-sm text-[var(--ink-soft)]">
                    {s.eligibility ?? s.description ?? "Review eligibility, grant value, and application steps."}
                  </p>
                  <div className="mt-auto border-t border-[var(--rule)] pt-4 text-xs text-[var(--ink-soft)]">
                    {s.deadline ? `Deadline · ${fmtDate(s.deadline)}` : "Review eligibility & funding details"}
                  </div>
                </a>
              ))
            )}
          </div>
        </div>
      </section>

      {/* ── BUILT FOR EVERY ROLE + LIVE LANDSCAPE CHART ── */}
      <section className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
        <SectionHeading
          eyebrow="03 / BUILT FOR EVERY ROLE"
          title="One connected network, tailored workspaces."
          copy="Whether you are applying to postgraduate labs, recruiting students, funding disclosed science, or representing a university, every role gets purpose-built tools."
        />

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLE_CARDS.map(({ title, label, copy, href, cta, Icon }, idx) => (
            <motion.article
              key={title}
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, delay: reduceMotion ? 0 : idx * 0.07 }}
              className="group flex flex-col rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-5"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--rule-strong)] bg-[var(--paper)]">
                  <Icon className="h-5 w-5 text-[var(--oxford)]" aria-hidden="true" />
                </span>
                <span className="mono text-xs text-[var(--ink-faint)]">0{idx + 1}</span>
              </div>
              <div className="mt-5 mono text-[10px] text-[var(--oxford)]">{label}</div>
              <h3 className="mt-2 !text-xl">{title}</h3>
              <p className="mt-2 flex-1 !text-sm text-[var(--ink-soft)]">{copy}</p>
              <a
                href={href}
                className="mt-5 flex min-h-10 items-center justify-between border-t border-[var(--rule)] pt-3 text-xs font-bold text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                {cta}
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
              </a>
            </motion.article>
          ))}
        </div>

        <div className="mt-10 grid items-center gap-8 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <div className="mono text-[11px] text-[var(--gold)]">LIVE CATALOGUE METRICS</div>
            <h3 className="mt-3 !text-3xl !leading-tight">Transparent academic data, updated in real time.</h3>
            <p className="mt-3 !text-sm text-[var(--ink-soft)]">
              Every count reflects live records stored in the platform database — ready for local
              ML search, faculty matching, and application tracking.
            </p>
            <div className="mt-5 space-y-2.5 text-sm">
              {[
                "Classical TF-IDF + BM25 search with exact keyword priority",
                "Prerequisite reading gate before student-to-faculty DMs",
                "Verified disclosure scores & NDA dossiers on research funding",
              ].map((line) => (
                <div key={line} className="flex items-start gap-2.5">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--moss)]" aria-hidden="true" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </div>
          <InsightChart
            title="The opportunity landscape"
            description="Current live catalogue totals across institutions, scholarships, open projects, and academic programs."
            data={statItems.map((s) => ({ label: s.label, value: Math.max(0, s.count ?? 0) }))}
            loading={loading}
            error={failed.length ? "Unavailable" : ""}
            onRetry={load}
          />
        </div>
      </section>

      {/* ── AI ADVISORY & STUDIO TOOLS ── */}
      <section className="border-y border-[var(--rule)] bg-[var(--paper-deep)]">
        <div className="mx-auto grid max-w-[1440px] gap-9 px-5 py-14 sm:px-8 lg:grid-cols-[0.82fr_1.18fr] lg:items-center lg:px-12">
          <div>
            <SectionHeading
              eyebrow="04 / AI & RESEARCH STUDIO"
              title="Practical intelligence for every stage of research."
              copy="Pair cited academic advisory tools with live Gemini interview prep, journal venue matching, and backward-scheduled manuscript submission plans."
            />
            <div className="mt-6 flex flex-wrap gap-2.5">
              <a
                href="#/publishing"
                className="inline-flex min-h-10 items-center gap-2 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--gold)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" aria-hidden="true" />
                Journal &amp; Conference Matcher
              </a>
              <a
                href="#/faculty"
                className="inline-flex min-h-10 items-center gap-2 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--gold)]"
              >
                <Users className="h-3.5 w-3.5 text-[var(--oxford)]" aria-hidden="true" />
                Gemini Interview Simulator
              </a>
              <a
                href="#/ai"
                className="inline-flex min-h-10 items-center gap-2 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--gold)]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--moss)]" aria-hidden="true" />
                All AI Tools →
              </a>
            </div>
          </div>
          <AcademicTools />
        </div>
      </section>

      {/* ── UPCOMING WEBINARS & COMMUNITY ── */}
      <section className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow="05 / ACADEMIC COMMUNITY"
            title="Ideas move faster in conversation."
            copy="Join live office hours, read academic lab notes, and exchange methods across peer-reviewed forum discussions."
          />
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            <a href="#/blogs" className="inline-flex min-h-11 items-center gap-1.5 text-[var(--oxford)] hover:underline">
              Academic Blogs <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a href="#/forums" className="inline-flex min-h-11 items-center gap-1.5 text-[var(--ink)] hover:text-[var(--gold)]">
              Discussion Forums <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {webinars.map((w) => (
            <a
              key={w.id}
              href={`#/webinars/${w.id}`}
              className="flex flex-col rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6 transition-colors hover:border-[var(--gold)] focus-visible:ring-2"
            >
              <CalendarDays className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" />
              <div className="mt-4 mono text-[11px] text-[var(--ink-soft)]">{fmtDate(w.scheduledAt)}</div>
              <h3 className="mt-2.5 !text-xl !leading-snug">{w.title}</h3>
              <div className="mt-auto pt-5 text-sm font-semibold text-[var(--oxford)]">
                {w.host?.fullName ?? "View event & speaker details"} →
              </div>
            </a>
          ))}
          {!loading && webinars.length === 0 && (
            <div className="col-span-full flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6">
              <p className="!text-sm text-[var(--ink-soft)]">
                {failed.includes("Webinars")
                  ? "We could not load the upcoming webinar schedule."
                  : "No upcoming webinars scheduled yet. Explore recorded sessions, blogs, and forums."}
              </p>
              <div className="flex gap-4">
                <a href="#/webinars" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--oxford)]">
                  Webinars <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a href="#/blogs" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--gold)]">
                  Academic Blogs <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── CLOSING CTA BANNER ── */}
      <section className="mx-5 mb-12 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-6 py-12 text-center sm:mx-8 sm:px-10 lg:mx-auto lg:max-w-[1344px]">
        <div className="mono text-[11px] text-[var(--gold)]">DISCOVER · READ · INTERVIEW · FUND · PUBLISH</div>
        <h2 className="mx-auto mt-4 max-w-[22ch] !text-[clamp(1.9rem,3.6vw,3.1rem)] !leading-tight">
          A serious workspace for higher studies and open research.
        </h2>
        <p className="mx-auto mt-3 max-w-[54ch] !text-sm text-[var(--ink-soft)]">
          Start searching with local ML right now, or open an account as a Learner, Faculty member,
          Research Funder, or University Representative.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a
            href={session.signedIn ? roleHome(session.role) : "#/register"}
            className="inline-flex min-h-12 items-center gap-3 rounded-md bg-[var(--oxford)] px-6 text-sm font-bold text-[var(--paper)] transition-opacity hover:opacity-90"
          >
            {session.signedIn ? "Go to my portal" : "Start your journey"}
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
          <a
            href="#/explore"
            className="inline-flex min-h-12 items-center gap-2 rounded-md border border-[var(--rule-strong)] bg-[var(--paper)] px-6 text-sm font-bold text-[var(--ink)] hover:border-[var(--gold)]"
          >
            Open Unified Explorer
          </a>
        </div>
      </section>
    </main>
  );
}

function SectionHeading({
  eyebrow,
  title,
  copy,
  action,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="mono text-[11px] text-[var(--gold)]">{eyebrow}</div>
        <h2 className="mt-3 max-w-[26ch] !text-[clamp(1.75rem,3vw,2.65rem)] !leading-[1.12]">{title}</h2>
        <p className="mt-3 max-w-[60ch] !text-sm text-[var(--ink-soft)]">{copy}</p>
      </div>
      {action && (
        <a href={action.href} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--oxford)] hover:underline">
          {action.label}
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}

function ResearchNetworkVisual({
  reduceMotion,
  universitiesCount,
  openResearchCount,
  loading,
}: {
  reduceMotion: boolean;
  universitiesCount?: number;
  openResearchCount?: number;
  loading: boolean;
}) {
  const statusSummary = loading
    ? "SYNCING LIVE CATALOGUE…"
    : `${universitiesCount != null && universitiesCount >= 0 ? `${universitiesCount} INSTITUTIONS` : "GLOBAL ATLAS"} · ${
        openResearchCount != null && openResearchCount >= 0 ? `${openResearchCount} OPEN PROJECTS` : "LIVE NETWORK"
      }`;

  return (
    <div
      className="relative min-h-[380px] overflow-hidden rounded-xl border border-[var(--rule)] bg-[var(--paper-raised)] sm:min-h-[440px] lg:min-h-[540px]"
      role="img"
      aria-label="Rotating three-dimensional dotted globe illustrating global university research collaboration"
    >
      <div className="relative z-10 flex items-center justify-between px-5 pt-4 mono text-[10px] text-[var(--ink-soft)] sm:px-6 sm:pt-5">
        <span>GLOBAL RESEARCH GRAPH</span>
        <span className="flex items-center gap-2 text-[var(--ink)]">
          <motion.i
            animate={reduceMotion ? undefined : { opacity: [0.35, 1, 0.35] }}
            transition={{ duration: 1.8, repeat: Infinity }}
            className="h-2 w-2 rounded-full bg-[var(--moss)]"
          />
          CLASSICAL ML + GEMINI
        </span>
      </div>

      <DotWorldCanvas reduceMotion={reduceMotion} />

      <div className="absolute inset-x-5 bottom-4 z-10 flex flex-wrap items-center gap-2 border-t border-[var(--rule)] pt-3 mono text-[10px] text-[var(--ink-soft)] sm:inset-x-6">
        <span className="text-[var(--moss)]">●</span>
        <span>LIVE API CONNECTED</span>
        <span className="ml-auto">{statusSummary}</span>
      </div>
    </div>
  );
}

type Point3D = { x: number; y: number; z: number };

function geoPoint(longitude: number, latitude: number): Point3D {
  const lon = (longitude * Math.PI) / 180;
  const lat = (latitude * Math.PI) / 180;
  return { x: Math.cos(lat) * Math.sin(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) };
}

function DotWorldCanvas({ reduceMotion }: { reduceMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const landMasses = [
      [-105, 45, 64, 30], [-72, 18, 22, 18], [-60, -18, 28, 50],
      [10, 50, 34, 17], [20, 7, 36, 48], [82, 38, 88, 35],
      [135, -25, 34, 23], [48, -20, 12, 18],
    ];
    const isLand = (lon: number, lat: number) =>
      landMasses.some(([cx, cy, rx, ry]) => ((lon - cx) / rx) ** 2 + ((lat - cy) / ry) ** 2 <= 1);

    const points: (Point3D & { land: boolean })[] = [];
    for (let latitude = -78; latitude <= 78; latitude += 6) {
      for (let longitude = -180; longitude < 180; longitude += 6) {
        points.push({ ...geoPoint(longitude, latitude), land: isLand(longitude, latitude) });
      }
    }

    const hubs = [
      geoPoint(-78, 43), geoPoint(-2, 52), geoPoint(25, 2),
      geoPoint(90, 24), geoPoint(104, 1), geoPoint(145, -35),
      geoPoint(-45, -20), geoPoint(45, 35), geoPoint(-120, -15), geoPoint(70, -30),
    ];
    const links = [
      [0, 1], [1, 3], [1, 2], [2, 4], [3, 4], [0, 2], [4, 5],
      [0, 3], [1, 4], [2, 5], [0, 5], [2, 3], [1, 5], [0, 4], [3, 5],
      [0, 6], [2, 6], [5, 6], [1, 7], [2, 7], [3, 7], [0, 8],
      [5, 8], [6, 8], [2, 9], [4, 9], [7, 9], [8, 9],
    ];

    let width = 0;
    let height = 0;
    let frame = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const rotate = (point: Point3D, angle: number): Point3D => ({
      x: point.x * Math.cos(angle) + point.z * Math.sin(angle),
      y: point.y,
      z: -point.x * Math.sin(angle) + point.z * Math.cos(angle),
    });

    const render = (time = 0) => {
      context.clearRect(0, 0, width, height);
      const angle = reduceMotion ? 0.45 : time * 0.00009;
      const radius = Math.min(width * 0.52, height * 0.44);
      const centerX = width * 0.5;
      const centerY = height * 0.5;
      const styles = getComputedStyle(canvas);
      const color = styles.getPropertyValue("--oxford").trim() || "#58a6ff";
      const accent = styles.getPropertyValue("--gold").trim() || "#d29922";

      const project = (source: Point3D) => {
        const point = rotate(source, angle);
        const perspective = 1 / (1.72 - point.z * 0.38);
        return {
          x: centerX + point.x * radius * perspective,
          y: centerY - point.y * radius * perspective,
          z: point.z,
          perspective,
        };
      };

      const projected = points.map((point) => ({ ...project(point), land: point.land })).sort((a, b) => a.z - b.z);
      for (const point of projected) {
        const depth = (point.z + 1) / 2;
        const size = (point.land ? 0.72 : 0.48) + depth * (point.land ? 1.55 : 0.9);
        context.globalAlpha = (point.land ? 0.22 : 0.12) + depth * (point.land ? 0.5 : 0.26);
        context.fillStyle = color;
        context.beginPath();
        context.arc(point.x, point.y, size, 0, Math.PI * 2);
        context.fill();
      }

      for (const [startIndex, endIndex] of links) {
        const start = hubs[startIndex];
        const end = hubs[endIndex];
        const route = new Path2D();
        let drawing = false;
        for (let step = 0; step <= 26; step++) {
          const t = step / 26;
          const lift = Math.sin(Math.PI * t) * 0.22;
          const mixed = {
            x: start.x * (1 - t) + end.x * t,
            y: start.y * (1 - t) + end.y * t + lift,
            z: start.z * (1 - t) + end.z * t,
          };
          const length = Math.hypot(mixed.x, mixed.y, mixed.z);
          const projectedPoint = project({ x: mixed.x / length, y: mixed.y / length, z: mixed.z / length });
          if (projectedPoint.z < -0.18) {
            drawing = false;
            continue;
          }
          if (!drawing) {
            route.moveTo(projectedPoint.x, projectedPoint.y);
            drawing = true;
          } else {
            route.lineTo(projectedPoint.x, projectedPoint.y);
          }
        }
        context.globalAlpha = 0.14;
        context.strokeStyle = color;
        context.lineWidth = 4;
        context.stroke(route);
        context.globalAlpha = 0.8;
        context.lineWidth = 1.6;
        context.stroke(route);
      }

      hubs.forEach((hub, index) => {
        const point = project(hub);
        if (point.z < -0.18) return;
        const pulse = reduceMotion ? 0 : (Math.sin(time * 0.003 + index) + 1) * 2.8;
        context.globalAlpha = 0.28;
        context.strokeStyle = index % 3 === 0 ? accent : color;
        context.lineWidth = 1;
        context.beginPath();
        context.arc(point.x, point.y, 6.5 + pulse, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
        context.fillStyle = index % 3 === 0 ? accent : color;
        context.beginPath();
        context.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;
      if (!reduceMotion) frame = requestAnimationFrame(render);
    };

    resize();
    const observer = new ResizeObserver(() => {
      resize();
      if (reduceMotion) render();
    });
    observer.observe(canvas);
    render();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduceMotion]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}

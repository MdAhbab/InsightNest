import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Check, Compass, GraduationCap, Landmark, Microscope, Search } from "lucide-react";
import { roleHome, useSession } from "../providers/SessionProvider";
import { AcademicTools, InsightChart } from "../components/AcademicInsights";
import { fmtDate } from "../api/format";
import { PROTOTYPE_MODE } from "../api/prototype";
import PrototypeLanding from "./PrototypeLanding";
import {
  universitiesList, programsList, scholarshipsList, researchList, webinarsList,
  UniversityDto, ScholarshipDto, ResearchProjectDto, WebinarDto,
} from "../api/endpoints";

const pathways = [
  { title: "Find your university", copy: "Compare institutions and discover the right place to grow.", href: "#/universities", icon: Landmark, label: "Universities & programs" },
  { title: "Make study possible", copy: "Understand eligibility, funding, and application deadlines.", href: "#/scholarships", icon: GraduationCap, label: "Scholarships & funding" },
  { title: "Move research forward", copy: "Explore projects and connect with academic collaborators.", href: "#/research", icon: Microscope, label: "Research & collaboration" },
  { title: "Build your knowledge", copy: "Discover academic resources and learn with your community.", href: "#/resources", icon: BookOpen, label: "Resources & community" },
];
const discoveryTabs = ["Universities", "Scholarships", "Research"] as const;

export default function Home() {
  return PROTOTYPE_MODE ? <PrototypeLanding /> : <LiveHome />;
}

function LiveHome() {
  const { session } = useSession();
  const [tab, setTab] = useState<typeof discoveryTabs[number]>("Universities");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("research");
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
      universitiesList({ size: 3 }), scholarshipsList({ size: 3 }),
      researchList({ size: 3, status: "OPEN" }), programsList({ size: 1 }),
      webinarsList({ size: 20 }),
    ]);
    const errors: string[] = [];
    const names = ["Universities", "Scholarships", "Research", "Programs", "Webinars"];
    results.forEach((result, i) => { if (result.status === "rejected") errors.push(names[i]); });
    if (results[0].status === "fulfilled") setUniversities(results[0].value.content);
    if (results[1].status === "fulfilled") setScholarships(results[1].value.content);
    if (results[2].status === "fulfilled") setResearch(results[2].value.content);
    if (results[4].status === "fulfilled") {
      setWebinars(results[4].value.content.filter(w => w.scheduledAt && new Date(w.scheduledAt).getTime() > Date.now() && !["CANCELED", "COMPLETED", "PAST"].includes(w.status ?? "")).slice(0, 3));
    }
    setCounts(results.slice(0, 4).map(r => r.status === "fulfilled" ? r.value.page.totalElements : -1));
    setFailed(errors);
    setLoading(false);
    setUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  }, []);

  useEffect(() => { load(); }, [load]);
  const labels = ["Universities", "Scholarships", "Open research projects", "Academic programs"];
  const destination = tab === "Universities" ? "universities" : tab === "Scholarships" ? "scholarships" : "research";
  const records = tab === "Universities"
    ? universities.map(u => ({ id: u.id, title: u.name, meta: [u.city, u.country].filter(Boolean).join(", "), copy: u.description, label: "Institution", note: "Explore programs and institution details" }))
    : tab === "Scholarships"
      ? scholarships.map(s => ({ id: s.id, title: s.title, meta: s.funder ?? s.region ?? "Scholarship opportunity", copy: s.eligibility ?? s.description, label: s.level ?? "Scholarship", note: s.deadline ? `Deadline · ${fmtDate(s.deadline)}` : "Review eligibility and funding details" }))
      : research.map(r => ({ id: r.id, title: r.title, meta: r.institution ?? r.lab ?? "Research collaboration", copy: r.description, label: r.field ?? "Open project", note: r.pi ?? r.createdBy?.fullName ?? "View principal researcher" }));

  return (
    <main className="overflow-x-hidden">
      <section className="mx-auto max-w-[1440px] px-5 pb-12 pt-32 sm:px-8 lg:px-12 lg:pb-16 lg:pt-40">
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div className="min-w-0">
            <div className="flex items-center gap-3 text-xs uppercase tracking-[0.16em] text-[var(--ink-soft)]">
              <span className="h-px w-9 bg-[var(--gold)]" /> A connected academic ecosystem
            </div>
            <h1 className="mt-7 !text-[clamp(3rem,5.4vw,5rem)] !font-light !leading-[1.06]">
              Your academic<br />journey, <em className="text-[var(--oxford)]">connected.</em>
            </h1>
            <p className="mt-6 max-w-[49ch] !text-base text-[var(--ink-soft)]">
              Discover your next opportunity. Find your research community.
              Bring higher education, funding, and collaboration together in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#explore" onClick={e => { e.preventDefault(); document.getElementById("explore")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }} className="inline-flex min-h-12 items-center gap-5 bg-[var(--ink)] px-5 text-sm text-[var(--paper)] focus-visible:ring-2">
                Explore opportunities <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
              <a href={session.signedIn ? roleHome(session.role) : "#/register"} className="inline-flex min-h-12 items-center border border-[var(--rule-strong)] px-5 text-sm focus-visible:ring-2">
                {session.signedIn ? "My academic workspace" : "Join InsightNest"}
              </a>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--ink-soft)]">
              {["For learners", "For researchers", "For institutions"].map(t => <span key={t} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 shrink-0 text-[var(--moss)]" aria-hidden="true" />{t}</span>)}
            </div>
          </div>

          <div className="relative min-w-0 border border-[var(--rule-strong)] bg-[var(--paper-raised)]">
            <div className="flex items-center justify-between border-b border-[var(--rule)] px-6 py-4">
              <span className="flex items-center gap-2 text-sm"><Compass className="h-4 w-4 shrink-0 text-[var(--oxford)]" aria-hidden="true" /> The academic pathway</span>
              <span className="text-xs text-[var(--ink-soft)]">YOUR NEXT CHAPTER</span>
            </div>
            <div className="p-6 sm:p-8">
              <div className="flex items-end justify-between gap-4">
                <h2 className="!text-3xl !leading-tight">Big ambitions.<br /><em>A clearer direction.</em></h2>
                <span className="hidden border border-[var(--rule)] px-2 py-1 text-xs text-[var(--ink-soft)] sm:block">Insight for your higher studies</span>
              </div>
              <div className="mt-7 space-y-0">
                {[
                  { title: "Discover your possibilities", copy: "Universities, programs & scholarships", to: "#/universities", icon: GraduationCap },
                  { title: "Find your research community", copy: "Projects, faculty & collaboration", to: "#/research", icon: Microscope },
                  { title: "Turn knowledge into progress", copy: "Resources, guidance & academic conversations", to: "#/resources", icon: BookOpen },
                ].map(({ title, copy, to, icon: Icon }, i) => (
                  <a key={title} href={to} className="group flex min-h-24 items-center gap-4 border-b border-[var(--rule)] py-4 last:border-0 focus-visible:ring-2">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--rule)] bg-[var(--paper)]"><Icon className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /></div>
                    <div className="min-w-0 flex-1"><div className="mb-1 text-xs text-[var(--ink-soft)]">0{i + 1}</div><div className="text-sm font-medium">{title}</div><div className="mt-1 text-xs text-[var(--ink-soft)]">{copy}</div></div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                  </a>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2 border-t border-[var(--rule)] pt-4 text-xs text-[var(--ink-soft)]"><span className="h-1.5 w-1.5 rounded-full bg-[var(--moss)]" />One platform. Every academic opportunity.</div>
            </div>
          </div>
        </div>
      </section>

      <section id="explore" className="scroll-mt-24 border-y border-[var(--rule)] bg-[var(--paper-raised)]">
        <form onSubmit={e => { e.preventDefault(); window.location.hash = `#/${category}?q=${encodeURIComponent(query.trim())}`; }} className="mx-auto flex max-w-[1440px] flex-col gap-4 px-5 py-6 sm:px-8 lg:flex-row lg:items-center lg:px-12">
          <div className="lg:w-56"><div className="text-sm font-medium">What’s your next step?</div><div className="text-xs text-[var(--ink-soft)]">Start with a subject or an interest.</div></div>
          <div className="flex min-w-0 flex-1 items-center gap-3 border border-[var(--rule-strong)] bg-[var(--paper)] px-4">
            <Search className="h-5 w-5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
            <input aria-label="Search academic opportunities" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try machine learning, public health, or a university…" className="min-h-12 min-w-0 flex-1 text-sm outline-none" />
          </div>
          <select aria-label="Opportunity category" value={category} onChange={e => setCategory(e.target.value)} className="min-h-12 border border-[var(--rule-strong)] px-4 text-sm">
            <option value="research">Research projects</option><option value="universities">Universities</option><option value="programs">Programs</option><option value="scholarships">Scholarships</option>
          </select>
          <button className="inline-flex min-h-12 items-center justify-center gap-5 bg-[var(--oxford)] px-6 text-sm text-[var(--paper)] focus-visible:ring-2">Search <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></button>
        </form>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]"><span className="uppercase tracking-widest">An ecosystem of possibilities</span><span>{loading ? "Connecting to the catalogue…" : failed.length ? "Some catalogue data is unavailable" : `Catalogue snapshot · ${updated}`}</span></div>
        <div className="grid grid-cols-2 gap-px border border-[var(--rule)] bg-[var(--rule)] lg:grid-cols-4">
          {labels.map((label, i) => <a key={label} href={["#/universities", "#/scholarships", "#/research", "#/programs"][i]} className="min-w-0 bg-[var(--paper)] p-5 sm:p-6 focus-visible:ring-2">
            <div className="flex items-start justify-between"><span className="serif text-4xl tabular-nums">{loading ? "…" : counts[i] === -1 ? "—" : counts[i]?.toLocaleString() ?? "—"}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" /></div>
            <div className="mt-3 text-sm text-[var(--ink-soft)]">{label}</div>
          </a>)}
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 pb-16 sm:px-8 lg:px-12">
        <SectionHeading eyebrow="01 / DISCOVER" title="An opportunity for every ambition." copy="Explore the paths that move your academic journey forward." />
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pathways.map(({ title, copy, href, icon: Icon, label }) => <a key={title} href={href} className="group min-w-0 border border-[var(--rule)] p-6 transition-colors hover:bg-[var(--paper-raised)] focus-visible:ring-2">
            <Icon className="h-6 w-6 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><div className="mt-6 text-xs text-[var(--ink-soft)]">{label}</div><h3 className="mt-2 !text-2xl">{title}</h3><p className="mt-3 !text-sm text-[var(--ink-soft)]">{copy}</p><ArrowRight className="mt-6 h-5 w-5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
          </a>)}
        </div>
      </section>

      <section className="border-y border-[var(--rule)] bg-[var(--paper-raised)]">
        <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
          <SectionHeading eyebrow="02 / THE OPPORTUNITY DESK" title="Explore your next chapter." copy="A starting point from the live catalogue. Explore each listing for full details." />
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)]">
            <div className="flex gap-5" role="tablist" aria-label="Featured opportunity category">
              {discoveryTabs.map(t => <button key={t} role="tab" aria-selected={tab === t} aria-controls="opportunity-panel" id={`tab-${t}`} onClick={() => setTab(t)} className={`min-h-12 border-b-2 text-sm focus-visible:ring-2 ${tab === t ? "border-[var(--ink)] font-medium" : "border-transparent text-[var(--ink-soft)]"}`}>{t}</button>)}
            </div>
            <a href={`#/${destination}`} className="inline-flex min-h-11 items-center gap-2 text-sm">Explore all <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
          </div>
          <div id="opportunity-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6 grid gap-4 lg:grid-cols-3">
            {loading ? [0, 1, 2].map(i => <div key={i} aria-label="Loading opportunity" className="h-56 border border-[var(--rule)] bg-[var(--paper)] p-6 motion-safe:animate-pulse"><div className="h-4 w-2/3 bg-[var(--paper-deep)]" /><div className="mt-6 h-16 bg-[var(--paper-deep)]" /></div>)
              : failed.includes(tab) ? <div className="col-span-full border border-dashed border-[var(--rule-strong)] p-8"><h3 className="!text-xl">The catalogue is temporarily unavailable.</h3><p className="mt-2 !text-sm text-[var(--ink-soft)]">We couldn’t reach the academic API. No sample opportunities or estimated totals are being shown.</p><button onClick={load} className="mt-3 min-h-11 text-sm underline focus-visible:ring-2">Try again</button></div>
              : records.length === 0 ? <p className="col-span-full py-8 !text-sm">No listings are available in this category yet.</p>
              : records.map(item => <a href={`#/${destination}/${item.id}`} key={item.id} className="flex min-w-0 flex-col border border-[var(--rule)] bg-[var(--paper)] p-6 hover:border-[var(--ink-soft)] focus-visible:ring-2">
                <div className="flex items-center justify-between gap-3 text-xs text-[var(--ink-soft)]"><span>{item.label}</span><ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></div><h3 className="mt-5 !text-2xl">{item.title}</h3><div className="mt-3 text-sm text-[var(--ink-soft)]">{item.meta}</div><p className="my-4 line-clamp-2 !text-sm text-[var(--ink-soft)]">{item.copy ?? "Explore the full listing for academic information and available opportunities."}</p><div className="mt-auto border-t border-[var(--rule)] pt-4 text-xs text-[var(--ink-soft)]">{item.note}</div>
              </a>)}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:px-12">
        <div>
          <SectionHeading eyebrow="03 / RESEARCH, TOGETHER" title="Good research starts with the right connection." copy="Discover open projects, meet the people behind them, and find where your expertise belongs." />
          <div className="mt-7 space-y-4">
            {["Explore projects by domain and research interest", "Understand requirements before requesting collaboration", "Connect with researchers through private messaging"].map(text => <div key={text} className="flex gap-3 text-sm"><Check className="mt-1 h-4 w-4 shrink-0 text-[var(--moss)]" aria-hidden="true" />{text}</div>)}
          </div>
          <a href="#/research" className="mt-7 inline-flex min-h-12 items-center gap-6 border-b border-[var(--ink)] text-sm">Find your research community <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
        </div>
        <InsightChart title="The opportunity landscape" description="Current catalogue totals, not historical growth or personal recommendations." data={labels.map((label, i) => ({ label, value: Math.max(0, counts[i] ?? 0) }))} loading={loading} error={failed.length ? "Unavailable" : ""} onRetry={load} />
      </section>

      <section className="border-y border-[var(--rule)] bg-[var(--paper-deep)]">
        <div className="mx-auto grid max-w-[1440px] gap-9 px-5 py-14 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-12">
          <div><SectionHeading eyebrow="04 / YOUR ACADEMIC ASSISTANT" title="A little guidance. A world of possibility." copy="Four focused advisory tools connect your questions to academic opportunities and resources." /><p className="mt-6 !text-sm text-[var(--ink-soft)]">Guidance may use heuristic recommendations. Review cited sources and official requirements before making decisions.</p><div className="mt-6 border-t border-[var(--rule-strong)] pt-4 text-xs text-[var(--ink-soft)]">ON THE HORIZON · Research ideas, journal fit, and grant discovery are future concepts—not active services.</div></div>
          <AcademicTools />
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4"><SectionHeading eyebrow="05 / KEEP LEARNING" title="Ideas are better in conversation." copy="Learn with your academic community through webinars and discussions." /><a href="#/forums" className="inline-flex min-h-11 items-center gap-3 text-sm">Visit the community <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a></div>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {webinars.map(w => <a key={w.id} href={`#/webinars/${w.id}`} className="border border-[var(--rule)] p-6 focus-visible:ring-2"><CalendarDays className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><div className="mt-4 text-xs text-[var(--ink-soft)]">{fmtDate(w.scheduledAt)}</div><h3 className="mt-3 !text-2xl">{w.title}</h3><div className="mt-5 text-sm">{w.host?.fullName ?? "View event and speaker details"} →</div></a>)}
          {!loading && webinars.length === 0 && <div className="col-span-full flex flex-wrap items-center justify-between gap-4 border border-[var(--rule)] p-6"><p className="!text-sm text-[var(--ink-soft)]">{failed.includes("Webinars") ? "We couldn’t load the event schedule." : "No upcoming webinars in the current catalogue."}</p><a href="#/webinars" className="inline-flex min-h-11 items-center gap-3 text-sm">Explore webinars <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a></div>}
        </div>
      </section>
      <section className="mx-auto mb-16 max-w-[1344px] border-y border-[var(--rule-strong)] px-5 py-12 text-center">
        <div className="text-xs uppercase tracking-widest text-[var(--ink-soft)]">Discover · Research · Collaborate · Grow</div>
        <h2 className="mx-auto mt-5 max-w-[24ch] !text-4xl !leading-tight">Your next chapter deserves a better starting point.</h2>
        <a href={session.signedIn ? roleHome(session.role) : "#/register"} className="mt-7 inline-flex min-h-12 items-center gap-7 bg-[var(--ink)] px-6 text-sm text-[var(--paper)] focus-visible:ring-2">{session.signedIn ? "Go to my workspace" : "Start your academic journey"}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>
      </section>
    </main>
  );
}

function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return <div><div className="text-xs tracking-[0.14em] text-[var(--ink-soft)]">{eyebrow}</div><h2 className="mt-4 max-w-[25ch] !text-[clamp(1.9rem,3vw,2.65rem)] !leading-[1.15]">{title}</h2><p className="mt-4 max-w-[60ch] !text-sm text-[var(--ink-soft)]">{copy}</p></div>;
}

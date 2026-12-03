import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, Bell, Bookmark, CalendarDays, Check, ChevronRight, FileText, FlaskConical, GraduationCap, LayoutDashboard, Library, MessageSquare, Microscope, Search, Sparkles, Users } from "lucide-react";
import { demoPeople, prototypeSnapshot } from "../api/prototype";
import { roleHome, useSession } from "../providers/SessionProvider";
import { useSavedItems } from "../hooks/useSavedItems";
import { ResearchAvatar, ResearchVisual } from "../components/ResearchVisual";
import { fmtDate } from "../api/format";

const groups = [
  { label: "SHARED WORKSPACE", items: [["Overview", "#/workspace", LayoutDashboard], ["Research discovery", "#/research", Microscope], ["AI workspace", "#/ai", Sparkles]] },
  { label: "EXPLORE", items: [["Universities", "#/universities", GraduationCap], ["Scholarships", "#/scholarships", FlaskConical], ["Resource library", "#/resources", Library], ["Community", "#/forums", Users], ["Webinars", "#/webinars", CalendarDays]] },
  { label: "MY ACTIVITY", items: [["Saved items", "#/dashboard?tab=saved", Bookmark], ["Applications", "#/dashboard?tab=applications", FileText], ["Messages", "#/messages", MessageSquare]] },
] as const;

export default function PrototypeHome() {
  const { session } = useSession();
  const { isSaved, toggle } = useSavedItems();
  const [, rerender] = useState(0);
  const [topic, setTopic] = useState("For you");
  const [query, setQuery] = useState("");
  const [days, setDays] = useState(7);
  const [following, setFollowing] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem("insightnest.prototype.following") ?? "[]"); } catch { return []; } });
  useEffect(() => {
    const update = () => rerender(v => v + 1);
    window.addEventListener("insightnest:prototype-change", update);
    return () => window.removeEventListener("insightnest:prototype-change", update);
  }, []);

  const db = prototypeSnapshot();
  const open = db.projects.filter(p => p.status === "OPEN");
  const map: Record<string, string> = { "AI & data": "Artificial intelligence", Climate: "Climate science", Health: "Public health" };
  const projects = open.filter(p => topic === "For you" || p.field === map[topic]).filter(p => `${p.title} ${p.tags}`.toLowerCase().includes(query.toLowerCase())).slice(0, 4);
  const applications = [...db.programApps, ...db.scholarshipApps];
  const deadlines = db.scholarships.filter(s => new Date(s.deadline).getTime() > Date.now()).sort((a,b) => +new Date(a.deadline)-+new Date(b.deadline)).slice(0,3);
  const activity = [...db.saved, ...applications, ...db.requests];
  const chart = Array.from({ length: 7 }, (_, i) => {
    const end = Date.now() - (6-i)*(days/7)*86400000, start = end-(days/7)*86400000;
    return { label: new Date(end).toLocaleDateString("en", days === 7 ? { weekday:"short" } : { day:"numeric", month:"short" }), value: activity.filter(a => +new Date(a.createdAt)>start && +new Date(a.createdAt)<=end).length };
  });
  const follow = (id:number) => {
    const next = following.includes(id) ? following.filter(v=>v!==id) : [...following,id];
    setFollowing(next); try { localStorage.setItem("insightnest.prototype.following", JSON.stringify(next)); } catch {}
  };
  const stats = [
    ["Open projects", open.length, "Across 3 research fields", Microscope, "#/research"],
    ["Saved items", db.saved.length, "Your local shortlist", Bookmark, "#/dashboard?tab=saved"],
    ["Active applications", applications.filter(a=>["PENDING","NEEDS_INFO"].includes(a.status)).length, `${applications.filter(a=>a.status==="APPROVED").length} approved`, FileText, "#/dashboard?tab=applications"],
    ["Research connections", following.length, "Researchers you follow", Users, "#network"],
  ] as const;

  return (
    <main className="mx-auto max-w-[1540px] px-4 pb-10 pt-28 sm:px-7 lg:px-9">
      <div className="grid items-start gap-7 lg:grid-cols-[190px_minmax(0,1fr)] xl:gap-9">
        <aside className="hidden space-y-6 lg:sticky lg:top-28 lg:block">
          {groups.map(group => <nav key={group.label} aria-label={group.label}>
            <div className="mb-2 px-3 text-[10px] tracking-[.16em] text-[var(--ink-soft)]">{group.label}</div>
            <div className="space-y-1">{group.items.map(([label,href,Icon]) => <a key={label} href={href} className={`flex min-h-10 items-center gap-3 rounded px-3 text-sm ${label==="Overview"?"bg-[var(--paper-deep)] font-medium":"text-[var(--ink-soft)] hover:bg-[var(--paper-raised)]"}`}><Icon className="h-4 w-4 shrink-0" aria-hidden="true"/>{label}{label==="Saved items"&&<span className="ml-auto text-xs">{db.saved.length}</span>}</a>)}</div>
          </nav>)}
          <div className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-3">
            <div className="mb-3 flex items-center gap-2"><ResearchAvatar name={session.name} small/><span className="text-sm font-medium">{session.name}</span></div>
            <div className="text-[10px] tracking-wide text-[var(--ink-soft)]">{session.role.toUpperCase()} ACCOUNT</div>
            <a href={roleHome(session.role)} className="mt-2 flex min-h-10 items-center justify-between rounded bg-[var(--ink)] px-3 text-sm font-bold text-[var(--paper)]">My portal <ArrowUpRight className="h-4 w-4" /></a>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="text-xs font-bold text-[var(--oxford)]">SHARED WORKSPACE</div><h1 className="mt-1 !text-[clamp(1.8rem,3vw,2.45rem)]">Welcome back, {session.name.split(" ")[0]}.</h1><p className="mt-1 !text-sm text-[var(--ink-soft)]">Research, collaborators, and deadlines in one view.</p></div>
            <a href="#/dashboard?tab=notifications" className="inline-flex min-h-11 items-center gap-2 rounded border border-[var(--rule)] bg-[var(--paper-raised)] px-3 text-sm"><Bell className="h-4 w-4"/><span className="hidden sm:inline">{new Date().toLocaleDateString("en",{day:"numeric",month:"short",year:"numeric"})}</span><span className="rounded-full bg-[var(--paper-deep)] px-2 text-xs">{db.notifications.filter(n=>!n.readAt).length}</span></a>
          </header>

          <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map(([label,value,detail,Icon,href]) => <a key={label} href={href} onClick={href==="#network"?e=>{e.preventDefault();document.getElementById("network")?.scrollIntoView({behavior:"smooth"});}:undefined} className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-4">
            <div className="flex justify-between"><Icon className="h-4 w-4 text-[var(--oxford)]"/><ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-soft)]"/></div><div className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{value}</div><div className="mt-1 text-sm font-medium">{label}</div><div className="mt-1 text-xs text-[var(--ink-soft)]">{detail}</div>
          </a>)}</div>

          <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded border border-[var(--rule-strong)] bg-[var(--paper-deep)] p-5">
            <div><div className="flex items-center gap-2 text-[10px] tracking-[.14em] text-[var(--ink-soft)]"><Sparkles className="h-4 w-4 text-[var(--oxford)]"/>RESEARCH MATCHMAKER</div><h2 className="mt-2 !text-2xl">Find where your expertise fits.</h2><p className="mt-1 !text-sm text-[var(--ink-soft)]">{open.length} projects currently open for collaboration.</p></div>
            <a href="#/research/matchmaker" className="inline-flex min-h-11 items-center gap-4 rounded bg-[var(--ink)] px-4 text-sm text-[var(--paper)]">View matches<ArrowRight className="h-4 w-4"/></a>
          </section>

          <div className="mt-7 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-7">
              <section>
                <Title title="Recommended research" href="#/research" action="All projects"/>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div role="tablist" className="flex flex-wrap gap-1">{["For you","AI & data","Climate","Health"].map(item=><button key={item} role="tab" aria-selected={topic===item} onClick={()=>setTopic(item)} className={`min-h-10 rounded px-3 text-sm ${topic===item?"bg-[var(--ink)] text-[var(--paper)]":"text-[var(--ink-soft)] hover:bg-[var(--paper-deep)]"}`}>{item}</button>)}</div>
                  <label className="flex items-center gap-2 border-b border-[var(--rule-strong)]"><Search className="h-4 w-4 text-[var(--ink-soft)]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Filter projects" className="min-h-10 w-32 text-sm"/></label>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">{projects.map(r=><article key={r.id} className="overflow-hidden rounded border border-[var(--rule)] bg-[var(--paper-raised)]">
                  <a href={`#/research/${r.id}`}><ResearchVisual variant={r.id-1}/></a>
                  <div className="p-4"><div className="flex justify-between text-xs"><span className="font-medium text-[var(--oxford)]">{r.field}</span><span className="inline-flex items-center gap-1 text-[var(--ink-soft)]"><span className="h-1.5 w-1.5 rounded-full bg-[var(--moss)]"/>Open</span></div>
                    <h3 className="mt-2 !text-xl !leading-snug"><a href={`#/research/${r.id}`}>{r.title}</a></h3>
                    <div className="mt-3 flex flex-wrap gap-1">{r.tags.split(",").slice(0,2).map((t:string)=><span key={t} className="rounded bg-[var(--paper-deep)] px-2 py-1 text-xs text-[var(--ink-soft)]">{t.trim()}</span>)}</div>
                    <div className="mt-4 flex items-center gap-2"><ResearchAvatar name={r.createdBy.fullName} small/><div className="min-w-0 flex-1"><a href={`#/profile/${r.createdBy.id}`} className="text-sm font-medium">{r.createdBy.fullName}</a><div className="truncate text-xs text-[var(--ink-soft)]">{r.institution}</div></div><button onClick={()=>toggle("RESEARCH_PROJECT",r.id)} aria-label={`${isSaved("RESEARCH_PROJECT",r.id)?"Unsave":"Save"} ${r.title}`} aria-pressed={isSaved("RESEARCH_PROJECT",r.id)} className="flex h-10 w-10 items-center justify-center rounded border border-[var(--rule)]"><Bookmark className={`h-4 w-4 ${isSaved("RESEARCH_PROJECT",r.id)?"fill-current":""}`}/></button></div>
                  </div>
                </article>)}</div>
              </section>

              <section id="network" className="scroll-mt-28"><Title title="Researchers to follow" href="#/research" action="Discover"/><div className="mt-4 grid gap-3 md:grid-cols-3">{demoPeople.slice(1,4).map(p=><article key={p.id} className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-4"><ResearchAvatar name={p.fullName}/><h3 className="mt-3 !text-base"><a href={`#/profile/${p.id}`}>{p.fullName}</a></h3><div className="mt-1 text-xs text-[var(--ink-soft)]">{p.institution}</div><div className="mt-2 text-xs font-medium text-[var(--oxford)]">{p.field}</div><button onClick={()=>follow(p.id)} aria-pressed={following.includes(p.id)} className="mt-4 flex min-h-10 w-full items-center justify-center gap-2 rounded border border-[var(--rule)] text-sm">{following.includes(p.id)?<><Check className="h-4 w-4"/>Following</>:"+ Follow"}</button></article>)}</div></section>

              <section className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-5"><Title title="Latest resources" href="#/resources" action="Browse"/><div className="mt-2 divide-y divide-[var(--rule)]">{db.resources.slice(0,3).map(r=><a key={r.id} href={`#/resources/${r.id}`} className="flex min-h-20 items-center gap-3 py-3"><span className="flex h-10 w-10 items-center justify-center rounded bg-[var(--paper-deep)]"><FileText className="h-5 w-5 text-[var(--oxford)]"/></span><div className="min-w-0 flex-1"><div className="text-sm font-medium">{r.title}</div><div className="mt-1 text-xs text-[var(--ink-soft)]">PDF · {r.pages} pages · {r.author}</div></div><ChevronRight className="h-4 w-4"/></a>)}</div></section>
            </div>

            <aside className="space-y-5">
              <section className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-5"><div className="flex items-center justify-between"><h2 className="!text-xl">Your activity</h2><select value={days} onChange={e=>setDays(+e.target.value)} className="min-h-10 rounded border border-[var(--rule)] px-2 text-xs"><option value={7}>7 days</option><option value={30}>30 days</option></select></div><div className="mt-3 text-3xl font-semibold tabular-nums">{chart.reduce((s,d)=>s+d.value,0)} <span className="text-xs font-normal text-[var(--ink-soft)]">actions</span></div><Activity data={chart}/><div className="mt-2 text-xs text-[var(--ink-soft)]">Saves, applications & collaboration requests</div></section>
              <section className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-5"><Title title="Upcoming deadlines" href="#/digest" action="All"/><div className="mt-2">{deadlines.map(s=><a key={s.id} href={`#/scholarships/${s.id}`} className="flex min-h-20 items-center gap-3 border-b border-[var(--rule)] py-3 last:border-0"><div className="w-11 rounded border border-[var(--rule)] py-1 text-center"><div className="text-[10px] text-[var(--ink-soft)]">{new Date(s.deadline).toLocaleDateString("en",{month:"short"})}</div><div className="text-xl font-semibold">{new Date(s.deadline).getDate()}</div></div><div><div className="text-sm font-medium">{s.title}</div><div className="mt-1 text-xs text-[var(--ink-soft)]">{Math.ceil((+new Date(s.deadline)-Date.now())/86400000)} days · Scholarship</div></div></a>)}</div></section>
              <section className="rounded border border-[var(--rule-strong)] bg-[var(--paper-deep)] p-5"><Sparkles className="h-5 w-5 text-[var(--oxford)]"/><h2 className="mt-3 !text-xl">Research support,<br/>when you need it.</h2><a href="#/counsellor" className="mt-4 flex min-h-10 items-center justify-between text-sm">Academic Counsellor<ArrowRight className="h-4 w-4"/></a><a href="#/resources/librarian" className="flex min-h-10 items-center justify-between text-sm">Research Librarian<ArrowRight className="h-4 w-4"/></a><div className="mt-2 border-t border-[var(--rule)] pt-3 text-[10px] text-[var(--ink-soft)]">DEMO RESPONSES · NOT LIVE AI</div></section>
              <section className="rounded border border-[var(--rule)] p-5"><div className="text-[10px] tracking-wide text-[var(--ink-soft)]">UPCOMING WEBINAR</div><h2 className="mt-3 !text-xl">{db.webinars[0].title}</h2><div className="mt-3 text-xs text-[var(--ink-soft)]">{fmtDate(db.webinars[0].scheduledAt)} · 60 min</div><a href="#/webinars/1" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm">View event<ArrowUpRight className="h-4 w-4"/></a></section>
            </aside>
          </div>
          <footer className="mt-8 flex flex-wrap justify-between gap-3 border-t border-[var(--rule)] pt-5 text-xs text-[var(--ink-soft)]"><span>InsightNest · Research collaboration workspace</span><span>Demo environment · Fictional data</span></footer>
        </div>
      </div>
    </main>
  );
}

function Title({title,href,action}:{title:string;href:string;action:string}) {
  return <div className="flex items-center justify-between gap-3"><h2 className="!text-xl !font-medium">{title}</h2><a href={href} className="inline-flex min-h-10 items-center gap-1 text-xs text-[var(--ink-soft)]">{action}<ChevronRight className="h-3.5 w-3.5"/></a></div>;
}

function Activity({data}:{data:{label:string;value:number}[]}) {
  const max=Math.max(2,...data.map(d=>d.value)), points=data.map((d,i)=>`${24+i*36},${104-d.value/max*78}`).join(" ");
  return <div className="mt-4"><svg viewBox="0 0 255 130" className="w-full" role="img" aria-label={data.map(d=>`${d.label}: ${d.value}`).join(", ")}>{[0,1,2].map(n=><line key={n} x1="22" y1={104-n*39} x2="245" y2={104-n*39} stroke="var(--rule)" strokeDasharray="3 4"/>)}<polygon points={`24,104 ${points} 240,104`} fill="var(--oxford)" fillOpacity=".1"/><polyline points={points} fill="none" stroke="var(--oxford)" strokeWidth="2.5"/>{data.map((d,i)=><circle key={i} cx={24+i*36} cy={104-d.value/max*78} r="3" fill="var(--paper-raised)" stroke="var(--oxford)" strokeWidth="2"/>)}</svg><div className="flex justify-between text-[10px] text-[var(--ink-soft)]">{data.map((d,i)=><span key={i}>{i%2?"":d.label}</span>)}</div></div>;
}

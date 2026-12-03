import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpRight, BookOpen, Building2, Check, FlaskConical, GraduationCap, Microscope, Search, ShieldCheck, Sparkles, Users } from "lucide-react";
import { demoPeople, prototypeSnapshot } from "../api/prototype";
import { ResearchAvatar, ResearchVisual } from "../components/ResearchVisual";
import { useSession } from "../providers/SessionProvider";

const domains = ["All fields", "Artificial intelligence", "Climate science", "Public health"];
const roles = [
  { title: "Learner", label: "DISCOVER & GROW", copy: "Find programmes, funding, projects, and mentors. Track every application.", Icon: GraduationCap },
  { title: "Faculty & researcher", label: "LEAD & COLLABORATE", copy: "Publish research, review requests, and build focused academic teams.", Icon: Microscope },
  { title: "University representative", label: "MANAGE & CONNECT", copy: "Maintain programmes, scholarships, events, and student enquiries.", Icon: Building2 },
  { title: "Administrator", label: "GOVERN & SUPPORT", copy: "Oversee users, content, platform activity, and research integrity.", Icon: ShieldCheck },
] as const;

export default function PrototypeLanding() {
  const { session } = useSession();
  const db = prototypeSnapshot();
  const workspaceHref = session.signedIn ? "#/workspace" : "#/login?next=%2Fworkspace";
  const workspaceLabel = session.signedIn ? "Open shared workspace" : "Choose your workspace";
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("All fields");
  const reduceMotion = useReducedMotion();
  const search = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (domain !== "All fields") params.set("field", domain);
    window.location.hash = `#/research${params.size ? `?${params}` : ""}`;
  };

  return (
    <main className="github-landing overflow-x-hidden">
      <section className="relative isolate overflow-hidden border-b border-[var(--rule)] px-0 pb-12 pt-[100px]">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 mx-auto grid max-w-[1440px] px-5 sm:px-8 lg:grid-cols-[.92fr_1.08fr] lg:px-12"
        >
          <motion.div
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.09, delayChildren: 0.15 } } }}
            className="flex min-w-0 flex-col justify-center py-12 pr-4 lg:py-16 lg:pr-12"
          >
            <motion.div variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }} className="landing-muted inline-flex w-fit items-center gap-2 rounded-full border border-[var(--rule-strong)] px-3 py-1.5 text-[11px] font-bold tracking-[.12em] text-[var(--oxford)]">
              <motion.span animate={reduceMotion ? undefined : { scale: [1, 1.45, 1] }} transition={{ duration: 2.2, repeat: Infinity }} className="h-2 w-2 rounded-full bg-[var(--moss)]" /> RESEARCH NETWORK · ONLINE
            </motion.div>
            <motion.h1 variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } }} className="mt-7 max-w-[14ch] !text-[clamp(2.7rem,5.2vw,5rem)] !leading-[1.02] !tracking-[-.045em]">
              Build better research, together.
            </motion.h1>
            <motion.p variants={{ hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0 } }} className="mt-5 max-w-[52ch] !text-base text-[var(--ink-soft)]">
              Discover projects, connect with academics, and move collaboration forward in one secure workspace.
            </motion.p>
            <motion.div variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }} className="mt-8 flex flex-wrap gap-3">
              <a href={workspaceHref} className="landing-primary inline-flex min-h-12 items-center gap-5 rounded-md px-5 text-sm font-bold">
                {workspaceLabel} <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#/research" className="landing-muted inline-flex min-h-12 items-center gap-4 rounded-md border border-[var(--rule-strong)] px-5 text-sm font-bold">
                Browse research <Microscope className="h-4 w-4 text-[var(--oxford)]" />
              </a>
            </motion.div>
            <motion.div variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }} className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--ink-soft)]">
              {["Research discovery", "Academic networking", "Funding & resources"].map(item => <span key={item} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--moss)]" />{item}</span>)}
            </motion.div>
          </motion.div>
          <ResearchNetworkVisual reduceMotion={Boolean(reduceMotion)} />
        </motion.div>

        <form onSubmit={search} className="relative z-20 mx-auto -mb-7 mt-2 grid max-w-[1180px] gap-px overflow-hidden rounded-lg border-2 border-[var(--oxford)] bg-[var(--oxford)] outline outline-4 outline-[color-mix(in_srgb,var(--oxford)_10%,transparent)] transition-[outline-color] focus-within:outline-[color-mix(in_srgb,var(--oxford)_22%,transparent)] md:grid-cols-[minmax(0,1fr)_240px_auto]">
          <label className="flex min-w-0 items-center gap-3 bg-[var(--paper)] px-5">
            <Search className="h-5 w-5 shrink-0 text-[var(--ink-soft)]" />
            <span className="sr-only">Search research</span>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search projects, methods, or research topics" className="min-h-14 min-w-0 flex-1 text-sm outline-none" />
          </label>
          <label className="bg-[var(--paper)]">
            <span className="sr-only">Research field</span>
            <select value={domain} onChange={e => setDomain(e.target.value)} className="min-h-14 w-full px-5 text-sm">{domains.map(item => <option key={item}>{item}</option>)}</select>
          </label>
          <button className="landing-primary min-h-14 px-7 text-sm font-bold">Discover research</button>
        </form>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="github-glow grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--rule)] bg-[var(--rule)] lg:grid-cols-4">
          {[
            [db.projects.filter(p => p.status === "OPEN").length, "Open projects", "Ready for collaboration"],
            [demoPeople.filter(p => p.roles.includes("FACULTY")).length, "Research leaders", "Across three disciplines"],
            [db.resources.length, "Research resources", "Curated demo library"],
            [db.scholarships.length, "Funding opportunities", "Fictional demo awards"],
          ].map(([value,label,detail]) => <div key={String(label)} className="bg-[var(--paper-raised)] p-5 sm:p-6">
            <div className="text-3xl font-semibold tracking-tight tabular-nums">{value}</div>
            <div className="mt-2 text-sm font-medium">{label}</div>
            <div className="mt-1 text-xs text-[var(--ink-soft)]">{detail}</div>
          </div>)}
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="text-[11px] font-bold tracking-[.15em] text-[var(--oxford)]">BUILT FOR EVERY ROLE</div>
            <h2 className="mt-3 max-w-[18ch] !text-[clamp(2rem,3.4vw,3rem)]">One network, four focused experiences.</h2>
          </div>
          <a href={session.signedIn ? "#/workspace" : "#/login"} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
            Explore your access <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <div className="relative mt-8">
          <motion.div
            initial={reduceMotion ? false : { scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-[12.5%] right-[12.5%] top-7 hidden h-px origin-left bg-[var(--rule-strong)] lg:block"
          />
          <div className="relative grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {roles.map(({ title, label, copy, Icon }, index) => (
              <motion.article
                key={title}
                initial={reduceMotion ? false : { opacity: 0, y: 26 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.5, delay: reduceMotion ? 0 : index * 0.08 }}
                whileHover={reduceMotion ? undefined : { y: -6 }}
                className="group rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-5"
              >
                <div className="flex items-center justify-between">
                  <motion.span
                    whileHover={reduceMotion ? undefined : { rotate: -6, scale: 1.08 }}
                    className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--rule-strong)] bg-[var(--paper)]"
                  >
                    <Icon className="h-6 w-6 text-[var(--oxford)]" />
                  </motion.span>
                  <span className="text-xs font-bold text-[var(--ink-faint)]">0{index + 1}</span>
                </div>
                <div className="mt-7 text-[10px] font-bold tracking-[.14em] text-[var(--oxford)]">{label}</div>
                <h3 className="mt-2 !text-xl">{title}</h3>
                <p className="mt-2 !text-sm text-[var(--ink-soft)]">{copy}</p>
                <a href="#/login" className="mt-5 flex min-h-10 items-center justify-between border-t border-[var(--rule)] pt-3 text-xs font-bold">
                  Open role portal <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
                </a>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
        <Heading eyebrow="DISCOVER" title="Research that matches your expertise." action={{ label: "View all projects", href: "#/research" }} />
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {db.projects.filter(p => p.status === "OPEN").slice(0,3).map(project => <article key={project.id} className="github-glow overflow-hidden rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)]">
            <a href={`#/research/${project.id}`}><ResearchVisual variant={project.id-1} /></a>
            <div className="p-5">
              <div className="flex items-center justify-between gap-3 text-xs"><span className="font-medium text-[var(--oxford)]">{project.field}</span><span className="inline-flex items-center gap-1 text-[var(--ink-soft)]"><span className="h-1.5 w-1.5 rounded-full bg-[var(--moss)]" />Open</span></div>
              <h3 className="mt-3 !text-2xl !leading-snug"><a href={`#/research/${project.id}`}>{project.title}</a></h3>
              <div className="mt-4 flex items-center gap-2"><ResearchAvatar name={project.createdBy.fullName} small /><div><div className="text-sm font-medium">{project.createdBy.fullName}</div><div className="text-xs text-[var(--ink-soft)]">{project.institution}</div></div></div>
              <a href={`#/research/${project.id}`} className="mt-5 flex min-h-11 items-center justify-between border-t border-[var(--rule)] pt-3 text-sm">View project <ArrowRight className="h-4 w-4" /></a>
            </div>
          </article>)}
        </div>
      </section>

      <section className="landing-deep border-y border-[var(--rule)]">
        <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12">
          <Heading eyebrow="ONE CONNECTED WORKFLOW" title="From research interest to collaboration." />
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ["01", "Discover", "Search active projects by topic, method, and field.", Search],
              ["02", "Evaluate", "Review requirements, supervisors, and relevant resources.", BookOpen],
              ["03", "Connect", "Request collaboration and message the research team.", Users],
              ["04", "Progress", "Track requests, deadlines, and your research network.", Sparkles],
            ].map(([number,title,copy,Icon]) => <div key={String(number)} className="rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-5">
              <div className="flex items-center justify-between"><span className="text-xs font-medium text-[var(--oxford)]">{number as string}</span><Icon className="h-5 w-5 text-[var(--oxford)]" /></div>
              <h3 className="mt-8 !text-xl">{title as string}</h3><p className="mt-2 !text-sm text-[var(--ink-soft)]">{copy as string}</p>
            </div>)}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:px-12">
        <div><div className="text-[11px] tracking-[.15em] text-[var(--oxford)]">ACADEMIC NETWORK</div><h2 className="mt-4 max-w-[13ch] !text-[clamp(2.1rem,4vw,3.6rem)] !leading-tight">Collaborate with people who share your questions.</h2><p className="mt-5 max-w-[50ch] !text-sm text-[var(--ink-soft)]">Explore research profiles, understand expertise, and start a focused academic conversation.</p><a href={workspaceHref} className="mt-7 inline-flex min-h-11 items-center gap-4 rounded border border-[var(--rule-strong)] px-4 text-sm">{workspaceLabel} <ArrowRight className="h-4 w-4" /></a></div>
        <div className="grid gap-3 sm:grid-cols-3">{demoPeople.slice(1,4).map(person => <a key={person.id} href={`#/profile/${person.id}`} className="rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-5">
          <ResearchAvatar name={person.fullName} /><h3 className="mt-4 !text-lg">{person.fullName}</h3><div className="mt-1 text-xs text-[var(--ink-soft)]">{person.institution}</div><div className="mt-4 rounded bg-[var(--paper-deep)] px-2 py-1 text-xs text-[var(--oxford)]">{person.field}</div><div className="mt-5 flex items-center justify-between text-sm">View profile <ArrowUpRight className="h-4 w-4" /></div>
        </a>)}</div>
      </section>

      <section className="landing-cta github-glow mx-5 mb-10 rounded-xl border border-[var(--rule-strong)] px-6 py-12 text-center text-[var(--ink)] sm:mx-8 sm:px-10 lg:mx-auto lg:max-w-[1344px]">
        <div className="text-[11px] tracking-[.15em] text-[var(--gold-soft)]">YOUR RESEARCH NETWORK STARTS HERE</div>
        <h2 className="mx-auto mt-4 max-w-[20ch] !text-[clamp(2rem,4vw,3.5rem)] !leading-tight !text-[var(--ink)]">A professional workspace for serious collaboration.</h2>
        <div className="mt-7 flex flex-wrap justify-center gap-3"><a href={workspaceHref} className="landing-primary inline-flex min-h-12 items-center gap-4 rounded-md px-5 text-sm font-bold">{workspaceLabel} <ArrowRight className="h-4 w-4" /></a><a href="#/research" className="inline-flex min-h-12 items-center rounded-md border border-[var(--rule-strong)] px-5 text-sm font-bold">Browse open research</a></div>
      </section>
    </main>
  );
}

function Heading({ eyebrow, title, action }: { eyebrow: string; title: string; action?: { label: string; href: string } }) {
  return <div className="flex flex-wrap items-end justify-between gap-4"><div><div className="text-[11px] font-medium tracking-[.15em] text-[var(--oxford)]">{eyebrow}</div><h2 className="mt-3 !text-[clamp(1.9rem,3vw,2.8rem)]">{title}</h2></div>{action && <a href={action.href} className="inline-flex min-h-11 items-center gap-2 text-sm">{action.label}<ArrowRight className="h-4 w-4" /></a>}</div>;
}

function ResearchNetworkVisual({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <div
      className="relative min-h-[500px] overflow-visible lg:min-h-[680px]"
      role="img"
      aria-label="Rotating three-dimensional dotted world showing live university research collaboration"
    >
      <div className="absolute inset-x-5 top-5 flex items-center justify-between text-[10px] font-bold tracking-[.14em] text-[var(--ink-faint)] sm:inset-x-7 sm:top-7">
        <span>RESEARCH COLLABORATION · LIVE</span>
        <span className="flex items-center gap-2"><motion.i animate={reduceMotion ? undefined : { opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.8, repeat: Infinity }} className="h-2 w-2 rounded-full bg-[var(--moss)]" /> 10 HUBS ONLINE</span>
      </div>
      <DotWorldCanvas reduceMotion={reduceMotion} />

      <div className="absolute inset-x-5 bottom-5 flex items-center gap-3 border-t border-[var(--rule)] pt-3 text-[10px] font-bold text-[var(--ink-faint)] sm:inset-x-7">
        <span className="text-[var(--moss)]">●</span>
        <span>COLLABORATION ACTIVE</span>
        <span className="ml-auto">28 CONNECTIONS · 10 ACTIVE HUBS</span>
      </div>
    </div>
  );
}

type Point3D = { x: number; y: number; z: number };

function geoPoint(longitude: number, latitude: number): Point3D {
  const lon = longitude * Math.PI / 180;
  const lat = latitude * Math.PI / 180;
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
        const land = isLand(longitude, latitude);
        points.push({ ...geoPoint(longitude, latitude), land });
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
      const radius = Math.min(width * 0.62, height * 0.5);
      const centerX = width * 0.52;
      const centerY = height * 0.49;
      const color = getComputedStyle(canvas).getPropertyValue("--oxford").trim() || "#58a6ff";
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

      const projected = points.map(point => ({ ...project(point), land: point.land })).sort((a, b) => a.z - b.z);
      for (const point of projected) {
        const depth = (point.z + 1) / 2;
        const size = (point.land ? 0.72 : 0.5) + depth * (point.land ? 1.65 : 1);
        context.globalAlpha = (point.land ? 0.2 : 0.13) + depth * (point.land ? 0.5 : 0.3);
        context.fillStyle = color;
        context.beginPath();
        context.arc(point.x, point.y, size, 0, Math.PI * 2);
        context.fill();
        if (depth > 0.68 && point.land) {
          context.globalAlpha = (depth - 0.68) * 0.52;
          context.fillStyle = "#ffffff";
          context.beginPath();
          context.arc(point.x - size * 0.28, point.y - size * 0.28, size * 0.28, 0, Math.PI * 2);
          context.fill();
        }
      }

      for (const [startIndex, endIndex] of links) {
        const start = hubs[startIndex];
        const end = hubs[endIndex];
        const route = new Path2D();
        let drawing = false;
        for (let step = 0; step <= 28; step++) {
          const t = step / 28;
          const lift = Math.sin(Math.PI * t) * 0.22;
          const mixed = {
            x: start.x * (1 - t) + end.x * t,
            y: start.y * (1 - t) + end.y * t + lift,
            z: start.z * (1 - t) + end.z * t,
          };
          const length = Math.hypot(mixed.x, mixed.y, mixed.z);
          const projectedPoint = project({ x: mixed.x / length, y: mixed.y / length, z: mixed.z / length });
          if (projectedPoint.z < -0.18) { drawing = false; continue; }
          if (!drawing) { route.moveTo(projectedPoint.x, projectedPoint.y); drawing = true; }
          else route.lineTo(projectedPoint.x, projectedPoint.y);
        }
        context.globalAlpha = 0.16;
        context.strokeStyle = color;
        context.lineWidth = 5;
        context.stroke(route);
        context.globalAlpha = 0.95;
        context.lineWidth = 2;
        context.stroke(route);
      }

      hubs.forEach((hub, index) => {
        const point = project(hub);
        if (point.z < -0.18) return;
        const pulse = reduceMotion ? 0 : (Math.sin(time * 0.003 + index) + 1) * 3;
        context.globalAlpha = 0.25;
        context.strokeStyle = color;
        context.lineWidth = 1;
        context.beginPath();
        context.arc(point.x, point.y, 7 + pulse, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
        context.fillStyle = color;
        context.beginPath();
        context.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;
      if (!reduceMotion) frame = requestAnimationFrame(render);
    };

    resize();
    const observer = new ResizeObserver(() => { resize(); if (reduceMotion) render(); });
    observer.observe(canvas);
    render();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduceMotion]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full px-0 pt-0 pb-[23px]" aria-hidden="true" />;
}

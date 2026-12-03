import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Coins,
  Compass,
  FileText,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { AcademicTools } from "../components/AcademicInsights";

const LIVE_STUDIO_TOOLS = [
  {
    eyebrow: "LOCAL ML + SUBMISSION PLANNER",
    title: "Journal & Conference Fit Studio",
    description:
      "Match your abstract against 32 Q1/A* journals and conferences using local TF-IDF + BM25, build 7-milestone submission schedules, and run cover-letter or reviewer audits.",
    href: "#/publishing",
    cta: "Open Publishing Studio",
    Icon: FileText,
  },
  {
    eyebrow: "GEMINI AI · GROUNDED PERSONA",
    title: "Gemini AI Faculty Interview Simulator",
    description:
      "Rehearse multi-turn academic interviews grounded in each professor's actual uploaded papers and labs, then generate a 4-rubric readiness scorecard and outreach brief.",
    href: "#/faculty",
    cta: "Open Faculty & Interviews",
    Icon: GraduationCap,
  },
  {
    eyebrow: "4-LEVEL TRANSPARENCY METER",
    title: "Disclosure-Driven Funding Navigator",
    description:
      "Filter active research campaigns by disclosure score, inspect itemized budgets and milestones, unlock NDA technical dossiers, and pledge support transparently.",
    href: "#/funding",
    cta: "Explore Research Funding",
    Icon: Coins,
  },
  {
    eyebrow: "TF-IDF + BM25 + KEYWORD PRIORITY",
    title: "Local ML Unified Discovery",
    description:
      "Search universities, labs, professors, and open research projects in natural language with exact-match priority and personalized institutional recommendations.",
    href: "#/explore",
    cta: "Launch Unified Explorer",
    Icon: Compass,
  },
] as const;

export default function AIWorkspace() {
  return (
    <main className="overflow-x-hidden">
      <PageIntro
        index="AI"
        kicker="ACADEMIC ADVISORY & RESEARCH STUDIO"
        title={
          <>
            A thoughtful partner.<br />
            <em>For your next step.</em>
          </>
        }
        lede="Combine cited academic advisory assistants with InsightNest v2's live Research Studio — spanning local ML discovery, Gemini faculty interview prep, disclosure-driven funding, and venue matching."
      />

      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 pb-20 sm:px-6 md:px-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 space-y-10">
          {/* New Research Studio & Live AI Tools */}
          <div>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <Sparkles className="h-5 w-5 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                <h2 className="!text-2xl">New Research Studio &amp; AI Tools</h2>
              </div>
              <span className="mono rounded border border-[var(--moss)] px-2.5 py-1 text-[10px] text-[var(--moss)]">
                LIVE ON PLATFORM v2
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {LIVE_STUDIO_TOOLS.map(({ eyebrow, title, description, href, cta, Icon }) => (
                <a
                  key={title}
                  href={href}
                  className="group flex min-w-0 flex-col rounded-lg border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5 transition-colors hover:border-[var(--gold)] focus-visible:ring-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded border border-[var(--rule)] bg-[var(--paper)]">
                      <Icon className="h-5 w-5 text-[var(--oxford)]" aria-hidden="true" />
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-[var(--ink-soft)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-4 mono text-[10px] text-[var(--gold)]">{eyebrow}</div>
                  <h3 className="mt-1.5 !text-xl">{title}</h3>
                  <p className="mt-2 flex-1 !text-sm text-[var(--ink-soft)]">{description}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--rule)] pt-3 text-xs font-semibold text-[var(--oxford)]">
                    <span>{cta}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* Core Academic Advisory Tools */}
          <div>
            <div className="mb-5 flex items-center gap-2 text-sm">
              <BookOpen className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" />
              <h2 className="!text-2xl">Catalogue Advisory Assistants</h2>
            </div>
            <AcademicTools />
          </div>

          <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6">
            <h2 className="!text-2xl">From a question to your next opportunity</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              {[
                ["01", "Discover with local ML", "Query universities, labs, professors, and venues using transparent TF-IDF + BM25 scoring."],
                ["02", "Prepare before outreach", "Read faculty prerequisite papers and rehearse technical questions in the Gemini simulator."],
                ["03", "Act with confidence", "Build submission milestones, submit funded pitches, or apply directly from cited records."],
              ].map(([n, title, copy]) => (
                <div key={n}>
                  <div className="mono text-xs text-[var(--gold)]">{n}</div>
                  <h3 className="mt-2.5 !text-xl">{title}</h3>
                  <p className="mt-2 !text-sm text-[var(--ink-soft)]">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="min-w-0 space-y-5">
          <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper-raised)] p-6">
            <BookOpen className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" />
            <h2 className="mt-4 !text-2xl">Guidance you can evaluate.</h2>
            <p className="mt-3 !text-sm text-[var(--ink-soft)]">
              Discovery and venue ranking run locally with deterministic classical ML (TF-IDF + BM25 + keyword
              priority). Interactive interview simulation and publishing assistance use Gemini when configured,
              with a grounded local fallback so tools stay reliable.
            </p>
            <p className="mt-3 !text-sm text-[var(--ink-soft)]">
              Always verify eligibility, journal formatting guidelines, and official deadlines before submitting.
            </p>
            <a
              href="#/resources"
              className="mt-4 inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--oxford)] underline underline-offset-4"
            >
              Explore source materials
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <div className="rounded-lg border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-6">
            <div className="flex items-center gap-2 mono text-[11px] text-[var(--gold)]">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              QUICK LAUNCH · LIVE HUBS
            </div>
            <h2 className="mt-3 !text-2xl">Jump straight into a studio</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {[
                { label: "Journal & Conference Matcher", to: "#/publishing" },
                { label: "Gemini Faculty Interview Prep", to: "#/faculty" },
                { label: "Disclosure-Driven Funding", to: "#/funding" },
                { label: "Unified Classical ML Explorer", to: "#/explore" },
                { label: "Academic Blogs & Circles", to: "#/blogs" },
              ].map((item) => (
                <li key={item.to} className="border-b border-[var(--rule)] last:border-0">
                  <a
                    href={item.to}
                    className="flex min-h-11 items-center justify-between gap-2 text-[var(--ink)] hover:text-[var(--oxford)]"
                  >
                    <span>{item.label}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--gold)]" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}

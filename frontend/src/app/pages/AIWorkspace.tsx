import { ArrowRight, BookOpen, FlaskConical, Sparkles } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { AcademicTools } from "../components/AcademicInsights";

export default function AIWorkspace() {
  return (
    <main className="overflow-x-hidden">
      <PageIntro index="AI" kicker="ACADEMIC ADVISORY WORKSPACE" title={<>A thoughtful partner.<br /><em>For your next step.</em></>} lede="Choose a focused assistant for study guidance, research matches, cited resources, or upcoming deadlines. Each tool connects back to the academic catalogue." />
      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 pb-20 sm:px-6 md:px-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <div className="mb-5 flex items-center gap-2 text-sm"><Sparkles className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><h2 className="!text-2xl">How can we help you move forward?</h2></div>
          <AcademicTools />
          <div className="mt-8 border border-[var(--rule)] p-6">
            <h2 className="!text-2xl">From a question to your next opportunity</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">{[
              ["01", "Bring your context", "Start with your interests, background, or academic question."],
              ["02", "Explore the guidance", "Read recommendations and inspect their cited catalogue sources."],
              ["03", "Take an informed step", "Open a listing, save an opportunity, or review application requirements."],
            ].map(([n, title, copy]) => <div key={n}><div className="text-xs text-[var(--ink-soft)]">{n}</div><h3 className="mt-3 !text-xl">{title}</h3><p className="mt-2 !text-sm text-[var(--ink-soft)]">{copy}</p></div>)}</div>
          </div>
        </section>
        <aside className="min-w-0 space-y-5">
          <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-6"><BookOpen className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" /><h2 className="mt-4 !text-2xl">Guidance you can evaluate.</h2><p className="mt-3 !text-sm text-[var(--ink-soft)]">Recommendations may be generated with deterministic heuristics or an optional language model. They are suggestions, not verified academic conclusions.</p><p className="mt-3 !text-sm text-[var(--ink-soft)]">Check original sources, eligibility, and official deadlines before applying. Your current conversation stays within its tool session.</p><a href="#/resources" className="mt-4 inline-flex min-h-11 items-center gap-3 text-sm underline underline-offset-4">Explore source materials<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a></div>
          <div className="border border-dashed border-[var(--rule-strong)] p-6"><div className="flex items-center gap-2 text-xs text-[var(--ink-soft)]"><FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />FUTURE CONCEPTS</div><h2 className="mt-4 !text-2xl">The next research chapter</h2><ul className="mt-4 space-y-3 text-sm">{["Research Idea Assistant", "Research Question Generator", "Journal Fit Assistant", "Funding Navigator", "Faculty Research Copilot"].map(t => <li key={t} className="border-b border-[var(--rule)] pb-2">{t}</li>)}</ul><p className="mt-4 !text-sm text-[var(--ink-soft)]">Not currently operational. These experiences require additional product work, verified data sources, and backend support.</p></div>
        </aside>
      </div>
    </main>
  );
}

import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Coins,
  Compass,
  FileText,
  GraduationCap,
  MessagesSquare,
  Microscope,
  UserCheck,
} from "lucide-react";
import { BezelCard, PillLink } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const LIVE_AI_TOOLS = [
  {
    category: "Advisory",
    title: "Academic Counsellor",
    description:
      "Discuss your study goals and receive cited recommendations across programmes and scholarships.",
    href: "#/counsellor",
    cta: "Open Counsellor",
    variant: "primary" as const,
    Icon: GraduationCap,
  },
  {
    category: "Advisory",
    title: "Research Matchmaker",
    description:
      "Review open research projects ranked against your academic profile with transparent fit notes.",
    href: "#/research/matchmaker",
    cta: "Open Matchmaker",
    variant: "primary" as const,
    Icon: Microscope,
  },
  {
    category: "Advisory",
    title: "Archive Librarian",
    description:
      "Ask focused research questions and inspect answers linked directly to downloadable library files.",
    href: "#/resources/librarian",
    cta: "Ask Librarian",
    variant: "primary" as const,
    Icon: BookOpen,
  },
  {
    category: "Advisory",
    title: "Deadline Sentinel",
    description:
      "Track closing programmes, scholarships, webinars, and manuscript milestones in one weekly bulletin.",
    href: "#/digest",
    cta: "View Deadlines",
    variant: "primary" as const,
    Icon: CalendarClock,
  },
  {
    category: "Studio",
    title: "Journal & Conference Studio",
    description:
      "Match your draft to curated venues, generate a 7-milestone roadmap, and polish cover letters.",
    href: "#/publishing",
    cta: "Open Publishing Studio",
    variant: "accent" as const,
    Icon: FileText,
  },
  {
    category: "Studio",
    title: "AI Faculty Interview Simulator",
    description:
      "Rehearse academic interviews grounded in a professor's published papers and receive structured feedback.",
    href: "#/faculty",
    cta: "Practice Interviews",
    variant: "accent" as const,
    Icon: UserCheck,
  },
];

const COMPANION_HUBS = [
  {
    title: "Unified Research Explorer",
    detail: "Search universities, labs, faculty, and open projects in natural language.",
    href: "#/explore",
    Icon: Compass,
  },
  {
    title: "Research Funding Navigator",
    detail: "Inspect research campaigns with disclosure ratings, budgets, and milestones.",
    href: "#/funding",
    Icon: Coins,
  },
  {
    title: "Academic Blogs & Circles",
    detail: "Read field notes and discussion threads shared by researchers and faculty.",
    href: "#/blogs",
    Icon: MessagesSquare,
  },
];

export default function AIWorkspace() {
  const reduceMotion = useReducedMotion();

  return (
    <main className="overflow-x-hidden pb-28">
      <PageIntro
        index="AI Hub"
        kicker="Research Assistants & Studios"
        title="Thoughtful tools for every research milestone."
        lede="Prepare for interviews, match manuscripts to venues, track deadlines, and explore cited sources."
      />

      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 md:px-10 space-y-12">
        {/* Spacious 2-column Double-Bezel grid for all 6 live AI tools */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="grid gap-6 md:grid-cols-2"
        >
          {LIVE_AI_TOOLS.map(({ category, title, description, href, cta, variant, Icon }) => (
            <BezelCard key={title} interactive innerClassName="flex flex-col p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] text-[var(--oxford)]">
                  <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]">
                  {category}
                </span>
              </div>

              <h2 className="mt-5 !text-xl font-semibold text-[var(--ink)]">{title}</h2>
              <p className="mt-2 max-w-[48ch] flex-1 !text-sm leading-relaxed text-[var(--ink-soft)]">
                {description}
              </p>

              <div className="mt-6 pt-2">
                <PillLink href={href} variant={variant}>
                  {cta}
                </PillLink>
              </div>
            </BezelCard>
          ))}
        </motion.div>

        {/* Secondary asymmetric band: companion hubs + transparent verification note */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <BezelCard innerClassName="p-6 sm:p-8">
            <h2 className="!text-xl font-semibold text-[var(--ink)]">More live research workspaces</h2>
            <p className="mt-1.5 !text-sm text-[var(--ink-soft)]">
              Continue from advisory guidance straight into discovery, funding, and community discussion.
            </p>
            <ul className="mt-5 divide-y divide-[var(--rule)]">
              {COMPANION_HUBS.map(({ title, detail, href, Icon }) => (
                <li key={href}>
                  <a
                    href={href}
                    className="group flex items-center justify-between gap-4 py-4 transition-colors hover:text-[var(--oxford)]"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-deep)] text-[var(--oxford)]">
                        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink)] group-hover:text-[var(--oxford)]">
                          {title}
                        </div>
                        <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{detail}</p>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[var(--ink-faint)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:text-[var(--oxford)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </BezelCard>

          <BezelCard innerClassName="flex flex-col p-6 sm:p-8">
            <h2 className="!text-xl font-semibold text-[var(--ink)]">Guidance you can verify</h2>
            <p className="mt-3 !text-sm leading-relaxed text-[var(--ink-soft)]">
              Every recommendation connects back to live programme listings, curated venue records, faculty publications, or downloadable library files so you can check the source directly.
            </p>
            <p className="mt-3 !text-sm leading-relaxed text-[var(--ink-soft)]">
              Always confirm official eligibility requirements, submission formatting rules, and final deadlines before submitting an application or manuscript.
            </p>
            <div className="mt-auto pt-6">
              <PillLink href="#/resources" variant="ghost">
                Browse source library
              </PillLink>
            </div>
          </BezelCard>
        </div>
      </section>
    </main>
  );
}

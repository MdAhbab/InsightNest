import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Search } from "lucide-react";
import heroLabPhoto from "../../assets/research-collaboration.png";
import { roleHome, useSession } from "../providers/SessionProvider";
import { fmtDate } from "../api/format";
import { PROTOTYPE_MODE } from "../api/prototype";
import PrototypeLanding from "./PrototypeLanding";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  programsList,
  researchList,
  ResearchProjectDto,
  ScholarshipDto,
  scholarshipsList,
  universitiesList,
  UniversityDto,
} from "../api/endpoints";

const OPPORTUNITY_TABS = ["Universities", "Research", "Scholarships"] as const;
type OpportunityTab = (typeof OPPORTUNITY_TABS)[number];

const HERO_JUMP_LINKS = [
  { label: "Browse universities", href: "#/universities" },
  { label: "Meet faculty", href: "#/faculty" },
  { label: "Explore funding", href: "#/funding" },
] as const;

const EASE_FLUID = [0.32, 0.72, 0, 1] as const;

type OpportunityCardItem = {
  key: string | number;
  href: string;
  eyebrow: string;
  badge?: string;
  title: string;
  description: string;
  footnote?: string;
  cta: string;
};

export default function Home() {
  if (PROTOTYPE_MODE) return <PrototypeLanding />;
  return <LiveHome />;
}

function LiveHome() {
  const { session } = useSession();
  const reduceMotion = useReducedMotion();

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<OpportunityTab>("Universities");

  const [universities, setUniversities] = useState<UniversityDto[]>([]);
  const [research, setResearch] = useState<ResearchProjectDto[]>([]);
  const [scholarships, setScholarships] = useState<ScholarshipDto[]>([]);
  const [counts, setCounts] = useState<{ research: number | null; programs: number | null }>({
    research: null,
    programs: null,
  });
  const [loading, setLoading] = useState(true);
  const [failedTabs, setFailedTabs] = useState<OpportunityTab[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      universitiesList({ size: 3 }),
      researchList({ size: 3, status: "OPEN" }),
      scholarshipsList({ size: 3 }),
      programsList({ size: 1 }),
    ]);

    const errors: OpportunityTab[] = [];
    if (results[0].status === "fulfilled") setUniversities(results[0].value.content);
    else errors.push("Universities");

    if (results[1].status === "fulfilled") setResearch(results[1].value.content);
    else errors.push("Research");

    if (results[2].status === "fulfilled") setScholarships(results[2].value.content);
    else errors.push("Scholarships");

    setCounts({
      research: results[1].status === "fulfilled" ? results[1].value.page.totalElements : null,
      programs: results[3].status === "fulfilled" ? results[3].value.page.totalElements : null,
    });
    setFailedTabs(errors);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    window.location.hash = cleaned ? `#/explore?q=${encodeURIComponent(cleaned)}` : "#/explore";
  };

  const viewAllHref =
    tab === "Universities" ? "#/universities" : tab === "Research" ? "#/research" : "#/scholarships";

  const activeItems: OpportunityCardItem[] =
    tab === "Universities"
      ? universities.slice(0, 3).map((u) => ({
          key: u.id,
          href: `#/universities/${u.id}`,
          eyebrow: [u.city, u.country].filter(Boolean).join(", ") || "University",
          badge: u.ranking != null ? `Rank #${u.ranking}` : undefined,
          title: u.name,
          description:
            u.description || "Explore degree programs, active labs, and personalized recommendations.",
          cta: "View university",
        }))
      : tab === "Research"
        ? research.slice(0, 3).map((project) => ({
            key: project.id,
            href: `#/research/${project.id}`,
            eyebrow: project.field || "Open research",
            badge:
              project.openings != null
                ? `${project.openings} ${project.openings === 1 ? "opening" : "openings"}`
                : undefined,
            title: project.title,
            description:
              project.description || "Review project goals, skills, and how to connect with the lab.",
            footnote:
              [project.pi ?? project.createdBy?.fullName, project.institution ?? project.lab]
                .filter(Boolean)
                .join(" · ") || "Research team",
            cta: "View project",
          }))
        : scholarships.slice(0, 3).map((s) => ({
            key: s.id,
            href: `#/scholarships/${s.id}`,
            eyebrow: s.level || s.region || "Scholarship",
            badge: s.deadline ? `Due ${fmtDate(s.deadline)}` : undefined,
            title: s.title,
            description:
              s.eligibility ||
              s.description ||
              "Review eligibility criteria, grant details, and how to apply.",
            footnote: s.funder || s.region || "Funding award",
            cta: "View scholarship",
          }));

  return (
    <main className="overflow-x-hidden bg-[var(--paper)] text-[var(--ink)]">
      {/* Section 1: Asymmetric Split Hero (fits cleanly in 1280x800 viewport) */}
      <section className="mx-auto max-w-[1280px] px-5 pt-24 pb-16 sm:px-8 lg:pt-24 lg:pb-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EASE_FLUID }}
            className="min-w-0 lg:col-span-6"
          >
            <h1 className="max-w-[16ch] text-4xl font-bold leading-[1.06] tracking-[-0.035em] text-[var(--ink)] sm:text-5xl lg:text-[3.35rem]">
              Find your lab, mentor, and funding in one place.
            </h1>

            <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-[var(--ink-soft)] sm:text-[1.0625rem]">
              Search universities, read faculty work, practice interviews, and discover open research built for scholars.
            </p>

            <form
              onSubmit={submitSearch}
              className="mt-7 rounded-full bg-[var(--bezel-shell)] p-1.5 shadow-[inset_0_0_0_1px_var(--rule)] transition-shadow duration-300 focus-within:shadow-[inset_0_0_0_1.5px_var(--oxford)]"
            >
              <div className="flex items-center gap-2 rounded-full bg-[var(--paper-raised)] py-1.5 pl-4 pr-1.5 shadow-[var(--bezel-shadow)]">
                <Search className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.65} aria-hidden="true" />
                <label htmlFor="home-unified-search" className="sr-only">
                  Search universities, labs, professors, and research
                </label>
                <input
                  id="home-unified-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search universities, labs, or topics..."
                  className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:outline-none sm:text-[0.95rem]"
                />
                <PillButton type="submit" variant="accent" withIcon={false} className="shrink-0">
                  Search
                </PillButton>
              </div>
            </form>

            <nav aria-label="Quick links" className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-[var(--ink-soft)]">
              {HERO_JUMP_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="group inline-flex items-center gap-1.5 transition-colors duration-300 hover:text-[var(--oxford)]"
                >
                  <span>{link.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" strokeWidth={1.65} aria-hidden="true" />
                </a>
              ))}
            </nav>
          </motion.div>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: reduceMotion ? 0 : 0.1, ease: EASE_FLUID }}
            className="min-w-0 lg:col-span-6"
          >
            <div className="bezel-outer rounded-[26px]">
              <div className="bezel-inner overflow-hidden rounded-[20px] p-0">
                <img
                  src={heroLabPhoto}
                  alt="University researchers collaborating together over experimental results in a daylight laboratory"
                  className="aspect-[4/3] w-full rounded-[20px] object-cover"
                  loading="eager"
                  decoding="async"
                />
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Asymmetric 4-Cell Bento Grid */}
      <section className="mx-auto max-w-[1280px] px-5 py-24 sm:px-8">
        <div className="max-w-[52ch]">
          <h2 className="text-3xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-4xl">
            Every step of your academic path, connected.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[var(--ink-soft)]">
            Move calmly from discovering a lab to meeting mentors, securing funding, and publishing your findings.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-12">
          <motion.a
            href="#/faculty"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, ease: EASE_FLUID }}
            className="group block md:col-span-7"
          >
            <BezelCard
              interactive
              className="h-full"
              innerClassName="flex h-full flex-col justify-between p-7 sm:p-9 !bg-[linear-gradient(135deg,color-mix(in_srgb,var(--oxford)_11%,var(--paper-raised)),color-mix(in_srgb,var(--oxford)_3%,var(--paper-raised)))]"
            >
              <div>
                <h3 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
                  Faculty Reading &amp; Mock Interviews
                </h3>
                <p className="mt-3 max-w-[48ch] text-sm leading-relaxed text-[var(--ink-soft)] sm:text-[0.95rem]">
                  Read a professor&apos;s key papers to unlock direct messaging, then rehearse focused mock interviews based on their work.
                </p>
              </div>
              <div className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[var(--oxford)]">
                <span>Open faculty hub</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.65} aria-hidden="true" />
              </div>
            </BezelCard>
          </motion.a>

          <motion.a
            href="#/funding"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: reduceMotion ? 0 : 0.06, ease: EASE_FLUID }}
            className="group block md:col-span-5"
          >
            <BezelCard interactive className="h-full" innerClassName="flex h-full flex-col justify-between p-7 sm:p-9">
              <div>
                <h3 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
                  Transparent Research Funding
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)] sm:text-[0.95rem]">
                  Review clear budgets, request confidential technical dossiers when needed, and support real project milestones.
                </p>
              </div>
              <div className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)] transition-colors group-hover:text-[var(--oxford)]">
                <span>View funding campaigns</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.65} aria-hidden="true" />
              </div>
            </BezelCard>
          </motion.a>

          <motion.a
            href="#/publishing"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: reduceMotion ? 0 : 0.1, ease: EASE_FLUID }}
            className="group block md:col-span-5"
          >
            <BezelCard interactive className="h-full" innerClassName="flex h-full flex-col justify-between p-7 sm:p-9">
              <div>
                <h3 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
                  Journal &amp; Conference Matcher
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)] sm:text-[0.95rem]">
                  Match your manuscript abstract to strong target venues and build a step-by-step submission plan.
                </p>
                <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--rule)] pt-5">
                  <div>
                    <div className="tabular text-2xl font-bold tracking-tight text-[var(--ink)]">
                      {loading ? "..." : counts.research != null ? counts.research.toLocaleString() : "Open"}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-soft)]">Active research projects</div>
                  </div>
                  <div>
                    <div className="tabular text-2xl font-bold tracking-tight text-[var(--ink)]">
                      {loading ? "..." : counts.programs != null ? counts.programs.toLocaleString() : "Global"}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-soft)]">Academic programs</div>
                  </div>
                </div>
              </div>
              <div className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)] transition-colors group-hover:text-[var(--oxford)]">
                <span>Open publishing studio</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.65} aria-hidden="true" />
              </div>
            </BezelCard>
          </motion.a>

          <motion.a
            href="#/blogs"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6, delay: reduceMotion ? 0 : 0.14, ease: EASE_FLUID }}
            className="group block md:col-span-7"
          >
            <BezelCard interactive className="h-full" innerClassName="flex h-full flex-col justify-between p-7 sm:p-9 !bg-[var(--paper-deep)]">
              <div>
                <h3 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
                  Academic Blogs &amp; Community
                </h3>
                <p className="mt-3 max-w-[48ch] text-sm leading-relaxed text-[var(--ink-soft)] sm:text-[0.95rem]">
                  Read lab notes written by active investigators, follow researchers in your field, and join focused discussions.
                </p>
              </div>
              <div className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)] transition-colors group-hover:text-[var(--oxford)]">
                <span>Read academic blogs</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.65} aria-hidden="true" />
              </div>
            </BezelCard>
          </motion.a>
        </div>
      </section>

      {/* Section 3: Live Opportunity Desk */}
      <section className="border-t border-[var(--rule)] py-24">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <div className="max-w-[52ch]">
            <h2 className="text-3xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-4xl">
              Live opportunities
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--ink-soft)]">
              Explore active institutions, open lab roles, and current funding awards across the catalogue.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Opportunity categories"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1"
            >
              {OPPORTUNITY_TABS.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  id={`home-tab-${item.toLowerCase()}`}
                  aria-selected={tab === item}
                  aria-controls="home-opportunity-panel"
                  onClick={() => setTab(item)}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition-all duration-300 ${
                    tab === item
                      ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <a href={viewAllHref} className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)]">
              <span>View all</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.65} aria-hidden="true" />
            </a>
          </div>

          <div id="home-opportunity-panel" role="tabpanel" aria-labelledby={`home-tab-${tab.toLowerCase()}`} className="mt-8">
            {loading ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3" role="status" aria-label="Loading opportunities">
                {[0, 1, 2].map((i) => (
                  <BezelCard key={i}>
                    <div className="space-y-4 motion-safe:animate-pulse">
                      <div className="h-4 w-24 rounded-full bg-[var(--paper-deep)]" />
                      <div className="h-6 w-4/5 rounded-lg bg-[var(--paper-deep)]" />
                      <div className="h-12 w-full rounded-lg bg-[var(--paper-deep)]" />
                      <div className="h-4 w-1/3 rounded-full bg-[var(--paper-deep)] pt-4" />
                    </div>
                  </BezelCard>
                ))}
              </div>
            ) : failedTabs.includes(tab) ? (
              <CleanEmptyState
                title={`Could not load ${tab.toLowerCase()} right now`}
                description="Please check your connection and try refreshing the list."
                action={
                  <PillButton onClick={load} variant="ghost">
                    Try again
                  </PillButton>
                }
              />
            ) : activeItems.length === 0 ? (
              <CleanEmptyState
                title={`No ${tab.toLowerCase()} listed yet`}
                description="Check back soon or switch categories to explore other active listings."
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {activeItems.map((item) => (
                  <a key={item.key} href={item.href} className="group block h-full">
                    <BezelCard interactive className="h-full" innerClassName="flex h-full flex-col p-6">
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--ink-faint)]">
                        <span className="truncate">{item.eyebrow}</span>
                        {item.badge && (
                          <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)] tabular">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-3 text-xl font-semibold tracking-tight text-[var(--ink)] transition-colors group-hover:text-[var(--oxford)]">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                        {item.description}
                      </p>
                      {item.footnote && (
                        <div className="mt-4 truncate text-xs text-[var(--ink-faint)]">{item.footnote}</div>
                      )}
                      <div className="mt-auto flex items-center gap-1.5 pt-6 text-sm font-semibold text-[var(--oxford)]">
                        <span>{item.cta}</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.65} aria-hidden="true" />
                      </div>
                    </BezelCard>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 4: Calm Closing CTA Band */}
      <section className="mx-auto max-w-[1280px] px-5 pt-8 pb-28 sm:px-8">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.65, ease: EASE_FLUID }}
          className="mx-auto max-w-[920px]"
        >
          <BezelCard innerClassName="px-7 py-14 text-center sm:px-14 sm:py-16 !bg-[radial-gradient(ellipse_80%_70%_at_50%_0%,color-mix(in_srgb,var(--oxford)_9%,var(--paper-raised)),var(--paper-raised)_72%)]">
            <h2 className="mx-auto max-w-[20ch] text-3xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-4xl">
              Ready to find your next research home?
            </h2>
            <p className="mx-auto mt-4 max-w-[46ch] text-base leading-relaxed text-[var(--ink-soft)]">
              Save universities, prepare for faculty conversations, and track every application in one calm workspace.
            </p>
            <div className="mt-8 flex justify-center">
              <PillLink href={session.signedIn ? roleHome(session.role) : "#/register"} variant="accent">
                {session.signedIn ? "Open your workspace" : "Create your free account"}
              </PillLink>
            </div>
          </BezelCard>
        </motion.div>
      </section>
    </main>
  );
}

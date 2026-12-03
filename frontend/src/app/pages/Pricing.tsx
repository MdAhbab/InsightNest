import { useState } from "react";
import {
  ArrowRight,
  Building2,
  Calculator,
  Check,
  Compass,
  FlaskConical,
  GraduationCap,
  Landmark,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";

type BillingCycle = "monthly" | "annual";

const FUNDING_PRESETS = [
  { label: "Micro-grant", amount: 2500 },
  { label: "Pilot lab study", amount: 10000 },
  { label: "Fieldwork grant", amount: 25000 },
  { label: "Multi-year R&D", amount: 75000 },
] as const;

const CLOSED_LOOP = [
  {
    step: "01",
    label: "Discover",
    title: "Local Classical ML Search",
    note: "Universities, labs, faculty & open research ranked locally with TF-IDF + BM25.",
    href: "#/explore",
  },
  {
    step: "02",
    label: "Prepare",
    title: "Reading Gate & AI Interview",
    note: "Study uploaded papers and practice with a grounded faculty interview simulator.",
    href: "#/faculty",
  },
  {
    step: "03",
    label: "Connect",
    title: "Blogs, Follows & Peer Q&A",
    note: "Publish lab notes, follow researchers, and resolve methodology questions.",
    href: "#/blogs",
  },
  {
    step: "04",
    label: "Fund",
    title: "Disclosure-Driven Grants",
    note: "Transparent 0–100% disclosure meters, milestone tranches, and NDA dossiers.",
    href: "#/funding",
  },
  {
    step: "05",
    label: "Publish",
    title: "Venue Matcher & Planner",
    note: "Match journals & conferences, schedule 7 milestones, and audit manuscripts.",
    href: "#/publishing",
  },
] as const;

const TRANSPARENCY_FAQ = [
  {
    q: "Why is university, lab, and faculty discovery completely free?",
    a: "Core search and personalized recommendations run on InsightNest's local Classical ML engine (TF-IDF + BM25) with near-zero marginal serving cost. Charging students to search slows down academic mobility and network effects.",
  },
  {
    q: "How does student-friendly regional pricing work for Researcher Pro?",
    a: "Standard Researcher Pro is $9/month ($7/month billed annually) to sustainably cover live Gemini API token costs. Verified students and early-career researchers in South Asia and emerging research ecosystems qualify for purchasing-power-adjusted regional rates.",
  },
  {
    q: "When is the 5% research funding platform fee charged?",
    a: "Researchers pay $0 upfront to publish projects, budgets, disclosure items, and lab reports. The 5% platform fee applies solely when pledges are successfully funded and released (standard payment gateway fees apply separately).",
  },
  {
    q: "How do universities, labs, and corporate R&D sponsors onboard?",
    a: "Institutional and sponsor plans are scoped by department count, RFP volume, and NDA dossier seats. Reach out through the partnerships desk and our team configures a verified portal within one working day.",
  },
] as const;

function fmtUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function Pricing() {
  const { session } = useSession();
  const toast = useToast();

  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [fundedAmount, setFundedAmount] = useState<number>(10000);

  const proMonthlyPrice = billing === "monthly" ? 9 : 7;
  const platformFee = Math.round(fundedAmount * 0.05);
  const researcherPayout = fundedAmount - platformFee;

  const clampFunding = (raw: number) => {
    if (Number.isNaN(raw)) return 500;
    return Math.min(100000, Math.max(500, Math.round(raw / 500) * 500));
  };

  return (
    <main className="pb-28">
      <PageIntro
        index="09"
        kicker="PLANS & SUSTAINABLE RESEARCH MODEL"
        title={<>Free discovery for every scholar. Aligned economics as research scales.</>}
        lede="InsightNest runs a transparent 3-pillar hybrid model: local classical ML search stays free forever, Researcher Pro covers live Gemini AI compute, and funding only earns when your project gets backed."
        meta="3-PILLAR HYBRID MODEL · $0 UPFRONT FOR SCHOLARS"
      />

      {/* Pillar Overview Ribbon */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-10">
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-px border border-[var(--rule-strong)]"
          style={{ background: "var(--rule)" }}
        >
          {[
            {
              index: "PILLAR I",
              title: "5% Research Funding Take-Rate",
              copy: "$0 upfront to list projects & disclosures; transparent 5% fee only when funding is successfully pledged.",
              accent: "var(--moss)",
            },
            {
              index: "PILLAR II",
              title: "Freemium Researcher Pro",
              copy: "Free local Classical ML discovery forever; $9/mo Pro funds unlimited live Gemini interviews & manuscript reviews.",
              accent: "var(--gold)",
            },
            {
              index: "PILLAR III",
              title: "Institutional & Sponsor SaaS",
              copy: "Annual B2B/B2I portals for universities, verified labs, foundations, and corporate R&D sponsors.",
              accent: "var(--oxford)",
            },
          ].map((pillar) => (
            <div
              key={pillar.index}
              className="p-6"
              style={{ background: "var(--paper-raised)" }}
            >
              <div className="mono" style={{ color: pillar.accent, fontSize: 10 }}>
                {pillar.index}
              </div>
              <h2 className="serif mt-2" style={{ fontSize: "1.25rem", lineHeight: 1.25 }}>
                {pillar.title}
              </h2>
              <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
                {pillar.copy}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Billing Toggle + 4-Tier Grid */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 py-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--rule)]">
          <div>
            <div className="section-index">01 · PLANS &amp; ACCESS</div>
            <h2 className="serif mt-2" style={{ fontSize: "clamp(1.6rem, 3vw, 2.35rem)" }}>
              Choose the folio that fits your stage.
            </h2>
          </div>

          <div
            className="inline-flex items-center p-1 border border-[var(--rule-strong)]"
            style={{ background: "var(--paper-raised)" }}
            role="group"
            aria-label="Researcher Pro billing cycle"
          >
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              aria-pressed={billing === "monthly"}
              className="px-4 py-2 text-xs mono transition-colors"
              style={{
                background: billing === "monthly" ? "var(--ink)" : "transparent",
                color: billing === "monthly" ? "var(--paper)" : "var(--ink-soft)",
              }}
            >
              Monthly ($9/mo)
            </button>
            <button
              type="button"
              onClick={() => setBilling("annual")}
              aria-pressed={billing === "annual"}
              className="px-4 py-2 text-xs mono transition-colors"
              style={{
                background: billing === "annual" ? "var(--ink)" : "transparent",
                color: billing === "annual" ? "var(--paper)" : "var(--ink-soft)",
              }}
            >
              Academic Year ($7/mo)
            </button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
          {/* Tier 1: Free Scholar & Learner */}
          <article
            className="flex flex-col border border-[var(--rule-strong)] p-6 sm:p-7"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="mono" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                TIER 01 · OPEN ACCESS
              </span>
              <GraduationCap className="h-4 w-4 shrink-0" style={{ color: "var(--oxford)" }} aria-hidden="true" />
            </div>

            <h3 className="serif mt-4" style={{ fontSize: "1.5rem" }}>
              Free Scholar &amp; Learner
            </h3>
            <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
              Everything needed to discover labs, prepare thoughtfully, and join scholarly conversations.
            </p>

            <div className="mt-6 pb-5 border-b border-[var(--rule)]">
              <div className="flex items-baseline gap-2">
                <span className="serif tabular" style={{ fontSize: "2.65rem", lineHeight: 1 }}>
                  $0
                </span>
                <span className="mono" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                  FOREVER · NO CARD
                </span>
              </div>
            </div>

            <ul className="mt-5 space-y-3 text-sm flex-1" style={{ color: "var(--ink-soft)" }}>
              {[
                "Unlimited local Classical ML search (universities, labs, faculty, research)",
                "Personalized university recommendations (TF-IDF + BM25)",
                "Faculty prerequisite reading gate & direct professor DMs",
                "Academic blogs, follow graph & peer Q&A forums",
                "Basic Journal & Conference Fit Matcher",
                "2 monthly trials of AI Interview & Submission Planner",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--moss)" }} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <a
              href={session.signedIn ? "#/explore" : "#/register"}
              className="btn-ink mt-7 w-full justify-center"
            >
              <span>{session.signedIn ? "Open Classical ML Explore" : "Create free folio"}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </article>

          {/* Tier 2: Researcher Pro */}
          <article
            className="flex flex-col border-2 p-6 sm:p-7 relative"
            style={{
              background: "color-mix(in srgb, var(--gold) 6%, var(--paper-raised))",
              borderColor: "var(--gold)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="mono px-2 py-0.5 border"
                style={{
                  borderColor: "var(--gold)",
                  color: "var(--gold)",
                  fontSize: 10,
                }}
              >
                TIER 02 · RESEARCHER PRO
              </span>
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: "var(--gold)" }} aria-hidden="true" />
            </div>

            <h3 className="serif mt-4" style={{ fontSize: "1.5rem" }}>
              Researcher Pro
            </h3>
            <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
              Built for graduate applicants, PhD candidates, and active authors using live Gemini AI tooling.
            </p>

            <div className="mt-6 pb-5 border-b border-[var(--rule-strong)]">
              <div className="flex items-baseline gap-2">
                <span className="serif tabular" style={{ fontSize: "2.65rem", lineHeight: 1 }}>
                  ${proMonthlyPrice}
                </span>
                <span className="mono" style={{ color: "var(--ink-soft)", fontSize: 10 }}>
                  / MONTH {billing === "annual" ? "(BILLED $84/YR)" : ""}
                </span>
              </div>
              <div className="mt-2 mono" style={{ color: "var(--gold)", fontSize: 10 }}>
                STUDENT-FRIENDLY REGIONAL PPP PRICING AVAILABLE
              </div>
            </div>

            <ul className="mt-5 space-y-3 text-sm flex-1" style={{ color: "var(--ink)" }}>
              {[
                "Everything in Free Scholar & Learner",
                "Unlimited Gemini AI Faculty Interview Simulations grounded in lab uploads",
                "Full Manuscript Submission Planner (7-milestone schedules + Sentinel alerts)",
                "AI Reviewer Critique, Abstract Optimizer, Cover Letter & Rebuttal Toolkit",
                "Prepared-Candidate readiness briefs attachable to faculty outreach",
                "Priority venue-scope gap & lab-fit insights",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--gold)" }} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 space-y-2.5">
              <button
                type="button"
                onClick={() =>
                  toast(
                    "Researcher Pro is included during the open v2 preview — explore the Publishing Hub & Faculty Simulator now.",
                    "ok"
                  )
                }
                className="btn-ink btn-gold w-full justify-center"
              >
                <span>Start Researcher Pro</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
              <a
                href="#/publishing"
                className="block text-center mono hover:underline"
                style={{ color: "var(--ink-soft)", fontSize: 10 }}
              >
                TRY THE PUBLISHING TOOLKIT →
              </a>
            </div>
          </article>

          {/* Tier 3: Transparent Research Funding */}
          <article
            className="flex flex-col border border-[var(--rule-strong)] p-6 sm:p-7"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="mono" style={{ color: "var(--moss)", fontSize: 10 }}>
                TIER 03 · GRANT FUNDING
              </span>
              <FlaskConical className="h-4 w-4 shrink-0" style={{ color: "var(--moss)" }} aria-hidden="true" />
            </div>

            <h3 className="serif mt-4" style={{ fontSize: "1.5rem" }}>
              Transparent Research Funding
            </h3>
            <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
              Direct science micro-grants and milestone-backed pledges driven by verified disclosure scores.
            </p>

            <div className="mt-6 pb-5 border-b border-[var(--rule)]">
              <div className="flex items-baseline gap-2">
                <span className="serif tabular" style={{ fontSize: "2.65rem", lineHeight: 1, color: "var(--moss)" }}>
                  5%
                </span>
                <span className="mono" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                  ON FUNDED PROJECTS ONLY
                </span>
              </div>
              <div className="mt-2 mono" style={{ color: "var(--moss)", fontSize: 10 }}>
                $0 UPFRONT FOR RESEARCHERS
              </div>
            </div>

            <ul className="mt-5 space-y-3 text-sm flex-1" style={{ color: "var(--ink-soft)" }}>
              {[
                "Free to publish research campaigns & itemized budgets",
                "Automated 0–100% Disclosure Meter builds instant funder credibility",
                "Phased disclosure with 1-click platform NDA for patentable work",
                "Direct micro-grants or milestone-unlocked release tranches",
                "Structured 30–60 day Lab Report updates for every backer",
                "95% of funded capital goes directly to the research team",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--moss)" }} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <a href="#/funding" className="btn-ink mt-7 w-full justify-center">
              <span>Explore funding hub</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </article>

          {/* Tier 4: Universities, Labs & Corporate R&D Sponsors */}
          <article
            className="flex flex-col border border-[var(--rule-strong)] p-6 sm:p-7"
            style={{ background: "var(--paper-deep)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="mono" style={{ color: "var(--oxford)", fontSize: 10 }}>
                TIER 04 · B2B / B2I SAAS
              </span>
              <Building2 className="h-4 w-4 shrink-0" style={{ color: "var(--oxford)" }} aria-hidden="true" />
            </div>

            <h3 className="serif mt-4" style={{ fontSize: "1.5rem" }}>
              Universities, Labs &amp; R&amp;D Sponsors
            </h3>
            <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
              Institutional pipelines for graduate departments and corporate or philanthropic research sponsors.
            </p>

            <div className="mt-6 pb-5 border-b border-[var(--rule-strong)]">
              <div className="flex items-baseline gap-2">
                <span className="serif" style={{ fontSize: "2.4rem", lineHeight: 1 }}>
                  Custom
                </span>
                <span className="mono" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                  ANNUAL LICENSE
                </span>
              </div>
              <div className="mt-2 mono" style={{ color: "var(--oxford)", fontSize: 10 }}>
                UNIVERSITIES · FOUNDATIONS · BIOTECH &amp; TECH R&amp;D
              </div>
            </div>

            <ul className="mt-5 space-y-3 text-sm flex-1" style={{ color: "var(--ink-soft)" }}>
              {[
                "Verified university & department portals with featured lab spotlights",
                "Pre-vetted applicant pipelines (candidates who passed reading gates & prep)",
                "Targeted RFP & research funding challenge hosting",
                "Private NDA technical dossier access across high-disclosure labs",
                "Applicant-interest analytics & international cohort insights",
                "Dedicated onboarding & institutional compliance support",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "var(--oxford)" }} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <a
              href="#/contact"
              className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-3 px-5 text-xs mono transition-opacity hover:opacity-90"
              style={{
                background: "var(--oxford)",
                color: "var(--paper)",
              }}
            >
              <span>Contact partnerships</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </article>
        </div>
      </section>

      {/* Interactive Research Funding Calculator */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 py-14">
        <div
          className="border border-[var(--rule-strong)] p-6 sm:p-10 grid grid-cols-12 gap-8 lg:gap-12"
          style={{ background: "var(--paper-raised)" }}
        >
          <div className="col-span-12 lg:col-span-6 space-y-6">
            <div className="flex items-center gap-2.5">
              <Calculator className="h-4 w-4 shrink-0" style={{ color: "var(--gold)" }} aria-hidden="true" />
              <span className="section-index">02 · FUNDING FEE CALCULATOR</span>
            </div>

            <h2 className="serif" style={{ fontSize: "clamp(1.65rem, 3vw, 2.4rem)", lineHeight: 1.15 }}>
              Model your exact researcher payout before you launch.
            </h2>

            <p className="text-sm max-w-[54ch]" style={{ color: "var(--ink-soft)" }}>
              Listing a campaign, publishing your disclosure checklist, and uploading lab reports cost{" "}
              <strong style={{ color: "var(--ink)" }}>$0 upfront</strong>. Slide to inspect the exact split between
              researcher capital (95%) and InsightNest&apos;s transparent 5% platform fee.
            </p>

            {/* Quick Presets */}
            <div>
              <div className="mono mb-2.5" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                TYPICAL GRANT BENCHMARKS
              </div>
              <div className="flex flex-wrap gap-2">
                {FUNDING_PRESETS.map((preset) => {
                  const active = fundedAmount === preset.amount;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setFundedAmount(preset.amount)}
                      className="px-3 py-1.5 text-xs border transition-colors"
                      style={{
                        background: active ? "var(--ink)" : "var(--paper)",
                        borderColor: active ? "var(--ink)" : "var(--rule-strong)",
                        color: active ? "var(--paper)" : "var(--ink-soft)",
                      }}
                    >
                      {preset.label} · {fmtUsd(preset.amount)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Slider & Direct Input */}
            <div className="pt-2 space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <label htmlFor="funding-amount-slider" className="mono" style={{ color: "var(--ink-soft)", fontSize: 11 }}>
                  TOTAL FUNDED PROJECT AMOUNT (USD)
                </label>
                <div className="flex items-center gap-1.5 border border-[var(--rule-strong)] px-3 py-1" style={{ background: "var(--paper)" }}>
                  <span className="mono" style={{ color: "var(--gold)" }}>$</span>
                  <input
                    aria-label="Funded project amount in USD"
                    type="number"
                    min={500}
                    max={100000}
                    step={500}
                    value={fundedAmount}
                    onChange={(e) => setFundedAmount(clampFunding(Number(e.target.value)))}
                    className="w-24 text-right tabular text-sm outline-none bg-transparent"
                  />
                </div>
              </div>

              <input
                id="funding-amount-slider"
                type="range"
                min={500}
                max={100000}
                step={500}
                value={fundedAmount}
                onChange={(e) => setFundedAmount(Number(e.target.value))}
                className="w-full cursor-pointer"
                style={{ accentColor: "var(--gold)" }}
              />

              <div className="flex justify-between mono tabular" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                <span>$500</span>
                <span>$25,000</span>
                <span>$50,000</span>
                <span>$75,000</span>
                <span>$100,000</span>
              </div>
            </div>
          </div>

          {/* Live Breakdown Ledger */}
          <div
            className="col-span-12 lg:col-span-6 border border-[var(--rule-strong)] p-6 sm:p-8 flex flex-col justify-between"
            style={{ background: "var(--paper)" }}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[var(--rule)]">
                <span className="mono" style={{ color: "var(--gold)", fontSize: 10 }}>
                  DISBURSEMENT LEDGER
                </span>
                <span className="mono inline-flex items-center gap-1.5" style={{ color: "var(--moss)", fontSize: 10 }}>
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  $0 UPFRONT COST
                </span>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="p-4 border border-[var(--rule)]" style={{ background: "var(--paper-raised)" }}>
                  <div className="mono" style={{ color: "var(--moss)", fontSize: 10 }}>
                    RESEARCHER NET PAYOUT (95%)
                  </div>
                  <div
                    className="serif tabular mt-2"
                    style={{ fontSize: "clamp(1.75rem, 3vw, 2.35rem)", color: "var(--moss)", lineHeight: 1.05 }}
                  >
                    {fmtUsd(researcherPayout)}
                  </div>
                  <div className="mt-1.5 text-xs" style={{ color: "var(--ink-soft)" }}>
                    Released directly or in verified milestones
                  </div>
                </div>

                <div className="p-4 border border-[var(--rule)]" style={{ background: "var(--paper-raised)" }}>
                  <div className="mono" style={{ color: "var(--gold)", fontSize: 10 }}>
                    INSIGHTNEST PLATFORM FEE (5%)
                  </div>
                  <div
                    className="serif tabular mt-2"
                    style={{ fontSize: "clamp(1.75rem, 3vw, 2.35rem)", color: "var(--gold)", lineHeight: 1.05 }}
                  >
                    {fmtUsd(platformFee)}
                  </div>
                  <div className="mt-1.5 text-xs" style={{ color: "var(--ink-soft)" }}>
                    Covers verification, NDA vault &amp; lab updates
                  </div>
                </div>
              </div>

              {/* Visual Split Bar */}
              <div className="mt-6">
                <div className="flex justify-between mono mb-2" style={{ fontSize: 10 }}>
                  <span style={{ color: "var(--moss)" }}>95% TO RESEARCH LAB</span>
                  <span style={{ color: "var(--gold)" }}>5% PLATFORM</span>
                </div>
                <div
                  className="h-3 w-full flex overflow-hidden border border-[var(--rule-strong)]"
                  style={{ background: "var(--paper-deep)" }}
                  role="img"
                  aria-label={`95 percent researcher payout (${fmtUsd(researcherPayout)}) and 5 percent platform fee (${fmtUsd(platformFee)})`}
                >
                  <div style={{ width: "95%", background: "var(--moss)" }} />
                  <div style={{ width: "5%", background: "var(--gold)" }} />
                </div>
              </div>

              <dl className="mt-6 divide-y divide-[var(--rule)] text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <dt style={{ color: "var(--ink-soft)" }}>Upfront listing &amp; Disclosure Meter fee</dt>
                  <dd className="mono tabular" style={{ color: "var(--ink)" }}>$0</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt style={{ color: "var(--ink-soft)" }}>Total funded target</dt>
                  <dd className="mono tabular" style={{ color: "var(--ink)" }}>{fmtUsd(fundedAmount)}</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <dt style={{ color: "var(--ink-soft)" }}>Suggested 3-tranche milestone schedule</dt>
                  <dd className="mono tabular" style={{ color: "var(--oxford)" }}>
                    {fmtUsd(Math.round(researcherPayout * 0.35))} · {fmtUsd(Math.round(researcherPayout * 0.4))} ·{" "}
                    {fmtUsd(researcherPayout - Math.round(researcherPayout * 0.35) - Math.round(researcherPayout * 0.4))}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs" style={{ color: "var(--ink-faint)" }}>
                Standard payment gateway processing applies separately.
              </span>
              <a href="#/funding" className="mono hover:underline" style={{ color: "var(--gold)", fontSize: 11 }}>
                BROWSE LIVE CAMPAIGNS →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Closed-Loop Academic Moat */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[var(--rule)]">
          <div>
            <div className="section-index">03 · WHY ONE CONNECTED PLATFORM</div>
            <h2 className="serif mt-2" style={{ fontSize: "clamp(1.6rem, 3vw, 2.3rem)" }}>
              From discovery to publication — one closed scholarly loop.
            </h2>
          </div>
          <span className="mono inline-flex items-center gap-2" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
            <Compass className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} aria-hidden="true" />
            FIVE INTEGRATED WORKFLOWS
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {CLOSED_LOOP.map((item) => (
            <a
              key={item.step}
              href={item.href}
              className="group p-5 border border-[var(--rule)] transition-colors hover:border-[var(--gold)] flex flex-col"
              style={{ background: "var(--paper-raised)" }}
            >
              <div className="flex items-center justify-between mono" style={{ fontSize: 10 }}>
                <span style={{ color: "var(--gold)" }}>{item.step}</span>
                <span style={{ color: "var(--ink-faint)" }}>{item.label}</span>
              </div>
              <h3 className="serif mt-3 group-hover:text-[var(--gold)] transition-colors" style={{ fontSize: "1.125rem" }}>
                {item.title}
              </h3>
              <p className="mt-2 text-xs flex-1" style={{ color: "var(--ink-soft)" }}>
                {item.note}
              </p>
              <span className="mt-4 mono inline-flex items-center gap-1.5" style={{ color: "var(--oxford)", fontSize: 10 }}>
                OPEN <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* Institutional & Transparency FAQ */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-10">
        <div className="pb-6 border-b border-[var(--rule)]">
          <div className="section-index">04 · ECONOMICS &amp; GOVERNANCE FAQ</div>
          <h2 className="serif mt-2" style={{ fontSize: "clamp(1.5rem, 2.8vw, 2.15rem)" }}>
            Questions on pricing, compute, and partnerships.
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {TRANSPARENCY_FAQ.map((item) => (
            <div
              key={item.q}
              className="p-6 border border-[var(--rule)]"
              style={{ background: "var(--paper-raised)" }}
            >
              <h3 className="serif" style={{ fontSize: "1.15rem", lineHeight: 1.3 }}>
                {item.q}
              </h3>
              <p className="mt-3 text-sm" style={{ color: "var(--ink-soft)" }}>
                {item.a}
              </p>
            </div>
          ))}
        </div>

        {/* Institutional CTA Footer Strip */}
        <div
          className="mt-10 p-8 border border-[var(--rule-strong)] flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
          style={{ background: "var(--paper-deep)" }}
        >
          <div className="space-y-2">
            <div className="mono inline-flex items-center gap-2" style={{ color: "var(--oxford)", fontSize: 10 }}>
              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
              UNIVERSITIES, RESEARCH INSTITUTES &amp; R&amp;D SPONSORS
            </div>
            <h3 className="serif" style={{ fontSize: "clamp(1.35rem, 2.4vw, 1.9rem)" }}>
              Looking for a verified department portal or corporate RFP workspace?
            </h3>
            <p className="text-sm max-w-[60ch]" style={{ color: "var(--ink-soft)" }}>
              We partner with admissions offices, graduate faculties, philanthropic foundations, and biotech/tech R&amp;D
              teams to connect pre-vetted scholars with high-disclosure research labs.
            </p>
          </div>
          <a href="#/contact" className="btn-ink btn-gold shrink-0">
            <span>Write to partnerships</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </section>
    </main>
  );
}

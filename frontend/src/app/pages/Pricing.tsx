import { useEffect, useId, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronDown, Globe2, Sparkles, X } from "lucide-react";
import { BezelCard, PillButton, PillLink } from "../components/DesignPrimitives";
import { useSession } from "../providers/SessionProvider";

type BillingCycle = "monthly" | "annual";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const FUNDING_PRESETS = [
  { label: "Micro-grant", amount: 2500 },
  { label: "Pilot study", amount: 10000 },
  { label: "Fieldwork", amount: 25000 },
  { label: "Multi-year R&D", amount: 75000 },
] as const;

const PRICING_FAQ = [
  {
    q: "Why is university, lab, and faculty discovery free?",
    a: "Core discovery and recommendations run on InsightNest's deterministic classical IR engine with minimal serving cost. Keeping search free maximizes academic mobility for every scholar and laboratory.",
  },
  {
    q: "When does the 5% research funding platform fee apply, and is there F&A overhead?",
    a: "Researchers pay $0 upfront to list projects, itemized budgets, disclosure checklists, and lab reports, with 0% institutional F&A overhead charged by InsightNest. The 5% platform fee applies only when pledges are funded and released, with payment gateway processing handled separately.",
  },
  {
    q: "How do student PPP pricing and institutional licenses work?",
    a: "Verified students and early-career researchers in emerging ecosystems qualify for regional purchasing-power parity (PPP) pricing on Researcher Pro. Universities, faculties, foundations, and R&D sponsors scope annual portals directly with our institutional partnerships desk.",
  },
] as const;

function fmtUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function clampFunding(raw: number): number {
  if (!Number.isFinite(raw) || Number.isNaN(raw)) return 500;
  return Math.min(100000, Math.max(500, Math.round(raw)));
}

export default function Pricing() {
  const { session } = useSession();
  const reduceMotion = useReducedMotion();

  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [fundedAmount, setFundedAmount] = useState<number>(10000);
  const [draftAmount, setDraftAmount] = useState<string>("10000");
  const [proModalOpen, setProModalOpen] = useState(false);

  const proMonthlyPrice = billing === "monthly" ? 9 : 7;
  const platformFee = Math.round(fundedAmount * 0.05);
  const researcherPayout = fundedAmount - platformFee;
  const tranche1 = Math.round(researcherPayout * 0.35);
  const tranche2 = Math.round(researcherPayout * 0.4);
  const tranche3 = researcherPayout - tranche1 - tranche2;

  const selectPreset = (amount: number) => {
    setFundedAmount(amount);
    setDraftAmount(String(amount));
  };

  const commitDraftAmount = () => {
    const digits = draftAmount.replace(/[^0-9.]/g, "");
    const parsed = digits ? Number(digits) : NaN;
    const clamped = clampFunding(parsed);
    setFundedAmount(clamped);
    setDraftAmount(String(clamped));
  };

  return (
    <main className="relative z-[1] min-h-[100dvh] pt-28 pb-28 sm:pt-32">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        {/* Crisp Editorial Header + Responsive Billing Toggle */}
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"
        >
          <div className="max-w-[60ch]">
            <span className="inline-flex items-center rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 py-1 font-mono text-xs font-medium text-[var(--oxford)]">
              Open Academic Access &amp; Transparent Grants
            </span>
            <h1 className="editorial-display mt-4 text-3xl text-[var(--ink)] sm:text-5xl">
              Transparent plans built for academic research
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[var(--ink-soft)]">
              University, lab, and faculty discovery stays free forever, Researcher Pro sustains live AI studio workflows, and grant campaigns pay a 5% fee with 0% F&amp;A overhead only when funded.
            </p>
          </div>

          <div
            role="group"
            aria-label="Researcher Pro billing cycle"
            className="grid w-full shrink-0 grid-cols-2 items-center gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1 sm:inline-flex sm:w-auto lg:self-auto"
          >
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              aria-pressed={billing === "monthly"}
              className={`rounded-full px-3.5 py-2 text-center text-xs font-semibold whitespace-nowrap transition-all sm:px-4 ${
                billing === "monthly"
                  ? "bg-[var(--paper-elevated)] text-[var(--ink)] shadow-xs ring-1 ring-[var(--rule-strong)]"
                  : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
              }`}
            >
              Monthly ($9/mo)
            </button>
            <button
              type="button"
              onClick={() => setBilling("annual")}
              aria-pressed={billing === "annual"}
              className={`rounded-full px-3.5 py-2 text-center text-xs font-semibold whitespace-nowrap transition-all sm:px-4 ${
                billing === "annual"
                  ? "bg-[var(--paper-elevated)] text-[var(--ink)] shadow-xs ring-1 ring-[var(--rule-strong)]"
                  : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
              }`}
            >
              Academic Year ($7/mo)
            </button>
          </div>
        </motion.header>

        {/* Aligned 4-Column / 2x2 Double-Bezel Plan Grid */}
        <section
          aria-label="Subscription and funding tiers"
          className="mt-10 grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-4"
        >
          {/* Plan 1: Free Scholar */}
          <BezelCard innerClassName="flex flex-col p-6 sm:p-7 xl:p-6">
            <div className="flex min-h-[28px] items-center justify-between gap-2">
              <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">Free Scholar</h2>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
              Discover universities, degree programmes, labs, and open research with zero subscription fees.
            </p>

            <div className="mt-5 flex flex-col justify-end border-b border-[var(--rule)] pb-6 md:min-h-[92px]">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
                  $0
                </span>
                <span className="text-xs font-medium text-[var(--ink-faint)]">/ forever</span>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--ink-faint)]">
                No credit card required
              </p>
            </div>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-[var(--ink-soft)]">
              {[
                "Unlimited university, lab & faculty discovery",
                "Personalized university & lab matches",
                "Faculty reading gate & direct messages",
                "Academic blogs, follows & Q&A forums",
                "Core journal & conference fit matcher",
                "2 monthly AI interview & planner trials",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--oxford)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-2">
              <PillLink
                href={session.signedIn ? "#/explore" : "#/register"}
                variant="ghost"
                className="min-h-[44px] w-full justify-center"
              >
                {session.signedIn ? "Open Explore" : "Create free account"}
              </PillLink>
            </div>
          </BezelCard>

          {/* Plan 2: Researcher Pro */}
          <div
            className="bezel-outer h-full"
            style={{
              background: "color-mix(in srgb, var(--oxford) 9%, transparent)",
              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 38%, transparent)",
            }}
          >
            <div className="bezel-inner surface-academic-aura flex h-full flex-col p-6 sm:p-7 xl:p-6">
              <div className="flex min-h-[28px] items-center justify-between gap-2">
                <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
                  Researcher Pro
                </h2>
                <span className="shrink-0 rounded-full bg-[var(--oxford)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary-foreground)]">
                  Open Preview
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
                Live AI faculty interview simulations and full manuscript workflows for active authors.
              </p>

              <div className="mt-5 flex flex-col justify-end border-b border-[var(--rule-strong)] pb-6 md:min-h-[92px]">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-4xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
                    ${proMonthlyPrice}
                  </span>
                  <span className="text-xs font-medium text-[var(--ink-soft)]">/ month</span>
                </div>
                <button
                  type="button"
                  onClick={() => setProModalOpen(true)}
                  className="mt-2 text-left text-xs font-semibold text-[var(--oxford)] underline-offset-4 hover:underline"
                >
                  {billing === "annual"
                    ? "Billed $84 yearly · View Regional PPP ($3.50/mo)"
                    : "Regional Scholar PPP ($3.50/mo) available"}
                </button>
              </div>

              <ul className="mt-6 flex-1 space-y-3 text-sm text-[var(--ink)]">
                {[
                  "Everything in Free Scholar",
                  "Unlimited AI faculty interview simulations",
                  "Full 7-stage manuscript submission studio",
                  "IMRaD audit, cover letter & rebuttal lab",
                  "Candidate readiness briefs for supervisors",
                  "LaTeX preamble, BibTeX & .ics exports",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--oxford)]"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 pt-2">
                <PillButton
                  variant="accent"
                  onClick={() => setProModalOpen(true)}
                  className="min-h-[44px] w-full justify-between"
                >
                  Start Researcher Pro
                </PillButton>
              </div>
            </div>
          </div>

          {/* Plan 3: Research Funding */}
          <BezelCard innerClassName="flex flex-col p-6 sm:p-7 xl:p-6">
            <div className="flex min-h-[28px] items-center justify-between gap-2">
              <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
                Research Funding
              </h2>
              <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--moss)_12%,transparent)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--moss)]">
                0% F&amp;A
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
              Direct micro-grants and milestone pledges backed by verified disclosure scores.
            </p>

            <div className="mt-5 flex flex-col justify-end border-b border-[var(--rule)] pb-6 md:min-h-[92px]">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-4xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
                  5%
                </span>
                <span className="text-xs font-medium text-[var(--ink-faint)]">when funded</span>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--ink-faint)]">
                $0 upfront · 0% F&amp;A overhead deducted
              </p>
            </div>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-[var(--ink-soft)]">
              {[
                "Free campaign pages & itemized budgets",
                "Automated 0 to 100% Disclosure Meter",
                "1-click timestamped NDA dossier vault",
                "Direct grants or milestone tranche releases",
                "Structured Lab Report backer updates",
                "95% of funded capital goes to your lab",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--oxford)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-2">
              <PillLink href="#/funding" variant="ghost" className="min-h-[44px] w-full justify-center">
                Explore funding
              </PillLink>
            </div>
          </BezelCard>

          {/* Plan 4: Institutions & Sponsors */}
          <BezelCard innerClassName="flex flex-col p-6 sm:p-7 xl:p-6">
            <div className="flex min-h-[28px] items-center justify-between gap-2">
              <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">Institutions</h2>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
              Verified portals and pre-vetted applicant pipelines for universities and R&amp;D sponsors.
            </p>

            <div className="mt-5 flex flex-col justify-end border-b border-[var(--rule)] pb-6 md:min-h-[92px]">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-bold tracking-tight text-[var(--ink)]">Custom</span>
                <span className="text-xs font-medium text-[var(--ink-faint)]">annual license</span>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--ink-faint)]">
                Universities, faculties &amp; foundations
              </p>
            </div>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-[var(--ink-soft)]">
              {[
                "Verified department & featured lab portals",
                "Pre-vetted applicants past reading gates",
                "Hosted RFPs & thematic grant challenges",
                "Institutional NDA technical dossier vault",
                "Cohort interest & admissions analytics",
                "Dedicated onboarding & compliance desk",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--oxford)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-2">
              <PillLink
                href="#/contact?topic=institutional"
                variant="primary"
                className="min-h-[44px] w-full justify-between"
              >
                Contact partnerships
              </PillLink>
            </div>
          </BezelCard>
        </section>

        {/* Minimalist 5% Research Funding Calculator (Draft String State -> onBlur / Enter Clamp) */}
        <section aria-label="Research funding fee calculator" className="mt-20 sm:mt-24">
          <BezelCard innerClassName="p-6 sm:p-10 lg:p-12">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left Controls */}
              <div className="space-y-6 lg:col-span-6">
                <div>
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--oxford)]">
                    Grant Economics · 0% F&amp;A Overhead
                  </span>
                  <h2 className="editorial-display mt-2 text-2xl text-[var(--ink)] sm:text-3xl">
                    5% research funding calculator
                  </h2>
                  <p className="mt-3 max-w-[52ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                    Publishing your project, itemized budget, and disclosure checklist costs{" "}
                    <strong className="font-semibold text-[var(--ink)]">$0 upfront</strong> with{" "}
                    <strong className="font-semibold text-[var(--ink)]">0% institutional F&amp;A overhead</strong>{" "}
                    taken by the platform. Enter any grant target from $500 to $100,000 below.
                  </p>
                </div>

                {/* Preset Grant Benchmarks (2x2 on 390px mobile, flex wrap on sm+) */}
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  {FUNDING_PRESETS.map((preset) => {
                    const active = fundedAmount === preset.amount;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => selectPreset(preset.amount)}
                        aria-pressed={active}
                        className={`rounded-full px-3 py-2 text-center font-mono text-xs font-medium tabular-nums transition-all active:scale-[0.98] sm:px-3.5 sm:py-1.5 ${
                          active
                            ? "bg-[var(--paper-elevated)] text-[var(--oxford)] ring-1 ring-[var(--oxford)] shadow-2xs"
                            : "bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                        }`}
                      >
                        {preset.label} · {fmtUsd(preset.amount)}
                      </button>
                    );
                  })}
                </div>

                {/* Draft String Amount Input + Smooth Slider */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label
                      htmlFor="funding-amount-input"
                      className="text-sm font-medium text-[var(--ink)]"
                    >
                      Funded project target (USD)
                    </label>
                    <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-1.5 focus-within:ring-2 focus-within:ring-[var(--oxford)]">
                      <span className="font-mono text-sm font-semibold text-[var(--ink-faint)]">$</span>
                      <input
                        id="funding-amount-input"
                        aria-label="Funded project amount in USD"
                        type="text"
                        inputMode="numeric"
                        value={draftAmount}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, "");
                          setDraftAmount(raw);
                          if (raw !== "") {
                            const num = Number(raw);
                            if (num >= 500 && num <= 100000) {
                              setFundedAmount(num);
                            }
                          }
                        }}
                        onBlur={commitDraftAmount}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitDraftAmount();
                          }
                        }}
                        className="w-24 bg-transparent text-right font-mono text-[16px] font-semibold text-[var(--ink)] tabular-nums outline-none sm:text-sm"
                      />
                    </div>
                  </div>

                  <input
                    id="funding-amount-slider"
                    aria-label="Slide funded project amount"
                    type="range"
                    min={500}
                    max={100000}
                    step={500}
                    value={fundedAmount}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setFundedAmount(next);
                      setDraftAmount(String(next));
                    }}
                    className="w-full cursor-pointer"
                    style={{ accentColor: "var(--oxford)" }}
                  />

                  <div className="flex justify-between font-mono text-[11px] text-[var(--ink-faint)] tabular-nums">
                    <span>$500</span>
                    <span>$25k</span>
                    <span>$50k</span>
                    <span>$75k</span>
                    <span>$100k</span>
                  </div>
                </div>
              </div>

              {/* Right Minimalist Readout */}
              <div className="space-y-7 lg:col-span-6 lg:border-l lg:border-[var(--rule)] lg:pl-10">
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium text-[var(--ink-soft)]">
                      Researcher net payout (95%)
                    </div>
                    <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums sm:text-4xl">
                      {fmtUsd(researcherPayout)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-faint)]">
                      0% F&amp;A overhead · Direct or milestone tranches
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[var(--ink-soft)]">
                      InsightNest fee (5%)
                    </div>
                    <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--oxford)] tabular-nums sm:text-4xl">
                      {fmtUsd(platformFee)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-faint)]">
                      Covers verification, NDA vault &amp; lab updates
                    </p>
                  </div>
                </div>

                <dl className="divide-y divide-[var(--rule)] border-y border-[var(--rule)] text-sm">
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[var(--ink-soft)]">Upfront campaign &amp; F&amp;A overhead</dt>
                    <dd className="font-mono font-semibold text-[var(--moss)] tabular-nums">$0 (0%)</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[var(--ink-soft)]">Total funded target</dt>
                    <dd className="font-mono font-semibold text-[var(--ink)] tabular-nums">
                      {fmtUsd(fundedAmount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[var(--ink-soft)]">Suggested 3-tranche milestones</dt>
                    <dd className="text-right font-mono text-xs font-semibold text-[var(--ink)] tabular-nums sm:text-sm">
                      {fmtUsd(tranche1)} · {fmtUsd(tranche2)} · {fmtUsd(tranche3)}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-faint)]">
                    Standard payment gateway fees apply separately upon disbursement.
                  </span>
                  <a
                    href="#/funding"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)] underline-offset-4 hover:underline"
                  >
                    Explore funding
                    <ArrowRight className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </BezelCard>
        </section>

        {/* 3 Concise FAQ Items */}
        <section aria-label="Pricing questions" className="mx-auto mt-20 max-w-[820px] sm:mt-24">
          <h2 className="editorial-display text-2xl text-[var(--ink)] sm:text-3xl">
            Common questions
          </h2>
          <div className="mt-6 divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
            {PRICING_FAQ.map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
                  <span>{item.q}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[var(--ink-faint)] transition-transform duration-300 group-open:rotate-180"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Institutional Partnerships CTA */}
        <section aria-label="Institutional partnerships" className="mt-20">
          <BezelCard innerClassName="surface-academic-aura flex flex-col justify-between gap-6 p-7 sm:p-10 md:flex-row md:items-center">
            <div className="max-w-[58ch]">
              <h2 className="serif text-xl font-medium tracking-tight text-[var(--ink)] sm:text-2xl">
                Building a verified department portal or foundation RFP workspace?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                We partner with universities, graduate faculties, philanthropic foundations, and R&amp;D sponsors to connect prepared scholars with high-disclosure laboratories.
              </p>
            </div>
            <div className="shrink-0">
              <PillLink href="#/contact?topic=institutional" variant="primary">
                Contact partnerships
              </PillLink>
            </div>
          </BezelCard>
        </section>
      </div>

      {proModalOpen && (
        <ResearcherProPreviewModal
          billing={billing}
          signedIn={session.signedIn}
          onClose={() => setProModalOpen(false)}
        />
      )}
    </main>
  );
}

function ResearcherProPreviewModal({
  billing,
  signedIn,
  onClose,
}: {
  billing: BillingCycle;
  signedIn: boolean;
  onClose: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const standardPrice = billing === "annual" ? "$7/mo ($84/yr)" : "$9/mo";
  const pppPrice = billing === "annual" ? "$3/mo ($36/yr)" : "$3.50/mo";

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center backdrop-blur-sm sm:items-center sm:p-6"
      style={{ background: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[26px] border border-[var(--rule-strong)] bg-[var(--paper-elevated)] sm:rounded-[26px]"
        style={{ boxShadow: "var(--bezel-inner-highlight), var(--nav-shadow)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[var(--rule-strong)]" />
        </div>

        <header className="flex items-start justify-between gap-4 border-b border-[var(--rule)] px-6 pt-5 pb-4 sm:px-7 sm:pt-6">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--oxford)]">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Open Academic Preview · Regional PPP</span>
            </span>
            <h2 id={titleId} className="serif mt-1.5 text-xl font-medium text-[var(--ink)] sm:text-2xl">
              Researcher Pro is unlocked during Open Preview
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Researcher Pro preview dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </header>

        <div className="ledger-scroll space-y-5 overflow-y-auto px-6 py-5 sm:px-7">
          <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
            During the InsightNest Open Academic Preview, all Researcher Pro studio capabilities are active at no charge so authors and applicants can evaluate full manuscript roadmaps and faculty interview simulations.
          </p>

          <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
              <Globe2 className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
              <span>Post-preview Regional Purchasing-Power Parity (PPP)</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--rule)] bg-[var(--paper-raised)] p-3">
                <div className="text-[11px] font-medium text-[var(--ink-faint)]">
                  OECD &amp; Global Standard
                </div>
                <div className="mt-1 font-mono text-base font-bold text-[var(--ink)] tabular-nums">
                  {standardPrice}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                  Individual researchers &amp; postdocs
                </div>
              </div>
              <div className="rounded-xl border border-[color-mix(in_srgb,var(--oxford)_32%,var(--rule))] bg-[color-mix(in_srgb,var(--oxford)_8%,var(--paper-raised))] p-3">
                <div className="text-[11px] font-semibold text-[var(--oxford)]">
                  Emerging Ecosystems PPP
                </div>
                <div className="mt-1 font-mono text-base font-bold text-[var(--ink)] tabular-nums">
                  {pppPrice}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-soft)]">
                  Verified `.edu`, `.ac.bd`, South Asia, LATAM &amp; Africa scholars
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="text-xs font-semibold text-[var(--ink-faint)]">
              Launch a Researcher Pro studio now
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <PillLink
                href="#/publishing"
                variant="accent"
                className="w-full justify-between"
              >
                Open Publishing Studio
              </PillLink>
              <PillLink
                href="#/faculty"
                variant="primary"
                className="w-full justify-between"
              >
                Faculty Mock Interviews
              </PillLink>
            </div>
            <div className="pt-1">
              <PillLink
                href={signedIn ? "#/settings?s=identifiers" : "#/register"}
                variant="ghost"
                className="w-full justify-center"
              >
                {signedIn
                  ? "Verify institutional email & ORCID in Settings"
                  : "Create free scholar account (#/register)"}
              </PillLink>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { BezelCard, PillButton, PillLink } from "../components/DesignPrimitives";
import { useToast } from "../components/Toast";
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
    a: "Core discovery and recommendations run on InsightNest's built-in smart matching engine with minimal serving cost. Keeping search free maximizes academic mobility for every scholar and lab.",
  },
  {
    q: "When does the 5% research funding platform fee apply?",
    a: "Researchers pay $0 upfront to list projects, itemized budgets, disclosure checklists, and lab reports. The 5% platform fee applies only when pledges are successfully funded and released, with payment gateway processing handled separately.",
  },
  {
    q: "How do student PPP pricing and institutional licenses work?",
    a: "Verified students and early-career researchers in emerging ecosystems qualify for regional purchasing-power pricing on Researcher Pro. Universities, labs, foundations, and R&D sponsors scope annual portals directly with our partnerships desk.",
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
  const reduceMotion = useReducedMotion();

  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [fundedAmount, setFundedAmount] = useState<number>(10000);

  const proMonthlyPrice = billing === "monthly" ? 9 : 7;
  const platformFee = Math.round(fundedAmount * 0.05);
  const researcherPayout = fundedAmount - platformFee;
  const tranche1 = Math.round(researcherPayout * 0.35);
  const tranche2 = Math.round(researcherPayout * 0.4);
  const tranche3 = researcherPayout - tranche1 - tranche2;

  const clampFunding = (raw: number) => {
    if (Number.isNaN(raw)) return 500;
    return Math.min(100000, Math.max(500, Math.round(raw / 500) * 500));
  };

  return (
    <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
        {/* Crisp Header + Billing Toggle (straight into the 4-card grid) */}
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6"
        >
          <div className="max-w-[60ch]">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[var(--ink)]">
              Transparent plans built for academic research.
            </h1>
            <p className="mt-3 text-base text-[var(--ink-soft)] leading-relaxed">
              Smart university, lab, and faculty discovery stays free forever, Researcher Pro funds live AI tooling, and grant campaigns only pay a 5% fee once backed.
            </p>
          </div>

          <div
            role="group"
            aria-label="Researcher Pro billing cycle"
            className="inline-flex items-center self-start lg:self-auto rounded-full p-1 bg-[var(--paper-deep)] shrink-0"
          >
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              aria-pressed={billing === "monthly"}
              className="rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap"
              style={{
                background: billing === "monthly" ? "var(--paper-raised)" : "transparent",
                color: billing === "monthly" ? "var(--ink)" : "var(--ink-soft)",
                boxShadow: billing === "monthly" ? "var(--bezel-shadow)" : "none",
              }}
            >
              Monthly ($9/mo)
            </button>
            <button
              type="button"
              onClick={() => setBilling("annual")}
              aria-pressed={billing === "annual"}
              className="rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap"
              style={{
                background: billing === "annual" ? "var(--paper-raised)" : "transparent",
                color: billing === "annual" ? "var(--ink)" : "var(--ink-soft)",
                boxShadow: billing === "annual" ? "var(--bezel-shadow)" : "none",
              }}
            >
              Academic Year ($7/mo)
            </button>
          </div>
        </motion.header>

        {/* Aligned 4-Column / 2x2 Double-Bezel Plan Grid */}
        <section
          aria-label="Subscription and funding tiers"
          className="mt-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch"
        >
          {/* Plan 1: Free Scholar */}
          <BezelCard innerClassName="p-6 sm:p-7 xl:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 min-h-[28px]">
              <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">Free Scholar</h2>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
              Discover universities, labs, and open research with zero subscription fees.
            </p>

            <div className="mt-5 pb-6 border-b border-[var(--rule)] md:min-h-[92px] flex flex-col justify-end">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-bold tracking-tight tabular text-[var(--ink)]">$0</span>
                <span className="text-xs font-medium text-[var(--ink-faint)]">/ forever</span>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--ink-faint)]">
                No credit card required
              </p>
            </div>

            <ul className="mt-6 space-y-3 text-sm text-[var(--ink-soft)] flex-1">
              {[
                "Unlimited university, lab & faculty discovery",
                "Personalized university & lab matches",
                "Faculty reading gate & direct messages",
                "Academic blogs, follows & Q&A forums",
                "Basic journal & conference fit matcher",
                "2 monthly AI interview & planner trials",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check
                    className="h-4 w-4 shrink-0 mt-0.5 text-[var(--oxford)]"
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
                className="w-full min-h-[44px] justify-center"
              >
                {session.signedIn ? "Open Explore" : "Create free account"}
              </PillLink>
            </div>
          </BezelCard>

          {/* Plan 2: Researcher Pro (Single Locked Cobalt Accent Highlight) */}
          <div
            className="bezel-outer h-full"
            style={{
              background: "color-mix(in srgb, var(--oxford) 9%, transparent)",
              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 38%, transparent)",
            }}
          >
            <div
              className="bezel-inner h-full p-6 sm:p-7 xl:p-6 flex flex-col"
              style={{
                boxShadow:
                  "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 24%, transparent), var(--bezel-shadow)",
              }}
            >
              <div className="flex items-center justify-between gap-2 min-h-[28px]">
                <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
                  Researcher Pro
                </h2>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0"
                  style={{
                    background: "var(--oxford)",
                    color: "var(--primary-foreground)",
                  }}
                >
                  Popular
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
                Live Gemini AI interview prep and full manuscript workflows for active authors.
              </p>

              <div className="mt-5 pb-6 border-b border-[var(--rule-strong)] md:min-h-[92px] flex flex-col justify-end">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight tabular text-[var(--ink)]">
                    ${proMonthlyPrice}
                  </span>
                  <span className="text-xs font-medium text-[var(--ink-soft)]">/ month</span>
                </div>
                <p className="mt-2 text-xs font-semibold text-[var(--oxford)]">
                  {billing === "annual"
                    ? "Billed $84 yearly · Regional PPP"
                    : "Student regional PPP available"}
                </p>
              </div>

              <ul className="mt-6 space-y-3 text-sm text-[var(--ink)] flex-1">
                {[
                  "Everything in Free Scholar",
                  "Unlimited AI faculty interview simulations",
                  "Full 7-milestone submission planner",
                  "Abstract audit, cover letter & rebuttal tools",
                  "Prepared-candidate readiness briefs",
                  "Priority venue-scope & lab-fit insights",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="h-4 w-4 shrink-0 mt-0.5 text-[var(--oxford)]"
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
                  onClick={() =>
                    toast(
                      "Researcher Pro is included during the open preview. Explore the Publishing Hub and Faculty Simulator now.",
                      "ok"
                    )
                  }
                  className="w-full min-h-[44px] justify-between"
                >
                  Start Researcher Pro
                </PillButton>
              </div>
            </div>
          </div>

          {/* Plan 3: Research Funding */}
          <BezelCard innerClassName="p-6 sm:p-7 xl:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 min-h-[28px]">
              <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">
                Research Funding
              </h2>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
              Direct micro-grants and milestone pledges backed by verified disclosure scores.
            </p>

            <div className="mt-5 pb-6 border-b border-[var(--rule)] md:min-h-[92px] flex flex-col justify-end">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-bold tracking-tight tabular text-[var(--ink)]">5%</span>
                <span className="text-xs font-medium text-[var(--ink-faint)]">when funded</span>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--ink-faint)]">
                $0 upfront to list a campaign
              </p>
            </div>

            <ul className="mt-6 space-y-3 text-sm text-[var(--ink-soft)] flex-1">
              {[
                "Free campaign pages & itemized budgets",
                "Automated 0 to 100% Disclosure Meter",
                "1-click platform NDA for sensitive work",
                "Direct grants or milestone tranche releases",
                "30 to 60 day Lab Report backer updates",
                "95% of funded capital goes to your lab",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check
                    className="h-4 w-4 shrink-0 mt-0.5 text-[var(--oxford)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-2">
              <PillLink href="#/funding" variant="ghost" className="w-full min-h-[44px] justify-center">
                Explore funding
              </PillLink>
            </div>
          </BezelCard>

          {/* Plan 4: Institutions & Sponsors */}
          <BezelCard innerClassName="p-6 sm:p-7 xl:p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 min-h-[28px]">
              <h2 className="text-lg font-bold tracking-tight text-[var(--ink)]">Institutions</h2>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-soft)] md:min-h-[68px]">
              Verified portals and pre-vetted pipelines for universities and R&amp;D sponsors.
            </p>

            <div className="mt-5 pb-6 border-b border-[var(--rule)] md:min-h-[92px] flex flex-col justify-end">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-bold tracking-tight text-[var(--ink)]">Custom</span>
                <span className="text-xs font-medium text-[var(--ink-faint)]">annual license</span>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--ink-faint)]">
                Universities, labs &amp; R&amp;D teams
              </p>
            </div>

            <ul className="mt-6 space-y-3 text-sm text-[var(--ink-soft)] flex-1">
              {[
                "Verified department & featured lab portals",
                "Pre-vetted applicants past reading gates",
                "Hosted RFPs & funding challenges",
                "Private NDA technical dossier access",
                "Cohort interest & outreach analytics",
                "Dedicated onboarding & compliance support",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check
                    className="h-4 w-4 shrink-0 mt-0.5 text-[var(--oxford)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-2">
              <PillLink href="#/contact" variant="primary" className="w-full min-h-[44px] justify-between">
                Contact partnerships
              </PillLink>
            </div>
          </BezelCard>
        </section>

        {/* Minimalist 5% Research Funding Calculator inside One Spacious BezelCard */}
        <section aria-label="Research funding fee calculator" className="mt-20 sm:mt-24">
          <BezelCard innerClassName="p-7 sm:p-10 lg:p-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Controls */}
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-[var(--ink)]">
                    5% research funding calculator
                  </h2>
                  <p className="mt-3 max-w-[52ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                    Publishing your project, budget, and disclosure checklist costs{" "}
                    <strong className="font-semibold text-[var(--ink)]">$0 upfront</strong>. Adjust the
                    target below to inspect your exact lab payout and platform fee.
                  </p>
                </div>

                {/* Preset Grant Benchmarks */}
                <div className="flex flex-wrap gap-2">
                  {FUNDING_PRESETS.map((preset) => {
                    const active = fundedAmount === preset.amount;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setFundedAmount(preset.amount)}
                        aria-pressed={active}
                        className="rounded-full px-3.5 py-1.5 text-xs font-semibold tabular transition-all active:scale-[0.98]"
                        style={{
                          background: active ? "var(--ink)" : "var(--paper-deep)",
                          color: active ? "var(--paper)" : "var(--ink-soft)",
                        }}
                      >
                        {preset.label} · {fmtUsd(preset.amount)}
                      </button>
                    );
                  })}
                </div>

                {/* Amount Input + Smooth Slider */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-4">
                    <label
                      htmlFor="funding-amount-slider"
                      className="text-sm font-medium text-[var(--ink)]"
                    >
                      Funded project target (USD)
                    </label>
                    <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-1.5">
                      <span className="text-sm font-semibold text-[var(--ink-faint)]">$</span>
                      <input
                        aria-label="Funded project amount in USD"
                        type="number"
                        min={500}
                        max={100000}
                        step={500}
                        value={fundedAmount}
                        onChange={(e) => setFundedAmount(clampFunding(Number(e.target.value)))}
                        className="w-24 text-right text-sm font-semibold tabular text-[var(--ink)] outline-none bg-transparent"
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
                    style={{ accentColor: "var(--oxford)" }}
                  />

                  <div className="flex justify-between text-xs text-[var(--ink-faint)] tabular">
                    <span>$500</span>
                    <span>$25,000</span>
                    <span>$50,000</span>
                    <span>$75,000</span>
                    <span>$100,000</span>
                  </div>
                </div>
              </div>

              {/* Right Minimalist Readout */}
              <div className="lg:col-span-6 lg:pl-10 lg:border-l lg:border-[var(--rule)] space-y-7">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <div className="text-xs font-medium text-[var(--ink-soft)]">
                      Researcher net payout (95%)
                    </div>
                    <div className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight tabular text-[var(--ink)]">
                      {fmtUsd(researcherPayout)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-faint)]">
                      Released directly or in verified milestones
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[var(--ink-soft)]">
                      InsightNest fee (5%)
                    </div>
                    <div className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight tabular text-[var(--oxford)]">
                      {fmtUsd(platformFee)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-faint)]">
                      Covers verification, NDA vault &amp; lab updates
                    </p>
                  </div>
                </div>

                <dl className="divide-y divide-[var(--rule)] border-y border-[var(--rule)] text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[var(--ink-soft)]">Upfront campaign &amp; disclosure listing</dt>
                    <dd className="font-semibold tabular text-[var(--ink)]">$0</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[var(--ink-soft)]">Total funded target</dt>
                    <dd className="font-semibold tabular text-[var(--ink)]">{fmtUsd(fundedAmount)}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-[var(--ink-soft)]">Suggested 3-tranche milestones</dt>
                    <dd className="font-semibold tabular text-[var(--ink)] text-right">
                      {fmtUsd(tranche1)} · {fmtUsd(tranche2)} · {fmtUsd(tranche3)}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-faint)]">
                    Standard payment gateway fees apply separately.
                  </span>
                  <a
                    href="#/funding"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--oxford)] hover:underline underline-offset-4"
                  >
                    Explore funding
                    <ArrowRight className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </BezelCard>
        </section>

        {/* 3 Concise FAQ Items inside Native <details> Elements */}
        <section aria-label="Pricing questions" className="mt-20 sm:mt-24 max-w-[820px] mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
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
          <BezelCard innerClassName="p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-[58ch]">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
                Building a verified department portal or corporate RFP workspace?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                We partner with universities, graduate faculties, foundations, and R&amp;D sponsors to connect pre-vetted scholars with high-disclosure labs.
              </p>
            </div>
            <div className="shrink-0">
              <PillLink href="#/contact" variant="primary">
                Contact partnerships
              </PillLink>
            </div>
          </BezelCard>
        </section>
      </div>
    </main>
  );
}

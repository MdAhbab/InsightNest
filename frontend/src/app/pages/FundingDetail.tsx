import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  FlaskConical,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate, fmtMoney } from "../api/format";
import {
  DisclosureTier,
  FundingCampaignDetailDto,
  FundingType,
  fundingCreatePledge,
  fundingGetCampaign,
  fundingPublishLabUpdate,
  fundingTypeLabel,
  fundingUnlockNda,
} from "../api/fundingApi";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { DetailShell } from "../components/DetailShell";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

const BUDGET_PALETTE = [
  "var(--oxford)",
  "color-mix(in srgb, var(--oxford) 62%, var(--paper))",
  "var(--moss)",
  "var(--ink-soft)",
  "color-mix(in srgb, var(--oxford) 36%, var(--ink-soft))",
];

const PRESET_AMOUNTS = [50, 250, 1000, 2500];

type DetailTab = "overview" | "methodology" | "updates";

function tierDisplay(tier: DisclosureTier): string {
  switch (tier) {
    case "OPEN_SCIENCE":
      return "Open Science";
    case "VERIFIED":
      return "Verified";
    case "STRUCTURED":
      return "Structured";
    default:
      return "Basic";
  }
}

function tierAccent(tier: DisclosureTier): string {
  if (tier === "OPEN_SCIENCE") return "var(--moss)";
  return "var(--oxford)";
}

export default function FundingDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [campaign, setCampaign] = useState<FundingCampaignDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");

  const [ndaPending, setNdaPending] = useState(false);

  // 3-step funding modal state
  const [fundModalOpen, setFundModalOpen] = useState(false);
  const [fundStep, setFundStep] = useState<1 | 2 | 3 | 4>(1);
  const [fundingType, setFundingType] = useState<FundingType>("MICRO_GRANT");
  const [amountInput, setAmountInput] = useState("250");
  const [milestoneLabel, setMilestoneLabel] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [pledgeNote, setPledgeNote] = useState("");
  const [pledgePending, setPledgePending] = useState(false);
  const [pledgeError, setPledgeError] = useState("");
  const [confirmedAmount, setConfirmedAmount] = useState<number>(0);

  // Lab update composer state (campaign owner only)
  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [updateTitle, setUpdateTitle] = useState("");
  const [updateWhatWeDid, setUpdateWhatWeDid] = useState("");
  const [updateFindings, setUpdateFindings] = useState("");
  const [updateSpend, setUpdateSpend] = useState("");
  const [updateNext, setUpdateNext] = useState("");
  const [updatePending, setUpdatePending] = useState(false);
  const [updateError, setUpdateError] = useState("");

  const load = useCallback(async () => {
    if (!id || Number.isNaN(id)) {
      setError({ status: 404, message: "Invalid funding campaign ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fundingGetCampaign(id);
      setCampaign(data);
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Could not load funding campaign." });
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!fundModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFundModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fundModalOpen]);

  const budgetTotal = useMemo(() => {
    if (!campaign) return 0;
    return campaign.budgetItems.reduce((sum, b) => sum + Number(b.amountUsd || 0), 0);
  }, [campaign]);

  const openFundModal = () => {
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/funding/${id}`;
      return;
    }
    setFundStep(1);
    setPledgeError("");
    setFundModalOpen(true);
  };

  const handleUnlockNda = async () => {
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/funding/${id}`;
      return;
    }
    setNdaPending(true);
    try {
      const updated = await fundingUnlockNda(id);
      setCampaign(updated);
      toast("Confidentiality agreement accepted. Technical dossier unlocked.", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to unlock technical dossier.", "err");
    } finally {
      setNdaPending(false);
    }
  };

  const handleConfirmPledge = async () => {
    const amountNum = Number(amountInput);
    if (!amountNum || amountNum <= 0) {
      setPledgeError("Please enter a positive USD amount.");
      return;
    }
    setPledgePending(true);
    setPledgeError("");
    try {
      await fundingCreatePledge(id, {
        amountUsd: amountNum,
        fundingType,
        milestoneLabel: milestoneLabel.trim() || undefined,
        anonymous,
        note: pledgeNote.trim() || undefined,
      });
      setConfirmedAmount(amountNum);
      setFundStep(4);
      toast(`Thank you! ${fmtMoney(amountNum, "USD")} pledged to this lab.`, "ok");
      await load();
    } catch (e) {
      setPledgeError(e instanceof ApiError ? e.message : "Failed to submit pledge.");
    } finally {
      setPledgePending(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateTitle.trim() || !updateWhatWeDid.trim()) {
      setUpdateError("Title and progress summary are required.");
      return;
    }
    setUpdatePending(true);
    setUpdateError("");
    try {
      await fundingPublishLabUpdate(id, {
        title: updateTitle.trim(),
        whatWeDid: updateWhatWeDid.trim(),
        findings: updateFindings.trim() || undefined,
        spendSummary: updateSpend.trim() || undefined,
        nextMilestone: updateNext.trim() || undefined,
      });
      setUpdateTitle("");
      setUpdateWhatWeDid("");
      setUpdateFindings("");
      setUpdateSpend("");
      setUpdateNext("");
      setShowUpdateForm(false);
      toast("Lab report published to backers.", "ok");
      await load();
    } catch (e) {
      setUpdateError(e instanceof ApiError ? e.message : "Failed to publish lab update.");
    } finally {
      setUpdatePending(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 pt-28 pb-24">
        <div className="grid grid-cols-12 gap-6 md:gap-10 motion-safe:animate-pulse" role="status" aria-label="Loading campaign">
          <div className="col-span-12 md:col-span-8 space-y-6">
            <div className="h-4 w-36 rounded-full bg-[var(--paper-deep)]" />
            <div className="h-11 w-4/5 rounded-xl bg-[var(--paper-deep)]" />
            <div className="h-5 w-2/3 rounded-lg bg-[var(--paper-deep)]" />
            <BezelCard innerClassName="p-6 sm:p-7 space-y-4">
              <div className="h-6 w-48 rounded-lg bg-[var(--paper-deep)]" />
              <div className="grid grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-2 rounded-full bg-[var(--paper-deep)]" />
                ))}
              </div>
            </BezelCard>
          </div>
          <div className="col-span-12 md:col-span-4">
            <BezelCard innerClassName="p-6 sm:p-7 space-y-4">
              <div className="h-10 w-36 rounded-lg bg-[var(--paper-deep)]" />
              <div className="h-2 w-full rounded-full bg-[var(--paper-deep)]" />
              <div className="h-11 w-full rounded-full bg-[var(--paper-deep)]" />
            </BezelCard>
          </div>
        </div>
      </main>
    );
  }

  if (error || !campaign) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 pt-28 pb-24">
        <a
          href="#/funding"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
        >
          <span aria-hidden="true">←</span> Research funding
        </a>
        <div className="mt-10">
          <CleanEmptyState
            title={error?.status === 404 ? "Campaign not found" : "Unable to load campaign"}
            description={error?.message ?? "This research funding campaign could not be located."}
            action={
              <PillLink href="#/funding" variant="accent">
                Return to research funding
              </PillLink>
            }
          />
        </div>
      </main>
    );
  }

  const accent = tierAccent(campaign.disclosureTier);
  const deepLocked = campaign.ndaRequiredForDeepDetails && !campaign.ndaUnlocked && !campaign.isOwner;
  const disclosedCount = campaign.disclosureBreakdown.filter((p) => p.disclosed).length;
  const researcherHref = campaign.researcher?.roles?.includes("FACULTY")
    ? `#/faculty/${campaign.researcher.id}`
    : campaign.researcher
    ? `#/profile/${campaign.researcher.id}`
    : undefined;

  const headerKicker = [
    campaign.institution ?? "University Lab",
    campaign.lab,
    campaign.researcher ? `PI ${campaign.researcher.fullName}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const deadlineText = campaign.deadline ? fmtDate(campaign.deadline) : "Rolling";
  const metaStatus =
    campaign.status === "FUNDED"
      ? "Fully funded"
      : campaign.deadline
      ? `Ends ${fmtDate(campaign.deadline)}`
      : "Rolling deadline";

  const disclosureSegments = [
    { level: 1, name: "Summary" },
    { level: 2, name: "Budget & plan" },
    { level: 3, name: "Methods & ethics" },
    { level: 4, name: "Pilot & repo" },
  ];

  return (
    <>
      <DetailShell
        back={{ href: "#/funding", label: "Research funding" }}
        kicker={headerKicker}
        meta={metaStatus}
        title={campaign.title}
        lede={campaign.tagline ?? undefined}
        body={
          <>
            {/* Sleek 4-Segment Disclosure Bar inside a single clean BezelCard */}
            <section aria-label="Scientific disclosure score">
              <BezelCard innerClassName="p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{
                        background: `color-mix(in srgb, ${accent} 12%, transparent)`,
                        color: accent,
                      }}
                    >
                      <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-lg font-bold tracking-tight tabular text-[var(--ink)]">
                        {campaign.disclosureScore}% {tierDisplay(campaign.disclosureTier)}
                      </div>
                      <div className="text-xs text-[var(--ink-soft)]">
                        Scientific disclosure index
                      </div>
                    </div>
                  </div>

                  {campaign.ndaRequiredForDeepDetails ? (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap"
                      style={{
                        background: campaign.ndaUnlocked
                          ? "color-mix(in srgb, var(--moss) 12%, transparent)"
                          : "color-mix(in srgb, var(--oxford) 11%, transparent)",
                        color: campaign.ndaUnlocked ? "var(--moss)" : "var(--oxford)",
                      }}
                    >
                      {campaign.ndaUnlocked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          NDA dossier unlocked
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          NDA-protected dossier
                        </>
                      )}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-[var(--ink-soft)]">
                      {campaign.field ?? "Open Research"}
                    </span>
                  )}
                </div>

                {/* 4-step segmented progress bar */}
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {disclosureSegments.map((seg) => {
                    const lvlPillars = campaign.disclosureBreakdown.filter((p) => p.level === seg.level);
                    const earned = lvlPillars.reduce((s, p) => s + p.earnedPoints, 0);
                    const max = lvlPillars.reduce((s, p) => s + p.maxPoints, 0) || 25;
                    const pct = Math.round((earned / max) * 100);
                    return (
                      <div key={seg.level} className="space-y-1.5">
                        <div className="h-2 rounded-full bg-[var(--paper-deep)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              background: accent,
                              transitionTimingFunction: "var(--ease-fluid)",
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1 text-xs">
                          <span className="truncate font-medium text-[var(--ink-soft)]">{seg.name}</span>
                          <span className="tabular text-[11px] text-[var(--ink-faint)] shrink-0">{pct}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Collapsible 7-Pillar Checklist */}
                <details className="group mt-5 pt-4 border-t border-[var(--rule)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)] transition-colors select-none">
                    <span>
                      Disclosure checklist ({disclosedCount} of {campaign.disclosureBreakdown.length} pillars verified)
                    </span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--ink-soft)] transition-transform duration-300 group-open:rotate-180"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </summary>
                  <ul className="mt-3 divide-y divide-[var(--rule)]">
                    {campaign.disclosureBreakdown.map((p) => (
                      <li key={p.key} className="py-3 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {p.disclosed ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 mt-0.5 text-[var(--moss)]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className="h-4 w-4 shrink-0 mt-0.5 text-[var(--ink-faint)]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--ink)] flex flex-wrap items-center gap-2">
                              <span>{p.label}</span>
                              {p.ndaProtected && (
                                <span
                                  className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                                  style={{
                                    background: "color-mix(in srgb, var(--oxford) 10%, transparent)",
                                    color: "var(--oxford)",
                                  }}
                                >
                                  NDA
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--ink-soft)]">{p.detail}</p>
                          </div>
                        </div>
                        <span
                          className="text-xs font-semibold tabular shrink-0 whitespace-nowrap"
                          style={{ color: p.disclosed ? "var(--moss)" : "var(--ink-faint)" }}
                        >
                          {p.earnedPoints}/{p.maxPoints} pts
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </BezelCard>
            </section>

            {/* Clean Pill Tabs */}
            <div className="space-y-6">
              <div
                role="tablist"
                aria-label="Campaign details"
                className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[var(--paper-deep)] p-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  id="tab-overview"
                  aria-controls="panel-overview"
                  aria-selected={activeTab === "overview"}
                  onClick={() => setActiveTab("overview")}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 whitespace-nowrap ${
                    activeTab === "overview"
                      ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm ring-1 ring-[var(--rule)]"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                  style={{ transitionTimingFunction: "var(--ease-fluid)" }}
                >
                  Overview &amp; budget
                </button>
                <button
                  type="button"
                  role="tab"
                  id="tab-methodology"
                  aria-controls="panel-methodology"
                  aria-selected={activeTab === "methodology"}
                  onClick={() => setActiveTab("methodology")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 whitespace-nowrap ${
                    activeTab === "methodology"
                      ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm ring-1 ring-[var(--rule)]"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                  style={{ transitionTimingFunction: "var(--ease-fluid)" }}
                >
                  {deepLocked && <Lock className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />}
                  Methodology &amp; data
                </button>
                <button
                  type="button"
                  role="tab"
                  id="tab-updates"
                  aria-controls="panel-updates"
                  aria-selected={activeTab === "updates"}
                  onClick={() => setActiveTab("updates")}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 whitespace-nowrap ${
                    activeTab === "updates"
                      ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm ring-1 ring-[var(--rule)]"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                  style={{ transitionTimingFunction: "var(--ease-fluid)" }}
                >
                  Lab reports
                  {campaign.labUpdates.length > 0 && (
                    <span className="ml-1.5 text-xs tabular text-[var(--ink-soft)]">
                      {campaign.labUpdates.length}
                    </span>
                  )}
                </button>
              </div>

              {/* TAB 1: Overview & budget */}
              {activeTab === "overview" && (
                <div
                  id="panel-overview"
                  role="tabpanel"
                  aria-labelledby="tab-overview"
                  className="space-y-8"
                >
                  {/* Plain Summary */}
                  <section className="space-y-3">
                    <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">Research overview</h2>
                    <p className="max-w-[65ch] text-[0.975rem] leading-relaxed text-[var(--ink)]">
                      {campaign.publicSummary ?? "No public summary has been published yet."}
                    </p>
                  </section>

                  {/* Itemized Budget */}
                  <section className="space-y-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">Itemized budget</h2>
                      {campaign.budgetItems.length > 0 && (
                        <span className="text-sm font-semibold tabular text-[var(--ink-soft)]">
                          Total {fmtMoney(budgetTotal, "USD")}
                        </span>
                      )}
                    </div>

                    {campaign.budgetItems.length === 0 ? (
                      <p className="text-sm text-[var(--ink-soft)]">No itemized budget disclosed yet.</p>
                    ) : (
                      <BezelCard innerClassName="p-6 sm:p-7 space-y-5">
                        {/* Proportional Allocation Bar */}
                        <div className="h-3 w-full flex gap-0.5 rounded-full overflow-hidden bg-[var(--paper-deep)]">
                          {campaign.budgetItems.map((item, idx) => {
                            const pct = budgetTotal > 0 ? (item.amountUsd / budgetTotal) * 100 : 0;
                            return (
                              <div
                                key={`${item.category}-${idx}`}
                                title={`${item.category}: ${fmtMoney(item.amountUsd, "USD")} (${Math.round(pct)}%)`}
                                style={{
                                  width: `${pct}%`,
                                  background: BUDGET_PALETTE[idx % BUDGET_PALETTE.length],
                                }}
                              />
                            );
                          })}
                        </div>

                        {/* Line-item Ledger */}
                        <div className="divide-y divide-[var(--rule)]">
                          {campaign.budgetItems.map((item, idx) => {
                            const pct = budgetTotal > 0 ? Math.round((item.amountUsd / budgetTotal) * 100) : 0;
                            return (
                              <div
                                key={`${item.category}-${idx}`}
                                className="py-3.5 first:pt-1 last:pb-0 flex items-start justify-between gap-4"
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0 mt-1.5"
                                    style={{ background: BUDGET_PALETTE[idx % BUDGET_PALETTE.length] }}
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[var(--ink)]">{item.category}</div>
                                    {item.rationale && (
                                      <p className="mt-0.5 text-xs text-[var(--ink-soft)]">{item.rationale}</p>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right shrink-0 whitespace-nowrap">
                                  <div className="text-sm font-bold tabular text-[var(--ink)]">
                                    {fmtMoney(item.amountUsd, "USD")}
                                  </div>
                                  <div className="text-xs tabular text-[var(--ink-soft)]">{pct}%</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </BezelCard>
                    )}
                  </section>

                  {/* Milestones List */}
                  <section className="space-y-3">
                    <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">Milestones</h2>
                    {campaign.milestones.length === 0 ? (
                      <p className="text-sm text-[var(--ink-soft)]">No milestones disclosed yet.</p>
                    ) : (
                      <BezelCard innerClassName="p-6 sm:p-7">
                        <ol className="divide-y divide-[var(--rule)]">
                          {campaign.milestones.map((m, idx) => {
                            const fundingReached =
                              Number(campaign.raisedAmountUsd) >= Number(m.targetAmountUsd || 0);
                            const badgeColor = m.completed
                              ? "var(--moss)"
                              : fundingReached
                              ? "var(--oxford)"
                              : "var(--ink-soft)";
                            return (
                              <li
                                key={`${m.phase}-${idx}`}
                                className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                              >
                                <div className="flex items-start gap-3.5 min-w-0">
                                  <div
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular"
                                    style={{
                                      background: m.completed
                                        ? "color-mix(in srgb, var(--moss) 12%, transparent)"
                                        : fundingReached
                                        ? "color-mix(in srgb, var(--oxford) 12%, transparent)"
                                        : "var(--paper-deep)",
                                      color: badgeColor,
                                    }}
                                  >
                                    {m.completed ? (
                                      <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                                    ) : (
                                      idx + 1
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-semibold text-[var(--oxford)]">{m.phase}</span>
                                      <span
                                        className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                                        style={{
                                          background: m.completed
                                            ? "color-mix(in srgb, var(--moss) 12%, transparent)"
                                            : fundingReached
                                            ? "color-mix(in srgb, var(--oxford) 10%, transparent)"
                                            : "var(--paper-deep)",
                                          color: badgeColor,
                                        }}
                                      >
                                        {m.completed ? "Completed" : fundingReached ? "Tranche funded" : "Upcoming"}
                                      </span>
                                    </div>
                                    <div className="mt-1 text-base font-semibold text-[var(--ink)]">{m.title}</div>
                                    {m.deliverable && (
                                      <p className="mt-0.5 text-xs text-[var(--ink-soft)]">
                                        Deliverable: {m.deliverable}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="sm:text-right shrink-0 whitespace-nowrap">
                                  <div className="text-xs text-[var(--ink-soft)]">Target tranche</div>
                                  <div className="text-base font-bold tabular text-[var(--ink)]">
                                    {fmtMoney(m.targetAmountUsd, "USD")}
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      </BezelCard>
                    )}
                  </section>

                  {/* Recent Backers */}
                  {campaign.recentPledges.length > 0 && (
                    <section className="space-y-3">
                      <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                        Recent backers ({campaign.recentPledges.length})
                      </h2>
                      <BezelCard innerClassName="p-0 divide-y divide-[var(--rule)]">
                        {campaign.recentPledges.map((p) => (
                          <div
                            key={p.id}
                            className="px-6 py-4 flex items-start justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                                <span>{p.funderName}</span>
                                <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-soft)]">
                                  {fundingTypeLabel(p.fundingType)}
                                </span>
                              </div>
                              {p.milestoneLabel && (
                                <div className="mt-1 text-xs text-[var(--ink-soft)]">
                                  Earmarked for {p.milestoneLabel}
                                </div>
                              )}
                              {p.note && (
                                <p className="mt-1.5 text-xs italic text-[var(--ink-soft)]">
                                  &ldquo;{p.note}&rdquo;
                                </p>
                              )}
                            </div>
                            <div className="text-right shrink-0 whitespace-nowrap">
                              <div className="text-base font-bold tabular text-[var(--moss)]">
                                {fmtMoney(p.amountUsd, "USD")}
                              </div>
                              <div className="text-xs tabular text-[var(--ink-soft)]">
                                {p.createdAt ? fmtDate(p.createdAt) : "Recent"}
                              </div>
                            </div>
                          </div>
                        ))}
                      </BezelCard>
                    </section>
                  )}
                </div>
              )}

              {/* TAB 2: Methodology & data */}
              {activeTab === "methodology" && (
                <div
                  id="panel-methodology"
                  role="tabpanel"
                  aria-labelledby="tab-methodology"
                  className="space-y-6"
                >
                  {deepLocked ? (
                    <>
                      {/* Sleek Centered NDA Unlock Card */}
                      <BezelCard innerClassName="px-6 py-10 sm:px-10 sm:py-12 text-center">
                        <div
                          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                          style={{
                            background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                            color: "var(--oxford)",
                          }}
                        >
                          <Lock className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <h2 className="mt-5 text-xl font-bold tracking-tight text-[var(--ink)]">
                          NDA-protected technical dossier
                        </h2>
                        <p className="mx-auto mt-2.5 max-w-[54ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                          {campaign.deepDetailsNotice ??
                            "This lab shares its full methodology, preliminary pilot data, and code repository after a lightweight non-commercial confidentiality acknowledgment."}
                        </p>
                        <ul className="mx-auto mt-5 max-w-[48ch] space-y-1.5 text-left text-xs text-[var(--ink-soft)]">
                          <li className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--oxford)]" strokeWidth={2} aria-hidden="true" />
                            <span>Do not redistribute unpublished protocol parameters or raw pilot assays without PI consent.</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--oxford)]" strokeWidth={2} aria-hidden="true" />
                            <span>Instant dossier access is logged in the campaign audit trail with no paperwork delay.</span>
                          </li>
                        </ul>
                        <div className="mt-7 flex justify-center">
                          <PillButton
                            variant="accent"
                            disabled={ndaPending}
                            onClick={handleUnlockNda}
                          >
                            {ndaPending
                              ? "Unlocking dossier..."
                              : session.signedIn
                              ? "Accept NDA & unlock dossier"
                              : "Sign in to unlock dossier"}
                          </PillButton>
                        </div>
                      </BezelCard>

                      {/* Public Ethics Disclosure */}
                      {campaign.ethicsAndRisksDisclosure && (
                        <BezelCard innerClassName="p-6 sm:p-7">
                          <div className="text-xs font-semibold text-[var(--oxford)]">
                            Public ethics &amp; risk mitigation
                          </div>
                          <p className="mt-2.5 max-w-[65ch] text-sm leading-relaxed text-[var(--ink)]">
                            {campaign.ethicsAndRisksDisclosure}
                          </p>
                        </BezelCard>
                      )}
                    </>
                  ) : (
                    <div className="space-y-5">
                      {campaign.ndaRequiredForDeepDetails && (
                        <div
                          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                          style={{
                            background: "color-mix(in srgb, var(--moss) 12%, transparent)",
                            color: "var(--moss)",
                          }}
                        >
                          <Unlock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Confidentiality acknowledged · Full technical dossier unlocked
                        </div>
                      )}

                      <BezelCard innerClassName="p-6 sm:p-8 divide-y divide-[var(--rule)]">
                        <div className="pb-6">
                          <h2 className="text-base font-bold text-[var(--ink)]">
                            Experimental methodology &amp; protocol
                          </h2>
                          <p className="mt-2.5 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                            {campaign.methodologyDisclosure ?? "Methodology protocol has not been disclosed yet."}
                          </p>
                        </div>

                        <div className="py-6">
                          <h2 className="text-base font-bold text-[var(--ink)]">
                            Ethics, compliance &amp; risk mitigation
                          </h2>
                          <p className="mt-2.5 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                            {campaign.ethicsAndRisksDisclosure ?? "Not yet disclosed by the research team."}
                          </p>
                        </div>

                        <div className="py-6">
                          <h2 className="text-base font-bold text-[var(--ink)]">
                            Preliminary findings &amp; pilot evidence
                          </h2>
                          <p className="mt-2.5 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                            {campaign.preliminaryFindings ?? "Preliminary findings have not been uploaded yet."}
                          </p>
                        </div>

                        <div className="pt-6">
                          <h2 className="text-base font-bold text-[var(--ink)]">
                            Open code &amp; dataset repository
                          </h2>
                          <div className="mt-2.5 text-sm">
                            {campaign.dataRepoUrl ? (
                              <a
                                href={campaign.dataRepoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-medium text-[var(--oxford)] hover:underline break-all"
                              >
                                {campaign.dataRepoUrl}
                                <ExternalLink className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              </a>
                            ) : (
                              <span className="text-[var(--ink-soft)]">No repository link attached yet.</span>
                            )}
                          </div>
                        </div>
                      </BezelCard>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Lab reports */}
              {activeTab === "updates" && (
                <div
                  id="panel-updates"
                  role="tabpanel"
                  aria-labelledby="tab-updates"
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                      Chronological lab reports
                    </h2>
                    {campaign.isOwner && (
                      <PillButton
                        variant={showUpdateForm ? "ghost" : "accent"}
                        withIcon={false}
                        onClick={() => setShowUpdateForm((v) => !v)}
                      >
                        {showUpdateForm ? (
                          "Close composer"
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            Post lab report
                          </span>
                        )}
                      </PillButton>
                    )}
                  </div>

                  {campaign.isOwner && showUpdateForm && (
                    <BezelCard innerClassName="p-6 sm:p-7">
                      <form onSubmit={handlePublishUpdate} className="space-y-4">
                        <div className="text-xs font-semibold text-[var(--oxford)]">
                          Publish progress update to backers
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="lab-update-title" className="block text-xs font-semibold text-[var(--ink)]">
                            Report title *
                          </label>
                          <input
                            id="lab-update-title"
                            value={updateTitle}
                            onChange={(e) => setUpdateTitle(e.target.value)}
                            placeholder="e.g. Phase 1 sensor calibration completed"
                            className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="lab-update-body" className="block text-xs font-semibold text-[var(--ink)]">
                            Progress since last report *
                          </label>
                          <textarea
                            id="lab-update-body"
                            rows={3}
                            value={updateWhatWeDid}
                            onChange={(e) => setUpdateWhatWeDid(e.target.value)}
                            placeholder="Summarize completed experiments, field runs, or dataset releases."
                            className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="lab-update-findings" className="block text-xs font-semibold text-[var(--ink)]">
                            Key findings or metrics (optional)
                          </label>
                          <textarea
                            id="lab-update-findings"
                            rows={2}
                            value={updateFindings}
                            onChange={(e) => setUpdateFindings(e.target.value)}
                            placeholder="Share quantitative metrics, error bars, or lessons learned."
                            className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label htmlFor="lab-update-spend" className="block text-xs font-semibold text-[var(--ink)]">
                              Spend summary (optional)
                            </label>
                            <input
                              id="lab-update-spend"
                              value={updateSpend}
                              onChange={(e) => setUpdateSpend(e.target.value)}
                              placeholder="e.g. $2,400 spent on field sensors"
                              className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label htmlFor="lab-update-next" className="block text-xs font-semibold text-[var(--ink)]">
                              Next milestone (optional)
                            </label>
                            <input
                              id="lab-update-next"
                              value={updateNext}
                              onChange={(e) => setUpdateNext(e.target.value)}
                              placeholder="e.g. Open telemetry release"
                              className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                            />
                          </div>
                        </div>

                        {updateError && (
                          <div role="alert" className="text-xs font-medium text-[var(--oxblood)]">
                            {updateError}
                          </div>
                        )}

                        <div className="flex justify-end gap-3 pt-2">
                          <PillButton variant="ghost" onClick={() => setShowUpdateForm(false)}>
                            Cancel
                          </PillButton>
                          <PillButton type="submit" variant="accent" withIcon={false} disabled={updatePending}>
                            {updatePending ? "Publishing..." : "Publish lab report"}
                          </PillButton>
                        </div>
                      </form>
                    </BezelCard>
                  )}

                  {campaign.labUpdates.length === 0 ? (
                    <CleanEmptyState
                      title="No lab reports yet"
                      description="Backers receive chronological research milestones, pilot findings, and spend summaries here once the lab posts an update."
                    />
                  ) : (
                    <div className="space-y-5">
                      {campaign.labUpdates.map((u) => (
                        <article key={u.id}>
                          <BezelCard innerClassName="p-6 sm:p-7 space-y-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[var(--ink-soft)]">
                              <span className="font-semibold text-[var(--oxford)]">
                                {u.author?.fullName ?? "Research team"}
                              </span>
                              <span className="tabular">{u.createdAt ? fmtDate(u.createdAt) : "Recent"}</span>
                            </div>

                            <h3 className="text-lg font-bold tracking-tight text-[var(--ink)]">{u.title}</h3>
                            <p className="max-w-[65ch] text-sm leading-relaxed text-[var(--ink)]">{u.whatWeDid}</p>

                            {u.findings && (
                              <div className="rounded-xl bg-[var(--paper-deep)] p-4">
                                <div className="text-xs font-semibold text-[var(--moss)]">Key findings</div>
                                <p className="mt-1 text-sm leading-relaxed text-[var(--ink)]">{u.findings}</p>
                              </div>
                            )}

                            {(u.spendSummary || u.nextMilestone) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--rule)] text-xs">
                                {u.spendSummary && (
                                  <div>
                                    <div className="font-semibold text-[var(--ink)]">Spend summary</div>
                                    <div className="mt-0.5 text-[var(--ink-soft)]">{u.spendSummary}</div>
                                  </div>
                                )}
                                {u.nextMilestone && (
                                  <div>
                                    <div className="font-semibold text-[var(--ink)]">Next milestone</div>
                                    <div className="mt-0.5 text-[var(--ink-soft)]">{u.nextMilestone}</div>
                                  </div>
                                )}
                              </div>
                            )}
                          </BezelCard>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        }
        rail={
          /* Single compact, spacious BezelCard inside sticky-rail (no inner scrollbars) */
          <BezelCard innerClassName="p-6 sm:p-7">
            <div>
              <div className="text-3xl sm:text-4xl font-bold tracking-tight tabular text-[var(--ink)]">
                {fmtMoney(campaign.raisedAmountUsd, "USD")}
              </div>
              <div className="mt-1 text-sm tabular text-[var(--ink-soft)]">
                raised of {fmtMoney(campaign.goalAmountUsd, "USD")} goal ({campaign.progressPct}%)
              </div>

              <div className="mt-4 h-2 w-full rounded-full bg-[var(--paper-deep)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, campaign.progressPct)}%`,
                    background: campaign.status === "FUNDED" ? "var(--moss)" : "var(--oxford)",
                    transitionTimingFunction: "var(--ease-fluid)",
                  }}
                />
              </div>
            </div>

            {/* Clean 3-row summary: never wraps awkwardly */}
            <dl className="mt-6 divide-y divide-[var(--rule)] text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Disclosure</dt>
                <dd className="font-semibold tabular whitespace-nowrap" style={{ color: accent }}>
                  {campaign.disclosureScore}% {tierDisplay(campaign.disclosureTier)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Backers</dt>
                <dd className="font-semibold tabular whitespace-nowrap text-[var(--ink)]">
                  {campaign.backersCount}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Deadline</dt>
                <dd className="font-semibold tabular whitespace-nowrap text-[var(--ink)]">
                  {deadlineText}
                </dd>
              </div>
            </dl>

            {/* Primary Funding CTA */}
            <div className="mt-6">
              <PillButton
                variant="accent"
                disabled={campaign.status === "PAUSED"}
                onClick={openFundModal}
                className="w-full justify-between"
              >
                {campaign.status === "PAUSED"
                  ? "Campaign paused"
                  : session.signedIn
                  ? "Fund this research"
                  : "Sign in to fund"}
              </PillButton>
              <p className="mt-3 text-xs leading-relaxed text-[var(--ink-soft)]">
                Direct-to-lab support with $0 upfront fee for researchers and public progress reporting.
              </p>
            </div>

            {/* Compact Links to PI Faculty Hub & Linked Research Project */}
            {(campaign.researcher || campaign.linkedProjectId) && (
              <div className="mt-6 pt-5 border-t border-[var(--rule)] space-y-3.5">
                {campaign.researcher && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                        style={{
                          background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                          color: "var(--oxford)",
                        }}
                        aria-hidden="true"
                      >
                        {campaign.researcher.fullName.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink)] truncate">
                          {campaign.researcher.fullName}
                        </div>
                        <div className="text-xs text-[var(--ink-soft)] truncate">
                          {campaign.institution ?? "Principal Investigator"}
                        </div>
                      </div>
                    </div>
                    {researcherHref && (
                      <a
                        href={researcherHref}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)] hover:underline shrink-0 whitespace-nowrap"
                      >
                        Faculty hub
                        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                {campaign.linkedProjectId && (
                  <a
                    href={`#/research/${campaign.linkedProjectId}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-xs transition-colors hover:text-[var(--oxford)]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FlaskConical className="h-4 w-4 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="font-medium text-[var(--ink)] truncate">
                        {campaign.linkedProjectTitle ?? `Research project #${campaign.linkedProjectId}`}
                      </span>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-soft)]" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </BezelCard>
        }
      />

      {/* Accessible 3-Step Funding Modal */}
      {fundModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 backdrop-blur-sm"
          style={{ background: "rgba(9, 13, 22, 0.68)" }}
          onClick={() => setFundModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Fund ${campaign.title}`}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bezel-outer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bezel-inner overflow-hidden">
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-[var(--rule)] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--oxford)]">
                    {fundStep === 4 ? "Pledge confirmed" : `Step ${fundStep} of 3`}
                  </div>
                  <h3 className="mt-0.5 text-lg font-bold tracking-tight text-[var(--ink)] truncate">
                    {campaign.title}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close funding modal"
                  onClick={() => setFundModalOpen(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Clean 3-Step Progress Indicator */}
              {fundStep < 4 && (
                <div className="px-6 pt-4 grid grid-cols-3 gap-2">
                  {[
                    { n: 1, label: "Backing type" },
                    { n: 2, label: "Amount" },
                    { n: 3, label: "Confirm" },
                  ].map((s) => (
                    <div key={s.n} className="space-y-1.5">
                      <div
                        className="h-1.5 rounded-full transition-colors duration-300"
                        style={{
                          background: fundStep >= s.n ? "var(--oxford)" : "var(--paper-deep)",
                        }}
                      />
                      <div
                        className="text-xs font-medium"
                        style={{
                          color: fundStep === s.n ? "var(--oxford)" : "var(--ink-soft)",
                        }}
                      >
                        {s.n}. {s.label}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Modal Body */}
              <div className="p-6 space-y-5">
                {fundStep === 1 && (
                  <div className="space-y-3">
                    <p className="text-sm text-[var(--ink-soft)]">
                      Choose how you would like to back this research lab:
                    </p>
                    {[
                      {
                        type: "MICRO_GRANT" as FundingType,
                        title: "Micro-Grant",
                        desc: "Unrestricted seed support for lab consumables, fieldwork, or open datasets.",
                        icon: Sparkles,
                      },
                      {
                        type: "MILESTONE_TRANCHE" as FundingType,
                        title: "Milestone Tranche",
                        desc: "Earmark your pledge toward a specific research phase and deliverable.",
                        icon: Award,
                      },
                      {
                        type: "LAB_SPONSORSHIP" as FundingType,
                        title: "Lab Sponsorship",
                        desc: "Sponsor core instrumentation, student fellowships, or open-science releases.",
                        icon: Users,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = fundingType === opt.type;
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={() => setFundingType(opt.type)}
                          className="w-full text-left rounded-2xl p-4 flex items-start gap-3.5 transition-all duration-300"
                          style={{
                            background: active
                              ? "color-mix(in srgb, var(--oxford) 9%, var(--paper-raised))"
                              : "var(--paper-deep)",
                            boxShadow: active
                              ? "inset 0 0 0 1.5px var(--oxford)"
                              : "inset 0 0 0 1px transparent",
                            transitionTimingFunction: "var(--ease-fluid)",
                          }}
                        >
                          <Icon
                            className="h-5 w-5 shrink-0 mt-0.5"
                            strokeWidth={1.75}
                            style={{ color: active ? "var(--oxford)" : "var(--ink-soft)" }}
                            aria-hidden="true"
                          />
                          <div>
                            <div className="text-sm font-semibold text-[var(--ink)]">{opt.title}</div>
                            <div className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
                              {opt.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    <div className="pt-2 flex justify-end">
                      <PillButton variant="accent" onClick={() => setFundStep(2)}>
                        Continue
                      </PillButton>
                    </div>
                  </div>
                )}

                {fundStep === 2 && (
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink)] mb-2">
                        Quick preset amounts (USD)
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {PRESET_AMOUNTS.map((amt) => {
                          const selected = Number(amountInput) === amt;
                          return (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setAmountInput(String(amt))}
                              className="rounded-full py-2.5 text-sm font-semibold tabular transition-all duration-300"
                              style={{
                                background: selected ? "var(--oxford)" : "var(--paper-deep)",
                                color: selected ? "var(--primary-foreground)" : "var(--ink)",
                                transitionTimingFunction: "var(--ease-fluid)",
                              }}
                            >
                              ${amt.toLocaleString()}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="custom-pledge-amount" className="block text-xs font-semibold text-[var(--ink)]">
                        Custom amount (USD)
                      </label>
                      <input
                        id="custom-pledge-amount"
                        type="number"
                        min={1}
                        step="1"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="w-full rounded-xl bg-[var(--paper-deep)] px-4 py-2.5 text-lg font-semibold tabular text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                      />
                    </div>

                    {campaign.milestones.length > 0 && (
                      <div className="space-y-1.5">
                        <label htmlFor="pledge-milestone" className="block text-xs font-semibold text-[var(--ink)]">
                          Earmark for milestone (optional)
                        </label>
                        <select
                          id="pledge-milestone"
                          value={milestoneLabel}
                          onChange={(e) => setMilestoneLabel(e.target.value)}
                          className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                        >
                          <option value="">General campaign support</option>
                          {campaign.milestones.map((m, idx) => (
                            <option key={idx} value={`${m.phase}: ${m.title}`}>
                              {m.phase}: {m.title} ({fmtMoney(m.targetAmountUsd, "USD")})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label htmlFor="pledge-note" className="block text-xs font-semibold text-[var(--ink)]">
                        Note to researcher (optional)
                      </label>
                      <textarea
                        id="pledge-note"
                        rows={2}
                        value={pledgeNote}
                        onChange={(e) => setPledgeNote(e.target.value)}
                        placeholder="e.g. Looking forward to your open calibration dataset."
                        className="w-full rounded-xl bg-[var(--paper-deep)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-[var(--ink-soft)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={anonymous}
                        onChange={(e) => setAnonymous(e.target.checked)}
                        className="accent-[var(--oxford)]"
                      />
                      <span>List my pledge publicly as Anonymous Funder</span>
                    </label>

                    {pledgeError && (
                      <div role="alert" className="text-xs font-medium text-[var(--oxblood)]">
                        {pledgeError}
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between gap-3">
                      <PillButton variant="ghost" onClick={() => setFundStep(1)}>
                        Back
                      </PillButton>
                      <PillButton
                        variant="accent"
                        onClick={() => {
                          if (!Number(amountInput) || Number(amountInput) <= 0) {
                            setPledgeError("Enter an amount of at least $1.");
                            return;
                          }
                          setPledgeError("");
                          setFundStep(3);
                        }}
                      >
                        Review pledge
                      </PillButton>
                    </div>
                  </div>
                )}

                {fundStep === 3 && (
                  <div className="space-y-5">
                    <dl className="rounded-2xl bg-[var(--paper-deep)] p-5 divide-y divide-[var(--rule)] text-sm">
                      <div className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
                        <dt className="text-[var(--ink-soft)] whitespace-nowrap">Backing type</dt>
                        <dd className="font-semibold text-[var(--ink)] whitespace-nowrap">
                          {fundingTypeLabel(fundingType)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-[var(--ink-soft)] whitespace-nowrap">Pledge amount</dt>
                        <dd className="text-xl font-bold tabular text-[var(--moss)] whitespace-nowrap">
                          {fmtMoney(Number(amountInput), "USD")}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-[var(--ink-soft)] whitespace-nowrap">Disclosure</dt>
                        <dd className="font-semibold tabular whitespace-nowrap" style={{ color: accent }}>
                          {campaign.disclosureScore}% {tierDisplay(campaign.disclosureTier)}
                        </dd>
                      </div>
                      {milestoneLabel && (
                        <div className="flex items-start justify-between gap-4 py-2.5">
                          <dt className="text-[var(--ink-soft)] whitespace-nowrap">Milestone</dt>
                          <dd className="text-right font-medium text-[var(--ink)]">{milestoneLabel}</dd>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-4 py-2.5 last:pb-0">
                        <dt className="text-[var(--ink-soft)] whitespace-nowrap">Attribution</dt>
                        <dd className="font-medium text-[var(--ink)]">
                          {anonymous ? "Anonymous Funder" : session.name}
                        </dd>
                      </div>
                    </dl>

                    {pledgeError && (
                      <div role="alert" className="text-xs font-medium text-[var(--oxblood)]">
                        {pledgeError}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <PillButton variant="ghost" onClick={() => setFundStep(2)}>
                        Edit
                      </PillButton>
                      <PillButton
                        variant="accent"
                        withIcon={false}
                        disabled={pledgePending}
                        onClick={handleConfirmPledge}
                      >
                        {pledgePending ? "Confirming..." : "Confirm pledge"}
                      </PillButton>
                    </div>
                  </div>
                )}

                {fundStep === 4 && (
                  <div className="py-4 text-center space-y-4">
                    <div
                      className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                      style={{
                        background: "color-mix(in srgb, var(--moss) 12%, transparent)",
                        color: "var(--moss)",
                      }}
                    >
                      <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <h4 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                      Funding pledge recorded
                    </h4>
                    <p className="mx-auto max-w-[40ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                      Your <strong className="text-[var(--ink)]">{fmtMoney(confirmedAmount, "USD")}</strong>{" "}
                      {fundingTypeLabel(fundingType).toLowerCase()} has been logged and the principal investigator has been notified.
                    </p>
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                      <PillButton variant="accent" withIcon={false} onClick={() => setFundModalOpen(false)}>
                        Back to campaign
                      </PillButton>
                      <PillLink
                        href="#/funding"
                        variant="ghost"
                        className="text-sm"
                      >
                        All campaigns
                      </PillLink>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

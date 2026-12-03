import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  FlaskConical,
  HeartHandshake,
  Lock,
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
  fundingUnlockNda,
  fundingTypeLabel,
  tierLabel,
} from "../api/fundingApi";
import { DataList, DetailShell, H2 } from "../components/DetailShell";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

const BUDGET_PALETTE = ["var(--oxford)", "var(--gold)", "var(--moss)", "var(--ink-soft)", "var(--oxblood)"];
const PRESET_AMOUNTS = [50, 250, 1000, 2500];

function tierAccent(tier: DisclosureTier): string {
  switch (tier) {
    case "OPEN_SCIENCE":
      return "var(--moss)";
    case "VERIFIED":
      return "var(--oxford)";
    case "STRUCTURED":
      return "var(--gold)";
    default:
      return "var(--ink-soft)";
  }
}

export default function FundingDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [campaign, setCampaign] = useState<FundingCampaignDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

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

  // Lab update form state (owner only)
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
      toast("Lab Report update published to backers.", "ok");
      await load();
    } catch (e) {
      setUpdateError(e instanceof ApiError ? e.message : "Failed to publish lab update.");
    } finally {
      setUpdatePending(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-36 pb-32">
        <div className="space-y-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-5 rounded bg-[var(--rule-strong)] opacity-45"
              style={{ width: `${82 - i * 10}%` }}
            />
          ))}
        </div>
      </main>
    );
  }

  if (error || !campaign) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-36 pb-32">
        <a href="#/funding" className="mono inline-flex items-center gap-2" style={{ color: "var(--ink-soft)" }}>
          <span style={{ color: "var(--gold)" }}>←</span> Disclosure-Driven Funding
        </a>
        <div className="mt-16 text-center">
          <div className="mono" style={{ color: error?.status === 404 ? "var(--gold)" : "var(--oxblood)" }}>
            {error?.status === 404 ? "404 — NOT FOUND" : "ERROR"}
          </div>
          <h1 className="serif mt-4 !text-3xl">{error?.message ?? "Campaign not found."}</h1>
          <a href="#/funding" className="btn-ink mt-6 inline-flex">
            <span>Return to funding marketplace</span>
          </a>
        </div>
      </main>
    );
  }

  const accent = tierAccent(campaign.disclosureTier);
  const deepLocked = campaign.ndaRequiredForDeepDetails && !campaign.ndaUnlocked && !campaign.isOwner;
  const researcherHref = campaign.researcher?.roles?.includes("FACULTY")
    ? `#/faculty/${campaign.researcher.id}`
    : campaign.researcher
    ? `#/profile/${campaign.researcher.id}`
    : undefined;

  return (
    <>
      <DetailShell
        back={{ href: "#/funding", label: "Disclosure-Driven Funding" }}
        index={`${campaign.disclosureScore}% ${tierLabel(campaign.disclosureTier)}`}
        kicker={`${campaign.institution ?? "RESEARCH LAB"}${campaign.lab ? ` · ${campaign.lab.toUpperCase()}` : ""}`}
        meta={campaign.status === "FUNDED" ? "FULLY FUNDED" : `ENDS ${fmtDate(campaign.deadline)}`}
        title={campaign.title}
        lede={campaign.tagline ?? undefined}
        body={
          <>
            {/* 4-Level Disclosure Meter Card */}
            <section
              className="border p-6"
              style={{
                borderColor: accent,
                background: `color-mix(in srgb, ${accent} 5%, var(--paper-raised))`,
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="mono flex items-center gap-2" style={{ color: accent }}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    AUTOMATED 4-LEVEL DISCLOSURE METER
                  </div>
                  <div className="serif text-3xl mt-2 tabular">
                    {campaign.disclosureScore}% Disclosed · {tierLabel(campaign.disclosureTier)}
                  </div>
                </div>
                {campaign.ndaRequiredForDeepDetails && (
                  <span
                    className="mono px-3 py-1.5 border inline-flex items-center gap-2 text-[10px]"
                    style={{
                      borderColor: campaign.ndaUnlocked ? "var(--moss)" : "var(--gold)",
                      color: campaign.ndaUnlocked ? "var(--moss)" : "var(--gold)",
                    }}
                  >
                    {campaign.ndaUnlocked ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        NDA DOSSIER UNLOCKED
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        NDA-PROTECTED DEEP DOSSIER
                      </>
                    )}
                  </span>
                )}
              </div>

              {/* 4-segment visual bar */}
              <div className="mt-4 grid grid-cols-4 gap-2">
                {[
                  { level: "Level 1", name: "Public Summary", range: [0, 25] },
                  { level: "Level 2", name: "Budget & Milestones", range: [25, 50] },
                  { level: "Level 3", name: "Methods & Ethics", range: [50, 75] },
                  { level: "Level 4", name: "Pilot Data & Repo", range: [75, 100] },
                ].map((seg, i) => {
                  const lvlPillars = campaign.disclosureBreakdown.filter((p) => p.level === i + 1);
                  const earned = lvlPillars.reduce((s, p) => s + p.earnedPoints, 0);
                  const max = lvlPillars.reduce((s, p) => s + p.maxPoints, 0) || 25;
                  const pct = Math.round((earned / max) * 100);
                  return (
                    <div key={seg.level} className="space-y-1.5">
                      <div className="h-2 bg-[var(--paper-deep)] overflow-hidden">
                        <div className="h-full transition-all" style={{ width: `${pct}%`, background: accent }} />
                      </div>
                      <div className="mono text-[9px] truncate">{seg.level}</div>
                      <div className="text-[11px] truncate" style={{ color: "var(--ink-soft)" }}>
                        {seg.name}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 7-Pillar Checklist */}
              <div className="mt-5 pt-4 border-t border-[var(--rule)] grid sm:grid-cols-2 gap-2.5">
                {campaign.disclosureBreakdown.map((p) => (
                  <div
                    key={p.key}
                    className="p-3 border border-[var(--rule)] bg-[var(--paper-raised)] flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {p.disclosed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--moss)]" aria-hidden="true" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--ink-faint)]" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold flex items-center gap-1.5 flex-wrap">
                          <span>{p.label}</span>
                          {p.ndaProtected && (
                            <span className="mono text-[9px] px-1.5 py-0.5 bg-[var(--paper-deep)]" style={{ color: "var(--gold)" }}>
                              NDA
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: "var(--ink-soft)" }}>
                          {p.detail}
                        </div>
                      </div>
                    </div>
                    <span className="mono text-[10px] tabular shrink-0" style={{ color: p.disclosed ? "var(--moss)" : "var(--ink-faint)" }}>
                      {p.earnedPoints}/{p.maxPoints}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Level 1: Public Research Summary */}
            <section className="space-y-4">
              <H2 index="01">Public Research Summary</H2>
              <p className="text-base leading-relaxed" style={{ color: "var(--ink)" }}>
                {campaign.publicSummary ?? "No public summary has been added yet."}
              </p>
            </section>

            {/* Level 2a: Itemized Budget Breakdown */}
            <section className="space-y-4">
              <H2 index="02">Itemized Budget Breakdown</H2>
              {campaign.budgetItems.length === 0 ? (
                <div className="p-5 border border-dashed border-[var(--rule)] text-sm" style={{ color: "var(--ink-soft)" }}>
                  No itemized budget disclosed yet.
                </div>
              ) : (
                <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5 space-y-5">
                  {/* Visual Proportional Bar */}
                  <div>
                    <div className="flex items-baseline justify-between mb-2">
                      <span className="mono text-[10px]">PROPORTIONAL ALLOCATION</span>
                      <span className="mono text-[10px] tabular">
                        TOTAL {fmtMoney(budgetTotal, "USD")}
                      </span>
                    </div>
                    <div className="h-4 w-full flex overflow-hidden bg-[var(--paper-deep)]">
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
                  </div>

                  {/* Line-item Ledger */}
                  <div className="divide-y divide-[var(--rule)]">
                    {campaign.budgetItems.map((item, idx) => {
                      const pct = budgetTotal > 0 ? Math.round((item.amountUsd / budgetTotal) * 100) : 0;
                      return (
                        <div key={`${item.category}-${idx}`} className="py-3.5 flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className="h-3 w-3 shrink-0 mt-1"
                              style={{ background: BUDGET_PALETTE[idx % BUDGET_PALETTE.length] }}
                            />
                            <div>
                              <div className="text-sm font-semibold">{item.category}</div>
                              <p className="text-xs mt-0.5" style={{ color: "var(--ink-soft)" }}>
                                {item.rationale}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="serif text-base tabular">{fmtMoney(item.amountUsd, "USD")}</div>
                            <div className="mono text-[10px] tabular">{pct}%</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Level 2b: Milestone Tracker */}
            <section className="space-y-4">
              <H2 index="03">Milestone Delivery Schedule</H2>
              {campaign.milestones.length === 0 ? (
                <div className="p-5 border border-dashed border-[var(--rule)] text-sm" style={{ color: "var(--ink-soft)" }}>
                  No milestones disclosed yet.
                </div>
              ) : (
                <ol className="space-y-3">
                  {campaign.milestones.map((m, idx) => {
                    const fundingReached = Number(campaign.raisedAmountUsd) >= Number(m.targetAmountUsd || 0);
                    return (
                      <li
                        key={`${m.phase}-${idx}`}
                        className="p-5 border border-[var(--rule)] bg-[var(--paper-raised)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className="h-8 w-8 shrink-0 flex items-center justify-center border mono text-xs"
                            style={{
                              borderColor: m.completed ? "var(--moss)" : fundingReached ? "var(--gold)" : "var(--rule-strong)",
                              color: m.completed ? "var(--moss)" : fundingReached ? "var(--gold)" : "var(--ink-soft)",
                            }}
                          >
                            {m.completed ? "✓" : String(idx + 1).padStart(2, "0")}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                                {m.phase}
                              </span>
                              <span
                                className="mono text-[9px] px-2 py-0.5 border"
                                style={{
                                  borderColor: m.completed ? "var(--moss)" : fundingReached ? "var(--gold)" : "var(--rule-strong)",
                                  color: m.completed ? "var(--moss)" : fundingReached ? "var(--gold)" : "var(--ink-soft)",
                                }}
                              >
                                {m.completed ? "COMPLETED" : fundingReached ? "TRANCHE FUNDED" : "UPCOMING"}
                              </span>
                            </div>
                            <div className="serif text-lg mt-1">{m.title}</div>
                            <p className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                              Deliverable: {m.deliverable}
                            </p>
                          </div>
                        </div>
                        <div className="sm:text-right shrink-0">
                          <div className="mono text-[10px]">TARGET TRANCHE</div>
                          <div className="serif text-lg tabular">{fmtMoney(m.targetAmountUsd, "USD")}</div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Level 3 & 4: Technical Dossier + NDA Gate */}
            <section className="space-y-5">
              <H2 index="04">Scientific Protocol, Ethics &amp; Pilot Evidence</H2>

              {/* Ethics always visible */}
              <div className="p-5 border border-[var(--rule)] bg-[var(--paper-raised)]">
                <div className="mono text-[10px]" style={{ color: "var(--oxford)" }}>
                  LEVEL 3B · ETHICS, COMPLIANCE &amp; RISK MITIGATION (ALWAYS PUBLIC)
                </div>
                <p className="mt-2.5 text-sm leading-relaxed" style={{ color: "var(--ink)" }}>
                  {campaign.ethicsAndRisksDisclosure ?? "Not yet disclosed by the research team."}
                </p>
              </div>

              {deepLocked ? (
                <div
                  className="p-6 border-2"
                  style={{
                    borderColor: "var(--gold)",
                    background: "color-mix(in srgb, var(--gold) 6%, var(--paper-raised))",
                  }}
                >
                  <div className="flex items-start gap-4">
                    <Lock className="h-6 w-6 shrink-0 text-[var(--gold)] mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                        PRIVATE TECHNICAL DOSSIER · 1-CLICK NDA GATE
                      </div>
                      <h3 className="serif text-xl mt-1.5">
                        Methodology, Preliminary Findings &amp; Repository Protected
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                        {campaign.deepDetailsNotice ??
                          "This lab has documented its full experimental protocol and pilot benchmarks but gates deep technical specifications under a lightweight non-commercial confidentiality acknowledgment to protect pending humanitarian licensing."}
                      </p>
                      <ul className="mt-3 text-xs space-y-1" style={{ color: "var(--ink-soft)" }}>
                        <li>• You agree not to redistribute unpublished protocol parameters or raw pilot assays without PI consent.</li>
                        <li>• Instant access is logged in the campaign audit trail with zero paperwork delay.</li>
                      </ul>
                      <div className="mt-5">
                        <button
                          type="button"
                          onClick={handleUnlockNda}
                          disabled={ndaPending}
                          className="btn-ink btn-gold"
                          style={{ opacity: ndaPending ? 0.65 : 1 }}
                        >
                          <span className="inline-flex items-center gap-2">
                            <Unlock className="h-4 w-4" aria-hidden="true" />
                            {ndaPending
                              ? "Unlocking Dossier…"
                              : session.signedIn
                              ? "Accept Confidentiality Agreement & Unlock Technical Dossier"
                              : "Sign In to Accept Confidentiality Agreement & Unlock"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {campaign.ndaRequiredForDeepDetails && (
                    <div
                      className="px-4 py-2.5 border text-xs mono flex items-center gap-2"
                      style={{ borderColor: "var(--moss)", color: "var(--moss)" }}
                    >
                      <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                      CONFIDENTIALITY ACKNOWLEDGED — FULL TECHNICAL DOSSIER VISIBLE
                    </div>
                  )}

                  <div className="p-5 border border-[var(--rule)] bg-[var(--paper-raised)]">
                    <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                      LEVEL 3A · EXPERIMENTAL METHODOLOGY &amp; PROTOCOL
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed">
                      {campaign.methodologyDisclosure ?? "Methodology protocol has not been disclosed yet."}
                    </p>
                  </div>

                  <div className="p-5 border border-[var(--rule)] bg-[var(--paper-raised)]">
                    <div className="mono text-[10px]" style={{ color: "var(--moss)" }}>
                      LEVEL 4A · PRELIMINARY FINDINGS &amp; PILOT EVIDENCE
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed">
                      {campaign.preliminaryFindings ?? "Preliminary findings have not been uploaded yet."}
                    </p>
                  </div>

                  <div className="p-5 border border-[var(--rule)] bg-[var(--paper-raised)] flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="mono text-[10px]" style={{ color: "var(--oxford)" }}>
                        LEVEL 4B · OPEN CODE &amp; DATASET REPOSITORY
                      </div>
                      <div className="mt-1.5 text-sm">
                        {campaign.dataRepoUrl ? (
                          <a
                            href={campaign.dataRepoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline underline-offset-4 inline-flex items-center gap-1.5 hover:text-[var(--gold)]"
                          >
                            {campaign.dataRepoUrl}
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <span style={{ color: "var(--ink-soft)" }}>No repository URL linked yet.</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Lab Report Updates */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1">
                  <H2 index="05">Lab Report Updates ({campaign.labUpdates.length})</H2>
                </div>
                {campaign.isOwner && (
                  <button
                    type="button"
                    onClick={() => setShowUpdateForm((v) => !v)}
                    className="btn-ink btn-gold"
                  >
                    <span>{showUpdateForm ? "Close Update Form" : "Post Lab Update"}</span>
                  </button>
                )}
              </div>

              {campaign.isOwner && showUpdateForm && (
                <form
                  onSubmit={handlePublishUpdate}
                  className="p-5 border border-[var(--rule-strong)] bg-[var(--paper-raised)] space-y-4"
                >
                  <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                    PUBLISH TRANSPARENT LAB REPORT
                  </div>
                  <input
                    value={updateTitle}
                    onChange={(e) => setUpdateTitle(e.target.value)}
                    placeholder="Update title (e.g. Phase 1 calibration verified)"
                    className="w-full border-b border-[var(--rule-strong)] py-2 text-sm outline-none"
                  />
                  <textarea
                    rows={3}
                    value={updateWhatWeDid}
                    onChange={(e) => setUpdateWhatWeDid(e.target.value)}
                    placeholder="What we did since the last report *"
                    className="w-full border border-[var(--rule)] p-3 text-sm outline-none"
                  />
                  <textarea
                    rows={2}
                    value={updateFindings}
                    onChange={(e) => setUpdateFindings(e.target.value)}
                    placeholder="Key findings or metrics (optional)"
                    className="w-full border border-[var(--rule)] p-3 text-sm outline-none"
                  />
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      value={updateSpend}
                      onChange={(e) => setUpdateSpend(e.target.value)}
                      placeholder="Spend summary (e.g. $2,400 spent on sensors)"
                      className="border-b border-[var(--rule-strong)] py-2 text-xs outline-none"
                    />
                    <input
                      value={updateNext}
                      onChange={(e) => setUpdateNext(e.target.value)}
                      placeholder="Next milestone target"
                      className="border-b border-[var(--rule-strong)] py-2 text-xs outline-none"
                    />
                  </div>
                  {updateError && (
                    <div className="mono text-[10px]" style={{ color: "var(--oxblood)" }}>
                      {updateError}
                    </div>
                  )}
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setShowUpdateForm(false)} className="btn-ink btn-ghost">
                      <span>Cancel</span>
                    </button>
                    <button type="submit" disabled={updatePending} className="btn-ink btn-gold">
                      <span>{updatePending ? "Publishing…" : "Publish Lab Report"}</span>
                    </button>
                  </div>
                </form>
              )}

              {campaign.labUpdates.length === 0 ? (
                <div className="p-6 border border-dashed border-[var(--rule)] text-sm" style={{ color: "var(--ink-soft)" }}>
                  No Lab Report updates posted yet. Backers receive transparent progress and spend updates here.
                </div>
              ) : (
                <div className="space-y-4">
                  {campaign.labUpdates.map((u) => (
                    <article
                      key={u.id}
                      className="p-5 border border-[var(--rule)] bg-[var(--paper-raised)] space-y-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                          LAB REPORT · {u.author?.fullName ?? "RESEARCH TEAM"}
                        </span>
                        <span className="mono text-[10px]">{fmtDate(u.createdAt)}</span>
                      </div>
                      <h3 className="serif text-xl">{u.title}</h3>
                      <p className="text-sm leading-relaxed">{u.whatWeDid}</p>
                      {u.findings && (
                        <div className="p-3 bg-[var(--paper-deep)] text-xs">
                          <strong className="mono text-[10px] block mb-1" style={{ color: "var(--moss)" }}>
                            KEY FINDINGS
                          </strong>
                          {u.findings}
                        </div>
                      )}
                      <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--rule)] text-xs">
                        {u.spendSummary && (
                          <div>
                            <span className="mono text-[9px] block">SPEND SUMMARY</span>
                            <span style={{ color: "var(--ink-soft)" }}>{u.spendSummary}</span>
                          </div>
                        )}
                        {u.nextMilestone && (
                          <div>
                            <span className="mono text-[9px] block">NEXT MILESTONE</span>
                            <span style={{ color: "var(--ink-soft)" }}>{u.nextMilestone}</span>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Backers */}
            <section className="space-y-4">
              <H2 index="06">Recent Backers &amp; Pledges ({campaign.recentPledges.length})</H2>
              {campaign.recentPledges.length === 0 ? (
                <div className="p-6 border border-dashed border-[var(--rule)] text-sm" style={{ color: "var(--ink-soft)" }}>
                  Be the first science backer to support this lab.
                </div>
              ) : (
                <ul className="border border-[var(--rule)] bg-[var(--paper-raised)] divide-y divide-[var(--rule)]">
                  {campaign.recentPledges.map((p) => (
                    <li key={p.id} className="p-4 flex items-start justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold flex flex-wrap items-center gap-2">
                          <span>{p.funderName}</span>
                          <span className="mono text-[9px] px-2 py-0.5 bg-[var(--paper-deep)]">
                            {fundingTypeLabel(p.fundingType)}
                          </span>
                          {p.milestoneLabel && (
                            <span className="text-xs font-normal" style={{ color: "var(--ink-soft)" }}>
                              · {p.milestoneLabel}
                            </span>
                          )}
                        </div>
                        {p.note && (
                          <p className="text-xs mt-1 italic" style={{ color: "var(--ink-soft)" }}>
                            &ldquo;{p.note}&rdquo;
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="serif text-base tabular" style={{ color: "var(--moss)" }}>
                          {fmtMoney(p.amountUsd, "USD")}
                        </div>
                        <div className="mono text-[10px]">{fmtDate(p.createdAt)}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        }
        rail={
          <>
            {/* Funding Progress & Action Card */}
            <div className="border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-6 space-y-5">
              <div>
                <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                  FUNDING PROGRESS
                </div>
                <div className="serif text-3xl mt-1.5 tabular" style={{ color: "var(--ink)" }}>
                  {fmtMoney(campaign.raisedAmountUsd, "USD")}
                </div>
                <div className="text-xs mt-1 tabular" style={{ color: "var(--ink-soft)" }}>
                  raised of {fmtMoney(campaign.goalAmountUsd, "USD")} goal ({campaign.progressPct}%)
                </div>
                <div className="mt-3 h-2.5 w-full bg-[var(--paper-deep)] overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${Math.min(100, campaign.progressPct)}%`,
                      background: campaign.status === "FUNDED" ? "var(--moss)" : "var(--gold)",
                    }}
                  />
                </div>
              </div>

              <DataList
                rows={[
                  { k: "DISCLOSURE", v: <span style={{ color: accent }}>{campaign.disclosureScore}% · {tierLabel(campaign.disclosureTier)}</span> },
                  { k: "BACKERS", v: <span className="tabular">{campaign.backersCount}</span> },
                  { k: "STATUS", v: campaign.status },
                  { k: "DEADLINE", v: fmtDate(campaign.deadline) },
                  { k: "FIELD", v: campaign.field ?? "—" },
                ]}
              />

              <button
                type="button"
                disabled={campaign.status === "PAUSED"}
                onClick={openFundModal}
                className="btn-ink btn-gold w-full justify-center"
                style={{ opacity: campaign.status === "PAUSED" ? 0.5 : 1 }}
              >
                <span className="inline-flex items-center gap-2">
                  <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                  {campaign.status === "PAUSED"
                    ? "Campaign Paused"
                    : session.signedIn
                    ? "Fund This Research"
                    : "Sign In to Fund Research"}
                </span>
              </button>

              <p className="text-[11px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                Direct-to-lab transparency: $0 upfront fee for researchers; every tranche is paired with public Lab Report updates.
              </p>
            </div>

            {/* Principal Investigator Cross-Link */}
            {campaign.researcher && (
              <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5 space-y-3">
                <div className="mono text-[10px]" style={{ color: "var(--ink-faint)" }}>
                  PRINCIPAL INVESTIGATOR
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 border border-[var(--rule-strong)] flex items-center justify-center serif text-lg">
                    {campaign.researcher.fullName.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{campaign.researcher.fullName}</div>
                    <div className="text-xs truncate" style={{ color: "var(--ink-soft)" }}>
                      {campaign.institution ?? "University Faculty"}
                    </div>
                  </div>
                </div>
                {researcherHref && (
                  <a
                    href={researcherHref}
                    className="inline-flex items-center gap-1.5 text-xs underline underline-offset-4 hover:text-[var(--gold)]"
                  >
                    Open Faculty Hub &amp; Publications <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}

            {/* Linked Research Project Cross-Link */}
            {campaign.linkedProjectId && (
              <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5 space-y-2.5">
                <div className="mono text-[10px] flex items-center gap-1.5" style={{ color: "var(--oxford)" }}>
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  LINKED RESEARCH PROJECT
                </div>
                <div className="serif text-base">
                  {campaign.linkedProjectTitle ?? `Research Project #${campaign.linkedProjectId}`}
                </div>
                <a
                  href={`#/research/${campaign.linkedProjectId}`}
                  className="inline-flex items-center gap-1.5 text-xs underline underline-offset-4 hover:text-[var(--gold)]"
                >
                  Inspect open lab collaboration <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </>
        }
      />

      {/* Simplified 3-Step Funding Modal */}
      {fundModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6"
          style={{ background: "rgba(11, 17, 27, 0.72)" }}
          onClick={() => setFundModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Fund ${campaign.title}`}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto border border-[var(--rule-strong)] bg-[var(--paper)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-[var(--rule)] flex items-center justify-between gap-4 bg-[var(--paper-raised)]">
              <div>
                <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                  {fundStep === 4 ? "PLEDGE CONFIRMED" : `STEP ${fundStep} OF 3 · SIMPLIFIED FUNDING`}
                </div>
                <h3 className="serif text-xl mt-1 truncate">{campaign.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Close funding modal"
                onClick={() => setFundModalOpen(false)}
                className="p-1.5 text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Stepper Progress */}
            {fundStep < 4 && (
              <div className="grid grid-cols-3 border-b border-[var(--rule)] bg-[var(--paper-deep)]">
                {[
                  { n: 1, label: "1. Backing Type" },
                  { n: 2, label: "2. Amount & Options" },
                  { n: 3, label: "3. Confirm" },
                ].map((s) => (
                  <div
                    key={s.n}
                    className="py-2.5 text-center mono text-[10px]"
                    style={{
                      background: fundStep === s.n ? "var(--paper-raised)" : "transparent",
                      color: fundStep >= s.n ? "var(--gold)" : "var(--ink-faint)",
                      borderBottom: fundStep === s.n ? "2px solid var(--gold)" : "2px solid transparent",
                    }}
                  >
                    {s.label}
                  </div>
                ))}
              </div>
            )}

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              {fundStep === 1 && (
                <div className="space-y-3">
                  <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
                    Choose how you would like to back this research team:
                  </p>
                  {[
                    {
                      type: "MICRO_GRANT" as FundingType,
                      title: "Micro-Grant",
                      desc: "Fast unrestricted seed support for lab consumables, fieldwork, or open datasets.",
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
                      desc: "Sponsor core instrumentation, student fellowships, or institutional open-science releases.",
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
                        className="w-full text-left p-4 border transition-colors flex items-start gap-3.5"
                        style={{
                          borderColor: active ? "var(--gold)" : "var(--rule)",
                          background: active
                            ? "color-mix(in srgb, var(--gold) 8%, var(--paper-raised))"
                            : "var(--paper-raised)",
                        }}
                      >
                        <Icon
                          className="h-5 w-5 shrink-0 mt-0.5"
                          style={{ color: active ? "var(--gold)" : "var(--ink-soft)" }}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="text-sm font-semibold">{opt.title}</div>
                          <div className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                            {opt.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  <div className="pt-2 flex justify-end">
                    <button type="button" onClick={() => setFundStep(2)} className="btn-ink btn-gold">
                      <span>Continue to Amount →</span>
                    </button>
                  </div>
                </div>
              )}

              {fundStep === 2 && (
                <div className="space-y-4">
                  <div>
                    <div className="mono text-[10px] mb-2">QUICK PRESET AMOUNTS (USD)</div>
                    <div className="grid grid-cols-4 gap-2">
                      {PRESET_AMOUNTS.map((amt) => {
                        const selected = Number(amountInput) === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setAmountInput(String(amt))}
                            className="py-2.5 border text-sm tabular font-semibold transition-colors"
                            style={{
                              borderColor: selected ? "var(--ink)" : "var(--rule-strong)",
                              background: selected ? "var(--ink)" : "var(--paper-raised)",
                              color: selected ? "var(--paper)" : "var(--ink)",
                            }}
                          >
                            ${amt.toLocaleString()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="custom-pledge-amount" className="mono text-[10px] block mb-1.5">
                      OR CUSTOM AMOUNT (USD)
                    </label>
                    <input
                      id="custom-pledge-amount"
                      type="number"
                      min={1}
                      step="1"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 py-2.5 text-lg tabular outline-none"
                    />
                  </div>

                  {campaign.milestones.length > 0 && (
                    <div>
                      <label htmlFor="pledge-milestone" className="mono text-[10px] block mb-1.5">
                        EARMARK FOR MILESTONE (OPTIONAL)
                      </label>
                      <select
                        id="pledge-milestone"
                        value={milestoneLabel}
                        onChange={(e) => setMilestoneLabel(e.target.value)}
                        className="w-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 py-2.5 text-sm"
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

                  <div>
                    <label htmlFor="pledge-note" className="mono text-[10px] block mb-1.5">
                      NOTE TO RESEARCHER (OPTIONAL)
                    </label>
                    <textarea
                      id="pledge-note"
                      rows={2}
                      value={pledgeNote}
                      onChange={(e) => setPledgeNote(e.target.value)}
                      placeholder="e.g. Looking forward to your open calibration dataset."
                      className="w-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-3 text-sm outline-none"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={anonymous}
                      onChange={(e) => setAnonymous(e.target.checked)}
                      className="accent-[var(--gold)]"
                    />
                    <span>List my pledge publicly as Anonymous Funder</span>
                  </label>

                  {pledgeError && (
                    <div className="mono text-[10px]" style={{ color: "var(--oxblood)" }}>
                      {pledgeError}
                    </div>
                  )}

                  <div className="pt-2 flex justify-between gap-3">
                    <button type="button" onClick={() => setFundStep(1)} className="btn-ink btn-ghost">
                      <span>← Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!Number(amountInput) || Number(amountInput) <= 0) {
                          setPledgeError("Enter an amount of at least $1.");
                          return;
                        }
                        setPledgeError("");
                        setFundStep(3);
                      }}
                      className="btn-ink btn-gold"
                    >
                      <span>Review Pledge →</span>
                    </button>
                  </div>
                </div>
              )}

              {fundStep === 3 && (
                <div className="space-y-4">
                  <div className="p-4 border border-[var(--rule)] bg-[var(--paper-raised)] space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-soft)" }}>Backing Type</span>
                      <span className="font-semibold">{fundingTypeLabel(fundingType)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-soft)" }}>Pledge Amount</span>
                      <span className="serif text-xl tabular" style={{ color: "var(--moss)" }}>
                        {fmtMoney(Number(amountInput), "USD")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-soft)" }}>Disclosure Transparency</span>
                      <span className="mono text-xs" style={{ color: accent }}>
                        {campaign.disclosureScore}% · {tierLabel(campaign.disclosureTier)}
                      </span>
                    </div>
                    {milestoneLabel && (
                      <div className="flex justify-between gap-4">
                        <span style={{ color: "var(--ink-soft)" }}>Milestone</span>
                        <span className="text-right">{milestoneLabel}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span style={{ color: "var(--ink-soft)" }}>Attribution</span>
                      <span>{anonymous ? "Anonymous Funder" : session.name}</span>
                    </div>
                  </div>

                  {pledgeError && (
                    <div className="mono text-[10px]" style={{ color: "var(--oxblood)" }}>
                      {pledgeError}
                    </div>
                  )}

                  <div className="pt-2 flex justify-between gap-3">
                    <button type="button" onClick={() => setFundStep(2)} className="btn-ink btn-ghost">
                      <span>← Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={pledgePending}
                      onClick={handleConfirmPledge}
                      className="btn-ink btn-gold"
                      style={{ opacity: pledgePending ? 0.65 : 1 }}
                    >
                      <span>{pledgePending ? "Confirming…" : "Confirm Instant Pledge"}</span>
                    </button>
                  </div>
                </div>
              )}

              {fundStep === 4 && (
                <div className="py-4 text-center space-y-4">
                  <CheckCircle2 className="h-12 w-12 mx-auto text-[var(--moss)]" aria-hidden="true" />
                  <h4 className="serif text-2xl">Funding Pledge Recorded!</h4>
                  <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
                    Your <strong>{fmtMoney(confirmedAmount, "USD")}</strong> {fundingTypeLabel(fundingType).toLowerCase()} has been logged and the principal investigator has been notified.
                  </p>
                  <div className="pt-2 flex justify-center gap-3">
                    <button type="button" onClick={() => setFundModalOpen(false)} className="btn-ink btn-gold">
                      <span>Back to Campaign</span>
                    </button>
                    <a
                      href="#/funding"
                      onClick={() => setFundModalOpen(false)}
                      className="btn-ink btn-ghost"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        All Campaigns
                      </span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

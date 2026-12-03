import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ClipboardCopy,
  Cpu,
  FileSearch,
  FileText,
  Filter,
  ListChecks,
  Lock,
  Mail,
  MessageSquareWarning,
  Plus,
  Sparkles,
  Square,
  Tags,
  Trash2,
  Wand2,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  AcademicVenueDto,
  AssistMode,
  PlanChecklistItemDto,
  PlanMilestoneDto,
  publishingAssist,
  publishingCreatePlan,
  publishingDeletePlan,
  publishingListMyPlans,
  publishingListVenues,
  publishingMatchVenues,
  publishingUpdatePlan,
  ResearcherAssistResponseDto,
  SubmissionPlanDto,
  SubmissionPlanStatus,
  VenueMatchResponseDto,
  VenueMatchResultDto,
  VenueType,
} from "../api/publishingApi";
import { ActionDrawer, Confirm } from "../components/ActionDrawer";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";

type HubTab = "matcher" | "planner" | "toolkit";

const SAMPLE_MANUSCRIPTS = [
  {
    label: "Climate Remote Sensing",
    title: "Multispectral Sentinel-2 & SAR Fusion for Near-Real-Time Tropical Deforestation Alerts",
    abstractText:
      "Tropical forest loss accelerates regional carbon emissions, yet cloud cover degrades optical satellite monitoring. We propose a lightweight spatiotemporal fusion framework combining Sentinel-1 SAR and Sentinel-2 multispectral earth observation imagery to detect canopy disturbance at 10m resolution. Across 14,200 validation plots in the Amazon and Congo basins, our model improves F1-score by 11.4% over optical baselines while cutting detection latency from 19 days to 4 days.",
    keywords: "remote sensing, satellite imagery, earth observation, deforestation, geospatial",
  },
  {
    label: "Clinical Digital Health",
    title: "Calibrated Early Sepsis Risk Triage from Electronic Health Records in Low-Resource Hospitals",
    abstractText:
      "Early recognition of clinical deterioration remains difficult in resource-constrained wards with sparse laboratory monitoring. We develop an interpretable gradient-boosted clinical decision support pipeline trained on longitudinal electronic health records across 6 hospitals (N=48,300 admissions). External cohort validation achieves 0.89 AUROC and reduces false alarms by 31%, supporting equitable digital health deployment without proprietary hardware.",
    keywords: "digital health, clinical ai, electronic health records, public health, diagnostics",
  },
  {
    label: "Machine Learning Theory",
    title: "Finite-Sample Generalization Bounds for Adaptive Kernel Methods under Distribution Shift",
    abstractText:
      "Modern machine learning systems frequently degrade under covariate shift, yet theoretical guarantees for classical kernel estimators remain loose in finite regimes. We derive tight PAC-Bayesian generalization bounds and an open-source convex optimization solver that adapts kernel bandwidths online. Empirical benchmarks across 18 tabular and scientific datasets confirm a 24% reduction in worst-group error.",
    keywords: "machine learning, statistical learning, kernel methods, optimization, bayesian",
  },
];

const TOOLKIT_MODES: {
  id: AssistMode;
  title: string;
  subtitle: string;
  Icon: typeof FileSearch;
}[] = [
  {
    id: "ABSTRACT_AUDIT",
    title: "Abstract & Keyword Audit",
    subtitle: "Word cap, 5-part academic structure, quantitative density & clarity check",
    Icon: FileSearch,
  },
  {
    id: "COVER_LETTER",
    title: "Cover Letter Generator",
    subtitle: "Editor-in-Chief ready letter weaving scope fit & editorial declarations",
    Icon: Mail,
  },
  {
    id: "REVIEWER_CRITIQUE",
    title: "Mock Reviewer Critique",
    subtitle: "Simulated Reviewer #2 strengths, major concerns & rebuttal prep",
    Icon: MessageSquareWarning,
  },
  {
    id: "KEYWORDS_AND_TITLES",
    title: "Titles & Indexing Keywords",
    subtitle: "5 high-impact title formulations + ACM/MeSH-ready indexing tags",
    Icon: Tags,
  },
];

const PLAN_STATUS_LABELS: Record<SubmissionPlanStatus, string> = {
  PLANNING: "Planning",
  DRAFTING: "Drafting",
  INTERNAL_REVIEW: "Internal Review",
  SUBMITTED: "Submitted",
};

function formatApc(v: AcademicVenueDto): string {
  if (v.openAccess) {
    if (v.apcUsd == null || v.apcUsd === 0) return "Diamond OA · $0";
    return `Open Access · $${v.apcUsd.toLocaleString()}`;
  }
  if (v.apcUsd != null && v.apcUsd > 0) {
    return `Subscription / OA $${v.apcUsd.toLocaleString()}`;
  }
  return "No Author Fee";
}

function defaultTargetDate(venue?: AcademicVenueDto | null): string {
  if (venue?.nextDeadline) return venue.nextDeadline;
  const d = new Date();
  d.setDate(d.getDate() + 90);
  return d.toISOString().slice(0, 10);
}

export default function PublishingHub() {
  const { session } = useSession();
  const toast = useToast();

  const [tab, setTab] = useState<HubTab>("matcher");

  // ── Tab 1: Matcher & Directory state ────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [keywords, setKeywords] = useState("");
  const [venueTypeFilter, setVenueTypeFilter] = useState<"" | VenueType>("");
  const [openAccessOnly, setOpenAccessOnly] = useState(false);
  const [maxApcInput, setMaxApcInput] = useState("");
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [matchResult, setMatchResult] = useState<VenueMatchResponseDto | null>(null);

  const [directoryVenues, setDirectoryVenues] = useState<AcademicVenueDto[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryField, setDirectoryField] = useState("");
  const [directoryQuery, setDirectoryQuery] = useState("");

  // ── Tab 2: Submission Planner state ─────────────────────────────────────────
  const [plans, setPlans] = useState<SubmissionPlanDto[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansError, setPlansError] = useState("");
  const [savingPlanId, setSavingPlanId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SubmissionPlanDto | null>(null);

  // Plan builder drawer
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [draftVenueId, setDraftVenueId] = useState<number | null>(null);
  const [draftVenueName, setDraftVenueName] = useState("");
  const [draftVenueType, setDraftVenueType] = useState<VenueType>("JOURNAL");
  const [draftManuscriptTitle, setDraftManuscriptTitle] = useState("");
  const [draftAbstract, setDraftAbstract] = useState("");
  const [draftDeadline, setDraftDeadline] = useState(defaultTargetDate(null));
  const [creatingPlan, setCreatingPlan] = useState(false);

  // ── Tab 3: Researcher Toolkit state ─────────────────────────────────────────
  const [assistMode, setAssistMode] = useState<AssistMode>("ABSTRACT_AUDIT");
  const [assistVenueName, setAssistVenueName] = useState("");
  const [assistNotes, setAssistNotes] = useState("");
  const [assisting, setAssisting] = useState(false);
  const [assistError, setAssistError] = useState("");
  const [assistResult, setAssistResult] = useState<ResearcherAssistResponseDto | null>(null);

  // Load curated public venue directory
  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    try {
      const list = await publishingListVenues();
      setDirectoryVenues(list);
    } catch {
      // keep silent; matcher still works independently
    } finally {
      setDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  // Load user's submission plans ONLY when signed in (never fire 401 on public mount!)
  const loadPlans = useCallback(async () => {
    if (!session.signedIn) {
      setPlans([]);
      return;
    }
    setPlansLoading(true);
    setPlansError("");
    try {
      const list = await publishingListMyPlans();
      setPlans(list);
    } catch (e) {
      setPlansError(e instanceof ApiError ? e.message : "Could not load your submission plans.");
    } finally {
      setPlansLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    if (session.signedIn) {
      loadPlans();
    } else {
      setPlans([]);
    }
  }, [session.signedIn, loadPlans]);

  const directoryFields = useMemo(() => {
    return Array.from(
      new Set(directoryVenues.map((v) => v.field).filter((f): f is string => Boolean(f)))
    ).sort();
  }, [directoryVenues]);

  const filteredDirectory = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    return directoryVenues.filter((v) => {
      if (directoryField && v.field !== directoryField) return false;
      if (venueTypeFilter && v.venueType !== venueTypeFilter) return false;
      if (openAccessOnly && !v.openAccess) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.shortName.toLowerCase().includes(q) ||
        (v.field ?? "").toLowerCase().includes(q) ||
        (v.subfields ?? "").toLowerCase().includes(q) ||
        v.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [directoryVenues, directoryField, directoryQuery, venueTypeFilter, openAccessOnly]);

  const runMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !abstractText.trim() && !keywords.trim()) {
      setMatchError("Enter a manuscript title, abstract/research idea, or keywords to match venues.");
      return;
    }
    setMatching(true);
    setMatchError("");
    try {
      const parsedApc = maxApcInput.trim() ? Number(maxApcInput.trim()) : null;
      const res = await publishingMatchVenues({
        title: title.trim() || undefined,
        abstractText: abstractText.trim() || undefined,
        keywords: keywords.trim() || undefined,
        venueType: venueTypeFilter || null,
        openAccessOnly,
        maxApcUsd: parsedApc != null && !Number.isNaN(parsedApc) ? parsedApc : null,
        limit: 12,
      });
      setMatchResult(res);
      if (res.matches.length > 0 && !assistVenueName) {
        setAssistVenueName(res.matches[0].venue.name);
      }
    } catch (err) {
      setMatchError(err instanceof ApiError ? err.message : "Failed to run classical ML venue matching.");
    } finally {
      setMatching(false);
    }
  };

  const openPlanBuilder = (venue?: AcademicVenueDto | null) => {
    if (!session.signedIn) {
      toast("Sign in to save backward-scheduled submission plans.", "info");
      window.location.hash = `#/login?next=${encodeURIComponent("/publishing")}`;
      return;
    }
    setDraftVenueId(venue?.id ?? null);
    setDraftVenueName(venue?.name ?? "");
    setDraftVenueType(venue?.venueType ?? "JOURNAL");
    setDraftManuscriptTitle(title.trim() || "Untitled Research Manuscript");
    setDraftAbstract(abstractText.trim());
    setDraftDeadline(defaultTargetDate(venue));
    setPlanDrawerOpen(true);
  };

  const submitNewPlan = async () => {
    if (!draftManuscriptTitle.trim()) {
      toast("Please enter a manuscript title.", "err");
      return;
    }
    setCreatingPlan(true);
    try {
      const created = await publishingCreatePlan({
        venueId: draftVenueId,
        venueName: draftVenueName.trim() || "Target Academic Venue",
        venueType: draftVenueType,
        manuscriptTitle: draftManuscriptTitle.trim(),
        abstractText: draftAbstract.trim(),
        targetDeadline: draftDeadline || null,
      });
      setPlans((prev) => [created, ...prev]);
      setPlanDrawerOpen(false);
      setTab("planner");
      toast(`7-milestone plan created for ${created.venueName}`, "ok");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not create submission plan.", "err");
    } finally {
      setCreatingPlan(false);
    }
  };

  const updatePlanField = async (
    plan: SubmissionPlanDto,
    patch: {
      status?: SubmissionPlanStatus;
      milestones?: PlanMilestoneDto[];
      checklist?: PlanChecklistItemDto[];
    }
  ) => {
    setSavingPlanId(plan.id);
    try {
      const updated = await publishingUpdatePlan(plan.id, patch);
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Failed to save plan update.", "err");
    } finally {
      setSavingPlanId(null);
    }
  };

  const toggleMilestone = (plan: SubmissionPlanDto, milestoneId: string) => {
    const nextMilestones = plan.milestones.map((m) =>
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    updatePlanField(plan, { milestones: nextMilestones });
  };

  const toggleChecklist = (plan: SubmissionPlanDto, itemId: string) => {
    const nextChecklist = plan.checklist.map((c) =>
      c.id === itemId ? { ...c, checked: !c.checked } : c
    );
    updatePlanField(plan, { checklist: nextChecklist });
  };

  const confirmDeletePlan = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    try {
      await publishingDeletePlan(targetId);
      setPlans((prev) => prev.filter((p) => p.id !== targetId));
      toast("Submission plan removed.", "info");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not delete submission plan.", "err");
    } finally {
      setDeleteTarget(null);
    }
  };

  const runToolkit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session.signedIn) {
      toast("Sign in to run the Researcher Toolkit.", "info");
      window.location.hash = `#/login?next=${encodeURIComponent("/publishing")}`;
      return;
    }
    if (!title.trim() && !abstractText.trim()) {
      setAssistError("Provide a manuscript title or abstract to run this editorial tool.");
      return;
    }
    setAssisting(true);
    setAssistError("");
    try {
      const res = await publishingAssist({
        mode: assistMode,
        title: title.trim(),
        abstractText: abstractText.trim(),
        venueName: assistVenueName.trim() || undefined,
        notes: assistNotes.trim() || undefined,
      });
      setAssistResult(res);
    } catch (err) {
      setAssistError(err instanceof ApiError ? err.message : "Researcher Toolkit request failed.");
    } finally {
      setAssisting(false);
    }
  };

  const copyMarkdown = async (md: string) => {
    try {
      await navigator.clipboard.writeText(md);
      toast("Copied output to clipboard.", "ok");
    } catch {
      toast("Clipboard access unavailable in this browser context.", "info");
    }
  };

  const applySample = (sample: (typeof SAMPLE_MANUSCRIPTS)[number]) => {
    setTitle(sample.title);
    setAbstractText(sample.abstractText);
    setKeywords(sample.keywords);
    setMatchError("");
  };

  return (
    <main className="pb-24">
      <PageIntro
        index="05 · PUBLISHING STUDIO"
        kicker="JOURNAL & CONFERENCE FIT · SUBMISSION PLANNER · RESEARCHER TOOLKIT"
        title="Match your manuscript to the right venue and ship on schedule."
        lede="Score your draft locally across 32 curated journals and 2027 conferences with Classical ML (TF-IDF + BM25 + keyword boost), auto-build a 7-milestone backward schedule, and run structured editorial audits."
        meta={`${directoryVenues.length || 32} CURATED VENUES`}
      />

      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-10">
        {/* 3-Tab Studio Switcher */}
        <div
          className="grid grid-cols-1 gap-px border border-[var(--rule-strong)] bg-[var(--rule-strong)] sm:grid-cols-3"
          role="tablist"
          aria-label="Publishing studio workspaces"
        >
          {(
            [
              {
                id: "matcher",
                index: "I",
                label: "Journal & Conference Matcher",
                meta: matchResult ? `${matchResult.matches.length} matched` : `${directoryVenues.length || 32} venues`,
                Icon: Cpu,
              },
              {
                id: "planner",
                index: "II",
                label: "Submission Planner",
                meta: session.signedIn ? `${plans.length} active plan${plans.length === 1 ? "" : "s"}` : "Sign in to save",
                Icon: CalendarClock,
              },
              {
                id: "toolkit",
                index: "III",
                label: "Researcher Helps Toolkit",
                meta: "4 editorial tools",
                Icon: Wand2,
              },
            ] as { id: HubTab; index: string; label: string; meta: string; Icon: typeof Cpu }[]
          ).map((item) => {
            const active = tab === item.id;
            const TabIcon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className="flex items-center justify-between gap-3 px-5 py-4 text-left transition-colors"
                style={{
                  background: active ? "var(--ink)" : "var(--paper-raised)",
                  color: active ? "var(--paper)" : "var(--ink)",
                }}
              >
                <div className="min-w-0">
                  <div
                    className="font-mono text-[10px] uppercase tracking-[0.16em]"
                    style={{ color: active ? "color-mix(in srgb, var(--paper) 78%, transparent)" : "var(--gold)" }}
                  >
                    {item.index} · {item.meta}
                  </div>
                  <div className="serif mt-1 truncate text-base font-semibold">{item.label}</div>
                </div>
                <TabIcon
                  className="h-5 w-5 shrink-0"
                  style={{ color: active ? "var(--paper)" : "var(--ink-soft)" }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        {/* ═══════════════════════════════════════════════════════════════════════════
            TAB 1: JOURNAL & CONFERENCE MATCHER
           ═══════════════════════════════════════════════════════════════════════════ */}
        {tab === "matcher" && (
          <div className="mt-7 grid items-start gap-7 lg:grid-cols-[420px_minmax(0,1fr)]">
            {/* Left composer */}
            <form
              onSubmit={runMatch}
              className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--gold)]">
                    CLASSICAL ML MATCHER
                  </div>
                  <h2 className="serif mt-1 !text-xl">Describe your manuscript</h2>
                </div>
                <Sparkles className="h-5 w-5 text-[var(--gold)]" aria-hidden="true" />
              </div>

              {/* Sample presets */}
              <div className="mt-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                  Load sample manuscript:
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SAMPLE_MANUSCRIPTS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => applySample(s)}
                      className="rounded border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:border-[var(--gold)] hover:text-[var(--ink)]"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="pub-title" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Manuscript Title
                  </label>
                  <input
                    id="pub-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Scalable Remote Sensing for Coastal Flood Forecasting"
                    className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm outline-none focus:border-[var(--gold)]"
                  />
                </div>

                <div>
                  <label htmlFor="pub-abstract" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Abstract or Research Idea
                  </label>
                  <textarea
                    id="pub-abstract"
                    rows={6}
                    value={abstractText}
                    onChange={(e) => setAbstractText(e.target.value)}
                    placeholder="Paste your draft abstract, methodology summary, or core contribution…"
                    className="mt-1.5 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] p-3 text-sm leading-relaxed outline-none focus:border-[var(--gold)]"
                  />
                </div>

                <div>
                  <label htmlFor="pub-keywords" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Keywords (optional, comma-separated)
                  </label>
                  <input
                    id="pub-keywords"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="e.g. reinforcement learning, robotics, clinical nlp"
                    className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm outline-none focus:border-[var(--gold)]"
                  />
                </div>

                {/* Filters */}
                <div className="grid grid-cols-1 gap-3 border-t border-[var(--rule)] pt-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pub-vtype" className="block text-xs font-semibold text-[var(--ink-soft)]">
                      Venue Type
                    </label>
                    <select
                      id="pub-vtype"
                      value={venueTypeFilter}
                      onChange={(e) => setVenueTypeFilter(e.target.value as "" | VenueType)}
                      className="mt-1.5 min-h-10 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-xs text-[var(--ink)]"
                    >
                      <option value="">All (Journals &amp; Conferences)</option>
                      <option value="JOURNAL">Journals only</option>
                      <option value="CONFERENCE">Conferences only</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pub-apc" className="block text-xs font-semibold text-[var(--ink-soft)]">
                      Max APC (USD)
                    </label>
                    <input
                      id="pub-apc"
                      type="number"
                      min={0}
                      step={500}
                      value={maxApcInput}
                      onChange={(e) => setMaxApcInput(e.target.value)}
                      placeholder="Any (e.g. 0 or 3000)"
                      className="mt-1.5 min-h-10 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-xs outline-none focus:border-[var(--gold)]"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={openAccessOnly}
                    onChange={(e) => setOpenAccessOnly(e.target.checked)}
                    className="h-4 w-4 accent-[var(--gold)]"
                  />
                  <span>Open Access venues only (Gold / Diamond OA)</span>
                </label>

                {matchError && (
                  <div className="rounded border border-[var(--oxblood)] bg-[var(--paper)] p-3 text-xs text-[var(--oxblood)]" role="alert">
                    {matchError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={matching}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded bg-[var(--ink)] px-5 text-sm font-semibold text-[var(--paper)] transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{matching ? "Scoring venues with TF-IDF + BM25…" : "Find Best Venues"}</span>
                </button>
              </div>
            </form>

            {/* Right results / directory column */}
            <div className="min-w-0 space-y-6">
              {matchResult && (
                <section aria-label="Matched venues">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-3">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--moss)]">
                        {matchResult.engine}
                      </div>
                      <h2 className="serif mt-1 !text-2xl">
                        Top {matchResult.matches.length} Ranked Venues
                        <span className="ml-2 text-sm font-normal text-[var(--ink-soft)]">
                          (from {matchResult.totalCandidatesEvaluated} evaluated)
                        </span>
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("toolkit")}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded border border-[var(--gold)] px-3 text-xs font-semibold text-[var(--gold)] hover:bg-[var(--paper-raised)]"
                    >
                      <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Audit draft in Toolkit
                    </button>
                  </div>

                  {matchResult.extractedKeywords.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)]">
                        Extracted signals:
                      </span>
                      {matchResult.extractedKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-soft)]"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}

                  {matchResult.matches.length === 0 ? (
                    <div className="mt-4 rounded border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-8 text-center">
                      <p className="!text-sm text-[var(--ink-soft)]">
                        No venues matched all current filters (e.g., Open Access + Max APC cap). Loosen one filter and retry.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {matchResult.matches.map((m, idx) => (
                        <VenueMatchCard
                          key={m.venue.id}
                          rank={idx + 1}
                          match={m}
                          onBuildPlan={() => openPlanBuilder(m.venue)}
                          onOpenToolkit={() => {
                            setAssistVenueName(m.venue.name);
                            setTab("toolkit");
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Curated Venue Directory */}
              <section
                aria-label="Curated academic venue directory"
                className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-5"
              >
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--rule)] pb-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--gold)]">
                      CURATED VENUE ATLAS · 2027 CYCLES
                    </div>
                    <h3 className="serif mt-1 !text-xl">
                      {matchResult ? "Browse All Seeded Journals & Conferences" : "32 Indexed Journals & Upcoming 2027 Conferences"}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-2.5">
                      <Filter className="h-3.5 w-3.5 text-[var(--ink-faint)]" aria-hidden="true" />
                      <select
                        aria-label="Filter venue directory by domain"
                        value={directoryField}
                        onChange={(e) => setDirectoryField(e.target.value)}
                        className="min-h-9 bg-[var(--paper)] text-xs text-[var(--ink)] outline-none"
                      >
                        <option value="">All disciplines</option>
                        {directoryFields.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      aria-label="Filter venues by keyword"
                      value={directoryQuery}
                      onChange={(e) => setDirectoryQuery(e.target.value)}
                      placeholder="Quick filter…"
                      className="min-h-9 w-40 rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-2.5 text-xs outline-none focus:border-[var(--gold)]"
                    />
                  </div>
                </div>

                {directoryLoading ? (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="h-28 rounded border border-[var(--rule)] bg-[var(--paper)] p-4 motion-safe:animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {filteredDirectory.slice(0, matchResult ? 8 : 32).map((v) => (
                      <article
                        key={v.id}
                        className="flex flex-col rounded border border-[var(--rule)] bg-[var(--paper)] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] uppercase text-[var(--gold)]">
                                {v.venueType} · {v.quartileOrTier ?? "Peer-Reviewed"}
                              </span>
                              {v.impactMetric && (
                                <span className="font-mono text-[10px] text-[var(--ink-faint)]">
                                  · {v.impactMetric}
                                </span>
                              )}
                            </div>
                            <h4 className="serif mt-1 !text-base leading-snug">{v.name}</h4>
                          </div>
                        </div>

                        <div className="mt-1.5 text-xs text-[var(--ink-soft)]">
                          {v.field} · {formatApc(v)}
                          {v.avgReviewWeeks ? ` · ~${v.avgReviewWeeks} wks` : ""}
                        </div>

                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-xs">
                          <span className="font-mono text-[10px] text-[var(--ink-faint)]">
                            {v.nextDeadline ? `CFP ${fmtDate(v.nextDeadline)}` : "Rolling submissions"}
                          </span>
                          <button
                            type="button"
                            onClick={() => openPlanBuilder(v)}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--oxford)] hover:underline"
                          >
                            Plan submission <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════════════
            TAB 2: SUBMISSION PLANNER
           ═══════════════════════════════════════════════════════════════════════════ */}
        {tab === "planner" && (
          <div className="mt-7">
            {!session.signedIn ? (
              <div className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-8 sm:p-10">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.15em] text-[var(--gold)]">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  SIGNED-IN RESEARCHER WORKSPACE
                </div>
                <h2 className="serif mt-3 !text-3xl">Build backward-scheduled manuscript submission plans.</h2>
                <p className="mt-3 max-w-[60ch] !text-sm text-[var(--ink-soft)]">
                  Sign in to auto-generate 7 deadline-anchored milestones (Novelty Lock → Results Freeze → Full Draft → Co-author Review → Formatting → Ethics &amp; Cover Letter → Final Submission) and track pre-submission checklists.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href={`#/login?next=${encodeURIComponent("/publishing")}`}
                    className="inline-flex min-h-11 items-center rounded bg-[var(--ink)] px-5 text-sm font-semibold text-[var(--paper)]"
                  >
                    Sign in to Planner
                  </a>
                  <button
                    type="button"
                    onClick={() => setTab("matcher")}
                    className="inline-flex min-h-11 items-center rounded border border-[var(--rule-strong)] px-5 text-sm font-medium"
                  >
                    Back to Venue Matcher
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--gold)]">
                      MY MANUSCRIPT PIPELINE
                    </div>
                    <h2 className="serif mt-1 !text-2xl">
                      Saved Submission Plans ({plans.length})
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openPlanBuilder(null)}
                      className="inline-flex min-h-11 items-center gap-2 rounded bg-[var(--ink)] px-4 text-xs font-semibold text-[var(--paper)]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      New Submission Plan
                    </button>
                  </div>
                </div>

                {plansLoading ? (
                  <div className="space-y-4">
                    {[0, 1].map((i) => (
                      <div key={i} className="h-56 rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-6 motion-safe:animate-pulse" />
                    ))}
                  </div>
                ) : plansError ? (
                  <div className="rounded border border-dashed border-[var(--oxblood)] bg-[var(--paper-raised)] p-6" role="alert">
                    <p className="!text-sm text-[var(--oxblood)]">{plansError}</p>
                    <button
                      type="button"
                      onClick={loadPlans}
                      className="mt-3 rounded border border-[var(--rule-strong)] px-4 py-2 text-xs font-semibold"
                    >
                      Retry
                    </button>
                  </div>
                ) : plans.length === 0 ? (
                  <div className="rounded border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-10 text-center">
                    <CalendarClock className="mx-auto h-8 w-8 text-[var(--ink-faint)]" aria-hidden="true" />
                    <h3 className="serif mt-3 !text-2xl">No submission plans yet.</h3>
                    <p className="mx-auto mt-2 max-w-[52ch] !text-sm text-[var(--ink-soft)]">
                      Match your abstract in Tab I and click “Build Submission Plan” on any journal or conference, or start a custom schedule now.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => setTab("matcher")}
                        className="rounded bg-[var(--ink)] px-4 py-2.5 text-xs font-semibold text-[var(--paper)]"
                      >
                        Match a venue first
                      </button>
                      <button
                        type="button"
                        onClick={() => openPlanBuilder(null)}
                        className="rounded border border-[var(--rule-strong)] px-4 py-2.5 text-xs font-semibold"
                      >
                        Create custom plan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {plans.map((plan) => (
                      <SubmissionPlanCard
                        key={plan.id}
                        plan={plan}
                        saving={savingPlanId === plan.id}
                        onChangeStatus={(status) => updatePlanField(plan, { status })}
                        onToggleMilestone={(mid) => toggleMilestone(plan, mid)}
                        onToggleChecklist={(cid) => toggleChecklist(plan, cid)}
                        onDelete={() => setDeleteTarget(plan)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════════════
            TAB 3: RESEARCHER HELPS TOOLKIT
           ═══════════════════════════════════════════════════════════════════════════ */}
        {tab === "toolkit" && (
          <div className="mt-7 space-y-6">
            {/* 4 mode selector cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {TOOLKIT_MODES.map((m) => {
                const active = assistMode === m.id;
                const ToolIcon = m.Icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAssistMode(m.id)}
                    className="flex flex-col rounded border p-4 text-left transition-colors"
                    style={{
                      background: active ? "var(--oxford)" : "var(--paper-raised)",
                      color: active ? "var(--paper)" : "var(--ink)",
                      borderColor: active ? "var(--oxford)" : "var(--rule)",
                    }}
                  >
                    <ToolIcon
                      className="h-5 w-5 shrink-0"
                      style={{ color: active ? "var(--paper)" : "var(--gold)" }}
                      aria-hidden="true"
                    />
                    <div className="serif mt-3 text-base font-semibold">{m.title}</div>
                    <p
                      className="mt-1 !text-xs leading-relaxed"
                      style={{ color: active ? "var(--paper)" : "var(--ink-soft)", opacity: active ? 0.9 : 1 }}
                    >
                      {m.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid items-start gap-7 lg:grid-cols-[420px_minmax(0,1fr)]">
              {/* Input form */}
              <form
                onSubmit={runToolkit}
                className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5 sm:p-6 space-y-4"
              >
                <div className="border-b border-[var(--rule)] pb-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--gold)]">
                    EDITORIAL ASSISTANT INPUT
                  </div>
                  <h2 className="serif mt-1 !text-xl">
                    {TOOLKIT_MODES.find((m) => m.id === assistMode)?.title}
                  </h2>
                </div>

                {!session.signedIn && (
                  <div className="rounded border border-[var(--gold)] bg-[var(--paper)] p-3 text-xs text-[var(--ink-soft)]">
                    Sign in to generate editorial audits, cover letters, and critiques.{" "}
                    <a
                      href={`#/login?next=${encodeURIComponent("/publishing")}`}
                      className="font-semibold text-[var(--gold)] underline"
                    >
                      Sign in →
                    </a>
                  </div>
                )}

                <div>
                  <label htmlFor="tk-title" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Manuscript Title
                  </label>
                  <input
                    id="tk-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter working manuscript title"
                    className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm outline-none focus:border-[var(--gold)]"
                  />
                </div>

                <div>
                  <label htmlFor="tk-venue" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Target Venue (optional)
                  </label>
                  <input
                    id="tk-venue"
                    value={assistVenueName}
                    onChange={(e) => setAssistVenueName(e.target.value)}
                    placeholder="e.g. Nature Climate Change, ICML, The Lancet Digital Health"
                    className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm outline-none focus:border-[var(--gold)]"
                  />
                </div>

                <div>
                  <label htmlFor="tk-abstract" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Abstract / Draft Summary
                  </label>
                  <textarea
                    id="tk-abstract"
                    rows={6}
                    value={abstractText}
                    onChange={(e) => setAbstractText(e.target.value)}
                    placeholder="Paste your abstract or research summary…"
                    className="mt-1.5 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] p-3 text-sm leading-relaxed outline-none focus:border-[var(--gold)]"
                  />
                </div>

                <div>
                  <label htmlFor="tk-notes" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Author Notes (optional)
                  </label>
                  <textarea
                    id="tk-notes"
                    rows={2}
                    value={assistNotes}
                    onChange={(e) => setAssistNotes(e.target.value)}
                    placeholder="e.g. Special issue submission, IRB approved, code on Zenodo…"
                    className="mt-1.5 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper)] p-2.5 text-xs outline-none focus:border-[var(--gold)]"
                  />
                </div>

                {assistError && (
                  <div className="rounded border border-[var(--oxblood)] bg-[var(--paper)] p-3 text-xs text-[var(--oxblood)]" role="alert">
                    {assistError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={assisting}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded bg-[var(--ink)] px-5 text-sm font-semibold text-[var(--paper)] transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  <Wand2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{assisting ? "Analyzing manuscript…" : "Run Researcher Tool"}</span>
                </button>
              </form>

              {/* Output panel */}
              <div className="min-w-0 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5 sm:p-7">
                {!assistResult ? (
                  <div className="py-12 text-center">
                    <FileText className="mx-auto h-8 w-8 text-[var(--ink-faint)]" aria-hidden="true" />
                    <h3 className="serif mt-3 !text-2xl">Editorial output will appear here.</h3>
                    <p className="mx-auto mt-2 max-w-[50ch] !text-sm text-[var(--ink-soft)]">
                      Select one of the four academic tools above, paste your title &amp; abstract (or load a sample in Tab I), and run instant structured guidance.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-[var(--moss)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--moss)]">
                          {assistResult.provider === "gemini" ? "Gemini AI" : "Structured Academic Engine"}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-[var(--ink-faint)]">
                          {assistResult.mode.replace(/_/g, " ")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyMarkdown(assistResult.outputMarkdown)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded border border-[var(--rule-strong)] px-3 text-xs font-medium hover:bg-[var(--paper)]"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Markdown
                      </button>
                    </div>

                    {/* Safe structured markdown blocks */}
                    <SafeMarkdownView markdown={assistResult.outputMarkdown} />

                    {/* Suggested keywords */}
                    {assistResult.suggestedKeywords.length > 0 && (
                      <div className="border-t border-[var(--rule)] pt-4">
                        <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-[var(--gold)]">
                          SUGGESTED INDEXING KEYWORDS
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {assistResult.suggestedKeywords.map((kw) => (
                            <button
                              key={kw}
                              type="button"
                              onClick={() => {
                                setKeywords((prev) =>
                                  prev.toLowerCase().includes(kw.toLowerCase())
                                    ? prev
                                    : prev.trim()
                                    ? `${prev.trim()}, ${kw}`
                                    : kw
                                );
                                toast(`Added "${kw}" to Matcher keywords`, "ok");
                              }}
                              className="rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-2.5 py-1 font-mono text-xs text-[var(--ink)] hover:border-[var(--gold)]"
                            >
                              + {kw}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Actionable checklist */}
                    {assistResult.checklistItems.length > 0 && (
                      <div className="rounded border border-[var(--rule)] bg-[var(--paper)] p-4">
                        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-[var(--oxford)]">
                          <ListChecks className="h-4 w-4 shrink-0" aria-hidden="true" />
                          PRE-FLIGHT ACTION CHECKLIST
                        </div>
                        <ul className="mt-3 space-y-2">
                          {assistResult.checklistItems.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-xs text-[var(--ink-soft)]">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--moss)]" aria-hidden="true" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Plan Creation Drawer */}
      <ActionDrawer
        open={planDrawerOpen}
        onClose={() => setPlanDrawerOpen(false)}
        kicker="BACKWARD SCHEDULE GENERATOR"
        title="Build 7-Milestone Submission Plan"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPlanDrawerOpen(false)}
              className="btn-ink btn-ghost"
            >
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={creatingPlan}
              onClick={submitNewPlan}
              className="btn-ink btn-gold"
            >
              <span>{creatingPlan ? "Generating…" : "Generate 7 Milestones"}</span>
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <p className="!text-sm text-[var(--ink-soft)]">
            We will automatically compute 7 backward-scheduled milestones from your target deadline plus a venue-tailored pre-submission checklist.
          </p>

          <div>
            <label htmlFor="dp-title" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Manuscript Title *
            </label>
            <input
              id="dp-title"
              value={draftManuscriptTitle}
              onChange={(e) => setDraftManuscriptTitle(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dp-venue" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Target Venue Name
              </label>
              <input
                id="dp-venue"
                value={draftVenueName}
                onChange={(e) => setDraftVenueName(e.target.value)}
                placeholder="e.g. ICML 2027"
                className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="dp-type" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Venue Type
              </label>
              <select
                id="dp-type"
                value={draftVenueType}
                onChange={(e) => setDraftVenueType(e.target.value as VenueType)}
                className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-sm text-[var(--ink)]"
              >
                <option value="JOURNAL">Journal</option>
                <option value="CONFERENCE">Conference</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="dp-deadline" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Target Submission Deadline
            </label>
            <input
              id="dp-deadline"
              type="date"
              value={draftDeadline}
              onChange={(e) => setDraftDeadline(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="dp-abstract" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Abstract Snapshot (optional)
            </label>
            <textarea
              id="dp-abstract"
              rows={4}
              value={draftAbstract}
              onChange={(e) => setDraftAbstract(e.target.value)}
              className="mt-1.5 w-full rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-3 text-sm"
            />
          </div>
        </div>
      </ActionDrawer>

      {/* Delete Plan Confirm Dialog */}
      <Confirm
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeletePlan}
        title="Delete submission plan?"
        body={
          <p className="!text-sm">
            Remove <strong>{deleteTarget?.manuscriptTitle}</strong> ({deleteTarget?.venueName}) and all milestone progress? This cannot be undone.
          </p>
        }
        confirmLabel="Delete Plan"
        danger
      />
    </main>
  );
}

function VenueMatchCard({
  rank,
  match,
  onBuildPlan,
  onOpenToolkit,
}: {
  rank: number;
  match: VenueMatchResultDto;
  onBuildPlan: () => void;
  onOpenToolkit: () => void;
}) {
  const { venue } = match;
  const fitColor =
    match.fitScore >= 78 ? "var(--moss)" : match.fitScore >= 56 ? "var(--gold)" : "var(--oxford)";

  return (
    <article className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold tabular text-[var(--gold)]">
              #{String(rank).padStart(2, "0")}
            </span>
            <span className="rounded border border-[var(--rule-strong)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--ink-soft)]">
              {venue.venueType}
            </span>
            {venue.quartileOrTier && (
              <span className="rounded border border-[var(--gold)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--gold)]">
                {venue.quartileOrTier}
              </span>
            )}
            {venue.impactMetric && (
              <span className="font-mono text-[11px] text-[var(--ink-soft)]">{venue.impactMetric}</span>
            )}
          </div>
          <h3 className="serif mt-2 !text-xl leading-snug">
            {venue.name}{" "}
            <span className="font-mono text-xs font-normal text-[var(--ink-faint)]">({venue.shortName})</span>
          </h3>
          <div className="mt-1 text-xs text-[var(--ink-soft)]">
            {[venue.publisher, venue.field].filter(Boolean).join(" · ")}
          </div>
        </div>

        <div className="text-right">
          <div
            className="inline-flex items-center rounded border px-3 py-1 font-mono text-sm font-bold tabular"
            style={{ borderColor: fitColor, color: fitColor }}
          >
            {match.fitScore}% Fit
          </div>
        </div>
      </div>

      {/* Metrics grid */}
      <div className="mt-4 grid grid-cols-2 gap-px border border-[var(--rule)] bg-[var(--rule)] sm:grid-cols-4">
        {[
          { label: "Access / APC", value: formatApc(venue) },
          {
            label: "Avg Review",
            value: venue.avgReviewWeeks != null ? `~${venue.avgReviewWeeks} weeks` : "Varies",
          },
          {
            label: "Acceptance",
            value: venue.acceptanceRatePct != null ? `${venue.acceptanceRatePct}%` : "Selective",
          },
          {
            label: "Next CFP",
            value: venue.nextDeadline ? fmtDate(venue.nextDeadline) : "Rolling",
          },
        ].map((metric) => (
          <div key={metric.label} className="bg-[var(--paper)] p-2.5">
            <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--ink-faint)]">
              {metric.label}
            </div>
            <div className="mt-1 text-xs font-semibold tabular text-[var(--ink)]">{metric.value}</div>
          </div>
        ))}
      </div>

      {/* Fit explanation */}
      <p className="mt-3.5 !text-sm text-[var(--ink)]">{match.whyItFits}</p>
      <p className="mt-1.5 !text-xs text-[var(--ink-soft)]">{match.scopeAdvice}</p>

      {venue.formattingNotes && (
        <div className="mt-2.5 rounded border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-xs text-[var(--ink-soft)]">
          <span className="font-mono text-[10px] uppercase text-[var(--gold)]">Formatting: </span>
          {venue.formattingNotes}
        </div>
      )}

      {match.matchedKeywords.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {match.matchedKeywords.map((kw) => (
            <span
              key={kw}
              className="rounded border border-[var(--gold)] bg-[var(--paper)] px-2 py-0.5 font-mono text-[10px] text-[var(--gold)]"
            >
              {kw}
            </span>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[var(--rule)] pt-4">
        <button
          type="button"
          onClick={onBuildPlan}
          className="inline-flex min-h-10 items-center gap-2 rounded bg-[var(--oxford)] px-4 text-xs font-semibold text-[var(--paper)] hover:opacity-90"
        >
          <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Build Submission Plan
        </button>
        <button
          type="button"
          onClick={onOpenToolkit}
          className="inline-flex min-h-10 items-center gap-1.5 rounded border border-[var(--rule-strong)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)]"
        >
          <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Draft Cover Letter
        </button>
        {venue.submissionUrl && (
          <a
            href={venue.submissionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex min-h-10 items-center gap-1 text-xs font-medium text-[var(--oxford)] hover:underline"
          >
            Author Guidelines <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

function SubmissionPlanCard({
  plan,
  saving,
  onChangeStatus,
  onToggleMilestone,
  onToggleChecklist,
  onDelete,
}: {
  plan: SubmissionPlanDto;
  saving: boolean;
  onChangeStatus: (status: SubmissionPlanStatus) => void;
  onToggleMilestone: (milestoneId: string) => void;
  onToggleChecklist: (itemId: string) => void;
  onDelete: () => void;
}) {
  const daysText =
    plan.daysRemaining > 0
      ? `${plan.daysRemaining} days left`
      : plan.daysRemaining === 0
      ? "Due today"
      : `${Math.abs(plan.daysRemaining)} days past target`;
  const daysColor =
    plan.daysRemaining < 0
      ? "var(--oxblood)"
      : plan.daysRemaining <= 14
      ? "var(--gold)"
      : "var(--moss)";

  const checkedCount = plan.checklist.filter((c) => c.checked).length;

  return (
    <article className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-[var(--rule-strong)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--ink-soft)]">
              {plan.venueType ?? "VENUE"}
            </span>
            <span className="font-mono text-xs text-[var(--gold)]">{plan.venueName}</span>
            <span
              className="rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tabular"
              style={{ borderColor: daysColor, color: daysColor }}
            >
              {daysText}
            </span>
          </div>
          <h3 className="serif mt-2 !text-xl sm:!text-2xl">{plan.manuscriptTitle}</h3>
          <div className="mt-1 font-mono text-xs text-[var(--ink-faint)]">
            Target deadline: {fmtDate(plan.targetDeadline)} · {plan.completedMilestones}/{plan.totalMilestones} milestones ({plan.progressPct}%)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={`Status for ${plan.manuscriptTitle}`}
            value={plan.status}
            disabled={saving}
            onChange={(e) => onChangeStatus(e.target.value as SubmissionPlanStatus)}
            className="min-h-10 rounded border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-xs font-semibold text-[var(--ink)]"
          >
            {(Object.keys(PLAN_STATUS_LABELS) as SubmissionPlanStatus[]).map((st) => (
              <option key={st} value={st}>
                {PLAN_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete plan ${plan.manuscriptTitle}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded border border-[var(--rule)] text-[var(--ink-faint)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded bg-[var(--paper-deep)]">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${plan.progressPct}%`, background: "var(--moss)" }}
        />
      </div>

      {/* Two-column Milestones + Checklist */}
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* 7 Milestones */}
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--gold)]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            7-MILESTONE BACKWARD SCHEDULE
          </div>
          <ol className="mt-3 space-y-2.5">
            {plan.milestones.map((m) => (
              <li
                key={m.id}
                className="rounded border border-[var(--rule)] bg-[var(--paper)] p-3"
              >
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onToggleMilestone(m.id)}
                  className="flex w-full items-start gap-3 text-left"
                >
                  {m.completed ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--moss)]" aria-hidden="true" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-sm font-semibold ${m.completed ? "line-through opacity-65" : ""}`}
                      >
                        {m.title}
                      </span>
                      <span className="font-mono text-[10px] tabular text-[var(--gold)]">
                        {m.phase} · {fmtDate(m.dueDate)}
                      </span>
                    </div>
                    <p className="mt-1 !text-xs text-[var(--ink-soft)]">{m.tips}</p>
                  </div>
                </button>
              </li>
            ))}
          </ol>
        </div>

        {/* Pre-Submission Checklist */}
        <div>
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--oxford)]">
            <span className="inline-flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              PRE-SUBMISSION CHECKLIST
            </span>
            <span className="tabular">
              {checkedCount}/{plan.checklist.length}
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {plan.checklist.map((item) => (
              <li
                key={item.id}
                className="rounded border border-[var(--rule)] bg-[var(--paper)] p-3"
              >
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onToggleChecklist(item.id)}
                  className="flex w-full items-start gap-2.5 text-left"
                >
                  {item.checked ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--moss)]" aria-hidden="true" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
                  )}
                  <span className={`text-xs leading-relaxed ${item.checked ? "line-through opacity-65" : "text-[var(--ink)]"}`}>
                    {item.label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

/** Safe, lightweight Markdown block renderer (no innerHTML) for Researcher Toolkit output. */
function SafeMarkdownView({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[var(--ink)]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith("## ")) {
          return (
            <h3 key={idx} className="serif pt-2 !text-xl text-[var(--ink)]">
              {renderInlineBold(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith("### ")) {
          return (
            <h4 key={idx} className="serif pt-2 !text-base text-[var(--gold)]">
              {renderInlineBold(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2 text-sm text-[var(--ink-soft)]">
              <span className="mt-1 text-[var(--gold)]">•</span>
              <span>{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={idx} className="flex items-start gap-2 pl-2 text-sm text-[var(--ink-soft)]">
              <span className="font-mono text-xs font-semibold text-[var(--gold)]">{match?.[1]}</span>
              <span>{renderInlineBold(match?.[2] ?? line)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="!text-sm text-[var(--ink-soft)]">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--ink)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

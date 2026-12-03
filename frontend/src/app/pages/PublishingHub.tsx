import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  FileSearch,
  FileText,
  Filter,
  ListChecks,
  Lock,
  Mail,
  MessageSquareWarning,
  Plus,
  Search,
  SlidersHorizontal,
  Tags,
  Trash2,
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
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";

type HubTab = "matcher" | "planner" | "toolkit";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const SAMPLE_MANUSCRIPTS = [
  {
    shortLabel: "Climate",
    title: "Multispectral Sentinel-2 & SAR Fusion for Near-Real-Time Tropical Deforestation Alerts",
    abstractText:
      "Tropical forest loss accelerates regional carbon emissions, yet cloud cover degrades optical satellite monitoring. We propose a lightweight spatiotemporal fusion framework combining Sentinel-1 SAR and Sentinel-2 multispectral earth observation imagery to detect canopy disturbance at 10m resolution. Across 14,200 validation plots in the Amazon and Congo basins, our model improves F1-score by 11.4% over optical baselines while cutting detection latency from 19 days to 4 days.",
    keywords: "remote sensing, satellite imagery, earth observation, deforestation, geospatial",
  },
  {
    shortLabel: "Health",
    title: "Calibrated Early Sepsis Risk Triage from Electronic Health Records in Low-Resource Hospitals",
    abstractText:
      "Early recognition of clinical deterioration remains difficult in resource-constrained wards with sparse laboratory monitoring. We develop an interpretable gradient-boosted clinical decision support pipeline trained on longitudinal electronic health records across 6 hospitals (N=48,300 admissions). External cohort validation achieves 0.89 AUROC and reduces false alarms by 31%, supporting equitable digital health deployment without proprietary hardware.",
    keywords: "digital health, clinical ai, electronic health records, public health, diagnostics",
  },
  {
    shortLabel: "ML",
    title: "Finite-Sample Generalization Bounds for Adaptive Kernel Methods under Distribution Shift",
    abstractText:
      "Modern machine learning systems frequently degrade under covariate shift, yet theoretical guarantees for classical kernel estimators remain loose in finite regimes. We derive tight PAC-Bayesian generalization bounds and an open-source convex optimization solver that adapts kernel bandwidths online. Empirical benchmarks across 18 tabular and scientific datasets confirm a 24% reduction in worst-group error.",
    keywords: "machine learning, statistical learning, kernel methods, optimization, bayesian",
  },
];

const TOOLKIT_MODES: {
  id: AssistMode;
  label: string;
  heading: string;
  helper: string;
  cta: string;
  Icon: typeof FileSearch;
}[] = [
  {
    id: "ABSTRACT_AUDIT",
    label: "Abstract audit",
    heading: "Abstract audit",
    helper: "Check word budget, structure, quantitative clarity, and journal readiness.",
    cta: "Run abstract audit",
    Icon: FileSearch,
  },
  {
    id: "COVER_LETTER",
    label: "Cover letter",
    heading: "Cover letter",
    helper: "Draft an editor-ready submission letter aligned to your target venue.",
    cta: "Draft cover letter",
    Icon: Mail,
  },
  {
    id: "REVIEWER_CRITIQUE",
    label: "Reviewer critique",
    heading: "Reviewer critique",
    helper: "Preview likely methodological questions and prepare clear rebuttal points.",
    cta: "Run reviewer critique",
    Icon: MessageSquareWarning,
  },
  {
    id: "KEYWORDS_AND_TITLES",
    label: "Title & keywords",
    heading: "Title & keywords",
    helper: "Generate focused title options and indexing keywords for discovery.",
    cta: "Suggest titles & keywords",
    Icon: Tags,
  },
];

const PLAN_STATUS_LABELS: Record<SubmissionPlanStatus, string> = {
  PLANNING: "Planning",
  DRAFTING: "Drafting",
  INTERNAL_REVIEW: "Internal review",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  REVISION: "Revision",
  ACCEPTED: "Accepted",
};

function formatApc(v: AcademicVenueDto): string {
  if (v.openAccess) {
    if (v.apcUsd == null || v.apcUsd === 0) return "Free Open Access";
    return `Open Access ($${v.apcUsd.toLocaleString()})`;
  }
  if (v.apcUsd != null && v.apcUsd > 0) {
    return `Hybrid ($${v.apcUsd.toLocaleString()} OA)`;
  }
  return "No author fee";
}

function defaultTargetDate(venue?: AcademicVenueDto | null): string {
  if (venue?.nextDeadline) return venue.nextDeadline;
  const d = new Date();
  d.setDate(d.getDate() + 90);
  return d.toISOString().slice(0, 10);
}

const INPUT_CLASS =
  "mt-2 min-h-11 w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus:border-[var(--oxford)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--oxford)_20%,transparent)]";

export default function PublishingHub() {
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();

  const [tab, setTab] = useState<HubTab>("matcher");

  // Tab 1: Matcher & Directory state
  const [title, setTitle] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [keywords, setKeywords] = useState("");
  const [venueTypeFilter, setVenueTypeFilter] = useState<"" | VenueType>("");
  const [openAccessOnly, setOpenAccessOnly] = useState(false);
  const [maxApcInput, setMaxApcInput] = useState("");
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [matchResult, setMatchResult] = useState<VenueMatchResponseDto | null>(null);
  const [showDirectory, setShowDirectory] = useState(false);

  const [directoryVenues, setDirectoryVenues] = useState<AcademicVenueDto[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryField, setDirectoryField] = useState("");
  const [directoryQuery, setDirectoryQuery] = useState("");

  // Tab 2: Submission Planner state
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

  // Tab 3: Writing Toolkit state
  const [assistMode, setAssistMode] = useState<AssistMode>("ABSTRACT_AUDIT");
  const [assistVenueName, setAssistVenueName] = useState("");
  const [assistNotes, setAssistNotes] = useState("");
  const [assisting, setAssisting] = useState(false);
  const [assistError, setAssistError] = useState("");
  const [assistResult, setAssistResult] = useState<ResearcherAssistResponseDto | null>(null);
  const [copiedOutput, setCopiedOutput] = useState(false);

  // Load curated public venue directory
  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    try {
      const list = await publishingListVenues();
      setDirectoryVenues(list);
    } catch {
      // Matcher still works independently
    } finally {
      setDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  // Load user's submission plans ONLY when signed in (zero 401 calls on public mount)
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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (keywords.trim()) count += 1;
    if (venueTypeFilter) count += 1;
    if (openAccessOnly) count += 1;
    if (maxApcInput.trim()) count += 1;
    return count;
  }, [keywords, venueTypeFilter, openAccessOnly, maxApcInput]);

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
      setMatchError("Add a manuscript title, abstract, or keywords to find matching venues.");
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
      setShowDirectory(false);
      if (res.matches.length > 0 && !assistVenueName) {
        setAssistVenueName(res.matches[0].venue.name);
      }
    } catch (err) {
      setMatchError(err instanceof ApiError ? err.message : "Could not match venues right now. Please try again.");
    } finally {
      setMatching(false);
    }
  };

  const resetOptionalFilters = () => {
    setVenueTypeFilter("");
    setOpenAccessOnly(false);
    setMaxApcInput("");
    setMatchError("");
  };

  const openPlanBuilder = (venue?: AcademicVenueDto | null) => {
    if (!session.signedIn) {
      toast("Sign in to build and save a submission plan.", "info");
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
      toast(`Submission plan created for ${created.venueName}.`, "ok");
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
      toast("Sign in to use the writing toolkit.", "info");
      window.location.hash = `#/login?next=${encodeURIComponent("/publishing")}`;
      return;
    }
    if (!title.trim() && !abstractText.trim()) {
      setAssistError("Add a manuscript title or abstract before running this tool.");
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
      setCopiedOutput(false);
    } catch (err) {
      setAssistError(err instanceof ApiError ? err.message : "Writing toolkit request failed. Please try again.");
    } finally {
      setAssisting(false);
    }
  };

  const copyMarkdown = async (md: string) => {
    try {
      await navigator.clipboard.writeText(md);
      setCopiedOutput(true);
      toast("Copied output to clipboard.", "ok");
      window.setTimeout(() => setCopiedOutput(false), 2200);
    } catch {
      toast("Clipboard access is unavailable in this browser.", "info");
    }
  };

  const applySample = (sample: (typeof SAMPLE_MANUSCRIPTS)[number]) => {
    setTitle(sample.title);
    setAbstractText(sample.abstractText);
    setKeywords(sample.keywords);
    setMatchError("");
    setAssistError("");
  };

  const activeToolkit = TOOLKIT_MODES.find((m) => m.id === assistMode) ?? TOOLKIT_MODES[0];

  const tabs: { id: HubTab; label: string; count?: number }[] = [
    {
      id: "matcher",
      label: "Find journals & conferences",
      count: matchResult ? matchResult.matches.length : undefined,
    },
    {
      id: "planner",
      label: "Submission planner",
      count: session.signedIn && plans.length > 0 ? plans.length : undefined,
    },
    {
      id: "toolkit",
      label: "Writing toolkit",
    },
  ];

  const showingDirectory = !matchResult || showDirectory;

  return (
    <main className="pb-28">
      <PageIntro
        index="Publishing"
        kicker="Journal & Conference Studio"
        title="Match your manuscript and publish on schedule."
        lede="Find strong journal and conference fits, track a 7-milestone roadmap, and refine your submission draft."
        meta={`${directoryVenues.length || 32} curated venues`}
      />

      <section className="mx-auto max-w-[1280px] px-5 sm:px-8">
        {/* Clean segmented pill tab bar */}
        <div className="mb-8">
          <div
            role="tablist"
            aria-label="Publishing studio workspaces"
            className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full bg-[var(--paper-deep)] p-1.5 ring-1 ring-[var(--rule)]"
          >
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full px-5 py-2 text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    active
                      ? "bg-[var(--ink)] text-[var(--paper)] shadow-sm"
                      : "text-[var(--ink-soft)] hover:bg-[var(--paper-raised)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular ${
                        active
                          ? "bg-[color-mix(in_srgb,var(--paper)_18%,transparent)] text-[var(--paper)]"
                          : "bg-[var(--paper-raised)] text-[var(--ink-soft)]"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: FIND JOURNALS & CONFERENCES */}
        {tab === "matcher" && (
          <motion.div
            key="tab-matcher"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: FLUID_EASE }}
            className="grid items-start gap-8 lg:grid-cols-[380px_minmax(0,1fr)]"
          >
            {/* Left calm manuscript form */}
            <BezelCard className="sticky-rail" innerClassName="p-6 sm:p-7">
              <form onSubmit={runMatch} className="space-y-5">
                <div>
                  <h2 className="!text-xl font-semibold text-[var(--ink)]">Describe your manuscript</h2>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-soft)]">
                    <span>Try a sample:</span>
                    {SAMPLE_MANUSCRIPTS.map((s) => (
                      <button
                        key={s.shortLabel}
                        type="button"
                        onClick={() => applySample(s)}
                        className="font-semibold text-[var(--oxford)] underline-offset-4 transition-opacity hover:underline"
                      >
                        {s.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="pub-title" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Manuscript title
                  </label>
                  <input
                    id="pub-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Satellite fusion for tropical forest monitoring"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pub-abstract" className="block text-xs font-semibold text-[var(--ink-soft)]">
                    Abstract or research idea
                  </label>
                  <textarea
                    id="pub-abstract"
                    rows={6}
                    value={abstractText}
                    onChange={(e) => setAbstractText(e.target.value)}
                    placeholder="Paste your draft abstract, core methods, or key findings..."
                    className={`${INPUT_CLASS} min-h-[148px] resize-y leading-relaxed`}
                  />
                </div>

                {/* Collapsible optional filters */}
                <details className="group rounded-2xl bg-[var(--paper-deep)]/65 px-4 py-3 ring-1 ring-[var(--rule)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[var(--ink)]">
                    <span className="inline-flex items-center gap-2">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Optional filters</span>
                      {activeFilterCount > 0 && (
                        <span className="rounded-full bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--oxford)]">
                          {activeFilterCount} active
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className="h-4 w-4 text-[var(--ink-faint)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>

                  <div className="mt-4 space-y-4 border-t border-[var(--rule)] pt-4">
                    <div>
                      <label htmlFor="pub-keywords" className="block text-xs font-semibold text-[var(--ink-soft)]">
                        Keywords (comma-separated)
                      </label>
                      <input
                        id="pub-keywords"
                        value={keywords}
                        onChange={(e) => setKeywords(e.target.value)}
                        placeholder="e.g. clinical ai, diagnostics, public health"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="pub-vtype" className="block text-xs font-semibold text-[var(--ink-soft)]">
                          Venue type
                        </label>
                        <select
                          id="pub-vtype"
                          value={venueTypeFilter}
                          onChange={(e) => setVenueTypeFilter(e.target.value as "" | VenueType)}
                          className={INPUT_CLASS}
                        >
                          <option value="">All venues</option>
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
                          placeholder="Any"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--ink)]">
                      <input
                        type="checkbox"
                        checked={openAccessOnly}
                        onChange={(e) => setOpenAccessOnly(e.target.checked)}
                        className="h-4 w-4 rounded accent-[var(--oxford)]"
                      />
                      <span>Open Access venues only</span>
                    </label>
                  </div>
                </details>

                {matchError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[color-mix(in_srgb,var(--oxblood)_8%,transparent)] px-3.5 py-2.5 text-xs font-medium text-[var(--oxblood)] ring-1 ring-[color-mix(in_srgb,var(--oxblood)_25%,transparent)]"
                  >
                    {matchError}
                  </div>
                )}

                <PillButton type="submit" disabled={matching} variant="primary" className="w-full justify-between">
                  {matching ? "Finding matching venues..." : "Find matching venues"}
                </PillButton>
              </form>
            </BezelCard>

            {/* Right results / directory column */}
            <div className="min-w-0 space-y-6">
              {matchResult && !showingDirectory ? (
                <section aria-label="Matched venues" className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="!text-2xl font-semibold text-[var(--ink)]">
                        Top {matchResult.matches.length} matching venues
                      </h2>
                      <p className="mt-1 !text-sm text-[var(--ink-soft)]">
                        Ranked across {matchResult.totalCandidatesEvaluated} curated journals and conferences.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDirectory(true)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--paper-raised)] px-4 text-xs font-semibold text-[var(--ink)] ring-1 ring-[var(--rule-strong)] transition-colors hover:bg-[var(--paper-deep)]"
                      >
                        Browse all {directoryVenues.length || 32} venues
                      </button>
                    </div>
                  </div>

                  {matchResult.matches.length === 0 ? (
                    <CleanEmptyState
                      title="No venues matched all filters"
                      description="Your Open Access or maximum APC setting excluded the top fits. Clear filters and run the match again."
                      action={
                        <PillButton variant="ghost" onClick={resetOptionalFilters}>
                          Reset optional filters
                        </PillButton>
                      }
                    />
                  ) : (
                    <div className="space-y-4">
                      {matchResult.matches.map((m) => (
                        <VenueMatchCard
                          key={m.venue.id}
                          match={m}
                          onBuildPlan={() => openPlanBuilder(m.venue)}
                          onDraftCoverLetter={() => {
                            setAssistVenueName(m.venue.name);
                            setAssistMode("COVER_LETTER");
                            setTab("toolkit");
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ) : (
                <section aria-label="Curated venue directory" className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 className="!text-2xl font-semibold text-[var(--ink)]">
                        Curated venue directory
                      </h2>
                      <p className="mt-1 !text-sm text-[var(--ink-soft)]">
                        Browse {filteredDirectory.length} indexed journals and conferences, or submit your draft on the left for tailored rankings.
                      </p>
                    </div>
                    {matchResult && (
                      <button
                        type="button"
                        onClick={() => setShowDirectory(false)}
                        className="inline-flex min-h-10 items-center rounded-full bg-[var(--ink)] px-4 text-xs font-semibold text-[var(--paper)] transition-colors hover:bg-[var(--oxford)] hover:text-[var(--primary-foreground)]"
                      >
                        Back to {matchResult.matches.length} matches
                      </button>
                    )}
                  </div>

                  {/* Clean filter toolbar */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <input
                        aria-label="Filter venues by keyword"
                        value={directoryQuery}
                        onChange={(e) => setDirectoryQuery(e.target.value)}
                        placeholder="Search venues or topics..."
                        className="min-h-10 w-full rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] pl-10 pr-4 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none transition-[border-color] focus:border-[var(--oxford)]"
                      />
                    </div>
                    <div className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5">
                      <Filter className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
                      <select
                        aria-label="Filter venue directory by discipline"
                        value={directoryField}
                        onChange={(e) => setDirectoryField(e.target.value)}
                        className="bg-transparent text-xs font-medium text-[var(--ink)] outline-none"
                      >
                        <option value="">All disciplines</option>
                        {directoryFields.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {directoryLoading ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      {[0, 1, 2, 3].map((i) => (
                        <BezelCard key={i} innerClassName="p-5">
                          <div className="space-y-3 motion-safe:animate-pulse">
                            <div className="h-4 w-24 rounded-full bg-[var(--paper-deep)]" />
                            <div className="h-5 w-3/4 rounded-lg bg-[var(--paper-deep)]" />
                            <div className="h-3.5 w-1/2 rounded-lg bg-[var(--paper-deep)]" />
                          </div>
                        </BezelCard>
                      ))}
                    </div>
                  ) : filteredDirectory.length === 0 ? (
                    <CleanEmptyState
                      title="No venues match your search"
                      description="Try broadening your search phrase or selecting all disciplines."
                      action={
                        <PillButton
                          variant="ghost"
                          onClick={() => {
                            setDirectoryQuery("");
                            setDirectoryField("");
                          }}
                        >
                          Clear search
                        </PillButton>
                      }
                    />
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {filteredDirectory.map((v) => (
                        <BezelCard key={v.id} interactive innerClassName="flex flex-col p-5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="!text-base font-semibold leading-snug text-[var(--ink)]">
                              {v.name}
                            </h3>
                            {v.quartileOrTier && (
                              <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--oxford)]">
                                {v.quartileOrTier}
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 !text-xs text-[var(--ink-soft)]">
                            {[v.field, formatApc(v), v.avgReviewWeeks ? `~${v.avgReviewWeeks} wks review` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>

                          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4 text-xs">
                            <span className="text-[var(--ink-faint)]">
                              {v.nextDeadline ? `Next deadline ${fmtDate(v.nextDeadline)}` : "Rolling submissions"}
                            </span>
                            <button
                              type="button"
                              onClick={() => openPlanBuilder(v)}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--oxford)] transition-opacity hover:underline"
                            >
                              Build plan
                              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          </div>
                        </BezelCard>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          </motion.div>
        )}

        {/* TAB 2: SUBMISSION PLANNER */}
        {tab === "planner" && (
          <motion.div
            key="tab-planner"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: FLUID_EASE }}
          >
            {!session.signedIn ? (
              <BezelCard innerClassName="px-6 py-12 sm:px-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] text-[var(--oxford)]">
                  <Lock className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h2 className="mt-4 !text-2xl font-semibold text-[var(--ink)]">
                  Sign in to save your submission roadmap
                </h2>
                <p className="mx-auto mt-2.5 max-w-[52ch] !text-sm text-[var(--ink-soft)]">
                  Generate a 7-milestone schedule anchored to your target journal or conference deadline and track every pre-submission check in one place.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <PillLink href={`#/login?next=${encodeURIComponent("/publishing")}`} variant="primary">
                    Sign in to planner
                  </PillLink>
                  <PillButton variant="ghost" onClick={() => setTab("matcher")}>
                    Back to matcher
                  </PillButton>
                </div>
              </BezelCard>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="!text-2xl font-semibold text-[var(--ink)]">
                      Saved submission plans
                    </h2>
                    <p className="mt-1 !text-sm text-[var(--ink-soft)]">
                      {plans.length === 0
                        ? "Keep target deadlines, milestones, and final checks organised."
                        : `Tracking ${plans.length} active manuscript ${plans.length === 1 ? "roadmap" : "roadmaps"}.`}
                    </p>
                  </div>
                  <PillButton variant="primary" onClick={() => openPlanBuilder(null)} withIcon={false}>
                    <span className="inline-flex items-center gap-2">
                      <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      New submission plan
                    </span>
                  </PillButton>
                </div>

                {plansLoading ? (
                  <div className="space-y-5">
                    {[0, 1].map((i) => (
                      <BezelCard key={i} innerClassName="p-6">
                        <div className="space-y-4 motion-safe:animate-pulse">
                          <div className="h-5 w-1/3 rounded-full bg-[var(--paper-deep)]" />
                          <div className="h-6 w-2/3 rounded-lg bg-[var(--paper-deep)]" />
                          <div className="h-2 w-full rounded-full bg-[var(--paper-deep)]" />
                          <div className="grid gap-3 pt-2 sm:grid-cols-2">
                            <div className="h-14 rounded-xl bg-[var(--paper-deep)]" />
                            <div className="h-14 rounded-xl bg-[var(--paper-deep)]" />
                          </div>
                        </div>
                      </BezelCard>
                    ))}
                  </div>
                ) : plansError ? (
                  <CleanEmptyState
                    title="Could not load submission plans"
                    description={plansError}
                    action={
                      <PillButton variant="ghost" onClick={loadPlans}>
                        Retry
                      </PillButton>
                    }
                  />
                ) : plans.length === 0 ? (
                  <CleanEmptyState
                    title="No submission plans yet"
                    description="Choose a venue from Find journals & conferences to build a deadline-backed roadmap, or create a custom plan now."
                    action={
                      <div className="flex flex-wrap justify-center gap-3">
                        <PillButton variant="primary" onClick={() => setTab("matcher")}>
                          Match a venue first
                        </PillButton>
                        <PillButton variant="ghost" onClick={() => openPlanBuilder(null)}>
                          Create custom plan
                        </PillButton>
                      </div>
                    }
                  />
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
          </motion.div>
        )}

        {/* TAB 3: WRITING TOOLKIT */}
        {tab === "toolkit" && (
          <motion.div
            key="tab-toolkit"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: FLUID_EASE }}
            className="space-y-6"
          >
            {/* Clean 4-pill mode selector */}
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Writing toolkit modes">
              {TOOLKIT_MODES.map((m) => {
                const active = assistMode === m.id;
                const ToolIcon = m.Icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAssistMode(m.id)}
                    className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] ${
                      active
                        ? "bg-[var(--oxford)] text-[var(--primary-foreground)] shadow-sm"
                        : "bg-[var(--paper-raised)] text-[var(--ink)] ring-1 ring-[var(--rule-strong)] hover:bg-[var(--paper-deep)]"
                    }`}
                  >
                    <ToolIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid items-start gap-8 lg:grid-cols-[380px_minmax(0,1fr)]">
              {/* Input card */}
              <BezelCard className="sticky-rail" innerClassName="p-6 sm:p-7">
                <form onSubmit={runToolkit} className="space-y-5">
                  <div>
                    <h2 className="!text-xl font-semibold text-[var(--ink)]">{activeToolkit.heading}</h2>
                    <p className="mt-1.5 !text-sm text-[var(--ink-soft)]">{activeToolkit.helper}</p>
                  </div>

                  {!session.signedIn && (
                    <div className="rounded-2xl bg-[color-mix(in_srgb,var(--oxford)_8%,transparent)] p-3.5 text-xs text-[var(--ink)] ring-1 ring-[color-mix(in_srgb,var(--oxford)_22%,transparent)]">
                      Sign in to run editorial audits, cover letters, and reviewer critiques.{" "}
                      <a
                        href={`#/login?next=${encodeURIComponent("/publishing")}`}
                        className="font-semibold text-[var(--oxford)] underline underline-offset-4"
                      >
                        Sign in
                      </a>
                    </div>
                  )}

                  <div>
                    <label htmlFor="tk-title" className="block text-xs font-semibold text-[var(--ink-soft)]">
                      Manuscript title
                    </label>
                    <input
                      id="tk-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter your working manuscript title"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="tk-venue" className="block text-xs font-semibold text-[var(--ink-soft)]">
                      Target venue (optional)
                    </label>
                    <input
                      id="tk-venue"
                      value={assistVenueName}
                      onChange={(e) => setAssistVenueName(e.target.value)}
                      placeholder="e.g. Nature Climate Change, ICML, The Lancet Digital Health"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="tk-abstract" className="block text-xs font-semibold text-[var(--ink-soft)]">
                      Abstract or draft summary
                    </label>
                    <textarea
                      id="tk-abstract"
                      rows={6}
                      value={abstractText}
                      onChange={(e) => setAbstractText(e.target.value)}
                      placeholder="Paste your abstract or research summary..."
                      className={`${INPUT_CLASS} min-h-[144px] resize-y leading-relaxed`}
                    />
                  </div>

                  <div>
                    <label htmlFor="tk-notes" className="block text-xs font-semibold text-[var(--ink-soft)]">
                      Author notes (optional)
                    </label>
                    <textarea
                      id="tk-notes"
                      rows={2}
                      value={assistNotes}
                      onChange={(e) => setAssistNotes(e.target.value)}
                      placeholder="e.g. Special issue submission, ethics approval, open dataset..."
                      className={`${INPUT_CLASS} resize-y`}
                    />
                  </div>

                  {assistError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-[color-mix(in_srgb,var(--oxblood)_8%,transparent)] px-3.5 py-2.5 text-xs font-medium text-[var(--oxblood)] ring-1 ring-[color-mix(in_srgb,var(--oxblood)_25%,transparent)]"
                    >
                      {assistError}
                    </div>
                  )}

                  <PillButton type="submit" disabled={assisting} variant="primary" className="w-full justify-between">
                    {assisting ? "Preparing feedback..." : activeToolkit.cta}
                  </PillButton>
                </form>
              </BezelCard>

              {/* Serene formatted output panel */}
              <BezelCard innerClassName="p-6 sm:p-8 min-h-[420px]">
                {assisting ? (
                  <div className="space-y-4 py-4 motion-safe:animate-pulse" role="status" aria-label="Generating writing feedback">
                    <div className="h-5 w-44 rounded-full bg-[var(--paper-deep)]" />
                    <div className="h-4 w-full rounded-lg bg-[var(--paper-deep)]" />
                    <div className="h-4 w-11/12 rounded-lg bg-[var(--paper-deep)]" />
                    <div className="h-4 w-4/5 rounded-lg bg-[var(--paper-deep)]" />
                    <div className="pt-4 space-y-3">
                      <div className="h-5 w-36 rounded-full bg-[var(--paper-deep)]" />
                      <div className="h-4 w-10/12 rounded-lg bg-[var(--paper-deep)]" />
                      <div className="h-4 w-9/12 rounded-lg bg-[var(--paper-deep)]" />
                    </div>
                  </div>
                ) : !assistResult ? (
                  <div className="flex min-h-[340px] flex-col items-center justify-center text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--paper-deep)] text-[var(--ink-soft)]">
                      <FileText className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 !text-xl font-semibold text-[var(--ink)]">
                      Your editorial draft will appear here
                    </h3>
                    <p className="mt-2 max-w-[46ch] !text-sm text-[var(--ink-soft)]">
                      Choose a tool above, paste your title and abstract, and generate clear, copy-ready feedback.
                    </p>
                    {!title.trim() && !abstractText.trim() && (
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--ink-soft)]">
                        <span>Need an example?</span>
                        {SAMPLE_MANUSCRIPTS.map((s) => (
                          <button
                            key={s.shortLabel}
                            type="button"
                            onClick={() => applySample(s)}
                            className="rounded-full bg-[var(--paper-deep)] px-3 py-1 font-semibold text-[var(--oxford)] transition-colors hover:bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)]"
                          >
                            Load {s.shortLabel}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[color-mix(in_srgb,var(--moss)_12%,transparent)] px-3 py-1 text-xs font-semibold text-[var(--moss)]">
                          {assistResult.provider === "gemini" ? "Gemini assistant" : "Editorial assistant"}
                        </span>
                        <span className="text-xs font-medium text-[var(--ink-soft)]">
                          {TOOLKIT_MODES.find((m) => m.id === assistResult.mode)?.label ?? assistResult.mode}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyMarkdown(assistResult.outputMarkdown)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--paper-deep)] px-4 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--ink)] hover:text-[var(--paper)]"
                      >
                        {copiedOutput ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <ClipboardCopy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{copiedOutput ? "Copied" : "Copy output"}</span>
                      </button>
                    </div>

                    <SafeMarkdownView markdown={assistResult.outputMarkdown} />

                    {assistResult.suggestedKeywords.length > 0 && (
                      <div className="border-t border-[var(--rule)] pt-5">
                        <div className="text-xs font-semibold text-[var(--ink)]">
                          Suggested indexing keywords
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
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
                                toast(`Added "${kw}" to matcher keywords.`, "ok");
                              }}
                              className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] hover:text-[var(--oxford)]"
                            >
                              + {kw}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {assistResult.checklistItems.length > 0 && (
                      <div className="rounded-2xl bg-[var(--paper-deep)]/70 p-4 sm:p-5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                          <ListChecks className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                          <span>Recommended next checks</span>
                        </div>
                        <ul className="mt-3 space-y-2">
                          {assistResult.checklistItems.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--moss)]" strokeWidth={1.75} aria-hidden="true" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </BezelCard>
            </div>
          </motion.div>
        )}
      </section>

      {/* Plan Creation Drawer */}
      <ActionDrawer
        open={planDrawerOpen}
        onClose={() => setPlanDrawerOpen(false)}
        kicker="Submission roadmap"
        title="Build 7-milestone plan"
        footer={
          <>
            <PillButton variant="ghost" onClick={() => setPlanDrawerOpen(false)}>
              Cancel
            </PillButton>
            <PillButton variant="accent" disabled={creatingPlan} onClick={submitNewPlan}>
              {creatingPlan ? "Creating plan..." : "Create submission plan"}
            </PillButton>
          </>
        }
      >
        <div className="space-y-5">
          <p className="!text-sm text-[var(--ink-soft)]">
            We will generate 7 backward-scheduled milestones from your target deadline along with a pre-submission checklist.
          </p>

          <div>
            <label htmlFor="dp-title" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Manuscript title
            </label>
            <input
              id="dp-title"
              value={draftManuscriptTitle}
              onChange={(e) => setDraftManuscriptTitle(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dp-venue" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Target venue
              </label>
              <input
                id="dp-venue"
                value={draftVenueName}
                onChange={(e) => setDraftVenueName(e.target.value)}
                placeholder="e.g. ICML 2027"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="dp-type" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Venue type
              </label>
              <select
                id="dp-type"
                value={draftVenueType}
                onChange={(e) => setDraftVenueType(e.target.value as VenueType)}
                className={INPUT_CLASS}
              >
                <option value="JOURNAL">Journal</option>
                <option value="CONFERENCE">Conference</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="dp-deadline" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Target submission deadline
            </label>
            <input
              id="dp-deadline"
              type="date"
              value={draftDeadline}
              onChange={(e) => setDraftDeadline(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="dp-abstract" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Abstract snapshot (optional)
            </label>
            <textarea
              id="dp-abstract"
              rows={4}
              value={draftAbstract}
              onChange={(e) => setDraftAbstract(e.target.value)}
              className={`${INPUT_CLASS} resize-y`}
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
        confirmLabel="Delete plan"
        danger
      />
    </main>
  );
}

function VenueMatchCard({
  match,
  onBuildPlan,
  onDraftCoverLetter,
}: {
  match: VenueMatchResultDto;
  onBuildPlan: () => void;
  onDraftCoverLetter: () => void;
}) {
  const { venue } = match;
  const strongFit = match.fitScore >= 78;
  const hasSecondaryDetails =
    Boolean(venue.formattingNotes) ||
    Boolean(match.scopeAdvice) ||
    Boolean(venue.impactMetric) ||
    venue.acceptanceRatePct != null ||
    match.matchedKeywords.length > 0;

  return (
    <BezelCard interactive innerClassName="p-6">
      <article className="space-y-4">
        {/* 1. Header: Venue name + short code + subtle tier pill + crisp Fit % pill */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="!text-lg font-semibold leading-snug text-[var(--ink)]">
                {venue.name}
              </h3>
              <span className="text-xs font-medium text-[var(--ink-faint)]">({venue.shortName})</span>
              {venue.quartileOrTier && (
                <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)]">
                  {venue.quartileOrTier}
                </span>
              )}
            </div>
            {(venue.publisher || venue.field) && (
              <div className="mt-1 text-xs text-[var(--ink-soft)]">
                {[venue.publisher, venue.field].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>

          <span
            className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold tabular"
            style={{
              background: strongFit
                ? "color-mix(in srgb, var(--moss) 12%, transparent)"
                : "color-mix(in srgb, var(--oxford) 10%, transparent)",
              color: strongFit ? "var(--moss)" : "var(--oxford)",
            }}
          >
            {match.fitScore}% fit
          </span>
        </div>

        {/* 2. Clean 3-stat inline strip */}
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-[var(--rule)] py-3 text-xs">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-[var(--ink-faint)]">Access:</dt>
            <dd className="font-semibold text-[var(--ink)]">{formatApc(venue)}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-[var(--ink-faint)]">Avg review:</dt>
            <dd className="font-semibold tabular text-[var(--ink)]">
              {venue.avgReviewWeeks != null ? `~${venue.avgReviewWeeks} weeks` : "Varies"}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-[var(--ink-faint)]">Next deadline:</dt>
            <dd className="font-semibold tabular text-[var(--ink)]">
              {venue.nextDeadline ? fmtDate(venue.nextDeadline) : "Rolling"}
            </dd>
          </div>
        </dl>

        {/* 3. One concise plain sentence explaining why it fits */}
        <p className="max-w-[66ch] !text-sm leading-relaxed text-[var(--ink-soft)]">
          {match.whyItFits}
        </p>

        {/* 4. Collapsible secondary details */}
        {hasSecondaryDetails && (
          <details className="group rounded-xl bg-[var(--paper-deep)]/60 px-4 py-2.5 text-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]">
              <span>Formatting notes &amp; matched keywords</span>
              <ChevronDown
                className="h-4 w-4 text-[var(--ink-faint)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="mt-3 space-y-3 border-t border-[var(--rule)] pt-3 text-xs text-[var(--ink-soft)]">
              {match.scopeAdvice && <p className="!text-xs leading-relaxed text-[var(--ink-soft)]">{match.scopeAdvice}</p>}
              {(venue.impactMetric || venue.acceptanceRatePct != null) && (
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[var(--ink)]">
                  {venue.impactMetric && <span>Impact: <strong>{venue.impactMetric}</strong></span>}
                  {venue.acceptanceRatePct != null && (
                    <span>Acceptance rate: <strong className="tabular">{venue.acceptanceRatePct}%</strong></span>
                  )}
                </div>
              )}
              {venue.formattingNotes && (
                <p className="!text-xs leading-relaxed text-[var(--ink-soft)]">
                  <strong className="text-[var(--ink)]">Formatting:</strong> {venue.formattingNotes}
                </p>
              )}
              {match.matchedKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {match.matchedKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full bg-[var(--paper-raised)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--oxford)] ring-1 ring-[var(--rule)]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </details>
        )}

        {/* 5. Clean action row */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <PillButton variant="accent" onClick={onBuildPlan} withIcon={false} className="!py-2.5 !px-4 !text-xs">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Build submission plan
            </span>
          </PillButton>
          <button
            type="button"
            onClick={onDraftCoverLetter}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--paper-deep)]"
          >
            <Mail className="h-3.5 w-3.5 text-[var(--ink-soft)]" strokeWidth={1.75} aria-hidden="true" />
            Draft cover letter
          </button>
          {venue.submissionUrl && (
            <a
              href={venue.submissionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-[var(--oxford)] transition-opacity hover:underline"
            >
              Guidelines
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </a>
          )}
        </div>
      </article>
    </BezelCard>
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

  const daysTone =
    plan.daysRemaining < 0
      ? "var(--oxblood)"
      : plan.daysRemaining <= 14
      ? "var(--oxford)"
      : "var(--moss)";

  const checkedCount = plan.checklist.filter((c) => c.checked).length;

  return (
    <BezelCard innerClassName="p-6 sm:p-7">
      <article className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-soft)]">
                {plan.venueName}
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-semibold tabular"
                style={{
                  background: `color-mix(in srgb, ${daysTone} 12%, transparent)`,
                  color: daysTone,
                }}
              >
                {daysText}
              </span>
            </div>
            <h3 className="mt-2.5 !text-xl font-semibold text-[var(--ink)]">{plan.manuscriptTitle}</h3>
            <p className="mt-1 !text-xs text-[var(--ink-soft)] tabular">
              Target deadline {fmtDate(plan.targetDeadline)} · {plan.completedMilestones} of {plan.totalMilestones} milestones complete ({plan.progressPct}%)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label={`Status for ${plan.manuscriptTitle}`}
              value={plan.status}
              disabled={saving}
              onChange={(e) => onChangeStatus(e.target.value as SubmissionPlanStatus)}
              className="min-h-10 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-4 text-xs font-semibold text-[var(--ink)] outline-none focus:border-[var(--oxford)]"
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
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--rule)] text-[var(--ink-faint)] transition-colors hover:border-[var(--oxblood)] hover:bg-[color-mix(in_srgb,var(--oxblood)_8%,transparent)] hover:text-[var(--oxblood)]"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Subtle progress track */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--paper-deep)]">
          <div
            className="h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
            style={{ width: `${plan.progressPct}%`, background: "var(--oxford)" }}
          />
        </div>

        {/* Interactive 7-milestone roadmap */}
        <div>
          <h4 className="!text-sm font-semibold text-[var(--ink)]">7-milestone roadmap</h4>
          <ol className="mt-3 space-y-2">
            {plan.milestones.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onToggleMilestone(m.id)}
                  className={`flex w-full items-start gap-3.5 rounded-2xl p-3.5 text-left transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    m.completed
                      ? "bg-[var(--paper-deep)]/50 opacity-75"
                      : "bg-[var(--paper)] ring-1 ring-[var(--rule)] hover:ring-[var(--rule-strong)]"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${
                      m.completed
                        ? "border-[var(--moss)] bg-[var(--moss)] text-[var(--paper)]"
                        : "border-[var(--rule-strong)] bg-[var(--paper-raised)]"
                    }`}
                    aria-hidden="true"
                  >
                    {m.completed && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`text-sm font-semibold text-[var(--ink)] ${m.completed ? "line-through" : ""}`}>
                        {m.title}
                      </span>
                      <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium tabular text-[var(--ink-soft)]">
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

        {/* Collapsible pre-submission checklist */}
        {plan.checklist.length > 0 && (
          <details className="group rounded-2xl bg-[var(--paper-deep)]/55 px-4 py-3.5 ring-1 ring-[var(--rule)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[var(--ink)]">
              <span className="inline-flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Pre-submission checklist</span>
                <span className="rounded-full bg-[var(--paper-raised)] px-2.5 py-0.5 text-[11px] font-semibold tabular text-[var(--ink-soft)]">
                  {checkedCount} of {plan.checklist.length} checked
                </span>
              </span>
              <ChevronDown
                className="h-4 w-4 text-[var(--ink-faint)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <ul className="mt-3.5 space-y-2 border-t border-[var(--rule)] pt-3.5">
              {plan.checklist.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onToggleChecklist(item.id)}
                    className="flex w-full items-start gap-3 rounded-xl bg-[var(--paper-raised)] p-3 text-left transition-colors hover:bg-[var(--paper)]"
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        item.checked
                          ? "border-[var(--moss)] bg-[var(--moss)] text-[var(--paper)]"
                          : "border-[var(--rule-strong)] bg-[var(--paper)]"
                      }`}
                      aria-hidden="true"
                    >
                      {item.checked && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                    </span>
                    <span className={`text-xs leading-relaxed ${item.checked ? "text-[var(--ink-faint)] line-through" : "text-[var(--ink)]"}`}>
                      {item.label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </article>
    </BezelCard>
  );
}

/** Safe, lightweight Markdown block renderer (no innerHTML) for Writing Toolkit output. */
function SafeMarkdownView({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--ink)]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith("## ")) {
          return (
            <h3 key={idx} className="pt-2 !text-lg font-semibold text-[var(--ink)]">
              {renderInlineBold(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith("### ")) {
          return (
            <h4 key={idx} className="pt-2 !text-base font-semibold text-[var(--oxford)]">
              {renderInlineBold(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1 text-sm text-[var(--ink-soft)]">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--oxford)]" aria-hidden="true" />
              <span>{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1 text-sm text-[var(--ink-soft)]">
              <span className="text-xs font-semibold tabular text-[var(--oxford)]">{match?.[1]}</span>
              <span>{renderInlineBold(match?.[2] ?? line)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="!text-sm leading-relaxed text-[var(--ink-soft)]">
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

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate, fmtMoney } from "../api/format";
import {
  BudgetItemDto,
  DisclosureTier,
  FundingCampaignSummaryDto,
  FundingSort,
  MilestoneItemDto,
  MyFundingPortfolioDto,
  fundingCreateCampaign,
  fundingListCampaigns,
  fundingMyPortfolio,
  fundingTypeLabel,
  tierLabel,
} from "../api/fundingApi";
import { ActionDrawer, DField, DGrid, DSection } from "../components/ActionDrawer";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useSession } from "../providers/SessionProvider";

const FIELDS = [
  "ALL",
  "Earth Sciences",
  "Environmental Engineering",
  "Computer Science",
  "Public Health",
  "Machine Learning",
  "Agricultural Sciences",
  "Life Sciences",
  "Social Sciences",
];

function computePreviewDisclosure(draft: {
  publicSummary: string;
  budgetItems: BudgetItemDto[];
  milestones: MilestoneItemDto[];
  methodologyDisclosure: string;
  ethicsAndRisksDisclosure: string;
  preliminaryFindings: string;
  dataRepoUrl: string;
}): { score: number; tier: DisclosureTier; items: { label: string; pts: number; ok: boolean }[] } {
  const validBudgets = draft.budgetItems.filter((b) => b.category.trim() && Number(b.amountUsd) > 0);
  const validMilestones = draft.milestones.filter((m) => m.title.trim());
  const items = [
    { label: "L1 · Public Research Summary", pts: 25, ok: draft.publicSummary.trim().length > 0 },
    { label: "L2a · Itemized Budget", pts: 15, ok: validBudgets.length > 0 },
    { label: "L2b · Milestone Roadmap", pts: 10, ok: validMilestones.length > 0 },
    { label: "L3a · Experimental Methodology", pts: 15, ok: draft.methodologyDisclosure.trim().length > 0 },
    { label: "L3b · Ethics & Risk Analysis", pts: 10, ok: draft.ethicsAndRisksDisclosure.trim().length > 0 },
    { label: "L4a · Preliminary Findings", pts: 15, ok: draft.preliminaryFindings.trim().length > 0 },
    { label: "L4b · Open Code / Data Repo", pts: 10, ok: draft.dataRepoUrl.trim().length > 0 },
  ];
  const score = items.reduce((acc, item) => acc + (item.ok ? item.pts : 0), 0);
  const tier: DisclosureTier =
    score >= 90 ? "OPEN_SCIENCE" : score >= 70 ? "VERIFIED" : score >= 40 ? "STRUCTURED" : "BASIC";
  return { score, tier, items };
}

function tierColor(tier: DisclosureTier): string {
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

export default function Funding() {
  const { session } = useSession();
  const toast = useToast();

  const [tab, setTab] = useState<"explore" | "portfolio">("explore");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 240);
  const [field, setField] = useState("ALL");
  const [minDisclosure, setMinDisclosure] = useState(0);
  const [sort, setSort] = useState<FundingSort>("disclosure");

  const [campaigns, setCampaigns] = useState<FundingCampaignSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [portfolio, setPortfolio] = useState<MyFundingPortfolioDto | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");

  // Pitch campaign drawer state
  const [pitchOpen, setPitchOpen] = useState(false);
  const [pitchPending, setPitchPending] = useState(false);
  const [pitchError, setPitchError] = useState("");
  const [title, setTitle] = useState("");
  const [tagline, setTagline] = useState("");
  const [pitchField, setPitchField] = useState("Computer Science");
  const [institution, setInstitution] = useState("");
  const [lab, setLab] = useState("");
  const [goalAmount, setGoalAmount] = useState("12000");
  const [deadline, setDeadline] = useState(() => {
    const d = new Date(Date.now() + 60 * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [publicSummary, setPublicSummary] = useState("");
  const [budgetItems, setBudgetItems] = useState<BudgetItemDto[]>([
    { category: "Lab Consumables & Equipment", amountUsd: 5000, rationale: "Core instruments and assays" },
    { category: "Student Research Fellowships", amountUsd: 4000, rationale: "Graduate assistant stipends" },
  ]);
  const [milestones, setMilestones] = useState<MilestoneItemDto[]>([
    { phase: "Phase 1", title: "Pilot Calibration & Protocol Lock", targetAmountUsd: 5000, deliverable: "Bench validation report", completed: false },
    { phase: "Phase 2", title: "Open Dataset & Verification Paper", targetAmountUsd: 12000, deliverable: "Public repository + preprint", completed: false },
  ]);
  const [methodologyDisclosure, setMethodologyDisclosure] = useState("");
  const [ethicsAndRisksDisclosure, setEthicsAndRisksDisclosure] = useState("");
  const [preliminaryFindings, setPreliminaryFindings] = useState("");
  const [dataRepoUrl, setDataRepoUrl] = useState("");
  const [ndaRequired, setNdaRequired] = useState(false);

  const userRoles = session.user?.roles ?? [];
  const canPitch =
    session.signedIn &&
    (userRoles.includes("FACULTY") || userRoles.includes("LEARNER") || userRoles.includes("ADMIN"));

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fundingListCampaigns({
        q: debouncedQuery,
        field,
        minDisclosure,
        sort,
      });
      setCampaigns(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load funding opportunities.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, field, minDisclosure, sort]);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  const loadPortfolio = useCallback(async () => {
    if (!session.signedIn) {
      setPortfolio(null);
      return;
    }
    setPortfolioLoading(true);
    setPortfolioError("");
    try {
      const data = await fundingMyPortfolio();
      setPortfolio(data);
    } catch (e) {
      setPortfolioError(e instanceof ApiError ? e.message : "Could not load your funded portfolio.");
    } finally {
      setPortfolioLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    if (tab === "portfolio") {
      loadPortfolio();
    }
  }, [tab, loadPortfolio]);

  const stats = useMemo(() => {
    const totalRaised = campaigns.reduce((sum, c) => sum + Number(c.raisedAmountUsd || 0), 0);
    const avgScore =
      campaigns.length > 0
        ? Math.round(campaigns.reduce((sum, c) => sum + c.disclosureScore, 0) / campaigns.length)
        : 0;
    const openScienceCount = campaigns.filter((c) => c.disclosureScore >= 90).length;
    return { totalRaised, avgScore, openScienceCount };
  }, [campaigns]);

  const preview = useMemo(
    () =>
      computePreviewDisclosure({
        publicSummary,
        budgetItems,
        milestones,
        methodologyDisclosure,
        ethicsAndRisksDisclosure,
        preliminaryFindings,
        dataRepoUrl,
      }),
    [publicSummary, budgetItems, milestones, methodologyDisclosure, ethicsAndRisksDisclosure, preliminaryFindings, dataRepoUrl]
  );

  const resetFilters = () => {
    setQuery("");
    setField("ALL");
    setMinDisclosure(0);
    setSort("disclosure");
  };

  const handlePitchSubmit = async () => {
    const goalNum = Number(goalAmount);
    if (!title.trim()) {
      setPitchError("Campaign title is required.");
      return;
    }
    if (!goalNum || goalNum < 50) {
      setPitchError("Funding goal must be at least $50.");
      return;
    }
    setPitchPending(true);
    setPitchError("");
    try {
      const created = await fundingCreateCampaign({
        title: title.trim(),
        tagline: tagline.trim() || undefined,
        field: pitchField || undefined,
        institution: institution.trim() || undefined,
        lab: lab.trim() || undefined,
        goalAmountUsd: goalNum,
        deadline: deadline || undefined,
        publicSummary: publicSummary.trim() || undefined,
        budgetItems: budgetItems.filter((b) => b.category.trim() && Number(b.amountUsd) > 0),
        milestones: milestones.filter((m) => m.title.trim()),
        methodologyDisclosure: methodologyDisclosure.trim() || undefined,
        ethicsAndRisksDisclosure: ethicsAndRisksDisclosure.trim() || undefined,
        preliminaryFindings: preliminaryFindings.trim() || undefined,
        dataRepoUrl: dataRepoUrl.trim() || undefined,
        ndaRequiredForDeepDetails: ndaRequired,
      });
      toast(`Campaign published · ${created.disclosureScore}% ${tierLabel(created.disclosureTier)}`, "ok");
      setPitchOpen(false);
      setTitle("");
      setTagline("");
      setPublicSummary("");
      setMethodologyDisclosure("");
      setEthicsAndRisksDisclosure("");
      setPreliminaryFindings("");
      setDataRepoUrl("");
      setNdaRequired(false);
      loadCampaigns();
      window.location.hash = `#/funding/${created.id}`;
    } catch (e) {
      setPitchError(e instanceof ApiError ? e.message : "Failed to create funding campaign.");
    } finally {
      setPitchPending(false);
    }
  };

  return (
    <main className="pb-24">
      <PageIntro
        index="05"
        kicker="DISCLOSURE-DRIVEN RESEARCH FUNDING"
        title={
          <>
            Fund science where the <em>evidence is open.</em>
          </>
        }
        lede="Back university labs through transparent micro-grants, milestone tranches, and lab sponsorships. Every campaign carries an automated 4-level scientific disclosure score — or a 1-click NDA technical dossier for IP-sensitive breakthroughs."
        meta={loading ? "INDEXING…" : `${campaigns.length} CAMPAIGNS · AVG ${stats.avgScore}% DISCLOSED`}
      />

      {/* Top action & tab bar */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--rule)]">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Funding views">
            <button
              role="tab"
              aria-selected={tab === "explore"}
              onClick={() => setTab("explore")}
              className="px-4 py-2.5 text-xs mono border transition-colors"
              style={{
                borderColor: tab === "explore" ? "var(--ink)" : "var(--rule-strong)",
                background: tab === "explore" ? "var(--ink)" : "var(--paper-raised)",
                color: tab === "explore" ? "var(--paper)" : "var(--ink-soft)",
              }}
            >
              EXPLORE CAMPAIGNS ({campaigns.length})
            </button>
            <button
              role="tab"
              aria-selected={tab === "portfolio"}
              onClick={() => setTab("portfolio")}
              className="px-4 py-2.5 text-xs mono border inline-flex items-center gap-2 transition-colors"
              style={{
                borderColor: tab === "portfolio" ? "var(--ink)" : "var(--rule-strong)",
                background: tab === "portfolio" ? "var(--ink)" : "var(--paper-raised)",
                color: tab === "portfolio" ? "var(--paper)" : "var(--ink-soft)",
              }}
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              MY FUNDED PORTFOLIO
            </button>
          </div>

          <div className="flex items-center gap-3">
            {canPitch ? (
              <button onClick={() => setPitchOpen(true)} className="btn-ink btn-gold">
                <span className="inline-flex items-center gap-2">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Pitch a Research Campaign
                </span>
              </button>
            ) : !session.signedIn ? (
              <a href="#/login?next=/funding" className="btn-ink btn-gold">
                <span>Sign in to pitch or fund</span>
              </a>
            ) : (
              <span className="mono text-[11px]" style={{ color: "var(--ink-soft)" }}>
                SIGNED IN AS {session.name.toUpperCase()} · READY TO BACK CAMPAIGNS
              </span>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-px border border-[var(--rule)] bg-[var(--rule)]">
          {[
            { label: "Active & Funded Campaigns", value: loading ? "…" : String(campaigns.length) },
            { label: "Avg Disclosure Score", value: loading ? "…" : `${stats.avgScore}%` },
            { label: "Total Committed Funding", value: loading ? "…" : fmtMoney(stats.totalRaised, "USD") },
            { label: "Open Science Tier (90%+)", value: loading ? "…" : String(stats.openScienceCount) },
          ].map((item) => (
            <div key={item.label} className="bg-[var(--paper-raised)] p-5">
              <div className="serif text-2xl sm:text-3xl tabular" style={{ color: "var(--ink)" }}>
                {item.value}
              </div>
              <div className="mt-1 text-xs" style={{ color: "var(--ink-soft)" }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {tab === "explore" ? (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 mt-8">
          {/* Filter Controls Bar */}
          <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              {/* Search */}
              <div className="md:col-span-5">
                <label className="mono block mb-2" htmlFor="funding-search">
                  Search campaigns, labs, or investigators
                </label>
                <div className="flex items-center gap-2.5 border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 min-h-11">
                  <Search className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                  <input
                    id="funding-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. flood sensors, arsenic filter, Bangla NLP, BUET…"
                    className="w-full text-sm outline-none bg-transparent py-2"
                  />
                </div>
              </div>

              {/* Field */}
              <div className="md:col-span-3">
                <label className="mono block mb-2" htmlFor="funding-field">
                  Research domain
                </label>
                <select
                  id="funding-field"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                  className="w-full min-h-11 border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm"
                >
                  {FIELDS.map((f) => (
                    <option key={f} value={f}>
                      {f === "ALL" ? "All domains" : f}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort */}
              <div className="md:col-span-3">
                <label className="mono block mb-2" htmlFor="funding-sort">
                  Sort order
                </label>
                <select
                  id="funding-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as FundingSort)}
                  className="w-full min-h-11 border border-[var(--rule-strong)] bg-[var(--paper)] px-3 text-sm"
                >
                  <option value="disclosure">Highest Disclosure Score</option>
                  <option value="raised">Most Funded ($ Raised)</option>
                  <option value="deadline">Deadline (Soonest)</option>
                  <option value="newest">Newest Proposals</option>
                </select>
              </div>

              {/* Reset */}
              <div className="md:col-span-1 flex md:justify-end">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-11 px-3 text-xs mono underline underline-offset-4"
                  style={{ color: "var(--ink-soft)" }}
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Minimum Disclosure Score Slider */}
            <div className="pt-4 border-t border-[var(--rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="h-4 w-4 text-[var(--gold)] shrink-0" aria-hidden="true" />
                <label htmlFor="min-disclosure-slider" className="text-sm font-semibold">
                  Minimum Disclosure Score:
                </label>
                <span
                  className="mono px-2.5 py-1 border tabular"
                  style={{
                    borderColor: "var(--gold)",
                    color: "var(--gold)",
                    background: "color-mix(in srgb, var(--gold) 10%, transparent)",
                  }}
                >
                  {minDisclosure}%+ ·{" "}
                  {minDisclosure >= 90
                    ? "OPEN SCIENCE"
                    : minDisclosure >= 70
                    ? "VERIFIED"
                    : minDisclosure >= 40
                    ? "STRUCTURED"
                    : "ALL TIERS"}
                </span>
              </div>

              <div className="flex items-center gap-3 flex-1 max-w-md">
                <span className="mono text-[10px]">0%</span>
                <input
                  id="min-disclosure-slider"
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={minDisclosure}
                  onChange={(e) => setMinDisclosure(Number(e.target.value))}
                  className="w-full accent-[var(--gold)] cursor-pointer"
                />
                <span className="mono text-[10px]">90%</span>
              </div>
            </div>
          </div>

          {/* Campaign Cards Grid */}
          <div className="mt-8">
            {loading ? (
              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-[420px] border border-[var(--rule)] bg-[var(--paper-raised)] p-6 motion-safe:animate-pulse"
                  >
                    <div className="h-4 w-1/3 bg-[var(--paper-deep)]" />
                    <div className="mt-4 h-7 w-4/5 bg-[var(--paper-deep)]" />
                    <div className="mt-4 h-20 bg-[var(--paper-deep)]" />
                    <div className="mt-6 h-12 bg-[var(--paper-deep)]" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="border border-dashed border-[var(--rule-strong)] p-10 text-center" role="alert">
                <div className="mono" style={{ color: "var(--oxblood)" }}>
                  CATALOGUE UNAVAILABLE
                </div>
                <p className="mt-3 text-sm" style={{ color: "var(--ink-soft)" }}>
                  {error}
                </p>
                <button onClick={loadCampaigns} className="btn-ink mt-5">
                  <span>Retry</span>
                </button>
              </div>
            ) : campaigns.length === 0 ? (
              <div className="border border-dashed border-[var(--rule-strong)] p-12 text-center">
                <ShieldCheck className="h-8 w-8 mx-auto text-[var(--gold)]" aria-hidden="true" />
                <h2 className="serif mt-4 !text-2xl">No funding campaigns match these filters.</h2>
                <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
                  Try lowering the minimum disclosure threshold or clearing your search query.
                </p>
                <button onClick={resetFilters} className="btn-ink mt-6">
                  <span>Clear filters</span>
                </button>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {campaigns.map((c) => (
                  <CampaignCard key={c.id} campaign={c} />
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        /* My Funded Portfolio Tab */
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 mt-8">
          {!session.signedIn ? (
            <div className="border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-12 text-center">
              <Wallet className="h-9 w-9 mx-auto text-[var(--gold)]" aria-hidden="true" />
              <h2 className="serif mt-4 !text-2xl">Track your backed research labs.</h2>
              <p className="mt-2 text-sm max-w-md mx-auto" style={{ color: "var(--ink-soft)" }}>
                Sign in as a Funder, Learner, or Faculty member to view your pledges, milestone allocations, and lab progress reports.
              </p>
              <a href="#/login?next=/funding" className="btn-ink btn-gold mt-6 inline-flex">
                <span>Sign in to view portfolio</span>
              </a>
            </div>
          ) : portfolioLoading ? (
            <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-10 text-center mono">
              LOADING PORTFOLIO…
            </div>
          ) : portfolioError ? (
            <div className="border border-dashed border-[var(--rule-strong)] p-10 text-center">
              <p className="text-sm" style={{ color: "var(--oxblood)" }}>
                {portfolioError}
              </p>
              <button onClick={loadPortfolio} className="btn-ink mt-4">
                <span>Retry</span>
              </button>
            </div>
          ) : !portfolio || portfolio.pledges.length === 0 ? (
            <div className="border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-12 text-center">
              <Sparkles className="h-8 w-8 mx-auto text-[var(--gold)]" aria-hidden="true" />
              <h2 className="serif mt-4 !text-2xl">You haven&apos;t backed a lab yet.</h2>
              <p className="mt-2 text-sm max-w-lg mx-auto" style={{ color: "var(--ink-soft)" }}>
                Explore verified campaigns with itemized budgets, milestone deliverables, and transparent disclosure meters. Micro-grants start at $25.
              </p>
              <button onClick={() => setTab("explore")} className="btn-ink btn-gold mt-6">
                <span>Explore disclosed campaigns</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-3 gap-px border border-[var(--rule)] bg-[var(--rule)]">
                <div className="bg-[var(--paper-raised)] p-5">
                  <div className="mono text-[10px]">TOTAL COMMITTED</div>
                  <div className="serif text-3xl mt-1 tabular" style={{ color: "var(--moss)" }}>
                    {fmtMoney(portfolio.totalFundedUsd, "USD")}
                  </div>
                </div>
                <div className="bg-[var(--paper-raised)] p-5">
                  <div className="mono text-[10px]">CAMPAIGNS BACKED</div>
                  <div className="serif text-3xl mt-1 tabular">{portfolio.campaignsSupportedCount}</div>
                </div>
                <div className="bg-[var(--paper-raised)] p-5">
                  <div className="mono text-[10px]">TOTAL PLEDGES</div>
                  <div className="serif text-3xl mt-1 tabular">{portfolio.pledgesCount}</div>
                </div>
              </div>

              <div className="border border-[var(--rule)] bg-[var(--paper-raised)] divide-y divide-[var(--rule)]">
                {portfolio.pledges.map((item) => (
                  <div
                    key={item.pledgeId}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="mono px-2 py-0.5 border text-[10px]"
                          style={{ borderColor: tierColor(item.disclosureTier), color: tierColor(item.disclosureTier) }}
                        >
                          {item.disclosureScore}% · {tierLabel(item.disclosureTier)}
                        </span>
                        <span className="mono text-[10px]" style={{ color: "var(--ink-soft)" }}>
                          {fundingTypeLabel(item.fundingType)}
                        </span>
                        {item.anonymous && (
                          <span className="mono text-[10px] px-2 py-0.5 bg-[var(--paper-deep)]">
                            ANONYMOUS
                          </span>
                        )}
                      </div>
                      <a
                        href={`#/funding/${item.campaignId}`}
                        className="serif text-lg mt-2 block hover:text-[var(--gold)] transition-colors"
                      >
                        {item.campaignTitle}
                      </a>
                      <div className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                        {item.institution ?? "Research Lab"}
                        {item.researcherName ? ` · PI: ${item.researcherName}` : ""}
                        {item.milestoneLabel ? ` · Milestone: ${item.milestoneLabel}` : ""}
                      </div>
                      {item.note && (
                        <p className="mt-2 text-xs italic" style={{ color: "var(--ink-soft)" }}>
                          &ldquo;{item.note}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="flex md:flex-col items-end justify-between gap-2 shrink-0">
                      <div className="serif text-2xl tabular" style={{ color: "var(--moss)" }}>
                        {fmtMoney(item.amountUsd, "USD")}
                      </div>
                      <div className="mono text-[10px]">{fmtDate(item.createdAt)}</div>
                      <a
                        href={`#/funding/${item.campaignId}`}
                        className="text-xs underline underline-offset-4 inline-flex items-center gap-1"
                      >
                        View lab updates <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Pitch a Research Campaign ActionDrawer */}
      <ActionDrawer
        open={pitchOpen}
        onClose={() => setPitchOpen(false)}
        kicker="NEW RESEARCH FUNDING CAMPAIGN"
        title="Pitch with Transparent Disclosure"
        footer={
          <>
            <button type="button" onClick={() => setPitchOpen(false)} className="btn-ink btn-ghost">
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={handlePitchSubmit}
              disabled={pitchPending}
              className="btn-ink btn-gold"
              style={{ opacity: pitchPending ? 0.65 : 1 }}
            >
              <span>{pitchPending ? "Publishing…" : `Publish (${preview.score}% Disclosed)`}</span>
            </button>
          </>
        }
      >
        {/* Live Disclosure Score Preview */}
        <div
          className="mb-8 p-5 border"
          style={{
            background: "var(--paper-raised)",
            borderColor: tierColor(preview.tier),
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="mono text-[10px]" style={{ color: tierColor(preview.tier) }}>
                LIVE DISCLOSURE METER
              </div>
              <div className="serif text-2xl mt-1 tabular">
                {preview.score}% Disclosed · {tierLabel(preview.tier)}
              </div>
            </div>
            <Award className="h-7 w-7 shrink-0" style={{ color: tierColor(preview.tier) }} aria-hidden="true" />
          </div>
          <div className="mt-3 h-2 w-full bg-[var(--paper-deep)] overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${preview.score}%`, background: tierColor(preview.tier) }}
            />
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {preview.items.map((item) => (
              <div key={item.label} className="flex items-center justify-between text-xs">
                <span
                  className="inline-flex items-center gap-1.5 truncate"
                  style={{ color: item.ok ? "var(--ink)" : "var(--ink-faint)" }}
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: item.ok ? "var(--moss)" : "var(--rule-strong)" }}
                    aria-hidden="true"
                  />
                  {item.label}
                </span>
                <span className="mono text-[10px] tabular">
                  {item.ok ? `+${item.pts}` : `0/${item.pts}`}
                </span>
              </div>
            ))}
          </div>
        </div>

        {pitchError && (
          <div
            className="mb-6 p-3.5 border text-xs mono"
            style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
          >
            {pitchError}
          </div>
        )}

        <DSection index="01" title="Campaign Essentials">
          <DField label="Campaign Title *" value={title} onChange={setTitle} placeholder="e.g. Open Flood Sensor Network" />
          <DField label="One-line Tagline" value={tagline} onChange={setTagline} placeholder="Clear 1-sentence value proposition" />
          <DGrid>
            <DField
              label="Research Domain"
              value={pitchField}
              onChange={setPitchField}
              options={FIELDS.filter((f) => f !== "ALL")}
            />
            <DField label="Goal Amount (USD) *" value={goalAmount} onChange={setGoalAmount} type="number" />
          </DGrid>
          <DGrid>
            <DField label="Institution" value={institution} onChange={setInstitution} placeholder="e.g. BUET, University of Dhaka" />
            <DField label="Lab / Research Group" value={lab} onChange={setLab} placeholder="e.g. Climate Intelligence Lab" />
          </DGrid>
          <DField label="Target Deadline" value={deadline} onChange={setDeadline} type="date" />
        </DSection>

        <DSection index="02" title="Level 1 · Public Summary (+25 pts)">
          <DField
            label="Public Research Summary"
            value={publicSummary}
            onChange={setPublicSummary}
            textarea
            placeholder="Explain the research problem, significance, and real-world impact in clear language."
          />
        </DSection>

        <DSection index="03" title="Level 2 · Itemized Budget (+15 pts) & Milestones (+10 pts)">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="mono text-[10px]">BUDGET LINE ITEMS</span>
              <button
                type="button"
                onClick={() =>
                  setBudgetItems((prev) => [...prev, { category: "", amountUsd: 1000, rationale: "" }])
                }
                className="text-xs mono underline"
                style={{ color: "var(--gold)" }}
              >
                + Add line item
              </button>
            </div>
            {budgetItems.map((b, idx) => (
              <div key={idx} className="p-3 border border-[var(--rule)] bg-[var(--paper-raised)] space-y-2">
                <div className="grid grid-cols-12 gap-2">
                  <input
                    value={b.category}
                    onChange={(e) =>
                      setBudgetItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, category: e.target.value } : row))
                      )
                    }
                    placeholder="Category"
                    className="col-span-7 border-b border-[var(--rule-strong)] py-1 text-sm outline-none"
                  />
                  <input
                    type="number"
                    value={b.amountUsd}
                    onChange={(e) =>
                      setBudgetItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, amountUsd: Number(e.target.value) } : row))
                      )
                    }
                    placeholder="USD"
                    className="col-span-4 border-b border-[var(--rule-strong)] py-1 text-sm outline-none tabular"
                  />
                  <button
                    type="button"
                    aria-label="Remove budget item"
                    onClick={() => setBudgetItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--oxblood)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <input
                  value={b.rationale}
                  onChange={(e) =>
                    setBudgetItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, rationale: e.target.value } : row))
                    )
                  }
                  placeholder="Rationale (how funds will be spent)"
                  className="w-full border-b border-[var(--rule)] py-1 text-xs outline-none"
                />
              </div>
            ))}
          </div>

          <div className="space-y-3 pt-4">
            <div className="flex items-center justify-between">
              <span className="mono text-[10px]">MILESTONE ROADMAP</span>
              <button
                type="button"
                onClick={() =>
                  setMilestones((prev) => [
                    ...prev,
                    {
                      phase: `Phase ${prev.length + 1}`,
                      title: "",
                      targetAmountUsd: 5000,
                      deliverable: "",
                      completed: false,
                    },
                  ])
                }
                className="text-xs mono underline"
                style={{ color: "var(--gold)" }}
              >
                + Add milestone
              </button>
            </div>
            {milestones.map((m, idx) => (
              <div key={idx} className="p-3 border border-[var(--rule)] bg-[var(--paper-raised)] space-y-2">
                <div className="grid grid-cols-12 gap-2">
                  <input
                    value={m.phase}
                    onChange={(e) =>
                      setMilestones((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, phase: e.target.value } : row))
                      )
                    }
                    placeholder="Phase"
                    className="col-span-3 border-b border-[var(--rule-strong)] py-1 text-xs outline-none"
                  />
                  <input
                    value={m.title}
                    onChange={(e) =>
                      setMilestones((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row))
                      )
                    }
                    placeholder="Milestone title"
                    className="col-span-5 border-b border-[var(--rule-strong)] py-1 text-sm outline-none"
                  />
                  <input
                    type="number"
                    value={m.targetAmountUsd}
                    onChange={(e) =>
                      setMilestones((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, targetAmountUsd: Number(e.target.value) } : row
                        )
                      )
                    }
                    placeholder="Target $"
                    className="col-span-3 border-b border-[var(--rule-strong)] py-1 text-sm outline-none tabular"
                  />
                  <button
                    type="button"
                    aria-label="Remove milestone"
                    onClick={() => setMilestones((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--oxblood)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <input
                  value={m.deliverable}
                  onChange={(e) =>
                    setMilestones((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, deliverable: e.target.value } : row))
                    )
                  }
                  placeholder="Verifiable deliverable"
                  className="w-full border-b border-[var(--rule)] py-1 text-xs outline-none"
                />
              </div>
            ))}
          </div>
        </DSection>

        <DSection index="04" title="Level 3 & 4 · Deep Scientific Dossier (+50 pts)">
          <DField
            label="Experimental Methodology & Protocol (+15 pts)"
            value={methodologyDisclosure}
            onChange={setMethodologyDisclosure}
            textarea
            placeholder="Describe apparatus, experimental controls, sample size, and evaluation metrics."
          />
          <DField
            label="Ethics, IRB & Risk Mitigation (+10 pts)"
            value={ethicsAndRisksDisclosure}
            onChange={setEthicsAndRisksDisclosure}
            textarea
            placeholder="Document IRB approvals, data privacy safeguards, and key scientific risks."
          />
          <DField
            label="Preliminary Findings & Pilot Evidence (+15 pts)"
            value={preliminaryFindings}
            onChange={setPreliminaryFindings}
            textarea
            placeholder="Share pilot metrics, error margins, or validation benchmarks."
          />
          <DField
            label="Open Code / Data Repository URL (+10 pts)"
            value={dataRepoUrl}
            onChange={setDataRepoUrl}
            placeholder="https://github.com/your-lab/repo or https://osf.io/..."
          />

          <label className="flex items-start gap-3 p-4 border border-[var(--rule-strong)] bg-[var(--paper-raised)] cursor-pointer">
            <input
              type="checkbox"
              checked={ndaRequired}
              onChange={(e) => setNdaRequired(e.target.checked)}
              className="mt-1 accent-[var(--gold)]"
            />
            <div>
              <div className="text-sm font-semibold flex items-center gap-2">
                <Lock className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
                Gate Deep Details behind 1-Click Confidentiality Agreement (NDA)
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                Your disclosure score still reflects full documentation, while Methodology, Preliminary Findings, and Repository links stay summarized as a Private Technical Dossier until a funder accepts the 1-click NDA.
              </p>
            </div>
          </label>
        </DSection>
      </ActionDrawer>
    </main>
  );
}

function CampaignCard({ campaign: c }: { campaign: FundingCampaignSummaryDto }) {
  const accent = tierColor(c.disclosureTier);
  const researcherHref = c.researcher?.roles?.includes("FACULTY")
    ? `#/faculty/${c.researcher.id}`
    : c.researcher
    ? `#/profile/${c.researcher.id}`
    : undefined;

  return (
    <article className="flex flex-col rounded border border-[var(--rule)] bg-[var(--paper-raised)] overflow-hidden transition-colors hover:border-[var(--rule-strong)]">
      {/* Top Disclosure Header Strip */}
      <div
        className="px-5 py-3 border-b border-[var(--rule)] flex items-center justify-between gap-2"
        style={{ background: `color-mix(in srgb, ${accent} 8%, var(--paper-raised))` }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
          <span className="mono text-[10px] font-semibold truncate" style={{ color: accent }}>
            {c.disclosureScore}% DISCLOSED · {tierLabel(c.disclosureTier)}
          </span>
        </div>
        {c.ndaRequiredForDeepDetails ? (
          <span
            className="mono text-[9px] px-2 py-0.5 border inline-flex items-center gap-1 shrink-0"
            style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
          >
            <Lock className="h-3 w-3" aria-hidden="true" />
            NDA DOSSIER
          </span>
        ) : c.status === "FUNDED" ? (
          <span
            className="mono text-[9px] px-2 py-0.5 border shrink-0"
            style={{ borderColor: "var(--moss)", color: "var(--moss)" }}
          >
            FUNDED
          </span>
        ) : (
          <span className="mono text-[9px] shrink-0" style={{ color: "var(--ink-soft)" }}>
            {c.field ?? "RESEARCH"}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col">
        {/* 4-segment disclosure meter */}
        <div className="grid grid-cols-4 gap-1 mb-4" aria-label={`Disclosure score ${c.disclosureScore}%`}>
          {[25, 50, 75, 100].map((threshold) => {
            const filled = c.disclosureScore >= threshold;
            const partial = !filled && c.disclosureScore > threshold - 25;
            return (
              <div key={threshold} className="h-1.5 bg-[var(--paper-deep)] overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: filled ? "100%" : partial ? "55%" : "0%",
                    background: accent,
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className="text-xs" style={{ color: "var(--ink-soft)" }}>
          {c.institution ?? "University Lab"}
          {c.lab ? ` · ${c.lab}` : ""}
        </div>

        <h2 className="serif mt-2 !text-xl !leading-snug">
          <a href={`#/funding/${c.id}`} className="hover:text-[var(--gold)] transition-colors">
            {c.title}
          </a>
        </h2>

        <p className="mt-2.5 text-sm line-clamp-3" style={{ color: "var(--ink-soft)" }}>
          {c.tagline ?? c.publicSummary ?? "Inspect the full disclosure dossier and milestone roadmap."}
        </p>

        {/* Disclosure metadata badges */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {c.budgetItemCount > 0 && (
            <span className="px-2 py-0.5 text-[11px] bg-[var(--paper-deep)]" style={{ color: "var(--ink-soft)" }}>
              {c.budgetItemCount} budget items
            </span>
          )}
          {c.milestoneCount > 0 && (
            <span className="px-2 py-0.5 text-[11px] bg-[var(--paper-deep)]" style={{ color: "var(--ink-soft)" }}>
              {c.milestoneCount} milestones
            </span>
          )}
          {c.updatesCount > 0 && (
            <span className="px-2 py-0.5 text-[11px] bg-[var(--paper-deep)]" style={{ color: "var(--ink-soft)" }}>
              {c.updatesCount} lab report{c.updatesCount === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {/* Funding Progress */}
        <div className="mt-auto pt-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="serif text-lg tabular" style={{ color: "var(--ink)" }}>
              {fmtMoney(c.raisedAmountUsd, "USD")}
            </span>
            <span className="text-xs tabular" style={{ color: "var(--ink-soft)" }}>
              of {fmtMoney(c.goalAmountUsd, "USD")} ({c.progressPct}%)
            </span>
          </div>
          <div className="mt-2 h-2 w-full bg-[var(--paper-deep)] overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: `${Math.min(100, c.progressPct)}%`,
                background: c.status === "FUNDED" ? "var(--moss)" : "var(--gold)",
              }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs" style={{ color: "var(--ink-soft)" }}>
            <span className="inline-flex items-center gap-1.5 tabular">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {c.backersCount} backer{c.backersCount === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {c.deadline ? `Ends ${fmtDate(c.deadline)}` : "Rolling"}
            </span>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[var(--rule)] flex items-center justify-between gap-2">
            {c.researcher && researcherHref ? (
              <a
                href={researcherHref}
                className="text-xs truncate hover:underline"
                style={{ color: "var(--ink-soft)" }}
              >
                PI: <strong style={{ color: "var(--ink)" }}>{c.researcher.fullName}</strong>
              </a>
            ) : (
              <span className="text-xs" style={{ color: "var(--ink-soft)" }}>
                Research Team
              </span>
            )}
            <a
              href={`#/funding/${c.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 hover:text-[var(--gold)] transition-colors"
            >
              Inspect &amp; Fund <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}

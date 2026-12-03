import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Award,
  BookMarked,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  Coins,
  ExternalLink,
  FileText,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Microscope,
  Newspaper,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";
import { useRouter } from "../router";
import { InsightChart } from "../components/AcademicInsights";
import { ActionDrawer, Confirm, DField, DGrid, DSection } from "../components/ActionDrawer";
import {
  getAcademicInitials,
  QuartileBadge,
  ScrollableTabRow,
} from "../components/AcademicPrimitives";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { ApiError } from "../api/client";
import { fmtDate, fmtDateTimeRange, fmtMoney, statusLabel } from "../api/format";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import {
  adminGetStats,
  adminGetAuditLogs,
  adminPurgeTestUsers,
  universitiesList,
  universitiesCreate,
  universitiesUpdate,
  programsList,
  programsCreate,
  programsUpdate,
  programsArchive,
  programApplicationsAll,
  programApplicationReview,
  scholarshipsList,
  scholarshipsCreate,
  scholarshipsUpdate,
  scholarshipsArchive,
  scholarshipApplicationsAll,
  scholarshipApplicationReview,
  researchList,
  resourcesList,
  resourcesUpload,
  resourcesDelete,
  resourceDownload,
  resourceDownloadUrl,
  webinarsList,
  webinarsCreate,
  webinarsUpdate,
  forumThreadsList,
  forumThreadsDelete,
  faqsList,
  faqsCreate,
  faqsUpdate,
  usersList,
  usersPatchStatus,
  usersPatchRoles,
  usersDelete,
  contactList,
  contactPatchStatus,
  type AdminStatsDto,
  type AuditLogDto,
  type UniversityDto,
  type ProgramDto,
  type ProgramApplicationDto,
  type ScholarshipDto,
  type ScholarshipApplicationDto,
  type ResearchProjectDto,
  type ResourceDto,
  type WebinarDto,
  type ForumThreadDto,
  type FaqDto,
  type UserDto,
  type ContactMessageDto,
} from "../api/endpoints";
import {
  fundingListCampaigns,
  fundingPatchCampaignStatus,
  tierLabel,
  type FundingCampaignStatus,
  type FundingCampaignSummaryDto,
} from "../api/fundingApi";
import {
  publishingListVenues,
  publishingCreateVenue,
  publishingUpdateVenue,
  publishingDeleteVenue,
  type AcademicVenueDto,
  type VenueType,
} from "../api/publishingApi";
import {
  blogsList,
  blogsDelete,
  blogCategoryLabel,
  type BlogCategory,
  type BlogPostDto,
} from "../api/communityApi";

interface NavItem {
  k: string;
  label: string;
  Icon: typeof LayoutDashboard;
}

const NAV_GROUPS: { group: string; items: NavItem[] }[] = [
  {
    group: "Operations",
    items: [
      { k: "overview", label: "Overview", Icon: LayoutDashboard },
      { k: "applications", label: "Applications", Icon: ClipboardCheck },
      { k: "letters", label: "Contact inbox", Icon: Mail },
    ],
  },
  {
    group: "Academic Catalogue",
    items: [
      { k: "universities", label: "Universities", Icon: Building2 },
      { k: "programs", label: "Programmes", Icon: GraduationCap },
      { k: "scholarships", label: "Scholarships", Icon: Award },
      { k: "research", label: "Research", Icon: Microscope },
      { k: "venues", label: "Academic venues", Icon: BookMarked },
      { k: "webinars", label: "Webinars", Icon: Calendar },
      { k: "resources", label: "Resources & media", Icon: BookOpen },
    ],
  },
  {
    group: "Research Ecosystem",
    items: [
      { k: "funding", label: "Funding campaigns", Icon: Coins },
      { k: "blogs", label: "Community blogs", Icon: Newspaper },
      { k: "forums", label: "Forums", Icon: MessageSquare },
      { k: "faqs", label: "FAQs", Icon: HelpCircle },
    ],
  },
  {
    group: "Governance & Accounts",
    items: [
      { k: "users", label: "Users & roles", Icon: Users },
      { k: "audit", label: "Audit & governance", Icon: Shield },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const ALL_ROLES = ["LEARNER", "FACULTY", "UNIVERSITY_REP", "FUNDER", "ADMIN"] as const;

const COUNTRY_OPTIONS = [
  "Bangladesh",
  "United Kingdom",
  "United States",
  "Switzerland",
  "Germany",
  "Netherlands",
  "Sweden",
  "Japan",
  "Canada",
  "Australia",
  "France",
  "Belgium",
  "Ireland",
  "Singapore",
];

const DEGREE_TYPE_OPTIONS = [
  "Undergraduate",
  "Graduate",
  "BSc",
  "BA",
  "BBA",
  "BEng",
  "MSc",
  "MA",
  "MEng",
  "MBA",
  "MPH",
  "MPhil",
  "LLM",
  "PhD",
  "Postdoctoral",
];

const CURRENCY_OPTIONS = ["USD", "BDT", "GBP", "EUR", "CHF", "CAD", "AUD", "JPY", "SGD"];

const SCHOLARSHIP_LEVEL_OPTIONS = [
  "Undergraduate",
  "Graduate",
  "Master's",
  "Masters",
  "MBA",
  "MPH",
  "PhD",
  "Postdoctoral",
  "All",
];

function withOption(base: string[], current?: string | null): string[] {
  const trimmed = current?.trim();
  if (!trimmed || base.includes(trimmed)) return base;
  return [trimmed, ...base];
}

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Not listed";
}

function safeMoney(amount?: number | null, currency?: string | null): string {
  return amount != null ? fmtMoney(amount, currency) : "Not listed";
}

function toDateInput(iso?: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

function toDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const m = iso.trim().match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : "";
}

function toBackendLocalDateTime(localVal?: string | null): string | undefined {
  if (!localVal?.trim()) return undefined;
  const cleaned = localVal.trim().replace(/Z$/i, "");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(cleaned)) return `${cleaned}:00`;
  return cleaned;
}

function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="py-4">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="my-3 h-4 rounded-full motion-safe:animate-pulse"
          style={{ background: "var(--rule-strong)", width: `${82 - i * 10}%`, opacity: 0.55 }}
        />
      ))}
    </div>
  );
}

function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <CleanEmptyState
      title="Could not load records"
      description={message}
      action={
        <PillButton variant="ghost" onClick={onRetry}>
          Retry
        </PillButton>
      }
    />
  );
}

function statusPillStyle(status: string): { color: string; background: string } {
  if (
    status === "APPROVED" ||
    status === "ACTIVE" ||
    status === "OPEN" ||
    status === "RESOLVED" ||
    status === "FUNDED"
  ) {
    return {
      color: "var(--moss)",
      background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
    };
  }
  if (
    status === "REJECTED" ||
    status === "SUSPENDED" ||
    status === "CLOSED" ||
    status === "WITHDRAWN"
  ) {
    return {
      color: "var(--oxblood)",
      background: "color-mix(in srgb, var(--oxblood) 12%, var(--paper-raised))",
    };
  }
  if (status === "NEEDS_INFO" || status === "IN_PROGRESS" || status === "PAUSED" || status === "NEW") {
    return {
      color: "var(--oxford)",
      background: "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))",
    };
  }
  return {
    color: "var(--ink-soft)",
    background: "var(--paper-deep)",
  };
}

async function triggerResourceDownload(r: ResourceDto, toast: ReturnType<typeof useToast>) {
  try {
    const blobUrl = await resourceDownload(r.id);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = r.fileName ?? r.title;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  } catch {
    try {
      const fallback = resourceDownloadUrl(r.id);
      const a = document.createElement("a");
      a.href = fallback;
      a.download = r.fileName ?? r.title;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
    } catch {
      toast("Download failed. Please sign in and try again.", "err");
    }
  }
}

export default function Admin() {
  const { params } = useRouter();
  const { session } = useSession();

  const rawSection = params.section ?? "overview";
  const normalizedSection =
    rawSection === "media"
      ? "resources"
      : rawSection === "settings"
      ? "audit"
      : rawSection;
  const knownKeys = new Set(ALL_NAV_ITEMS.map((item) => item.k));
  const section = knownKeys.has(normalizedSection) ? normalizedSection : "overview";

  const avatarInitials = getAcademicInitials(session.name || "Administrator");

  return (
    <main
      id="main-content"
      className="mx-auto max-w-[1280px] min-w-0 px-5 pb-24 pt-24 sm:px-8 md:pt-28"
    >
      {/* Editorial Header with .surface-academic-aura */}
      <header className="surface-academic-aura mb-8 rounded-[26px] border border-[var(--rule-strong)] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 py-1 text-xs font-medium text-[var(--oxford)]">
              Platform Administration
            </span>
            <h1 className="editorial-display mt-3 text-3xl text-[var(--ink)] sm:text-5xl">
              Admin operations
            </h1>
            <p className="mt-2.5 max-w-[60ch] !text-sm leading-relaxed text-[var(--ink-soft)] sm:!text-base">
              Oversee the academic catalogue, review incoming applications, curate venues and funding campaigns, moderate community records, and govern accounts.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--rule)] bg-[var(--paper-raised)]/85 px-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color-mix(in_srgb,var(--oxford)_22%,var(--rule))] bg-[var(--paper-deep)] font-mono text-sm font-bold text-[var(--oxford)]">
              {avatarInitials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[var(--ink)]">
                {session.name || "Administrator"}
              </div>
              <div className="truncate font-mono text-[11px] text-[var(--ink-faint)]">
                System Administrator
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="grid grid-cols-12 gap-6 lg:gap-8">
        <aside className="sticky-rail col-span-12 space-y-4 lg:col-span-3">
          {/* Mobile <1024px Section Jump <select> + <ScrollableTabRow> (zero mid-word clipping) */}
          <div className="space-y-3 lg:hidden">
            <div>
              <label
                htmlFor="admin-mobile-jump"
                className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-faint)]"
              >
                Jump to admin section
              </label>
              <select
                id="admin-mobile-jump"
                value={section}
                onChange={(e) => {
                  window.location.hash = `#/admin/${e.target.value}`;
                }}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm font-semibold text-[var(--ink)] outline-none focus:border-[var(--oxford)]"
              >
                {NAV_GROUPS.map((grp) => (
                  <optgroup key={grp.group} label={grp.group}>
                    {grp.items.map((item) => (
                      <option key={item.k} value={item.k}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="max-w-full rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1.5">
              <ScrollableTabRow ariaLabel="Admin sections">
                {ALL_NAV_ITEMS.map(({ k, label, Icon }) => {
                  const active = k === section;
                  return (
                    <a
                      key={k}
                      href={`#/admin/${k}`}
                      aria-current={active ? "page" : undefined}
                      data-active={active ? "true" : undefined}
                      className={`inline-flex min-h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? "bg-[var(--paper-elevated)] text-[var(--ink)] ring-1 ring-[var(--rule-strong)]"
                          : "text-[var(--ink-soft)] hover:bg-[var(--paper-raised)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${active ? "text-[var(--oxford)]" : ""}`}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </a>
                  );
                })}
              </ScrollableTabRow>
            </div>
          </div>

          {/* Desktop 4-Group Vertical Navigation */}
          <BezelCard className="hidden lg:block" innerClassName="p-3">
            <nav aria-label="Admin sections" className="space-y-4">
              {NAV_GROUPS.map((grp) => (
                <div key={grp.group}>
                  <div className="px-3 pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-faint)]">
                    {grp.group}
                  </div>
                  <div className="space-y-0.5">
                    {grp.items.map(({ k, label, Icon }) => {
                      const active = k === section;
                      return (
                        <a
                          key={k}
                          href={`#/admin/${k}`}
                          aria-current={active ? "page" : undefined}
                          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors"
                          style={{
                            background: active
                              ? "color-mix(in srgb, var(--oxford) 11%, var(--paper-raised))"
                              : "transparent",
                            color: active ? "var(--oxford)" : "var(--ink-soft)",
                          }}
                        >
                          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{label}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </BezelCard>
        </aside>

        <div className="col-span-12 min-w-0 lg:col-span-9">
          {section === "overview" && <Overview />}
          {section === "applications" && <ApplicationsSection />}
          {section === "universities" && <UniversitiesSection />}
          {section === "programs" && <ProgramsSection />}
          {section === "scholarships" && <ScholarshipsSection />}
          {section === "research" && <ResearchSection />}
          {section === "venues" && <VenuesSection />}
          {section === "funding" && <FundingSection />}
          {section === "blogs" && <BlogsSection />}
          {section === "resources" && <ResourcesSection />}
          {section === "webinars" && <WebinarsSection />}
          {section === "forums" && <ForumsSection />}
          {section === "faqs" && <FaqsSection />}
          {section === "users" && <UsersSection currentUserId={session.user?.id} />}
          {section === "letters" && <LettersSection />}
          {section === "audit" && <AuditGovernanceSection />}
        </div>
      </section>
    </main>
  );
}

// ─── Overview ─────────────────────────────────────────────────────────────────

function Overview() {
  const [stats, setStats] = useState<AdminStatsDto | null>(null);
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [s, l] = await Promise.all([
        adminGetStats(),
        adminGetAuditLogs({ page: 0, size: 6 }),
      ]);
      setStats(s);
      setLogs(l.content);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = stats
    ? [
        { label: "Total users", value: stats.users ?? 0, href: "#/admin/users" },
        { label: "Programmes", value: stats.programs ?? 0, href: "#/admin/programs" },
        {
          label: "Pending review",
          value:
            (stats.pendingProgramApplications ?? 0) + (stats.pendingScholarshipApplications ?? 0),
          href: "#/admin/applications",
        },
        { label: "Funding campaigns", value: stats.fundingCampaigns ?? 0, href: "#/admin/funding" },
        { label: "Academic venues", value: stats.academicVenues ?? 0, href: "#/admin/venues" },
        { label: "Community blogs", value: stats.blogPosts ?? 0, href: "#/admin/blogs" },
        { label: "Faculty profiles", value: stats.facultyProfiles ?? 0, href: "#/faculty" },
        { label: "New messages", value: stats.newContactMessages ?? 0, href: "#/admin/letters" },
      ]
    : [];

  return (
    <div className="space-y-6">
      {loading && (
        <BezelCard>
          <Skeleton lines={3} />
        </BezelCard>
      )}
      {!loading && error && <ErrorRetry message={error} onRetry={load} />}

      {!loading && !error && stats && (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          {kpis.map((t) => (
            <a key={t.label} href={t.href} className="block min-w-0">
              <BezelCard interactive innerClassName="p-4 sm:p-5">
                <div className="truncate text-xs font-medium text-[var(--ink-soft)]">{t.label}</div>
                <div className="mt-2.5 font-mono text-2xl font-semibold leading-none tracking-tight tabular-nums text-[var(--ink)] sm:text-3xl">
                  {t.value.toLocaleString()}
                </div>
              </BezelCard>
            </a>
          ))}
        </div>
      )}

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <InsightChart
          title="Academic catalogue & scholarly directory"
          description="Live platform-wide academic records including v2 venues and faculty hubs."
          data={[
            { label: "Universities", value: stats?.universities ?? 0 },
            { label: "Programmes", value: stats?.programs ?? 0 },
            { label: "Scholarships", value: stats?.scholarships ?? 0 },
            { label: "Academic venues", value: stats?.academicVenues ?? 0 },
            { label: "Research projects", value: stats?.researchProjects ?? 0 },
            { label: "Faculty profiles", value: stats?.facultyProfiles ?? 0 },
            { label: "Resources", value: stats?.resources ?? 0 },
          ]}
          loading={loading}
          error={error}
          onRetry={load}
        />
        <InsightChart
          title="Ecosystem & attention queue"
          description="Research grants, community notes, and items awaiting staff review."
          data={[
            { label: "Funding campaigns", value: stats?.fundingCampaigns ?? 0 },
            { label: "Community blogs", value: stats?.blogPosts ?? 0 },
            { label: "Pending programme apps", value: stats?.pendingProgramApplications ?? 0 },
            { label: "Pending scholarship apps", value: stats?.pendingScholarshipApplications ?? 0 },
            { label: "Collaboration requests", value: stats?.pendingJoinRequests ?? 0 },
            { label: "New contact messages", value: stats?.newContactMessages ?? 0 },
          ]}
          loading={loading}
          error={error}
          onRetry={load}
        />
      </div>

      <BezelCard>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Recent audit activity</h2>
          <a
            href="#/admin/audit"
            className="text-xs font-semibold text-[var(--oxford)] hover:underline"
          >
            View full audit log
          </a>
        </header>
        {loading && <Skeleton lines={4} />}
        {!loading && logs.length === 0 && (
          <p className="py-8 text-center !text-sm text-[var(--ink-soft)]">
            No audit log entries yet.
          </p>
        )}
        <ul className="divide-y divide-[var(--rule)]">
          {logs.map((a, i) => (
            <li
              key={a.id ?? i}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--ink)]">{a.action ?? "Action"}</span>
                  {a.entityType && (
                    <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink-soft)]">
                      {a.entityType}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                  Actor: {a.actorName ?? "System"}
                  {a.details ? ` · ${a.details}` : ""}
                </div>
              </div>
              <span className="font-mono text-xs text-[var(--ink-faint)]">
                {safeDate(a.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </BezelCard>
    </div>
  );
}

// ─── Applications (Server-Side Status Filter + Dossier & Message Links) ───────

function ApplicationsSection() {
  const toast = useToast();
  const [kind, setKind] = useState<"programs" | "scholarships">("programs");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const [progApps, setProgApps] = useState<ProgramApplicationDto[]>([]);
  const [progTotal, setProgTotal] = useState(0);
  const [progPage, setProgPage] = useState(0);

  const [scholApps, setScholApps] = useState<ScholarshipApplicationDto[]>([]);
  const [scholTotal, setScholTotal] = useState(0);
  const [scholPage, setScholPage] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedProg, setSelectedProg] = useState<ProgramApplicationDto | null>(null);
  const [selectedSchol, setSelectedSchol] = useState<ScholarshipApplicationDto | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(
    async (pPage = 0, sPage = 0, statusVal = statusFilter) => {
      setLoading(true);
      setError("");
      try {
        const st = statusVal === "ALL" ? undefined : statusVal;
        const [pData, sData] = await Promise.all([
          programApplicationsAll({ page: pPage, size: 20, status: st }),
          scholarshipApplicationsAll({ page: sPage, size: 20, status: st }),
        ]);
        setProgApps(pData.content);
        setProgTotal(pData.page.totalElements);
        setProgPage(pPage);
        setScholApps(sData.content);
        setScholTotal(sData.page.totalElements);
        setScholPage(sPage);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load applications.");
      } finally {
        setLoading(false);
      }
    },
    [statusFilter]
  );

  useEffect(() => {
    load(0, 0, statusFilter);
  }, [statusFilter]);

  const handleReviewProgram = async (status: "APPROVED" | "REJECTED" | "NEEDS_INFO") => {
    if (!selectedProg) return;
    setSubmitting(true);
    try {
      await programApplicationReview(selectedProg.id, {
        status,
        notes: notes.trim() || undefined,
      });
      toast(`Programme application updated to ${statusLabel(status)}.`, "ok");
      setSelectedProg(null);
      setNotes("");
      await load(progPage, scholPage, statusFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Review failed.", "err");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewScholarship = async (status: "APPROVED" | "REJECTED" | "NEEDS_INFO") => {
    if (!selectedSchol) return;
    setSubmitting(true);
    try {
      await scholarshipApplicationReview(selectedSchol.id, {
        status,
        notes: notes.trim() || undefined,
      });
      toast(`Scholarship application updated to ${statusLabel(status)}.`, "ok");
      setSelectedSchol(null);
      setNotes("");
      await load(progPage, scholPage, statusFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Review failed.", "err");
    } finally {
      setSubmitting(false);
    }
  };

  const renderDoc = (path?: string) => {
    if (!path?.trim()) return null;
    return /^https?:\/\//i.test(path.trim()) ? (
      <a
        href={path.trim()}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
      >
        <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span>Open supporting document</span>
        <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
      </a>
    ) : (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] px-3 py-1 font-mono text-xs text-[var(--ink)]">
        <FileText className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} />
        <span>{path}</span>
      </span>
    );
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Application review</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Server-filtered programme and scholarship review queue with applicant dossier links.
          </p>
        </div>

        <div className="inline-flex gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1">
          <button
            type="button"
            onClick={() => setKind("programs")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              kind === "programs"
                ? "bg-[var(--paper-elevated)] text-[var(--ink)] ring-1 ring-[var(--rule-strong)]"
                : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
            }`}
          >
            Programmes ({progTotal})
          </button>
          <button
            type="button"
            onClick={() => setKind("scholarships")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              kind === "scholarships"
                ? "bg-[var(--paper-elevated)] text-[var(--ink)] ring-1 ring-[var(--rule-strong)]"
                : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
            }`}
          >
            Scholarships ({scholTotal})
          </button>
        </div>
      </header>

      <div className="mt-4">
        <ScrollableTabRow ariaLabel="Filter applications by status">
          {(
            [
              ["ALL", "All"],
              ["PENDING", "Pending"],
              ["NEEDS_INFO", "Needs info"],
              ["APPROVED", "Approved"],
              ["REJECTED", "Rejected"],
              ["WITHDRAWN", "Withdrawn"],
            ] as const
          ).map(([val, label]) => {
            const active = statusFilter === val;
            return (
              <button
                key={val}
                type="button"
                data-active={active ? "true" : undefined}
                onClick={() => setStatusFilter(val)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--oxford)] text-white"
                    : "border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </ScrollableTabRow>
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && (
        <ErrorRetry message={error} onRetry={() => load(progPage, scholPage, statusFilter)} />
      )}

      {!loading && !error && kind === "programs" && (
        <>
          {progApps.length === 0 ? (
            <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
              No programme applications match this filter.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--rule)]">
              {progApps.map((app) => (
                <li
                  key={app.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                      {app.learner?.id ? (
                        <a
                          href={`#/profile/${app.learner.id}`}
                          className="text-[var(--oxford)] hover:underline"
                        >
                          {app.learner.fullName}
                        </a>
                      ) : (
                        <span>{app.learner?.fullName ?? `Applicant #${app.id}`}</span>
                      )}
                      <span className="text-[var(--ink-faint)]">·</span>
                      <span className="truncate">{app.program.name}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ink-soft)]">
                      AP-{String(app.id).padStart(3, "0")} · Submitted {safeDate(app.createdAt)}
                      {app.program.university?.name ? ` · ${app.program.university.name}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={statusPillStyle(app.status)}
                    >
                      {statusLabel(app.status)}
                    </span>
                    {app.learner?.id && (
                      <a
                        href={`#/messages?recipientId=${app.learner.id}`}
                        className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                      >
                        Message
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProg(app);
                        setNotes(app.notes ?? "");
                      }}
                      className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                    >
                      Review
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {progTotal > 20 && (
            <Pagination
              page={progPage}
              total={progTotal}
              onChange={(p) => load(p, scholPage, statusFilter)}
            />
          )}
        </>
      )}

      {!loading && !error && kind === "scholarships" && (
        <>
          {scholApps.length === 0 ? (
            <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
              No scholarship applications match this filter.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--rule)]">
              {scholApps.map((app) => (
                <li
                  key={app.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                      {app.learner?.id ? (
                        <a
                          href={`#/profile/${app.learner.id}`}
                          className="text-[var(--oxford)] hover:underline"
                        >
                          {app.learner.fullName}
                        </a>
                      ) : (
                        <span>{app.learner?.fullName ?? `Applicant #${app.id}`}</span>
                      )}
                      <span className="text-[var(--ink-faint)]">·</span>
                      <span className="truncate">{app.scholarship.title}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ink-soft)]">
                      SC-{String(app.id).padStart(3, "0")} · Submitted {safeDate(app.createdAt)}
                      {app.scholarship.funder ? ` · ${app.scholarship.funder}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={statusPillStyle(app.status)}
                    >
                      {statusLabel(app.status)}
                    </span>
                    {app.learner?.id && (
                      <a
                        href={`#/messages?recipientId=${app.learner.id}`}
                        className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                      >
                        Message
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSchol(app);
                        setNotes(app.notes ?? "");
                      }}
                      className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                    >
                      Review
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {scholTotal > 20 && (
            <Pagination
              page={scholPage}
              total={scholTotal}
              onChange={(p) => load(progPage, p, statusFilter)}
            />
          )}
        </>
      )}

      {/* Program Application Review Drawer */}
      <ActionDrawer
        open={!!selectedProg}
        onClose={() => setSelectedProg(null)}
        kicker={
          selectedProg ? `Programme Application AP-${String(selectedProg.id).padStart(3, "0")}` : ""
        }
        title={selectedProg?.program.name ?? "Programme Application"}
        footer={
          <>
            <PillButton
              variant="ghost"
              withIcon={false}
              disabled={submitting}
              onClick={() => handleReviewProgram("REJECTED")}
              className="!border-[var(--oxblood)] !text-[var(--oxblood)]"
            >
              Reject
            </PillButton>
            <PillButton
              variant="ghost"
              withIcon={false}
              disabled={submitting}
              onClick={() => handleReviewProgram("NEEDS_INFO")}
            >
              Request info
            </PillButton>
            <PillButton
              variant="accent"
              withIcon={false}
              disabled={submitting}
              onClick={() => handleReviewProgram("APPROVED")}
            >
              {submitting ? "Saving..." : "Approve"}
            </PillButton>
          </>
        }
      >
        {selectedProg && (
          <>
            <DSection title="Applicant record" index="01">
              <dl className="divide-y divide-[var(--rule)] text-sm">
                {[
                  ["Applicant", selectedProg.learner?.fullName ?? `Applicant #${selectedProg.id}`],
                  ["Programme", selectedProg.program.name],
                  ["Institution", selectedProg.program.university?.name ?? "Not listed"],
                  ["Current status", statusLabel(selectedProg.status)],
                  ["Submitted", safeDate(selectedProg.createdAt)],
                ].map(([k, vv]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-[var(--ink-faint)]">{k}</dt>
                    <dd className="text-right font-medium text-[var(--ink)]">{vv}</dd>
                  </div>
                ))}
              </dl>
              {selectedProg.learner?.id && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <a
                    href={`#/profile/${selectedProg.learner.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                  >
                    <UserCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>View scholar dossier</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </a>
                  <a
                    href={`#/messages?recipientId=${selectedProg.learner.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)]"
                  >
                    Message applicant
                  </a>
                </div>
              )}
            </DSection>
            {(selectedProg.educationSummary || selectedProg.supportingDocumentPath) && (
              <DSection title="Education & document" index="02">
                {selectedProg.educationSummary && (
                  <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                    {selectedProg.educationSummary}
                  </p>
                )}
                {renderDoc(selectedProg.supportingDocumentPath)}
              </DSection>
            )}
            {selectedProg.statementOfPurpose && (
              <DSection title="Statement of purpose" index="03">
                <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                  {selectedProg.statementOfPurpose}
                </p>
              </DSection>
            )}
            <DSection title="Review decision notes" index="04">
              <DField
                label="Notes for the applicant (optional)"
                value={notes}
                onChange={setNotes}
                textarea
                placeholder="Provide decision context or list requested supporting materials..."
              />
            </DSection>
          </>
        )}
      </ActionDrawer>

      {/* Scholarship Application Review Drawer */}
      <ActionDrawer
        open={!!selectedSchol}
        onClose={() => setSelectedSchol(null)}
        kicker={
          selectedSchol
            ? `Scholarship Application SC-${String(selectedSchol.id).padStart(3, "0")}`
            : ""
        }
        title={selectedSchol?.scholarship.title ?? "Scholarship Application"}
        footer={
          <>
            <PillButton
              variant="ghost"
              withIcon={false}
              disabled={submitting}
              onClick={() => handleReviewScholarship("REJECTED")}
              className="!border-[var(--oxblood)] !text-[var(--oxblood)]"
            >
              Reject
            </PillButton>
            <PillButton
              variant="ghost"
              withIcon={false}
              disabled={submitting}
              onClick={() => handleReviewScholarship("NEEDS_INFO")}
            >
              Request info
            </PillButton>
            <PillButton
              variant="accent"
              withIcon={false}
              disabled={submitting}
              onClick={() => handleReviewScholarship("APPROVED")}
            >
              {submitting ? "Saving..." : "Approve"}
            </PillButton>
          </>
        }
      >
        {selectedSchol && (
          <>
            <DSection title="Applicant record" index="01">
              <dl className="divide-y divide-[var(--rule)] text-sm">
                {[
                  ["Applicant", selectedSchol.learner?.fullName ?? `Applicant #${selectedSchol.id}`],
                  ["Scholarship", selectedSchol.scholarship.title],
                  ["Funder", selectedSchol.scholarship.funder ?? "Not listed"],
                  ["Current status", statusLabel(selectedSchol.status)],
                  ["Submitted", safeDate(selectedSchol.createdAt)],
                ].map(([k, vv]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-[var(--ink-faint)]">{k}</dt>
                    <dd className="text-right font-medium text-[var(--ink)]">{vv}</dd>
                  </div>
                ))}
              </dl>
              {selectedSchol.learner?.id && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <a
                    href={`#/profile/${selectedSchol.learner.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                  >
                    <UserCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>View scholar dossier</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </a>
                  <a
                    href={`#/messages?recipientId=${selectedSchol.learner.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)]"
                  >
                    Message applicant
                  </a>
                </div>
              )}
            </DSection>
            {(selectedSchol.educationSummary || selectedSchol.supportingDocumentPath) && (
              <DSection title="Education & document" index="02">
                {selectedSchol.educationSummary && (
                  <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                    {selectedSchol.educationSummary}
                  </p>
                )}
                {renderDoc(selectedSchol.supportingDocumentPath)}
              </DSection>
            )}
            {selectedSchol.personalStatement && (
              <DSection title="Personal statement" index="03">
                <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                  {selectedSchol.personalStatement}
                </p>
              </DSection>
            )}
            <DSection title="Review decision notes" index="04">
              <DField
                label="Notes for the applicant (optional)"
                value={notes}
                onChange={setNotes}
                textarea
                placeholder="Provide committee rationale or request clarifications..."
              />
            </DSection>
          </>
        )}
      </ActionDrawer>
    </BezelCard>
  );
}

// ─── Universities (Desktop Table + Mobile Record Cards) ───────────────────────

function UniversitiesSection() {
  const toast = useToast();
  const [items, setItems] = useState<UniversityDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: UniversityDto }>({ open: false });

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await universitiesList({
          page: p,
          size: 20,
          q: query || undefined,
          includeArchived: true,
        });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load universities.");
      } finally {
        setLoading(false);
      }
    },
    [q]
  );

  useEffect(() => {
    load(0, "");
  }, []);

  const handleSave = async (v: Partial<UniversityDto>, tagsStr: string) => {
    if (!v.name?.trim()) {
      toast("University name is required.", "err");
      return;
    }
    const payload: Partial<UniversityDto> = {
      ...v,
      name: v.name.trim(),
      tags: tagsStr.trim() as unknown as string[],
      imageUrl: drawer.editing?.imageUrl ?? undefined,
      archived: drawer.editing?.archived ?? false,
    };
    try {
      if (drawer.editing) {
        await universitiesUpdate(drawer.editing.id, payload);
        toast("University updated.", "ok");
      } else {
        await universitiesCreate(payload);
        toast("University created.", "ok");
      }
      setDrawer({ open: false });
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Universities</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} total institutions
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <FilterInput
            placeholder="Filter universities..."
            value={q}
            onChange={(val) => {
              setQ(val);
              load(0, val);
            }}
          />
          <PillButton variant="accent" withIcon={false} onClick={() => setDrawer({ open: true })}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              New university
            </span>
          </PillButton>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page, q)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No universities found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((u) => (
              <div
                key={u.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 font-semibold text-sm text-[var(--ink)]">{u.name}</div>
                  {u.ranking != null && (
                    <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--oxford)_11%,var(--paper-raised))] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--oxford)]">
                      #{u.ranking}
                    </span>
                  )}
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  {[
                    [u.city, u.country].filter(Boolean).join(", "),
                    u.foundedYear ? `Est. ${u.foundedYear}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDrawer({ open: true, editing: u })}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    Edit
                  </button>
                  <a
                    href={`#/universities/${u.id}`}
                    className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]"
                  >
                    View page
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Name</th>
                  <th className="py-3 pr-3">Location</th>
                  <th className="py-3 pr-3">Founded</th>
                  <th className="py-3 pr-3">Rank</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">{u.name}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {[u.city, u.country].filter(Boolean).join(", ")}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-soft)]">
                      {u.foundedYear ?? "N/A"}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs font-semibold tabular-nums text-[var(--oxford)]">
                      {u.ranking != null ? `#${u.ranking}` : "N/A"}
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setDrawer({ open: true, editing: u })}
                        className="mr-3 text-[var(--oxford)] hover:underline"
                      >
                        Edit
                      </button>
                      <a
                        href={`#/universities/${u.id}`}
                        className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p, q)} />}

      <UniversityDrawer
        open={drawer.open}
        editing={drawer.editing}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
      />
    </BezelCard>
  );
}

function UniversityDrawer({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: UniversityDto;
  onClose: () => void;
  onSave: (v: Partial<UniversityDto>, tagsStr: string) => void;
}) {
  const blank: Partial<UniversityDto> = {
    name: "",
    country: "",
    city: "",
    ranking: undefined,
    website: "",
    description: "",
    foundedYear: undefined,
    studentCount: undefined,
  };
  const [v, setV] = useState<Partial<UniversityDto>>(blank);
  const [tagsStr, setTagsStr] = useState("");

  useEffect(() => {
    if (editing) {
      setV({
        name: editing.name,
        country: editing.country,
        city: editing.city,
        ranking: editing.ranking ?? undefined,
        website: editing.website ?? "",
        description: editing.description ?? "",
        foundedYear: editing.foundedYear ?? undefined,
        studentCount: editing.studentCount ?? undefined,
      });
      setTagsStr((editing.tags ?? []).join(", "));
    } else {
      setV(blank);
      setTagsStr("");
    }
  }, [open, editing?.id]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit University" : "New University"}
      title={editing ? "Edit university" : "New university"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton variant="accent" withIcon={false} onClick={() => onSave(v, tagsStr)}>
            {editing ? "Save changes" : "Create university"}
          </PillButton>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField
          label="Name"
          required
          value={v.name ?? ""}
          onChange={(t) => setV({ ...v, name: t })}
        />
        <DGrid>
          <DField label="City" value={v.city ?? ""} onChange={(t) => setV({ ...v, city: t })} />
          <DField
            label="Country"
            value={v.country ?? ""}
            onChange={(t) => setV({ ...v, country: t })}
            options={withOption(COUNTRY_OPTIONS, v.country)}
          />
        </DGrid>
        <DGrid>
          <DField
            label="Founded (year)"
            value={v.foundedYear != null ? String(v.foundedYear) : ""}
            onChange={(t) => setV({ ...v, foundedYear: t ? parseInt(t, 10) : undefined })}
            type="number"
          />
          <DField
            label="Ranking (#)"
            value={v.ranking != null ? String(v.ranking) : ""}
            onChange={(t) => setV({ ...v, ranking: t ? parseInt(t, 10) : undefined })}
            type="number"
          />
        </DGrid>
      </DSection>
      <DSection title="Details" index="02">
        <DField
          label="Student count"
          value={v.studentCount != null ? String(v.studentCount) : ""}
          onChange={(t) => setV({ ...v, studentCount: t ? parseInt(t, 10) : undefined })}
          type="number"
        />
        <DField
          label="Website"
          type="url"
          value={v.website ?? ""}
          onChange={(t) => setV({ ...v, website: t })}
          placeholder="https://..."
        />
        <DField
          label="Tags (comma-separated)"
          value={tagsStr}
          onChange={setTagsStr}
          placeholder="Public Engineering University, Research University"
        />
        <DField
          label="About"
          value={v.description ?? ""}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
          placeholder="Short institutional overview."
        />
      </DSection>
    </ActionDrawer>
  );
}

// ─── Programmes (Desktop Table + Mobile Record Cards + Archive PATCH) ─────────

function ProgramsSection() {
  const toast = useToast();
  const [items, setItems] = useState<ProgramDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: ProgramDto }>({ open: false });
  const [confirmArchive, setConfirmArchive] = useState<{ item: ProgramDto; archive: boolean } | null>(
    null
  );
  const [unis, setUnis] = useState<UniversityDto[]>([]);

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await programsList({
          page: p,
          size: 20,
          q: query || undefined,
          includeArchived: true,
        });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load programmes.");
      } finally {
        setLoading(false);
      }
    },
    [q]
  );

  useEffect(() => {
    load(0, "");
    universitiesList({ size: 100, includeArchived: true })
      .then((d) => setUnis(d.content))
      .catch(() => {});
  }, []);

  const handleSave = async (v: Partial<ProgramDto> & { universityId?: number }) => {
    if (!v.name?.trim() || !v.universityId) {
      toast("Programme title and university are required.", "err");
      return;
    }
    const payload: Partial<ProgramDto> & { universityId?: number } = {
      ...v,
      name: v.name.trim(),
      applicationDeadline: v.applicationDeadline ? v.applicationDeadline : null,
      imageUrl: drawer.editing?.imageUrl ?? undefined,
      archived: drawer.editing?.archived ?? false,
    };
    try {
      if (drawer.editing) {
        await programsUpdate(drawer.editing.id, payload);
        toast("Programme updated.", "ok");
      } else {
        await programsCreate(payload);
        toast("Programme created.", "ok");
      }
      setDrawer({ open: false });
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  const handleArchive = async () => {
    if (!confirmArchive) return;
    try {
      await programsArchive(confirmArchive.item.id, confirmArchive.archive);
      toast(
        confirmArchive.archive ? "Programme unpublished." : "Programme published.",
        confirmArchive.archive ? "info" : "ok"
      );
      setConfirmArchive(null);
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Archive action failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Programmes</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} total listings
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <FilterInput
            placeholder="Filter programmes..."
            value={q}
            onChange={(val) => {
              setQ(val);
              load(0, val);
            }}
          />
          <PillButton variant="accent" withIcon={false} onClick={() => setDrawer({ open: true })}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              New programme
            </span>
          </PillButton>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page, q)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No programmes found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-sm font-semibold text-[var(--ink)]">{p.name}</div>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={statusPillStyle(p.archived ? "CLOSED" : "ACTIVE")}
                  >
                    {p.archived ? "Unpublished" : "Published"}
                  </span>
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  {[
                    p.type,
                    p.university?.name,
                    p.applicationDeadline ? safeDate(p.applicationDeadline) : null,
                    p.tuition,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDrawer({ open: true, editing: p })}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmArchive({ item: p, archive: !p.archived })}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold"
                    style={{ color: p.archived ? "var(--moss)" : "var(--oxblood)" }}
                  >
                    {p.archived ? "Publish" : "Unpublish"}
                  </button>
                  <a
                    href={`#/programs/${p.id}`}
                    className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]"
                  >
                    View
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Title</th>
                  <th className="py-3 pr-3">Level</th>
                  <th className="py-3 pr-3">Institution</th>
                  <th className="py-3 pr-3">Deadline</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">{p.name}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">{p.type ?? "N/A"}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {p.university?.name ?? "N/A"}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-soft)]">
                      {safeDate(p.applicationDeadline)}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={statusPillStyle(p.archived ? "CLOSED" : "ACTIVE")}
                      >
                        {p.archived ? "Unpublished" : "Published"}
                      </span>
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDrawer({ open: true, editing: p })}
                        className="mr-3 text-[var(--oxford)] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmArchive({ item: p, archive: !p.archived })}
                        className="mr-3 hover:underline"
                        style={{ color: p.archived ? "var(--moss)" : "var(--oxblood)" }}
                      >
                        {p.archived ? "Publish" : "Unpublish"}
                      </button>
                      <a
                        href={`#/programs/${p.id}`}
                        className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p, q)} />}

      <ProgramDrawer
        open={drawer.open}
        editing={drawer.editing}
        unis={unis}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
      />

      <Confirm
        open={!!confirmArchive}
        onClose={() => setConfirmArchive(null)}
        onConfirm={handleArchive}
        title={confirmArchive?.archive ? "Unpublish this programme?" : "Publish this programme?"}
        body={
          confirmArchive?.archive
            ? "The programme will be hidden from the public catalogue while existing applications remain intact."
            : "The programme will appear in the public catalogue immediately."
        }
        confirmLabel={confirmArchive?.archive ? "Unpublish" : "Publish"}
        danger={!!confirmArchive?.archive}
      />
    </BezelCard>
  );
}

function ProgramDrawer({
  open,
  editing,
  unis,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: ProgramDto;
  unis: UniversityDto[];
  onClose: () => void;
  onSave: (v: Partial<ProgramDto> & { universityId?: number }) => void;
}) {
  const [v, setV] = useState<Partial<ProgramDto> & { universityId?: number }>({});

  useEffect(() => {
    if (editing) {
      setV({
        name: editing.name,
        type: editing.type ?? "",
        department: editing.department ?? "",
        duration: editing.duration ?? "",
        description: editing.description ?? "",
        applicationDeadline: toDateInput(editing.applicationDeadline),
        tuition: editing.tuition ?? "",
        universityId: editing.university?.id,
      });
    } else {
      setV({
        name: "",
        type: "",
        department: "",
        duration: "",
        description: "",
        applicationDeadline: "",
        tuition: "",
        universityId: undefined,
      });
    }
  }, [open, editing?.id]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit Programme" : "New Programme"}
      title={editing ? "Edit programme" : "New programme"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton variant="accent" withIcon={false} onClick={() => onSave(v)}>
            {editing ? "Save changes" : "Create programme"}
          </PillButton>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField
          label="Title"
          required
          value={v.name ?? ""}
          onChange={(t) => setV({ ...v, name: t })}
        />
        <DGrid>
          <DField
            label="Type / Level"
            value={v.type ?? ""}
            onChange={(t) => setV({ ...v, type: t })}
            options={withOption(DEGREE_TYPE_OPTIONS, v.type)}
          />
          <DField
            label="Department"
            value={v.department ?? ""}
            onChange={(t) => setV({ ...v, department: t })}
          />
        </DGrid>
        <div className="space-y-1.5">
          <label
            htmlFor="admin-prog-uni"
            className="block text-[13px] font-medium text-[var(--ink-soft)]"
          >
            University <span className="text-[var(--oxblood)]">*</span>
          </label>
          <select
            id="admin-prog-uni"
            value={v.universityId ?? ""}
            onChange={(e) =>
              setV({ ...v, universityId: e.target.value ? parseInt(e.target.value, 10) : undefined })
            }
            className="w-full rounded-xl bg-[var(--paper)] px-3.5 py-2.5 text-[16px] sm:text-sm text-[var(--ink)] ring-1 ring-[var(--rule-strong)] focus:outline-none focus:ring-2 focus:ring-[var(--oxford)]"
          >
            <option value="">Select university</option>
            {unis.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
      </DSection>
      <DSection title="Terms" index="02">
        <DGrid>
          <DField
            label="Duration"
            value={v.duration ?? ""}
            onChange={(t) => setV({ ...v, duration: t })}
            placeholder="2 years"
          />
          <DField
            label="Tuition"
            value={v.tuition ?? ""}
            onChange={(t) => setV({ ...v, tuition: t })}
            placeholder="BDT 45,000/yr or CHF 1,460/yr"
          />
        </DGrid>
        <DField
          label="Application deadline"
          type="date"
          value={v.applicationDeadline ?? ""}
          onChange={(t) => setV({ ...v, applicationDeadline: t })}
        />
      </DSection>
      <DSection title="Details" index="03">
        <DField
          label="Description"
          value={v.description ?? ""}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
        />
      </DSection>
    </ActionDrawer>
  );
}

// ─── Scholarships (Desktop Table + Mobile Record Cards + Archive PATCH) ───────

function ScholarshipsSection() {
  const toast = useToast();
  const [items, setItems] = useState<ScholarshipDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: ScholarshipDto }>({ open: false });
  const [confirmArchive, setConfirmArchive] = useState<{
    item: ScholarshipDto;
    archive: boolean;
  } | null>(null);

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await scholarshipsList({
          page: p,
          size: 20,
          q: query || undefined,
          includeArchived: true,
        });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load scholarships.");
      } finally {
        setLoading(false);
      }
    },
    [q]
  );

  useEffect(() => {
    load(0, "");
  }, []);

  const handleSave = async (v: Partial<ScholarshipDto>) => {
    if (!v.title?.trim()) {
      toast("Scholarship title is required.", "err");
      return;
    }
    const payload: Partial<ScholarshipDto> = {
      ...v,
      title: v.title.trim(),
      deadline: v.deadline ? v.deadline : null,
      imageUrl: drawer.editing?.imageUrl ?? undefined,
      archived: drawer.editing?.archived ?? false,
    };
    try {
      if (drawer.editing) {
        await scholarshipsUpdate(drawer.editing.id, payload);
        toast("Scholarship updated.", "ok");
      } else {
        await scholarshipsCreate(payload);
        toast("Scholarship created.", "ok");
      }
      setDrawer({ open: false });
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  const handleArchive = async () => {
    if (!confirmArchive) return;
    try {
      await scholarshipsArchive(confirmArchive.item.id, confirmArchive.archive);
      toast(
        confirmArchive.archive ? "Scholarship unpublished." : "Scholarship published.",
        confirmArchive.archive ? "info" : "ok"
      );
      setConfirmArchive(null);
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Scholarships</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} total listings
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <FilterInput
            placeholder="Filter scholarships..."
            value={q}
            onChange={(val) => {
              setQ(val);
              load(0, val);
            }}
          />
          <PillButton variant="accent" withIcon={false} onClick={() => setDrawer({ open: true })}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              New scholarship
            </span>
          </PillButton>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page, q)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No scholarships found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-sm font-semibold text-[var(--ink)]">{s.title}</div>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    style={statusPillStyle(s.archived ? "CLOSED" : "ACTIVE")}
                  >
                    {s.archived ? "Unpublished" : "Published"}
                  </span>
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  {[
                    s.funder,
                    safeMoney(s.amount, s.currency),
                    s.region,
                    s.deadline ? safeDate(s.deadline) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDrawer({ open: true, editing: s })}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmArchive({ item: s, archive: !s.archived })}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold"
                    style={{ color: s.archived ? "var(--moss)" : "var(--oxblood)" }}
                  >
                    {s.archived ? "Publish" : "Unpublish"}
                  </button>
                  <a
                    href={`#/scholarships/${s.id}`}
                    className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]"
                  >
                    View
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Name</th>
                  <th className="py-3 pr-3">Funder</th>
                  <th className="py-3 pr-3">Award</th>
                  <th className="py-3 pr-3">Deadline</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">{s.title}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {s.funder ?? "N/A"}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs font-medium tabular-nums text-[var(--oxford)]">
                      {safeMoney(s.amount, s.currency)}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-soft)]">
                      {safeDate(s.deadline)}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={statusPillStyle(s.archived ? "CLOSED" : "ACTIVE")}
                      >
                        {s.archived ? "Unpublished" : "Published"}
                      </span>
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDrawer({ open: true, editing: s })}
                        className="mr-3 text-[var(--oxford)] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmArchive({ item: s, archive: !s.archived })}
                        className="mr-3 hover:underline"
                        style={{ color: s.archived ? "var(--moss)" : "var(--oxblood)" }}
                      >
                        {s.archived ? "Publish" : "Unpublish"}
                      </button>
                      <a
                        href={`#/scholarships/${s.id}`}
                        className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p, q)} />}

      <ScholarshipDrawer
        open={drawer.open}
        editing={drawer.editing}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
      />

      <Confirm
        open={!!confirmArchive}
        onClose={() => setConfirmArchive(null)}
        onConfirm={handleArchive}
        title={confirmArchive?.archive ? "Unpublish this scholarship?" : "Publish this scholarship?"}
        body={
          confirmArchive?.archive
            ? "The scholarship will be hidden from the public catalogue while existing applications remain intact."
            : "The scholarship will appear in the public catalogue immediately."
        }
        confirmLabel={confirmArchive?.archive ? "Unpublish" : "Publish"}
        danger={!!confirmArchive?.archive}
      />
    </BezelCard>
  );
}

function ScholarshipDrawer({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: ScholarshipDto;
  onClose: () => void;
  onSave: (v: Partial<ScholarshipDto>) => void;
}) {
  const [v, setV] = useState<Partial<ScholarshipDto>>({});
  const [amtStr, setAmtStr] = useState("");

  useEffect(() => {
    if (editing) {
      setV({
        title: editing.title,
        description: editing.description ?? "",
        eligibility: editing.eligibility ?? "",
        deadline: toDateInput(editing.deadline),
        funder: editing.funder ?? "",
        currency: editing.currency ?? "USD",
        region: editing.region ?? "",
        level: editing.level ?? "",
      });
      setAmtStr(editing.amount != null ? String(editing.amount) : "");
    } else {
      setV({
        title: "",
        description: "",
        eligibility: "",
        deadline: "",
        funder: "",
        currency: "USD",
        region: "",
        level: "",
      });
      setAmtStr("");
    }
  }, [open, editing?.id]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit Scholarship" : "New Scholarship"}
      title={editing ? "Edit scholarship" : "New scholarship"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton
            variant="accent"
            withIcon={false}
            onClick={() => onSave({ ...v, amount: amtStr ? parseFloat(amtStr) : undefined })}
          >
            {editing ? "Save changes" : "Create scholarship"}
          </PillButton>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField
          label="Title"
          required
          value={v.title ?? ""}
          onChange={(t) => setV({ ...v, title: t })}
        />
        <DField label="Funder" value={v.funder ?? ""} onChange={(t) => setV({ ...v, funder: t })} />
      </DSection>
      <DSection title="Award" index="02">
        <DGrid>
          <DField label="Amount" value={amtStr} onChange={setAmtStr} type="number" />
          <DField
            label="Currency"
            value={v.currency ?? "USD"}
            onChange={(t) => setV({ ...v, currency: t })}
            options={withOption(CURRENCY_OPTIONS, v.currency)}
          />
        </DGrid>
        <DGrid>
          <DField
            label="Region / Country"
            value={v.region ?? ""}
            onChange={(t) => setV({ ...v, region: t })}
            placeholder="e.g. Bangladesh, Europe, Global"
          />
          <DField
            label="Level"
            value={v.level ?? ""}
            onChange={(t) => setV({ ...v, level: t })}
            options={withOption(SCHOLARSHIP_LEVEL_OPTIONS, v.level)}
          />
        </DGrid>
        <DField
          label="Deadline"
          type="date"
          value={v.deadline ?? ""}
          onChange={(t) => setV({ ...v, deadline: t })}
        />
      </DSection>
      <DSection title="Overview" index="03">
        <DField
          label="Description"
          value={v.description ?? ""}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
        />
        <DField
          label="Eligibility"
          value={v.eligibility ?? ""}
          onChange={(t) => setV({ ...v, eligibility: t })}
          textarea
        />
      </DSection>
    </ActionDrawer>
  );
}

// ─── v2 Section 1: Funding Campaigns (#/admin/funding) ────────────────────────

function FundingSection() {
  const toast = useToast();
  const [items, setItems] = useState<FundingCampaignSummaryDto[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | FundingCampaignStatus>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const load = useCallback(async (query = q) => {
    setLoading(true);
    setError("");
    try {
      const list = await fundingListCampaigns({ q: query || undefined });
      setItems(list);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load funding campaigns.");
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    load("");
  }, []);

  const handleStatusChange = async (
    campaign: FundingCampaignSummaryDto,
    nextStatus: FundingCampaignStatus
  ) => {
    setUpdatingId(campaign.id);
    try {
      await fundingPatchCampaignStatus(campaign.id, nextStatus);
      setItems((prev) =>
        prev.map((c) => (c.id === campaign.id ? { ...c, status: nextStatus } : c))
      );
      toast(`Campaign "${campaign.title}" marked ${nextStatus}.`, "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to update campaign status.", "err");
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered =
    statusFilter === "ALL" ? items : items.filter((c) => c.status === statusFilter);

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Funding campaigns</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {filtered.length} of {items.length} research grant campaigns
          </p>
        </div>
        <FilterInput
          placeholder="Search campaigns..."
          value={q}
          onChange={(val) => {
            setQ(val);
            load(val);
          }}
        />
      </header>

      <div className="mt-4">
        <ScrollableTabRow ariaLabel="Filter funding campaigns by status">
          {(["ALL", "ACTIVE", "PAUSED", "FUNDED"] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                data-active={active ? "true" : undefined}
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--oxford)] text-white"
                    : "border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                {st === "ALL" ? "All statuses" : st}
              </button>
            );
          })}
        </ScrollableTabRow>
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(q)} />}
      {!loading && !error && filtered.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
          No funding campaigns match this filter.
        </p>
      )}

      {!loading && !error && filtered.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-sm font-semibold text-[var(--ink)]">{c.title}</div>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                    style={statusPillStyle(c.status)}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  ${c.raisedAmountUsd.toLocaleString()} / ${c.goalAmountUsd.toLocaleString()} ({c.progressPct}%) · {tierLabel(c.disclosureTier)} · {c.institution || c.researcher?.fullName || "Independent"}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <select
                    aria-label={`Change status for ${c.title}`}
                    value={c.status}
                    disabled={updatingId === c.id}
                    onChange={(e) =>
                      handleStatusChange(c, e.target.value as FundingCampaignStatus)
                    }
                    className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 py-1 text-xs font-semibold text-[var(--ink)]"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PAUSED">PAUSED</option>
                    <option value="FUNDED">FUNDED</option>
                  </select>
                  <a
                    href={`#/funding/${c.id}`}
                    className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    View campaign
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Campaign</th>
                  <th className="py-3 pr-3">PI / Institution</th>
                  <th className="py-3 pr-3">Raised / Goal</th>
                  <th className="py-3 pr-3">Disclosure</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">{c.title}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {[c.researcher?.fullName, c.institution].filter(Boolean).join(" · ") || "N/A"}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink)]">
                      ${c.raisedAmountUsd.toLocaleString()} / ${c.goalAmountUsd.toLocaleString()} ({c.progressPct}%)
                    </td>
                    <td className="py-3.5 pr-3">
                      <QuartileBadge tier={`${c.disclosureScore}% ${tierLabel(c.disclosureTier)}`} />
                    </td>
                    <td className="py-3.5 pr-3">
                      <select
                        aria-label={`Status for ${c.title}`}
                        value={c.status}
                        disabled={updatingId === c.id}
                        onChange={(e) =>
                          handleStatusChange(c, e.target.value as FundingCampaignStatus)
                        }
                        className="rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--ink)] outline-none focus:border-[var(--oxford)]"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="PAUSED">PAUSED</option>
                        <option value="FUNDED">FUNDED</option>
                      </select>
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold">
                      <a
                        href={`#/funding/${c.id}`}
                        className="text-[var(--oxford)] hover:underline"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </BezelCard>
  );
}

// ─── v2 Section 2: Academic Venues CRUD (#/admin/venues) ──────────────────────

function VenuesSection() {
  const toast = useToast();
  const [items, setItems] = useState<AcademicVenueDto[]>([]);
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | VenueType>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: AcademicVenueDto }>({
    open: false,
  });
  const [deleteTarget, setDeleteTarget] = useState<AcademicVenueDto | null>(null);

  const load = useCallback(
    async (query = q, vType = typeFilter) => {
      setLoading(true);
      setError("");
      try {
        const list = await publishingListVenues({
          q: query || undefined,
          venueType: vType || undefined,
        });
        setItems(list);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load academic venues.");
      } finally {
        setLoading(false);
      }
    },
    [q, typeFilter]
  );

  useEffect(() => {
    load("", "");
  }, []);

  const handleSave = async (
    payload: Partial<AcademicVenueDto>,
    keywordsStr: string
  ) => {
    if (!payload.name?.trim() || !payload.shortName?.trim()) {
      toast("Venue name and short code are required.", "err");
      return;
    }
    const body: Partial<AcademicVenueDto> = {
      ...payload,
      name: payload.name.trim(),
      shortName: payload.shortName.trim(),
      venueType: payload.venueType ?? "JOURNAL",
      nextDeadline: payload.nextDeadline ? payload.nextDeadline : null,
      abstractDeadline: payload.abstractDeadline ? payload.abstractDeadline : null,
      // AcademicVenueRequest expects comma-separated String for keywords
      keywords: keywordsStr.trim() as unknown as string[],
    };
    try {
      if (drawer.editing) {
        await publishingUpdateVenue(drawer.editing.id, body);
        toast("Academic venue updated.", "ok");
      } else {
        await publishingCreateVenue(body);
        toast("Academic venue created.", "ok");
      }
      setDrawer({ open: false });
      load(q, typeFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to save venue.", "err");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await publishingDeleteVenue(deleteTarget.id);
      toast(`Deleted venue "${deleteTarget.shortName}".`, "info");
      setDeleteTarget(null);
      load(q, typeFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to delete venue.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Academic venues</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {items.length} curated journals &amp; conferences
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <FilterInput
            placeholder="Search venues..."
            value={q}
            onChange={(val) => {
              setQ(val);
              load(val, typeFilter);
            }}
          />
          <PillButton variant="accent" withIcon={false} onClick={() => setDrawer({ open: true })}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              New venue
            </span>
          </PillButton>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["", "All venues"],
            ["JOURNAL", "Journals"],
            ["CONFERENCE", "Conferences"],
          ] as const
        ).map(([val, label]) => {
          const active = typeFilter === val;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                setTypeFilter(val);
                load(q, val);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[var(--oxford)] text-white"
                  : "border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(q, typeFilter)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No venues found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((v) => (
              <div
                key={v.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink)]">{v.name}</div>
                    <div className="font-mono text-[11px] text-[var(--ink-faint)]">
                      {v.shortName} · {v.venueType}
                    </div>
                  </div>
                  {v.quartileOrTier && <QuartileBadge tier={v.quartileOrTier} />}
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  {[
                    v.publisher,
                    v.issn,
                    v.nextDeadline ? `Due ${safeDate(v.nextDeadline)}` : "Rolling",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDrawer({ open: true, editing: v })}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(v)}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)]"
                  >
                    Delete
                  </button>
                  <a
                    href={`#/publishing?stage=discover&venue=${v.id}`}
                    className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]"
                  >
                    Studio
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Venue</th>
                  <th className="py-3 pr-3">Type / Tier</th>
                  <th className="py-3 pr-3">ISSN / Indexing</th>
                  <th className="py-3 pr-3">Deadline</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((v) => (
                  <tr key={v.id}>
                    <td className="py-3.5 pr-3">
                      <div className="font-semibold text-[var(--ink)]">{v.name}</div>
                      <div className="text-xs text-[var(--ink-soft)]">
                        {[v.shortName, v.publisher, v.field].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td className="py-3.5 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] text-[var(--ink-soft)]">
                          {v.venueType}
                        </span>
                        {v.quartileOrTier && <QuartileBadge tier={v.quartileOrTier} />}
                      </div>
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs text-[var(--ink-soft)]">
                      <div>{v.issn || "Proceedings"}</div>
                      <div className="text-[11px] text-[var(--ink-faint)]">
                        {v.indexing || "Standard"}
                      </div>
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-soft)]">
                      {v.nextDeadline ? safeDate(v.nextDeadline) : "Rolling"}
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDrawer({ open: true, editing: v })}
                        className="mr-3 text-[var(--oxford)] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(v)}
                        className="text-[var(--oxblood)] hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <VenueDrawer
        open={drawer.open}
        editing={drawer.editing}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
      />

      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={`Delete venue "${deleteTarget?.shortName}"?`}
        body="This academic venue will be removed from the Publishing Studio directory and matcher."
        confirmLabel="Delete venue"
        danger
      />
    </BezelCard>
  );
}

function VenueDrawer({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: AcademicVenueDto;
  onClose: () => void;
  onSave: (v: Partial<AcademicVenueDto>, keywordsStr: string) => void;
}) {
  const [v, setV] = useState<Partial<AcademicVenueDto>>({
    venueType: "JOURNAL",
    openAccess: false,
  });
  const [keywordsStr, setKeywordsStr] = useState("");
  const [apcStr, setApcStr] = useState("");
  const [reviewStr, setReviewStr] = useState("");
  const [accStr, setAccStr] = useState("");

  useEffect(() => {
    if (editing) {
      setV({
        name: editing.name,
        shortName: editing.shortName,
        venueType: editing.venueType,
        publisher: editing.publisher ?? "",
        field: editing.field ?? "",
        subfields: editing.subfields ?? "",
        aimsAndScope: editing.aimsAndScope ?? "",
        quartileOrTier: editing.quartileOrTier ?? "",
        impactMetric: editing.impactMetric ?? "",
        openAccess: editing.openAccess,
        nextDeadline: toDateInput(editing.nextDeadline),
        abstractDeadline: toDateInput(editing.abstractDeadline),
        submissionUrl: editing.submissionUrl ?? "",
        formattingNotes: editing.formattingNotes ?? "",
        issn: editing.issn ?? "",
        indexing: editing.indexing ?? "",
        reviewModel: editing.reviewModel ?? "",
        pageOrWordLimit: editing.pageOrWordLimit ?? "",
        templateFormat: editing.templateFormat ?? "",
        waiverSummary: editing.waiverSummary ?? "",
      });
      setKeywordsStr((editing.keywords ?? []).join(", "));
      setApcStr(editing.apcUsd != null ? String(editing.apcUsd) : "");
      setReviewStr(editing.avgReviewWeeks != null ? String(editing.avgReviewWeeks) : "");
      setAccStr(editing.acceptanceRatePct != null ? String(editing.acceptanceRatePct) : "");
    } else if (open) {
      setV({
        name: "",
        shortName: "",
        venueType: "JOURNAL",
        publisher: "",
        field: "",
        subfields: "",
        aimsAndScope: "",
        quartileOrTier: "Q1",
        impactMetric: "",
        openAccess: false,
        nextDeadline: "",
        abstractDeadline: "",
        submissionUrl: "",
        formattingNotes: "",
        issn: "",
        indexing: "",
        reviewModel: "Double-blind",
        pageOrWordLimit: "",
        templateFormat: "",
        waiverSummary: "",
      });
      setKeywordsStr("");
      setApcStr("");
      setReviewStr("");
      setAccStr("");
    }
  }, [open, editing?.id]);

  const submit = () => {
    onSave(
      {
        ...v,
        apcUsd: apcStr.trim() ? parseInt(apcStr, 10) : null,
        avgReviewWeeks: reviewStr.trim() ? parseInt(reviewStr, 10) : null,
        acceptanceRatePct: accStr.trim() ? parseFloat(accStr) : null,
      },
      keywordsStr
    );
  };

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit Venue" : "New Venue"}
      title={editing ? `Edit ${editing.shortName}` : "Create academic venue"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton variant="accent" withIcon={false} onClick={submit}>
            {editing ? "Save venue" : "Create venue"}
          </PillButton>
        </>
      }
    >
      <DSection title="Identity & metrics" index="01">
        <DField
          label="Venue full name"
          required
          value={v.name ?? ""}
          onChange={(t) => setV({ ...v, name: t })}
        />
        <DGrid>
          <DField
            label="Short code"
            required
            value={v.shortName ?? ""}
            onChange={(t) => setV({ ...v, shortName: t })}
            placeholder="e.g. IEEE TGRS, ICML"
          />
          <DField
            label="Venue type"
            value={v.venueType ?? "JOURNAL"}
            onChange={(t) => setV({ ...v, venueType: (t || "JOURNAL") as VenueType })}
            options={["JOURNAL", "CONFERENCE"]}
          />
        </DGrid>
        <DGrid>
          <DField
            label="Publisher"
            value={v.publisher ?? ""}
            onChange={(t) => setV({ ...v, publisher: t })}
          />
          <DField
            label="Field"
            value={v.field ?? ""}
            onChange={(t) => setV({ ...v, field: t })}
          />
        </DGrid>
        <DGrid>
          <DField
            label="Quartile / Tier"
            value={v.quartileOrTier ?? ""}
            onChange={(t) => setV({ ...v, quartileOrTier: t })}
            placeholder="Q1, Q2, CORE A*"
          />
          <DField
            label="Impact metric"
            value={v.impactMetric ?? ""}
            onChange={(t) => setV({ ...v, impactMetric: t })}
            placeholder="IF 8.4 or h5-index 240"
          />
        </DGrid>
      </DSection>

      <DSection title="Bibliometrics, fees & deadlines" index="02">
        <DGrid>
          <DField
            label="ISSN"
            value={v.issn ?? ""}
            onChange={(t) => setV({ ...v, issn: t })}
            placeholder="1234-5678"
          />
          <DField
            label="Indexing"
            value={v.indexing ?? ""}
            onChange={(t) => setV({ ...v, indexing: t })}
            placeholder="Scopus · SCIE · DOAJ"
          />
        </DGrid>
        <DGrid>
          <DField
            label="Review model"
            value={v.reviewModel ?? ""}
            onChange={(t) => setV({ ...v, reviewModel: t })}
            placeholder="Double-blind, OpenReview"
          />
          <DField
            label="LaTeX template"
            value={v.templateFormat ?? ""}
            onChange={(t) => setV({ ...v, templateFormat: t })}
            placeholder="IEEEtran, acmart, elsarticle"
          />
        </DGrid>
        <DGrid>
          <DField
            label="Page / word limit"
            value={v.pageOrWordLimit ?? ""}
            onChange={(t) => setV({ ...v, pageOrWordLimit: t })}
            placeholder="8 pages + refs"
          />
          <DField
            label="APC (USD)"
            type="number"
            value={apcStr}
            onChange={setApcStr}
            placeholder="0 for free"
          />
        </DGrid>
        <DGrid>
          <DField
            label="Avg review weeks"
            type="number"
            value={reviewStr}
            onChange={setReviewStr}
          />
          <DField
            label="Acceptance rate (%)"
            type="number"
            value={accStr}
            onChange={setAccStr}
          />
        </DGrid>
        <DGrid>
          <DField
            label="Abstract deadline"
            type="date"
            value={v.abstractDeadline ?? ""}
            onChange={(t) => setV({ ...v, abstractDeadline: t })}
          />
          <DField
            label="Paper deadline"
            type="date"
            value={v.nextDeadline ?? ""}
            onChange={(t) => setV({ ...v, nextDeadline: t })}
          />
        </DGrid>
        <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
          <span>Full Open Access venue</span>
          <input
            type="checkbox"
            checked={Boolean(v.openAccess)}
            onChange={(e) => setV({ ...v, openAccess: e.target.checked })}
            className="h-4 w-4 accent-[var(--oxford)]"
          />
        </label>
        <DField
          label="Waiver summary"
          value={v.waiverSummary ?? ""}
          onChange={(t) => setV({ ...v, waiverSummary: t })}
          placeholder="Research4Life LMIC automatic waiver"
        />
      </DSection>

      <DSection title="Scope, keywords & guidelines" index="03">
        <DField
          label="Keywords (comma-separated)"
          value={keywordsStr}
          onChange={setKeywordsStr}
          placeholder="machine learning, remote sensing, health"
        />
        <DField
          label="Submission URL"
          type="url"
          value={v.submissionUrl ?? ""}
          onChange={(t) => setV({ ...v, submissionUrl: t })}
        />
        <DField
          label="Aims & scope"
          textarea
          value={v.aimsAndScope ?? ""}
          onChange={(t) => setV({ ...v, aimsAndScope: t })}
        />
        <DField
          label="Formatting notes"
          textarea
          value={v.formattingNotes ?? ""}
          onChange={(t) => setV({ ...v, formattingNotes: t })}
        />
      </DSection>
    </ActionDrawer>
  );
}

// ─── v2 Section 3: Community Blogs Moderation (#/admin/blogs) ─────────────────

function BlogsSection() {
  const toast = useToast();
  const [items, setItems] = useState<BlogPostDto[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<"ALL" | BlogCategory>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<BlogPostDto | null>(null);

  const load = useCallback(
    async (query = q, cat = category) => {
      setLoading(true);
      setError("");
      try {
        const list = await blogsList({
          q: query || undefined,
          category: cat === "ALL" ? undefined : cat,
        });
        setItems(list);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load community blogs.");
      } finally {
        setLoading(false);
      }
    },
    [q, category]
  );

  useEffect(() => {
    load("", "ALL");
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await blogsDelete(deleteTarget.id);
      toast(`Deleted post "${deleteTarget.title}".`, "info");
      setDeleteTarget(null);
      load(q, category);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to delete blog post.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Community blogs</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {items.length} published scholarly notes
          </p>
        </div>
        <FilterInput
          placeholder="Search blogs..."
          value={q}
          onChange={(val) => {
            setQ(val);
            load(val, category);
          }}
        />
      </header>

      <div className="mt-4">
        <ScrollableTabRow ariaLabel="Filter community blogs by category">
          {(
            [
              ["ALL", "All categories"],
              ["RESEARCH_NOTE", "Research Note"],
              ["METHODOLOGY", "Methodology"],
              ["LAB_STORY", "Lab Story"],
              ["CAREER_GUIDE", "Career Guide"],
              ["OPEN_SCIENCE", "Open Science"],
            ] as const
          ).map(([val, label]) => {
            const active = category === val;
            return (
              <button
                key={val}
                type="button"
                data-active={active ? "true" : undefined}
                onClick={() => {
                  setCategory(val);
                  load(q, val);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--oxford)] text-white"
                    : "border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </ScrollableTabRow>
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(q, category)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
          No community blogs match this filter.
        </p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-sm font-semibold text-[var(--ink)]">{b.title}</div>
                  <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[var(--ink-soft)]">
                    {blogCategoryLabel(b.category)}
                  </span>
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  {[
                    b.author?.fullName ?? "Author",
                    `${b.likesCount} likes`,
                    `${b.commentsCount} ${b.commentsCount === 1 ? "comment" : "comments"}`,
                    safeDate(b.createdAt),
                  ].join(" · ")}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={`#/blogs/${b.id}`}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    View post
                  </a>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(b)}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)]"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Title</th>
                  <th className="py-3 pr-3">Author</th>
                  <th className="py-3 pr-3">Category</th>
                  <th className="py-3 pr-3">Engagement</th>
                  <th className="py-3 pr-3">Published</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">{b.title}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {b.author?.fullName ?? "Unknown"}
                    </td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {blogCategoryLabel(b.category)}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-soft)]">
                      {b.likesCount} likes · {b.commentsCount} {b.commentsCount === 1 ? "comment" : "comments"}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-faint)]">
                      {safeDate(b.createdAt)}
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                      <a
                        href={`#/blogs/${b.id}`}
                        className="mr-3 text-[var(--oxford)] hover:underline"
                      >
                        View
                      </a>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(b)}
                        className="text-[var(--oxblood)] hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete community blog post?"
        body={
          <p className="!text-sm">
            Permanently remove <strong>{deleteTarget?.title}</strong> and its comments? This cannot be undone.
          </p>
        }
        confirmLabel="Delete post"
        danger
      />
    </BezelCard>
  );
}

// ─── Research Overview ────────────────────────────────────────────────────────

function ResearchSection() {
  const [items, setItems] = useState<ResearchProjectDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await researchList({ page: p, size: 20 });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load research projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Research projects</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} total faculty-led projects
          </p>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No research projects found.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-[var(--ink)]">{r.title}</div>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {[r.lab, r.institution, r.pi, r.field].filter(Boolean).join(" · ")}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                style={statusPillStyle(r.status ?? "OPEN")}
              >
                {r.status ?? "OPEN"}
              </span>
              <a
                href={`#/research/${r.id}`}
                className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
              >
                View
              </a>
            </div>
          </li>
        ))}
      </ul>

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}
    </BezelCard>
  );
}

// ─── Merged Resources & Media Library (+ Delete Moderation + Mobile Cards) ────

function ResourcesSection() {
  const toast = useToast();
  const [items, setItems] = useState<ResourceDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ResourceDto | null>(null);
  const quickFileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<{
    title: string;
    description: string;
    author: string;
    year: string;
    pages: string;
    field: string;
    publicAccess: boolean;
    file: File | null;
  }>({
    title: "",
    description: "",
    author: "",
    year: String(new Date().getFullYear()),
    pages: "",
    field: "Computer Science",
    publicAccess: true,
    file: null,
  });

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await resourcesList({ page: p, size: 20, q: query || undefined });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load resources.");
      } finally {
        setLoading(false);
      }
    },
    [q]
  );

  useEffect(() => {
    load(0, "");
  }, []);

  const handleQuickDropUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", file.name.replace(/\.[^.]+$/, "") || file.name);
      fd.append("publicAccess", "true");
      fd.append("file", file);
      await resourcesUpload(fd);
      toast(`Uploaded "${file.name}" to library.`, "ok");
      load(0, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upload failed.", "err");
    } finally {
      setUploading(false);
    }
  };

  const handleUploadSubmit = async () => {
    if (!form.title.trim()) {
      toast("Please enter a resource title.", "err");
      return;
    }
    if (!form.file) {
      toast("Please choose a file to upload.", "err");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title.trim());
      if (form.description.trim()) fd.append("description", form.description.trim());
      fd.append("publicAccess", String(form.publicAccess));
      if (form.author.trim()) fd.append("author", form.author.trim());
      if (form.year.trim() && !isNaN(Number(form.year))) fd.append("year", form.year.trim());
      if (form.pages.trim() && !isNaN(Number(form.pages))) fd.append("pages", form.pages.trim());
      if (form.field.trim()) fd.append("field", form.field.trim());
      fd.append("file", form.file);

      await resourcesUpload(fd);
      toast("Resource uploaded to library.", "ok");
      setUploadOpen(false);
      setForm({
        title: "",
        description: "",
        author: "",
        year: String(new Date().getFullYear()),
        pages: "",
        field: "Computer Science",
        publicAccess: true,
        file: null,
      });
      load(0, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upload failed.", "err");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await resourcesDelete(deleteTarget.id);
      toast(`Deleted resource "${deleteTarget.title}".`, "info");
      setDeleteTarget(null);
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to delete resource.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Resources &amp; media library</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} catalogued files, datasets, and documents
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <FilterInput
            placeholder="Search library..."
            value={q}
            onChange={(val) => {
              setQ(val);
              load(0, val);
            }}
          />
          <PillButton variant="accent" withIcon={false} onClick={() => setUploadOpen(true)}>
            <span className="inline-flex items-center gap-1.5">
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              Upload resource
            </span>
          </PillButton>
        </div>
      </header>

      {/* Quick Drag-and-Drop Dropzone (merged from legacy Media Library) */}
      <div
        className="mt-4 cursor-pointer rounded-2xl border border-dashed border-[var(--rule-strong)] bg-[var(--paper)] px-5 py-4 text-center transition-colors hover:border-[var(--oxford)]"
        onClick={() => quickFileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) handleQuickDropUpload(f);
        }}
      >
        <input
          ref={quickFileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleQuickDropUpload(f);
            e.target.value = "";
          }}
        />
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--ink-soft)]">
          <Upload className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
          <span className="font-semibold text-[var(--ink)]">
            {uploading ? "Uploading file..." : "Quick upload: drop a PDF, dataset, or slide deck here"}
          </span>
          <span>or click to browse</span>
        </div>
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page, q)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No resources yet.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={`#/resources/${r.id}`}
                    className="min-w-0 text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
                  >
                    {r.title}
                  </a>
                  <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink-soft)]">
                    {r.resourceType ?? "FILE"}
                  </span>
                </div>
                <div className="font-mono text-xs text-[var(--ink-soft)]">
                  {[r.author, r.year, r.field].filter(Boolean).join(" · ") || "General archive"}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => triggerResourceDownload(r, toast)}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                  >
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(r)}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)]"
                  >
                    Delete
                  </button>
                  <a
                    href={`#/resources/${r.id}`}
                    className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]"
                  >
                    View
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Title</th>
                  <th className="py-3 pr-3">Type</th>
                  <th className="py-3 pr-3">Author</th>
                  <th className="py-3 pr-3">Year</th>
                  <th className="py-3 pr-3">Field</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">
                      <a href={`#/resources/${r.id}`} className="hover:text-[var(--oxford)]">
                        {r.title}
                      </a>
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs text-[var(--ink-soft)]">
                      {r.resourceType ?? "FILE"}
                    </td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {r.author ?? "N/A"}
                    </td>
                    <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-soft)]">
                      {r.year ?? "N/A"}
                    </td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                      {r.field ?? "N/A"}
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => triggerResourceDownload(r, toast)}
                        className="mr-3 text-[var(--oxford)] hover:underline"
                      >
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="mr-3 text-[var(--oxblood)] hover:underline"
                      >
                        Delete
                      </button>
                      <a
                        href={`#/resources/${r.id}`}
                        className="text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        View
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p, q)} />}

      <ActionDrawer
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        kicker="Upload Resource"
        title="Add file to library"
        footer={
          <>
            <PillButton variant="ghost" withIcon={false} onClick={() => setUploadOpen(false)}>
              Cancel
            </PillButton>
            <PillButton
              variant="accent"
              withIcon={false}
              disabled={uploading}
              onClick={handleUploadSubmit}
            >
              {uploading ? "Uploading..." : "Upload file"}
            </PillButton>
          </>
        }
      >
        <DSection title="Metadata" index="01">
          <DField
            label="Title"
            required
            value={form.title}
            onChange={(t) => setForm({ ...form, title: t })}
            placeholder="Graduate Research Proposal Handbook"
          />
          <DGrid>
            <DField
              label="Author"
              value={form.author}
              onChange={(t) => setForm({ ...form, author: t })}
            />
            <DField
              label="Field"
              value={form.field}
              onChange={(t) => setForm({ ...form, field: t })}
              options={[
                "Computer Science",
                "Life Sciences",
                "Engineering",
                "Earth Sciences",
                "Humanities",
                "Social Sciences",
                "General",
              ]}
            />
          </DGrid>
          <DGrid>
            <DField
              label="Publication year"
              value={form.year}
              onChange={(t) => setForm({ ...form, year: t })}
              type="number"
            />
            <DField
              label="Page count (optional)"
              value={form.pages}
              onChange={(t) => setForm({ ...form, pages: t })}
              type="number"
            />
          </DGrid>
          <DField
            label="Description"
            value={form.description}
            onChange={(t) => setForm({ ...form, description: t })}
            textarea
          />
        </DSection>
        <DSection title="File & access" index="02">
          <div>
            <label
              htmlFor="admin-resource-file"
              className="block text-xs font-semibold text-[var(--ink)]"
            >
              Attachment file
            </label>
            <input
              id="admin-resource-file"
              type="file"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
              className="mt-2 block w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] p-3 text-xs text-[var(--ink)]"
            />
          </div>
          <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
            <span>Public access (downloadable without sign-in)</span>
            <input
              type="checkbox"
              checked={form.publicAccess}
              onChange={(e) => setForm({ ...form, publicAccess: e.target.checked })}
              className="h-4 w-4 accent-[var(--oxford)]"
            />
          </label>
        </DSection>
      </ActionDrawer>

      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete library resource?"
        body={
          <p className="!text-sm">
            Permanently remove <strong>{deleteTarget?.title}</strong> from the resource library?
          </p>
        }
        confirmLabel="Delete resource"
        danger
      />
    </BezelCard>
  );
}

// ─── Webinars (Create + Edit + fmtDateTimeRange) ──────────────────────────────

function WebinarsSection() {
  const toast = useToast();
  const [items, setItems] = useState<WebinarDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: WebinarDto }>({ open: false });

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await webinarsList({ page: p, size: 20 });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load webinars.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  const handleSave = async (v: Partial<WebinarDto>) => {
    if (!v.title?.trim()) {
      toast("Webinar title is required.", "err");
      return;
    }
    const isoLocal = toBackendLocalDateTime(v.scheduledAt);
    if (!isoLocal) {
      toast("Please choose a valid start date and time.", "err");
      return;
    }
    const payload: Partial<WebinarDto> = {
      title: v.title.trim(),
      description: v.description ?? "",
      scheduledAt: isoLocal,
      meetingLink: v.meetingLink ?? "",
      speakerAffiliation: v.speakerAffiliation ?? "",
      durationMinutes: v.durationMinutes ?? 60,
      imageUrl: drawer.editing?.imageUrl ?? undefined,
    };
    try {
      if (drawer.editing) {
        await webinarsUpdate(drawer.editing.id, payload);
        toast("Webinar updated.", "ok");
      } else {
        await webinarsCreate(payload);
        toast("Webinar scheduled.", "ok");
      }
      setDrawer({ open: false });
      load(page);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Webinars</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} scheduled sessions
          </p>
        </div>
        <PillButton variant="accent" withIcon={false} onClick={() => setDrawer({ open: true })}>
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Schedule webinar
          </span>
        </PillButton>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No webinars scheduled yet.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((w) => (
          <li
            key={w.id}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-[var(--ink)]">{w.title}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-soft)]">
                <span className="font-mono text-[11px] tabular-nums text-[var(--ink)]">
                  {w.scheduledAt ? fmtDateTimeRange(w.scheduledAt, w.durationMinutes) : "Unscheduled"}
                </span>
                {w.speakerAffiliation && <span>· {w.speakerAffiliation}</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 font-mono text-[11px] font-medium text-[var(--ink-soft)]">
                {w.status ?? "SCHEDULED"}
              </span>
              <button
                type="button"
                onClick={() => setDrawer({ open: true, editing: w })}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
              >
                <Pencil className="h-3 w-3" strokeWidth={1.75} />
                <span>Edit</span>
              </button>
              <a
                href={`#/webinars/${w.id}`}
                className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
              >
                View
              </a>
            </div>
          </li>
        ))}
      </ul>

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

      <WebinarDrawer
        open={drawer.open}
        editing={drawer.editing}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
      />
    </BezelCard>
  );
}

function WebinarDrawer({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: WebinarDto;
  onClose: () => void;
  onSave: (v: Partial<WebinarDto>) => void;
}) {
  const [v, setV] = useState<Partial<WebinarDto>>({
    title: "",
    description: "",
    scheduledAt: "",
    meetingLink: "",
    speakerAffiliation: "",
    durationMinutes: 60,
  });

  useEffect(() => {
    if (editing) {
      setV({
        title: editing.title,
        description: editing.description ?? "",
        scheduledAt: toDateTimeLocalInput(editing.scheduledAt),
        meetingLink: editing.meetingLink ?? "",
        speakerAffiliation: editing.speakerAffiliation ?? "",
        durationMinutes: editing.durationMinutes ?? 60,
      });
    } else if (open) {
      setV({
        title: "",
        description: "",
        scheduledAt: "",
        meetingLink: "",
        speakerAffiliation: "",
        durationMinutes: 60,
      });
    }
  }, [open, editing?.id]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit Webinar" : "New Webinar"}
      title={editing ? "Edit webinar" : "Schedule a webinar"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton variant="accent" withIcon={false} onClick={() => onSave(v)}>
            {editing ? "Save changes" : "Schedule webinar"}
          </PillButton>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField
          label="Title"
          required
          value={v.title ?? ""}
          onChange={(t) => setV({ ...v, title: t })}
        />
        <DField
          label="Speaker affiliation"
          value={v.speakerAffiliation ?? ""}
          onChange={(t) => setV({ ...v, speakerAffiliation: t })}
        />
      </DSection>
      <DSection title="Schedule" index="02">
        <DGrid>
          <DField
            label="Date & start time"
            type="datetime-local"
            required
            value={v.scheduledAt ?? ""}
            onChange={(t) => setV({ ...v, scheduledAt: t })}
          />
          <DField
            label="Duration (minutes)"
            value={String(v.durationMinutes ?? 60)}
            onChange={(t) => setV({ ...v, durationMinutes: parseInt(t, 10) || 60 })}
            type="number"
          />
        </DGrid>
        <DField
          label="Meeting link"
          type="url"
          value={v.meetingLink ?? ""}
          onChange={(t) => setV({ ...v, meetingLink: t })}
          placeholder="https://zoom.us/..."
        />
      </DSection>
      <DSection title="Overview" index="03">
        <DField
          label="Description"
          value={v.description ?? ""}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
        />
      </DSection>
    </ActionDrawer>
  );
}

// ─── Forums (Singular/Plural + Delete Moderation) ─────────────────────────────

function ForumsSection() {
  const toast = useToast();
  const [items, setItems] = useState<ForumThreadDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ForumThreadDto | null>(null);

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await forumThreadsList({ page: p, size: 20, q: query || undefined });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load forum threads.");
      } finally {
        setLoading(false);
      }
    },
    [q]
  );

  useEffect(() => {
    load(0, "");
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await forumThreadsDelete(deleteTarget.id);
      toast(`Deleted thread "${deleteTarget.title}".`, "info");
      setDeleteTarget(null);
      load(page, q);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to delete thread.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Forum threads</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} community discussions
          </p>
        </div>
        <FilterInput
          placeholder="Search threads..."
          value={q}
          onChange={(val) => {
            setQ(val);
            load(0, val);
          }}
        />
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page, q)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No threads found.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((t) => {
          const replyText =
            t.replyCount != null
              ? `${t.replyCount} ${t.replyCount === 1 ? "reply" : "replies"}`
              : null;
          return (
            <li
              key={t.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-[var(--ink)]">{t.title}</div>
                <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                  {[t.author?.fullName, t.category, replyText, safeDate(t.createdAt)]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`#/forums/${t.id}`}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                >
                  Open thread
                </a>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(t)}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)] hover:border-[var(--oxblood)]"
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p, q)} />}

      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete forum thread?"
        body={
          <p className="!text-sm">
            Remove <strong>{deleteTarget?.title}</strong> and all nested replies?
          </p>
        }
        confirmLabel="Delete thread"
        danger
      />
    </BezelCard>
  );
}

// ─── FAQs Management ──────────────────────────────────────────────────────────

function FaqsSection() {
  const toast = useToast();
  const [items, setItems] = useState<FaqDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: FaqDto }>({ open: false });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await faqsList();
      setItems(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load FAQs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (form: { question: string; answer: string; active: boolean }) => {
    if (!form.question.trim() || !form.answer.trim()) {
      toast("Question and answer are both required.", "err");
      return;
    }
    setSaving(true);
    try {
      if (drawer.editing) {
        await faqsUpdate(drawer.editing.id, {
          question: form.question.trim(),
          answer: form.answer.trim(),
          active: form.active,
        });
        toast("FAQ updated.", "ok");
      } else {
        await faqsCreate({
          question: form.question.trim(),
          answer: form.answer.trim(),
        });
        toast("FAQ created.", "ok");
      }
      setDrawer({ open: false });
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to save FAQ.", "err");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (faq: FaqDto) => {
    try {
      const nextActive = faq.active === false;
      await faqsUpdate(faq.id, {
        question: faq.question,
        answer: faq.answer,
        active: nextActive,
      });
      toast(nextActive ? "FAQ published." : "FAQ hidden.", "ok");
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to update FAQ status.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">FAQ management</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Create, edit, and publish help entries displayed on the public FAQ page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PillLink href="#/faq" variant="ghost">
            View public FAQ
          </PillLink>
          <PillButton variant="accent" withIcon={false} onClick={() => setDrawer({ open: true })}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              New FAQ
            </span>
          </PillButton>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={load} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
          No FAQs published yet. Create your first entry above.
        </p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((faq) => {
          const isActive = faq.active !== false;
          return (
            <li
              key={faq.id}
              className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--ink)]">{faq.question}</div>
                <p className="mt-1.5 !text-xs !leading-relaxed text-[var(--ink-soft)]">
                  {faq.answer}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={statusPillStyle(isActive ? "ACTIVE" : "CLOSED")}
                >
                  {isActive ? "Published" : "Hidden"}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawer({ open: true, editing: faq })}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(faq)}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                >
                  {isActive ? "Hide" : "Publish"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <FaqDrawer
        open={drawer.open}
        editing={drawer.editing}
        saving={saving}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
      />
    </BezelCard>
  );
}

function FaqDrawer({
  open,
  editing,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: FaqDto;
  saving: boolean;
  onClose: () => void;
  onSave: (form: { question: string; answer: string; active: boolean }) => void;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (editing) {
      setQuestion(editing.question);
      setAnswer(editing.answer);
      setActive(editing.active !== false);
    } else {
      setQuestion("");
      setAnswer("");
      setActive(true);
    }
  }, [open, editing?.id]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit FAQ" : "New FAQ"}
      title={editing ? "Update FAQ entry" : "Create FAQ entry"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton
            variant="accent"
            withIcon={false}
            disabled={saving}
            onClick={() => onSave({ question, answer, active })}
          >
            {saving ? "Saving..." : editing ? "Save changes" : "Publish FAQ"}
          </PillButton>
        </>
      }
    >
      <DSection title="FAQ content" index="01">
        <DField
          label="Question"
          required
          value={question}
          onChange={setQuestion}
          placeholder="How do I unlock direct messaging with a professor?"
        />
        <DField
          label="Answer"
          required
          value={answer}
          onChange={setAnswer}
          textarea
          placeholder="Write a clear, concise answer for platform visitors..."
        />
        <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
          <span>Visible on public FAQ page</span>
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-[var(--oxford)]"
          />
        </label>
      </DSection>
    </ActionDrawer>
  );
}

// ─── Users & Roles (u.suspended fix + Role Drawer + Delete + Mobile Cards) ────

function UsersSection({ currentUserId }: { currentUserId?: number }) {
  const toast = useToast();
  const [items, setItems] = useState<UserDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [unis, setUnis] = useState<UniversityDto[]>([]);

  const [confirmSuspend, setConfirmSuspend] = useState<{ user: UserDto; suspend: boolean } | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<UserDto | null>(null);
  const [roleDrawerUser, setRoleDrawerUser] = useState<UserDto | null>(null);
  const [actioning, setActioning] = useState(false);

  const load = useCallback(
    async (p = 0, query = q, role = roleFilter) => {
      setLoading(true);
      setError("");
      try {
        const data = await usersList({
          page: p,
          size: 20,
          q: query || undefined,
          role: role === "ALL" ? undefined : role,
        });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load users.");
      } finally {
        setLoading(false);
      }
    },
    [q, roleFilter]
  );

  useEffect(() => {
    load(0, "", "ALL");
    universitiesList({ size: 100, includeArchived: true })
      .then((d) => setUnis(d.content))
      .catch(() => {});
  }, []);

  const doSuspend = async () => {
    if (!confirmSuspend) return;
    setActioning(true);
    try {
      await usersPatchStatus(confirmSuspend.user.id, confirmSuspend.suspend);
      toast(
        confirmSuspend.suspend ? "User suspended." : "User re-enabled.",
        confirmSuspend.suspend ? "info" : "ok"
      );
      setConfirmSuspend(null);
      load(page, q, roleFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed.", "err");
    } finally {
      setActioning(false);
    }
  };

  const doDelete = async () => {
    if (!confirmDelete) return;
    setActioning(true);
    try {
      await usersDelete(confirmDelete.id);
      toast(`Deleted user "${confirmDelete.fullName}".`, "info");
      setConfirmDelete(null);
      load(page, q, roleFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Delete failed.", "err");
    } finally {
      setActioning(false);
    }
  };

  const handleSaveRoles = async (
    userId: number,
    roles: string[],
    representedUniversityId: number | null
  ) => {
    if (roles.length === 0) {
      toast("Select at least one role.", "err");
      return;
    }
    setActioning(true);
    try {
      await usersPatchRoles(userId, { roles, representedUniversityId });
      toast("User roles updated.", "ok");
      setRoleDrawerUser(null);
      load(page, q, roleFilter);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to update roles.", "err");
    } finally {
      setActioning(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Users &amp; roles</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} registered accounts
          </p>
        </div>
        <FilterInput
          placeholder="Search name or email..."
          value={q}
          onChange={(val) => {
            setQ(val);
            load(0, val, roleFilter);
          }}
        />
      </header>

      {/* Server-side Role Filter Pills */}
      <div className="mt-4">
        <ScrollableTabRow ariaLabel="Filter users by role">
          {["ALL", ...ALL_ROLES].map((r) => {
            const active = roleFilter === r;
            return (
              <button
                key={r}
                type="button"
                data-active={active ? "true" : undefined}
                onClick={() => {
                  setRoleFilter(r);
                  load(0, q, r);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--oxford)] text-white"
                    : "border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                {r === "ALL" ? "All roles" : r}
              </button>
            );
          })}
        </ScrollableTabRow>
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && (
        <ErrorRetry message={error} onRetry={() => load(page, q, roleFilter)} />
      )}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No users found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Mobile <768px 3-Row Academic Record Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {items.map((u) => {
              const isSuspended = Boolean(u.suspended);
              const isSelf = currentUserId != null && u.id === currentUserId;
              const statusText = isSuspended
                ? "Suspended"
                : u.enabled === false
                ? "Disabled"
                : "Active";
              return (
                <div
                  key={u.id}
                  className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--ink)]">
                        {u.fullName}
                      </div>
                      <div className="truncate text-xs text-[var(--ink-soft)]">{u.email}</div>
                    </div>
                    <span
                      className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={statusPillStyle(isSuspended ? "SUSPENDED" : "ACTIVE")}
                    >
                      {statusText}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--ink-soft)]">
                    {u.roles.join(", ")}
                    {u.representedUniversityName ? ` (${u.representedUniversityName})` : ""} · Joined{" "}
                    {safeDate(u.createdAt)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setRoleDrawerUser(u)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]"
                    >
                      <UserCog className="h-3 w-3" strokeWidth={1.75} />
                      <span>Roles</span>
                    </button>
                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmSuspend({ user: u, suspend: !isSuspended })}
                          className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold"
                          style={{ color: isSuspended ? "var(--moss)" : "var(--oxblood)" }}
                        >
                          {isSuspended ? "Enable" : "Suspend"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(u)}
                          className="rounded-full border border-[var(--rule)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)]"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop md+ Table */}
          <div className="mt-4 hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                  <th className="py-3 pr-3">Name &amp; email</th>
                  <th className="py-3 pr-3">Roles</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 pr-3">Joined</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rule)]">
                {items.map((u) => {
                  const isSuspended = Boolean(u.suspended);
                  const isSelf = currentUserId != null && u.id === currentUserId;
                  const statusText = isSuspended
                    ? "Suspended"
                    : u.enabled === false
                    ? "Disabled"
                    : "Active";
                  return (
                    <tr key={u.id}>
                      <td className="py-3.5 pr-3">
                        <div className="font-semibold text-[var(--ink)]">{u.fullName}</div>
                        <div className="text-xs text-[var(--ink-soft)]">{u.email}</div>
                      </td>
                      <td className="py-3.5 pr-3">
                        <div className="font-mono text-xs font-medium text-[var(--oxford)]">
                          {u.roles.join(", ")}
                        </div>
                        {u.representedUniversityName && (
                          <div className="text-[11px] text-[var(--ink-faint)]">
                            Rep: {u.representedUniversityName}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={statusPillStyle(isSuspended ? "SUSPENDED" : "ACTIVE")}
                        >
                          {statusText}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 font-mono text-xs tabular-nums text-[var(--ink-faint)]">
                        {safeDate(u.createdAt)}
                      </td>
                      <td className="py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setRoleDrawerUser(u)}
                          className="mr-3 text-[var(--oxford)] hover:underline"
                        >
                          Roles
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmSuspend({ user: u, suspend: !isSuspended })
                              }
                              className="mr-3 hover:underline"
                              style={{ color: isSuspended ? "var(--moss)" : "var(--oxblood)" }}
                            >
                              {isSuspended ? "Enable" : "Suspend"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(u)}
                              className="text-[var(--oxblood)] hover:underline"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {total > 20 && (
        <Pagination page={page} total={total} onChange={(p) => load(p, q, roleFilter)} />
      )}

      <RoleAssignmentDrawer
        user={roleDrawerUser}
        unis={unis}
        saving={actioning}
        onClose={() => setRoleDrawerUser(null)}
        onSave={handleSaveRoles}
      />

      <Confirm
        open={!!confirmSuspend}
        onClose={() => setConfirmSuspend(null)}
        onConfirm={doSuspend}
        title={
          confirmSuspend?.suspend
            ? `Suspend ${confirmSuspend.user.fullName}?`
            : `Enable ${confirmSuspend?.user.fullName}?`
        }
        body={
          confirmSuspend?.suspend
            ? "This account will be locked out of sign-in immediately."
            : "This account will be restored to active status."
        }
        confirmLabel={
          actioning ? "Updating..." : confirmSuspend?.suspend ? "Suspend user" : "Enable user"
        }
        danger={!!confirmSuspend?.suspend}
      />

      <Confirm
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={doDelete}
        title={`Delete ${confirmDelete?.fullName}?`}
        body="This permanently removes the user account and associated tokens. This cannot be undone."
        confirmLabel={actioning ? "Deleting..." : "Delete user"}
        danger
      />
    </BezelCard>
  );
}

function RoleAssignmentDrawer({
  user,
  unis,
  saving,
  onClose,
  onSave,
}: {
  user: UserDto | null;
  unis: UniversityDto[];
  saving: boolean;
  onClose: () => void;
  onSave: (userId: number, roles: string[], representedUniversityId: number | null) => void;
}) {
  const [roles, setRoles] = useState<string[]>([]);
  const [repUniId, setRepUniId] = useState<number | null>(null);

  useEffect(() => {
    if (user) {
      setRoles(user.roles ?? []);
      setRepUniId(user.representedUniversityId ?? null);
    }
  }, [user]);

  const toggleRole = (role: string) => {
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const hasRep = roles.includes("UNIVERSITY_REP");

  return (
    <ActionDrawer
      open={user !== null}
      onClose={onClose}
      kicker="Role Assignment"
      title={user ? user.fullName : "Manage roles"}
      footer={
        <>
          <PillButton variant="ghost" withIcon={false} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton
            variant="accent"
            withIcon={false}
            disabled={saving || !user}
            onClick={() => user && onSave(user.id, roles, hasRep ? repUniId : null)}
          >
            {saving ? "Saving..." : "Save roles"}
          </PillButton>
        </>
      }
    >
      {user && (
        <>
          <DSection title="Assigned roles" index="01">
            <p className="!text-xs text-[var(--ink-soft)]">
              Account: <strong className="text-[var(--ink)]">{user.email}</strong>
            </p>
            <div className="space-y-2">
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm font-medium text-[var(--ink)]"
                >
                  <span className="font-mono text-xs font-semibold">{role}</span>
                  <input
                    type="checkbox"
                    checked={roles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="h-4 w-4 accent-[var(--oxford)]"
                  />
                </label>
              ))}
            </div>
          </DSection>

          {hasRep && (
            <DSection title="Represented institution" index="02">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-role-rep-uni"
                  className="block text-[13px] font-medium text-[var(--ink-soft)]"
                >
                  Assigned university for UNIVERSITY_REP
                </label>
                <select
                  id="admin-role-rep-uni"
                  value={repUniId ?? ""}
                  onChange={(e) =>
                    setRepUniId(e.target.value ? parseInt(e.target.value, 10) : null)
                  }
                  className="w-full rounded-xl bg-[var(--paper)] px-3.5 py-2.5 text-[16px] sm:text-sm text-[var(--ink)] ring-1 ring-[var(--rule-strong)] focus:outline-none focus:ring-2 focus:ring-[var(--oxford)]"
                >
                  <option value="">Unassigned</option>
                  {unis.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.country})
                    </option>
                  ))}
                </select>
              </div>
            </DSection>
          )}
        </>
      )}
    </ActionDrawer>
  );
}

// ─── Contact Inbox (NEW -> IN_PROGRESS -> RESOLVED Status Workflow) ───────────

function LettersSection() {
  const toast = useToast();
  const [items, setItems] = useState<ContactMessageDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "NEW" | "IN_PROGRESS" | "RESOLVED">(
    "ALL"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<ContactMessageDto | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await contactList({ page: p, size: 20 });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load contact messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  const updateStatus = async (
    msg: ContactMessageDto,
    nextStatus: "NEW" | "IN_PROGRESS" | "RESOLVED"
  ) => {
    if (msg.id == null) return;
    setUpdatingId(msg.id);
    try {
      const updated = await contactPatchStatus(msg.id, nextStatus);
      setItems((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, status: updated.status ?? nextStatus } : m))
      );
      setOpen((prev) =>
        prev && prev.id === msg.id ? { ...prev, status: updated.status ?? nextStatus } : prev
      );
      toast(`Message marked ${statusLabel(nextStatus).toLowerCase()}.`, "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to update message status.", "err");
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered =
    statusFilter === "ALL"
      ? items
      : items.filter((m) => (m.status ?? "NEW") === statusFilter);

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="serif !text-xl font-medium text-[var(--ink)]">Contact inbox</h2>
          <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
            {total} messages received
          </p>
        </div>
      </header>

      <div className="mt-4">
        <ScrollableTabRow ariaLabel="Filter contact messages by status">
          {(
            [
              ["ALL", "All"],
              ["NEW", "New"],
              ["IN_PROGRESS", "In progress"],
              ["RESOLVED", "Resolved"],
            ] as const
          ).map(([val, label]) => {
            const active = statusFilter === val;
            return (
              <button
                key={val}
                type="button"
                data-active={active ? "true" : undefined}
                onClick={() => setStatusFilter(val)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--oxford)] text-white"
                    : "border border-[var(--rule)] bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </ScrollableTabRow>
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && filtered.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
          No contact messages match this filter.
        </p>
      )}

      <ul className="mt-3 divide-y divide-[var(--rule)]">
        {filtered.map((m, i) => {
          const st = (m.status ?? "NEW") as "NEW" | "IN_PROGRESS" | "RESOLVED";
          return (
            <li
              key={m.id ?? i}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <button
                type="button"
                onClick={() => setOpen(m)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-sm font-semibold text-[var(--ink)]">
                  {m.name}: {m.subject}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[var(--ink-soft)]">
                  {m.email} · {safeDate(m.createdAt)}
                </div>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={statusPillStyle(st)}
                >
                  {statusLabel(st)}
                </span>
                {st === "NEW" && m.id != null && (
                  <button
                    type="button"
                    disabled={updatingId === m.id}
                    onClick={() => updateStatus(m, "IN_PROGRESS")}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)]"
                  >
                    Start
                  </button>
                )}
                {st !== "RESOLVED" && m.id != null && (
                  <button
                    type="button"
                    disabled={updatingId === m.id}
                    onClick={() => updateStatus(m, "RESOLVED")}
                    className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--moss)] hover:border-[var(--moss)]"
                  >
                    Resolve
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(m)}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                >
                  Read
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

      <ActionDrawer
        open={!!open}
        onClose={() => setOpen(null)}
        kicker={open ? `${open.name} · ${statusLabel(open.status ?? "NEW")}` : ""}
        title={open?.subject ?? "(no subject)"}
        footer={
          open && (
            <>
              <PillButton variant="ghost" withIcon={false} onClick={() => setOpen(null)}>
                Close
              </PillButton>
              {open.id != null && (open.status ?? "NEW") !== "IN_PROGRESS" && (
                <PillButton
                  variant="ghost"
                  withIcon={false}
                  disabled={updatingId === open.id}
                  onClick={() => updateStatus(open, "IN_PROGRESS")}
                >
                  Mark in progress
                </PillButton>
              )}
              {open.id != null && (open.status ?? "NEW") !== "RESOLVED" ? (
                <PillButton
                  variant="accent"
                  withIcon={false}
                  disabled={updatingId === open.id}
                  onClick={() => updateStatus(open, "RESOLVED")}
                >
                  Mark resolved
                </PillButton>
              ) : (
                open.id != null && (
                  <PillButton
                    variant="ghost"
                    withIcon={false}
                    disabled={updatingId === open.id}
                    onClick={() => updateStatus(open, "NEW")}
                  >
                    Reopen
                  </PillButton>
                )
              )}
            </>
          )
        }
      >
        {open && (
          <>
            <DSection title="Sender" index="01">
              <dl className="divide-y divide-[var(--rule)] text-sm">
                {[
                  ["From", open.name],
                  ["Email", open.email],
                  ["Status", statusLabel(open.status ?? "NEW")],
                  ["Date", safeDate(open.createdAt)],
                ].map(([k, vv]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-[var(--ink-faint)]">{k}</dt>
                    <dd className="text-right font-medium text-[var(--ink)]">{vv}</dd>
                  </div>
                ))}
              </dl>
            </DSection>
            <DSection title="Message" index="02">
              <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                {open.message}
              </p>
            </DSection>
          </>
        )}
      </ActionDrawer>
    </BezelCard>
  );
}

// ─── Audit & Governance (#/admin/audit & #/admin/settings alias) ──────────────

function AuditGovernanceSection() {
  const toast = useToast();
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await adminGetAuditLogs({ page: p, size: 20 });
      setLogs(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  const handlePurgeTestUsers = async () => {
    setPurging(true);
    try {
      const res = await adminPurgeTestUsers();
      const count = res?.deletedUsers ?? 0;
      toast(
        count > 0
          ? `Purged ${count} E2E test ${count === 1 ? "account" : "accounts"}.`
          : "No E2E test accounts found to purge.",
        count > 0 ? "ok" : "info"
      );
      setConfirmPurge(false);
      load(0);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Purge request failed.", "err");
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Governance Maintenance Card */}
      <BezelCard innerClassName="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="serif !text-xl font-medium text-[var(--ink)]">
              Governance &amp; hygiene tools
            </h2>
            <p className="mt-1 max-w-[58ch] !text-xs text-[var(--ink-soft)]">
              Keep production accounts clean by purging automated E2E test accounts (<code className="font-mono text-[var(--ink)]">e2e.*</code>) and auditing every administrative action below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PillLink href="#/admin/faqs" variant="ghost">
              Manage FAQs
            </PillLink>
            <PillButton
              variant="accent"
              withIcon={false}
              disabled={purging}
              onClick={() => setConfirmPurge(true)}
            >
              <span className="inline-flex items-center gap-1.5">
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                {purging ? "Purging..." : "Purge E2E test accounts"}
              </span>
            </PillButton>
          </div>
        </div>
      </BezelCard>

      {/* Paginated Audit Trail */}
      <BezelCard>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <div>
            <h2 className="serif !text-xl font-medium text-[var(--ink)]">Platform audit log</h2>
            <p className="mt-0.5 font-mono !text-xs tabular-nums text-[var(--ink-soft)]">
              {total} recorded governance events
            </p>
          </div>
        </header>

        {loading && <Skeleton lines={5} />}
        {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
        {!loading && !error && logs.length === 0 && (
          <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
            No audit events recorded yet.
          </p>
        )}

        {!loading && !error && logs.length > 0 && (
          <>
            {/* Mobile <768px 3-Row Academic Record Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {logs.map((a, idx) => (
                <div
                  key={a.id ?? idx}
                  className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--ink)]">
                      {a.action ?? "Action"}
                    </span>
                    {a.entityType && (
                      <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-mono text-[10.5px] text-[var(--ink-soft)]">
                        {a.entityType}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs text-[var(--ink-soft)]">
                    Actor: {a.actorName ?? "System"} · {safeDate(a.createdAt)}
                  </div>
                  {a.details && (
                    <div className="text-xs text-[var(--ink-soft)] break-words">{a.details}</div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop md+ Table */}
            <div className="mt-4 hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                    <th className="py-3 pr-3">Action</th>
                    <th className="py-3 pr-3">Entity</th>
                    <th className="py-3 pr-3">Actor</th>
                    <th className="py-3 pr-3">Details</th>
                    <th className="py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rule)]">
                  {logs.map((a, idx) => (
                    <tr key={a.id ?? idx}>
                      <td className="py-3.5 pr-3 font-mono text-xs font-semibold text-[var(--ink)]">
                        {a.action ?? "Action"}
                      </td>
                      <td className="py-3.5 pr-3 font-mono text-xs text-[var(--oxford)]">
                        {a.entityType ? `${a.entityType}${a.entityId ? ` #${a.entityId}` : ""}` : "N/A"}
                      </td>
                      <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                        {a.actorName ?? "System"}
                      </td>
                      <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                        {a.details || "N/A"}
                      </td>
                      <td className="py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ink-faint)]">
                        {safeDate(a.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}
      </BezelCard>

      <Confirm
        open={confirmPurge}
        onClose={() => setConfirmPurge(false)}
        onConfirm={handlePurgeTestUsers}
        title="Purge all E2E test accounts?"
        body="This calls DELETE /admin/test-users to remove automated test accounts (such as e2e.* addresses) without touching real or seeded demo users."
        confirmLabel={purging ? "Purging..." : "Purge test accounts"}
        danger
      />
    </div>
  );
}

// ─── Shared Controls ──────────────────────────────────────────────────────────

function FilterInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-2">
      <Search className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-40 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
      />
    </div>
  );
}

function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (p: number) => void;
}) {
  const totalPages = Math.ceil(total / 20);
  return (
    <div className="mt-5 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-xs">
      <PillButton
        variant="ghost"
        withIcon={false}
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </PillButton>
      <span className="font-mono text-[var(--ink-soft)] tabular-nums">
        Page {page + 1} of {totalPages}
      </span>
      <PillButton
        variant="ghost"
        withIcon={false}
        disabled={(page + 1) * 20 >= total}
        onClick={() => onChange(page + 1)}
      >
        Next
      </PillButton>
    </div>
  );
}

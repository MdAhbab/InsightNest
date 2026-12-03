import { useCallback, useEffect, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Microscope,
  Plus,
  Search,
  Settings as SettingsIcon,
  Upload,
  Users,
} from "lucide-react";
import { useRouter } from "../router";
import { SplitFlap } from "../components/SplitFlap";
import { InsightChart } from "../components/AcademicInsights";
import { ActionDrawer, Confirm, DField, DGrid, DSection } from "../components/ActionDrawer";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { ApiError } from "../api/client";
import { fmtDate, fmtMoney, statusLabel } from "../api/format";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import {
  adminGetStats,
  adminGetAuditLogs,
  universitiesList,
  universitiesCreate,
  universitiesUpdate,
  programsList,
  programsCreate,
  programsUpdate,
  programApplicationsAll,
  programApplicationReview,
  scholarshipsList,
  scholarshipsCreate,
  scholarshipsUpdate,
  scholarshipApplicationsAll,
  scholarshipApplicationReview,
  researchList,
  resourcesList,
  resourcesUpload,
  resourceDownload,
  resourceDownloadUrl,
  webinarsList,
  webinarsCreate,
  forumThreadsList,
  faqsList,
  faqsCreate,
  faqsUpdate,
  usersList,
  usersPatchStatus,
  contactList,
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

const NAV = [
  { k: "overview", label: "Overview", Icon: LayoutDashboard },
  { k: "applications", label: "Applications", Icon: ClipboardCheck },
  { k: "universities", label: "Universities", Icon: Building2 },
  { k: "programs", label: "Programmes", Icon: GraduationCap },
  { k: "scholarships", label: "Scholarships", Icon: Award },
  { k: "research", label: "Research", Icon: Microscope },
  { k: "resources", label: "Resources", Icon: BookOpen },
  { k: "webinars", label: "Webinars", Icon: Calendar },
  { k: "forums", label: "Forums", Icon: MessageSquare },
  { k: "faqs", label: "FAQs", Icon: HelpCircle },
  { k: "users", label: "Users & roles", Icon: Users },
  { k: "media", label: "Media library", Icon: FolderOpen },
  { k: "letters", label: "Contact inbox", Icon: Mail },
  { k: "settings", label: "Settings", Icon: SettingsIcon },
] as const;

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Not listed";
}

function safeMoney(amount?: number | null, currency?: string | null): string {
  return amount != null ? fmtMoney(amount, currency) : "Not listed";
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
  if (status === "APPROVED" || status === "ACTIVE" || status === "OPEN") {
    return {
      color: "var(--moss)",
      background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
    };
  }
  if (status === "REJECTED" || status === "SUSPENDED" || status === "CLOSED") {
    return {
      color: "var(--oxblood)",
      background: "color-mix(in srgb, var(--oxblood) 12%, var(--paper-raised))",
    };
  }
  if (status === "NEEDS_INFO") {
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
  const section = params.section ?? "overview";

  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-24 sm:px-8 md:pt-28">
      <header className="pb-8">
        <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
          Platform Administration
        </span>
        <h1 className="mt-3 !text-[clamp(2rem,4vw,3.1rem)] !font-bold !leading-[1.08] text-[var(--ink)]">
          Admin operations.
        </h1>
        <p className="mt-2 max-w-[58ch] !text-sm text-[var(--ink-soft)] sm:!text-base">
          Manage the academic catalogue, review programme and scholarship applications, publish FAQs, and oversee accounts.
        </p>
      </header>

      <section className="grid grid-cols-12 gap-6 lg:gap-8">
        <aside className="sticky-rail col-span-12 space-y-5 lg:col-span-3">
          <BezelCard innerClassName="p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--paper-deep)] text-base font-bold text-[var(--oxford)]">
                {session.initial || "A"}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--ink)]">
                  {session.name || "Administrator"}
                </div>
                <div className="truncate text-xs text-[var(--ink-faint)]">System Admin</div>
              </div>
            </div>
          </BezelCard>

          {/* Mobile horizontal pills */}
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {NAV.map(({ k, label, Icon }) => {
              const active = k === section;
              return (
                <a
                  key={k}
                  href={`#/admin/${k}`}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all"
                  style={{
                    background: active ? "var(--ink)" : "var(--paper-raised)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                    boxShadow: active ? "none" : "inset 0 0 0 1px var(--rule-strong)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{label}</span>
                </a>
              );
            })}
          </div>

          {/* Desktop vertical nav */}
          <BezelCard className="hidden lg:block" innerClassName="p-2.5">
            <nav aria-label="Admin sections" className="space-y-0.5">
              {NAV.map(({ k, label, Icon }) => {
                const active = k === section;
                return (
                  <a
                    key={k}
                    href={`#/admin/${k}`}
                    className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors"
                    style={{
                      background: active
                        ? "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))"
                        : "transparent",
                      color: active ? "var(--oxford)" : "var(--ink-soft)",
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </a>
                );
              })}
            </nav>
          </BezelCard>
        </aside>

        <div className="col-span-12 lg:col-span-9">
          {section === "overview" && <Overview />}
          {section === "applications" && <ApplicationsSection />}
          {section === "universities" && <UniversitiesSection />}
          {section === "programs" && <ProgramsSection />}
          {section === "scholarships" && <ScholarshipsSection />}
          {section === "research" && <ResearchSection />}
          {section === "resources" && <ResourcesSection />}
          {section === "webinars" && <WebinarsSection />}
          {section === "forums" && <ForumsSection />}
          {section === "faqs" && <FaqsSection />}
          {section === "users" && <UsersSection />}
          {section === "media" && <MediaLibrary />}
          {section === "letters" && <LettersSection />}
          {section === "settings" && <Settings />}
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

  const tiles = stats
    ? [
        { l: "Total users", n: stats.users ?? 0, p: 2 },
        { l: "Programmes", n: stats.programs ?? 0, p: 2 },
        {
          l: "Pending review",
          n: (stats.pendingProgramApplications ?? 0) + (stats.pendingScholarshipApplications ?? 0),
          p: 2,
        },
        { l: "New messages", n: stats.newContactMessages ?? 0, p: 2 },
      ]
    : [];

  return (
    <div className="space-y-8">
      {loading && (
        <BezelCard>
          <Skeleton lines={3} />
        </BezelCard>
      )}
      {!loading && error && <ErrorRetry message={error} onRetry={load} />}

      {!loading && !error && stats && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {tiles.map((t) => (
            <BezelCard key={t.l} innerClassName="p-5">
              <div className="text-xs font-medium text-[var(--ink-soft)]">{t.l}</div>
              <div
                className="tabular mt-3 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl"
                style={{ lineHeight: 1 }}
              >
                <SplitFlap value={t.n} pad={t.p} />
              </div>
            </BezelCard>
          ))}
        </div>
      )}

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <InsightChart
          title="Academic catalogue"
          description="Current platform-wide catalogue records."
          data={[
            { label: "Universities", value: stats?.universities ?? 0 },
            { label: "Programs", value: stats?.programs ?? 0 },
            { label: "Scholarships", value: stats?.scholarships ?? 0 },
            { label: "Research projects", value: stats?.researchProjects ?? 0 },
            { label: "Resources", value: stats?.resources ?? 0 },
          ]}
          loading={loading}
          error={error}
          onRetry={load}
        />
        <InsightChart
          title="Attention needed"
          description="Pending actions across the platform."
          data={[
            { label: "Program applications", value: stats?.pendingProgramApplications ?? 0 },
            { label: "Scholarship applications", value: stats?.pendingScholarshipApplications ?? 0 },
            { label: "Collaboration requests", value: stats?.pendingJoinRequests ?? 0 },
            { label: "Contact messages", value: stats?.newContactMessages ?? 0 },
          ]}
          loading={loading}
          error={error}
          onRetry={load}
        />
      </div>

      <BezelCard>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <h2 className="!text-lg !font-bold text-[var(--ink)]">Recent audit activity</h2>
          <a
            href="#/admin/applications"
            className="text-xs font-semibold text-[var(--oxford)] hover:underline"
          >
            Review applications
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
                <span className="font-semibold text-[var(--ink)]">{a.action ?? "Action"}</span>
                {a.entityType && (
                  <span className="ml-2 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs text-[var(--ink-soft)]">
                    {a.entityType}
                  </span>
                )}
                <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                  Actor: {a.actorName ?? "System"}
                </div>
              </div>
              <span className="text-xs text-[var(--ink-faint)]">{safeDate(a.createdAt)}</span>
            </li>
          ))}
        </ul>
      </BezelCard>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {NAV.slice(1, 11).map(({ k, label, Icon }) => (
          <a key={k} href={`#/admin/${k}`} className="block">
            <BezelCard interactive innerClassName="p-4">
              <Icon className="h-5 w-5 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
              <div className="mt-3 text-sm font-semibold text-[var(--ink)]">{label}</div>
              <div className="mt-1 text-xs font-medium text-[var(--ink-faint)]">Manage</div>
            </BezelCard>
          </a>
        ))}
      </div>
    </div>
  );
}

// ─── Application Review (Program + Scholarship Applications) ──────────────────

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

  const load = useCallback(async (pPage = 0, sPage = 0) => {
    setLoading(true);
    setError("");
    try {
      const [pData, sData] = await Promise.all([
        programApplicationsAll({ page: pPage, size: 20 }),
        scholarshipApplicationsAll({ page: sPage, size: 20 }),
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
  }, []);

  useEffect(() => {
    load(0, 0);
  }, [load]);

  const handleReviewProgram = async (status: "APPROVED" | "REJECTED" | "NEEDS_INFO") => {
    if (!selectedProg) return;
    setSubmitting(true);
    try {
      await programApplicationReview(selectedProg.id, {
        status,
        notes: notes.trim() || undefined,
      });
      toast(`Programme application updated to ${statusLabel(status)}`, "ok");
      setSelectedProg(null);
      setNotes("");
      await load(progPage, scholPage);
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
      toast(`Scholarship application updated to ${statusLabel(status)}`, "ok");
      setSelectedSchol(null);
      setNotes("");
      await load(progPage, scholPage);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Review failed.", "err");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProg =
    statusFilter === "ALL" ? progApps : progApps.filter((a) => a.status === statusFilter);
  const filteredSchol =
    statusFilter === "ALL" ? scholApps : scholApps.filter((a) => a.status === statusFilter);

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Application review</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Approve, request info, or reject programme and scholarship applications live.
          </p>
        </div>

        <div className="inline-flex gap-1 rounded-full bg-[var(--paper-deep)] p-1">
          <button
            type="button"
            onClick={() => setKind("programs")}
            className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
            style={{
              background: kind === "programs" ? "var(--paper-raised)" : "transparent",
              color: kind === "programs" ? "var(--ink)" : "var(--ink-soft)",
              boxShadow: kind === "programs" ? "var(--bezel-shadow)" : "none",
            }}
          >
            Programmes ({progTotal})
          </button>
          <button
            type="button"
            onClick={() => setKind("scholarships")}
            className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
            style={{
              background: kind === "scholarships" ? "var(--paper-raised)" : "transparent",
              color: kind === "scholarships" ? "var(--ink)" : "var(--ink-soft)",
              boxShadow: kind === "scholarships" ? "var(--bezel-shadow)" : "none",
            }}
          >
            Scholarships ({scholTotal})
          </button>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["ALL", "All"],
            ["PENDING", "Pending"],
            ["NEEDS_INFO", "Needs info"],
            ["APPROVED", "Approved"],
            ["REJECTED", "Rejected"],
          ] as const
        ).map(([val, label]) => {
          const active = statusFilter === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className="rounded-full px-3 py-1 text-xs font-semibold transition-colors"
              style={{
                background: active ? "var(--ink)" : "var(--paper-deep)",
                color: active ? "var(--paper)" : "var(--ink-soft)",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(progPage, scholPage)} />}

      {!loading && !error && kind === "programs" && (
        <>
          {filteredProg.length === 0 ? (
            <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
              No programme applications match this filter.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--rule)]">
              {filteredProg.map((app) => (
                <li
                  key={app.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[var(--ink)]">
                      {app.learner?.fullName ?? `Applicant #${app.id}`} · {app.program.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                      Ref AP-{String(app.id).padStart(3, "0")} · Submitted {safeDate(app.createdAt)}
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
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProg(app);
                        setNotes(app.notes ?? "");
                      }}
                      className="rounded-full border border-[var(--rule-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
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
              onChange={(p) => load(p, scholPage)}
            />
          )}
        </>
      )}

      {!loading && !error && kind === "scholarships" && (
        <>
          {filteredSchol.length === 0 ? (
            <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
              No scholarship applications match this filter.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--rule)]">
              {filteredSchol.map((app) => (
                <li
                  key={app.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[var(--ink)]">
                      {app.learner?.fullName ?? `Applicant #${app.id}`} · {app.scholarship.title}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                      Ref SC-{String(app.id).padStart(3, "0")} · Submitted {safeDate(app.createdAt)}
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
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSchol(app);
                        setNotes(app.notes ?? "");
                      }}
                      className="rounded-full border border-[var(--rule-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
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
              onChange={(p) => load(progPage, p)}
            />
          )}
        </>
      )}

      {/* Program Application Review Drawer */}
      <ActionDrawer
        open={!!selectedProg}
        onClose={() => setSelectedProg(null)}
        kicker={selectedProg ? `Programme Application AP-${String(selectedProg.id).padStart(3, "0")}` : ""}
        title={selectedProg?.program.name ?? "Programme Application"}
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReviewProgram("REJECTED")}
              className="btn-ink btn-ghost"
              style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
            >
              <span>Reject</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReviewProgram("NEEDS_INFO")}
              className="btn-ink btn-ghost"
            >
              <span>Request info</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReviewProgram("APPROVED")}
              className="btn-ink btn-gold"
            >
              <span>{submitting ? "Saving..." : "Approve"}</span>
            </button>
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
            </DSection>
            {selectedProg.statementOfPurpose && (
              <DSection title="Statement of purpose" index="02">
                <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                  {selectedProg.statementOfPurpose}
                </p>
              </DSection>
            )}
            <DSection title="Review decision notes" index="03">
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
          selectedSchol ? `Scholarship Application SC-${String(selectedSchol.id).padStart(3, "0")}` : ""
        }
        title={selectedSchol?.scholarship.title ?? "Scholarship Application"}
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReviewScholarship("REJECTED")}
              className="btn-ink btn-ghost"
              style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
            >
              <span>Reject</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReviewScholarship("NEEDS_INFO")}
              className="btn-ink btn-ghost"
            >
              <span>Request info</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReviewScholarship("APPROVED")}
              className="btn-ink btn-gold"
            >
              <span>{submitting ? "Saving..." : "Approve"}</span>
            </button>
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
            </DSection>
            {selectedSchol.personalStatement && (
              <DSection title="Personal statement" index="02">
                <p className="whitespace-pre-wrap !text-sm !leading-relaxed text-[var(--ink-soft)]">
                  {selectedSchol.personalStatement}
                </p>
              </DSection>
            )}
            <DSection title="Review decision notes" index="03">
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

// ─── FAQs Management (Live faqsList, faqsCreate, faqsUpdate) ──────────────────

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
        toast("FAQ updated", "ok");
      } else {
        const createPayload: { question: string; answer: string; active?: boolean } = {
          question: form.question.trim(),
          answer: form.answer.trim(),
          active: form.active,
        };
        await faqsCreate(createPayload);
        toast("FAQ created", "ok");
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
      toast(nextActive ? "FAQ published" : "FAQ hidden", "ok");
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to update FAQ status.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">FAQ management</h2>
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
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave({ question, answer, active })}
            className="btn-ink btn-gold"
          >
            <span>{saving ? "Saving..." : editing ? "Save changes" : "Publish FAQ"}</span>
          </button>
        </>
      }
    >
      <DSection title="FAQ content" index="01">
        <DField
          label="Question"
          value={question}
          onChange={setQuestion}
          placeholder="How do I unlock direct messaging with a professor?"
        />
        <DField
          label="Answer"
          value={answer}
          onChange={setAnswer}
          textarea
          placeholder="Write a clear, concise answer for platform visitors..."
        />
        <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper-raised)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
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

// ─── Universities ─────────────────────────────────────────────────────────────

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
        const data = await universitiesList({ page: p, size: 20, q: query || undefined });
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
    load(0, q);
  }, []);

  const handleSave = async (v: Partial<UniversityDto>) => {
    try {
      if (drawer.editing) {
        await universitiesUpdate(drawer.editing.id, v);
        toast("University updated", "ok");
      } else {
        await universitiesCreate(v);
        toast("University created", "ok");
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
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Universities</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} total institutions</p>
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
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No universities found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="mt-4 overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[680px] text-left text-sm">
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
                    {u.city}, {u.country}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {u.foundedYear ?? "N/A"}
                  </td>
                  <td className="py-3.5 pr-3 text-xs font-medium text-[var(--oxford)]">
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
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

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
  onSave: (v: Partial<UniversityDto>) => void;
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
    tags: [],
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

  const save = () => {
    const tags = tagsStr
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    onSave({ ...v, tags });
  };

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit University" : "New University"}
      title={editing ? "Editing university" : "New university"}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button type="button" onClick={save} className="btn-ink btn-gold">
            <span>{editing ? "Save changes" : "Create"}</span>
          </button>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField label="Name" value={v.name ?? ""} onChange={(t) => setV({ ...v, name: t })} />
        <DGrid>
          <DField label="City" value={v.city ?? ""} onChange={(t) => setV({ ...v, city: t })} />
          <DField
            label="Country"
            value={v.country ?? ""}
            onChange={(t) => setV({ ...v, country: t })}
            options={[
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
            ]}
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
          value={v.website ?? ""}
          onChange={(t) => setV({ ...v, website: t })}
          placeholder="https://..."
        />
        <DField
          label="Tags (comma-separated)"
          value={tagsStr}
          onChange={setTagsStr}
          placeholder="Russell Group, Research University"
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

// ─── Programmes ───────────────────────────────────────────────────────────────

function ProgramsSection() {
  const toast = useToast();
  const [items, setItems] = useState<ProgramDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: ProgramDto }>({ open: false });
  const [unis, setUnis] = useState<UniversityDto[]>([]);

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await programsList({ page: p, size: 20, q: query || undefined });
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
    universitiesList({ size: 100 })
      .then((d) => setUnis(d.content))
      .catch(() => {});
  }, []);

  const handleSave = async (v: Partial<ProgramDto>) => {
    try {
      if (drawer.editing) {
        await programsUpdate(drawer.editing.id, v);
        toast("Programme updated", "ok");
      } else {
        await programsCreate(v);
        toast("Programme created", "ok");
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
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Programmes</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} total listings</p>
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
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No programmes found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="mt-4 overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                <th className="py-3 pr-3">Title</th>
                <th className="py-3 pr-3">Level</th>
                <th className="py-3 pr-3">Institution</th>
                <th className="py-3 pr-3">Deadline</th>
                <th className="py-3 pr-3">Tuition</th>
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
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {safeDate(p.applicationDeadline)}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {p.tuition ?? "N/A"}
                  </td>
                  <td className="py-3.5 text-right text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setDrawer({ open: true, editing: p })}
                      className="mr-3 text-[var(--oxford)] hover:underline"
                    >
                      Edit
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
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

      <ProgramDrawer
        open={drawer.open}
        editing={drawer.editing}
        unis={unis}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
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
  onSave: (v: Partial<ProgramDto>) => void;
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
        applicationDeadline: editing.applicationDeadline ?? "",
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
      title={editing ? "Editing programme" : "New programme"}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button type="button" onClick={() => onSave(v)} className="btn-ink btn-gold">
            <span>{editing ? "Save changes" : "Create"}</span>
          </button>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField label="Title" value={v.name ?? ""} onChange={(t) => setV({ ...v, name: t })} />
        <DGrid>
          <DField
            label="Type / Level"
            value={v.type ?? ""}
            onChange={(t) => setV({ ...v, type: t })}
            options={["MSc", "PhD", "MA", "MEng", "BSc", "MPhil", "LLM"]}
          />
          <DField
            label="Department"
            value={v.department ?? ""}
            onChange={(t) => setV({ ...v, department: t })}
          />
        </DGrid>
        <div className={"field-underline " + (v.universityId ? "has-value" : "")}>
          <label>University</label>
          <select
            value={v.universityId ?? ""}
            onChange={(e) =>
              setV({ ...v, universityId: e.target.value ? parseInt(e.target.value, 10) : undefined })
            }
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
            placeholder="CHF 1,460/yr"
          />
        </DGrid>
        <DField
          label="Application deadline (YYYY-MM-DD)"
          value={v.applicationDeadline ?? ""}
          onChange={(t) => setV({ ...v, applicationDeadline: t })}
          placeholder="2026-10-01"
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

// ─── Scholarships ─────────────────────────────────────────────────────────────

function ScholarshipsSection() {
  const toast = useToast();
  const [items, setItems] = useState<ScholarshipDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState<{ open: boolean; editing?: ScholarshipDto }>({ open: false });

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await scholarshipsList({ page: p, size: 20, q: query || undefined });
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
    try {
      if (drawer.editing) {
        await scholarshipsUpdate(drawer.editing.id, v);
        toast("Scholarship updated", "ok");
      } else {
        await scholarshipsCreate(v);
        toast("Scholarship created", "ok");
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
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Scholarships</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} total listings</p>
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
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No scholarships found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="mt-4 overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                <th className="py-3 pr-3">Name</th>
                <th className="py-3 pr-3">Funder</th>
                <th className="py-3 pr-3">Region</th>
                <th className="py-3 pr-3">Award</th>
                <th className="py-3 pr-3">Deadline</th>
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
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {s.region ?? "N/A"}
                  </td>
                  <td className="py-3.5 pr-3 text-xs font-medium text-[var(--oxford)]">
                    {safeMoney(s.amount, s.currency)}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {safeDate(s.deadline)}
                  </td>
                  <td className="py-3.5 text-right text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setDrawer({ open: true, editing: s })}
                      className="mr-3 text-[var(--oxford)] hover:underline"
                    >
                      Edit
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
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

      <ScholarshipDrawer
        open={drawer.open}
        editing={drawer.editing}
        onClose={() => setDrawer({ open: false })}
        onSave={handleSave}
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
        deadline: editing.deadline ?? "",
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
      title={editing ? "Editing scholarship" : "New scholarship"}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={() => onSave({ ...v, amount: amtStr ? parseFloat(amtStr) : undefined })}
            className="btn-ink btn-gold"
          >
            <span>{editing ? "Save changes" : "Create"}</span>
          </button>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField label="Title" value={v.title ?? ""} onChange={(t) => setV({ ...v, title: t })} />
        <DField label="Funder" value={v.funder ?? ""} onChange={(t) => setV({ ...v, funder: t })} />
      </DSection>
      <DSection title="Award" index="02">
        <DGrid>
          <DField label="Amount" value={amtStr} onChange={setAmtStr} type="number" />
          <DField
            label="Currency"
            value={v.currency ?? "USD"}
            onChange={(t) => setV({ ...v, currency: t })}
            options={["USD", "GBP", "EUR", "CHF", "CAD", "JPY"]}
          />
        </DGrid>
        <DGrid>
          <DField label="Region" value={v.region ?? ""} onChange={(t) => setV({ ...v, region: t })} />
          <DField
            label="Level"
            value={v.level ?? ""}
            onChange={(t) => setV({ ...v, level: t })}
            options={["Undergraduate", "Masters", "PhD", "Postdoctoral", "All"]}
          />
        </DGrid>
        <DField
          label="Deadline (YYYY-MM-DD)"
          value={v.deadline ?? ""}
          onChange={(t) => setV({ ...v, deadline: t })}
          placeholder="2026-10-01"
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

// ─── Research (Read-only overview) ────────────────────────────────────────────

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
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Research projects</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            {total} total projects (created and managed by Faculty members).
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
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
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

// ─── Resources (with structured multipart upload drawer) ──────────────────────

function ResourcesSection() {
  const toast = useToast();
  const [items, setItems] = useState<ResourceDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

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

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await resourcesList({ page: p, size: 20 });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load resources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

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
      toast("Resource uploaded to library", "ok");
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
      load(0);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upload failed.", "err");
    } finally {
      setUploading(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Resource library</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} catalogued files</p>
        </div>
        <PillButton variant="accent" withIcon={false} onClick={() => setUploadOpen(true)}>
          <span className="inline-flex items-center gap-1.5">
            <Upload className="h-4 w-4" strokeWidth={1.75} />
            Upload resource
          </span>
        </PillButton>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No resources yet.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="mt-4 overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[700px] text-left text-sm">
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
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {r.resourceType ?? "FILE"}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {r.author ?? "N/A"}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {r.year ?? "N/A"}
                  </td>
                  <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">
                    {r.field ?? "N/A"}
                  </td>
                  <td className="py-3.5 text-right text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => triggerResourceDownload(r, toast)}
                      className="mr-3 text-[var(--oxford)] hover:underline"
                    >
                      Download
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
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

      <ActionDrawer
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        kicker="Upload Resource"
        title="Add file to library"
        footer={
          <>
            <button type="button" onClick={() => setUploadOpen(false)} className="btn-ink btn-ghost">
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={handleUploadSubmit}
              className="btn-ink btn-gold"
            >
              <span>{uploading ? "Uploading..." : "Upload file"}</span>
            </button>
          </>
        }
      >
        <DSection title="Metadata" index="01">
          <DField
            label="Title"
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
            <label htmlFor="admin-resource-file" className="block text-xs font-semibold text-[var(--ink)]">
              Attachment file
            </label>
            <input
              id="admin-resource-file"
              type="file"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
              className="mt-2 block w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-3 text-xs text-[var(--ink)]"
            />
          </div>
          <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper-raised)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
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
    </BezelCard>
  );
}

// ─── Webinars ─────────────────────────────────────────────────────────────────

function WebinarsSection() {
  const toast = useToast();
  const [items, setItems] = useState<WebinarDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState(false);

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

  const handleCreate = async (v: Partial<WebinarDto>) => {
    try {
      await webinarsCreate(v);
      toast("Webinar scheduled", "ok");
      setDrawer(false);
      load(page);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Webinars</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} scheduled sessions</p>
        </div>
        <PillButton variant="accent" withIcon={false} onClick={() => setDrawer(true)}>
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
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-[var(--ink)]">{w.title}</div>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {[
                  w.speakerAffiliation,
                  w.durationMinutes ? `${w.durationMinutes} min` : null,
                  safeDate(w.scheduledAt),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
                {w.status ?? "SCHEDULED"}
              </span>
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

      <WebinarDrawer open={drawer} onClose={() => setDrawer(false)} onSave={handleCreate} />
    </BezelCard>
  );
}

function WebinarDrawer({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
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
    if (open) {
      setV({
        title: "",
        description: "",
        scheduledAt: "",
        meetingLink: "",
        speakerAffiliation: "",
        durationMinutes: 60,
      });
    }
  }, [open]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker="New Webinar"
      title="Schedule a webinar"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button type="button" onClick={() => onSave(v)} className="btn-ink btn-gold">
            <span>Schedule</span>
          </button>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField label="Title" value={v.title ?? ""} onChange={(t) => setV({ ...v, title: t })} />
        <DField
          label="Speaker affiliation"
          value={v.speakerAffiliation ?? ""}
          onChange={(t) => setV({ ...v, speakerAffiliation: t })}
        />
      </DSection>
      <DSection title="Schedule" index="02">
        <DGrid>
          <DField
            label="Scheduled at (ISO)"
            value={v.scheduledAt ?? ""}
            onChange={(t) => setV({ ...v, scheduledAt: t })}
            placeholder="2026-08-01T14:00:00Z"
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

// ─── Forums (Read-only moderation index) ──────────────────────────────────────

function ForumsSection() {
  const [items, setItems] = useState<ForumThreadDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await forumThreadsList({ page: p, size: 20 });
      setItems(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load forum threads.");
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
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Forum threads</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            {total} community discussions. Open a thread to moderate or accept answers.
          </p>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No threads yet.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((t) => (
          <li
            key={t.id}
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-[var(--ink)]">{t.title}</div>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {[
                  t.author?.fullName,
                  t.category,
                  t.replyCount != null ? `${t.replyCount} replies` : null,
                  safeDate(t.createdAt),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <a
              href={`#/forums/${t.id}`}
              className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
            >
              Open thread
            </a>
          </li>
        ))}
      </ul>

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}
    </BezelCard>
  );
}

// ─── Users ────────────────────────────────────────────────────────────────────

function UsersSection() {
  const toast = useToast();
  const [items, setItems] = useState<UserDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmSuspend, setConfirmSuspend] = useState<{ user: UserDto; suspend: boolean } | null>(
    null
  );
  const [actioning, setActioning] = useState(false);

  const load = useCallback(
    async (p = 0, query = q) => {
      setLoading(true);
      setError("");
      try {
        const data = await usersList({ page: p, size: 20, q: query || undefined });
        setItems(data.content);
        setTotal(data.page.totalElements);
        setPage(p);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Failed to load users.");
      } finally {
        setLoading(false);
      }
    },
    [q]
  );

  useEffect(() => {
    load(0, "");
  }, []);

  const doSuspend = async () => {
    if (!confirmSuspend) return;
    setActioning(true);
    try {
      await usersPatchStatus(confirmSuspend.user.id, confirmSuspend.suspend);
      toast(
        confirmSuspend.suspend ? "User suspended" : "User re-enabled",
        confirmSuspend.suspend ? "info" : "ok"
      );
      setConfirmSuspend(null);
      load(page);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed.", "err");
    } finally {
      setActioning(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Users &amp; roles</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} registered accounts</p>
        </div>
        <FilterInput
          placeholder="Search users..."
          value={q}
          onChange={(val) => {
            setQ(val);
            load(0, val);
          }}
        />
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No users found.</p>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="mt-4 overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                <th className="py-3 pr-3">Name</th>
                <th className="py-3 pr-3">Email</th>
                <th className="py-3 pr-3">Roles</th>
                <th className="py-3 pr-3">Status</th>
                <th className="py-3 pr-3">Joined</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {items.map((u) => {
                const isSuspended = u.status === "SUSPENDED";
                return (
                  <tr key={u.id}>
                    <td className="py-3.5 pr-3 font-semibold text-[var(--ink)]">{u.fullName}</td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-soft)]">{u.email}</td>
                    <td className="py-3.5 pr-3 text-xs font-medium text-[var(--oxford)]">
                      {u.roles.join(", ")}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={statusPillStyle(u.status ?? "ACTIVE")}
                      >
                        {u.status ?? "ACTIVE"}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3 text-xs text-[var(--ink-faint)]">
                      {safeDate(u.createdAt)}
                    </td>
                    <td className="py-3.5 text-right text-xs font-semibold">
                      {isSuspended ? (
                        <button
                          type="button"
                          onClick={() => setConfirmSuspend({ user: u, suspend: false })}
                          className="text-[var(--moss)] hover:underline"
                        >
                          Enable
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmSuspend({ user: u, suspend: true })}
                          className="text-[var(--oxblood)] hover:underline"
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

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
    </BezelCard>
  );
}

// ─── Media Library ────────────────────────────────────────────────────────────

function MediaLibrary() {
  const toast = useToast();
  const [items, setItems] = useState<ResourceDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await resourcesList({ page: 0, size: 50 });
      setItems(data.content);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", file.name.replace(/\.[^.]+$/, "") || file.name);
      fd.append("publicAccess", "true");
      fd.append("file", file);
      const created = await resourcesUpload(fd);
      setItems((p) => [created, ...p]);
      toast("File uploaded", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Upload failed.", "err");
    } finally {
      setUploading(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Media library</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Quick drag-and-drop file library connected to resources storage.
          </p>
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUpload(f);
            }}
          />
          <PillButton
            variant="accent"
            withIcon={false}
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <span className="inline-flex items-center gap-1.5">
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              {uploading ? "Uploading..." : "Upload file"}
            </span>
          </PillButton>
        </div>
      </header>

      <div
        className="mt-5 cursor-pointer rounded-2xl border border-dashed border-[var(--rule-strong)] bg-[var(--paper)] p-8 text-center transition-colors hover:border-[var(--oxford)]"
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) handleUpload(f);
        }}
      >
        <Upload className="mx-auto h-6 w-6 text-[var(--oxford)]" strokeWidth={1.75} />
        <div className="mt-2 text-sm font-semibold text-[var(--ink)]">
          Drop a file here or click to browse
        </div>
        <div className="mt-1 text-xs text-[var(--ink-soft)]">
          PDF, datasets, papers, and media attachments
        </div>
      </div>

      {loading && <Skeleton lines={3} />}
      {!loading && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No files uploaded yet.</p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {items.map((r) => (
          <figure
            key={r.id}
            className="overflow-hidden rounded-2xl border border-[var(--rule)] bg-[var(--paper)]"
          >
            <div className="flex aspect-[4/3] items-center justify-center bg-[var(--paper-deep)]">
              <FileText className="h-7 w-7 text-[var(--oxford)]" strokeWidth={1.5} />
            </div>
            <figcaption className="p-3.5">
              <div className="truncate text-sm font-semibold text-[var(--ink)]">{r.title}</div>
              <div className="mt-1 flex justify-between text-[11px] text-[var(--ink-faint)]">
                <span>{r.resourceType ?? "FILE"}</span>
                <span>
                  {r.fileSize ? `${(r.fileSize / 1024 / 1024).toFixed(1)} MB` : "N/A"}
                </span>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => triggerResourceDownload(r, toast)}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-[11px] font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                >
                  Download
                </button>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
    </BezelCard>
  );
}

// ─── Contact Inbox ────────────────────────────────────────────────────────────

function LettersSection() {
  const [items, setItems] = useState<ContactMessageDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<ContactMessageDto | null>(null);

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

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Contact inbox</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} messages received</p>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No contact messages yet.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((m, i) => (
          <li
            key={m.id ?? i}
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <button
              type="button"
              onClick={() => setOpen(m)}
              className="min-w-0 flex-1 text-left"
            >
              <div className="truncate text-sm font-semibold text-[var(--ink)]">
                {m.name}: {m.subject}
              </div>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {m.email} · {safeDate(m.createdAt)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setOpen(m)}
              className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
            >
              Read
            </button>
          </li>
        ))}
      </ul>

      {total > 20 && <Pagination page={page} total={total} onChange={(p) => load(p)} />}

      {open && (
        <ActionDrawer
          open={!!open}
          onClose={() => setOpen(null)}
          kicker={open.name}
          title={open.subject ?? "(no subject)"}
          footer={
            <button type="button" onClick={() => setOpen(null)} className="btn-ink btn-ghost">
              <span>Close</span>
            </button>
          }
        >
          <DSection title="Sender" index="01">
            <dl className="divide-y divide-[var(--rule)] text-sm">
              {[
                ["From", open.name],
                ["Email", open.email],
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
        </ActionDrawer>
      )}
    </BezelCard>
  );
}

// ─── Settings ─────────────────────────────────────────────────────────────────

function Settings() {
  const toast = useToast();
  return (
    <div className="space-y-6">
      <BezelCard>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
          <div>
            <h2 className="!text-xl !font-bold text-[var(--ink)]">Site settings</h2>
            <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
              Manage public FAQs or adjust local administrative preferences.
            </p>
          </div>
          <PillLink href="#/admin/faqs" variant="accent">
            Manage live FAQs
          </PillLink>
        </header>

        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="field-underline has-value">
              <label>Platform name</label>
              <input defaultValue="InsightNest" />
            </div>
            <div className="field-underline has-value">
              <label>Tagline</label>
              <input defaultValue="Insight for your higher studies." />
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--rule)] pt-5">
            <h3 className="!text-sm !font-semibold text-[var(--ink)]">Alert routing</h3>
            {[
              "Notify reviewers on new programme applications",
              "Notify representatives on candidate enquiries",
              "Weekly governance digest for administrators",
              "Daily catalogue integrity check",
            ].map((p) => (
              <label
                key={p}
                className="flex items-center justify-between rounded-xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)]"
              >
                <span>{p}</span>
                <input type="checkbox" defaultChecked className="h-4 w-4 accent-[var(--oxford)]" />
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-3 border-t border-[var(--rule)] pt-5">
            <PillButton
              variant="ghost"
              withIcon={false}
              onClick={() => toast("Reverted local preferences", "info")}
            >
              Revert
            </PillButton>
            <PillButton
              variant="accent"
              withIcon={false}
              onClick={() => toast("Local admin preferences saved on this device.", "info")}
            >
              Save settings
            </PillButton>
          </div>
        </div>
      </BezelCard>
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
      <span className="text-[var(--ink-soft)]">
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

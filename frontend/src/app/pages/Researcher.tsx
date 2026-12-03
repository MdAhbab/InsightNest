import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Coins,
  FileText,
  Mail,
  Microscope,
  Plus,
  User,
  Users,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { InsightChart } from "../components/AcademicInsights";
import { FacultyMaterialsManager } from "../components/FacultyMaterialsManager";
import { SplitFlap } from "../components/SplitFlap";
import { ActionDrawer, Confirm, DField, DGrid, DSection } from "../components/ActionDrawer";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  researchList,
  researchCreate,
  researchPatchStatus,
  researchRequestsOwned,
  researchRequestReview,
  messagesList,
  facultyProfileGet,
  facultyProfilePut,
  type ResearchProjectDto,
  type ResearchRequestDto,
  type ConversationDto,
  type FacultyProfileDto,
} from "../api/endpoints";

const EXAM_KEY = "insightnest.researcher.exam";
type ExamSection = { title: string; questions: { q: string; type: string }[] };
const DEFAULT_EXAM: ExamSection[] = [
  {
    title: "Part I: Background",
    questions: [
      { q: "Describe your most relevant prior work.", type: "long" },
      { q: "What is your highest degree, and from which institution?", type: "short" },
    ],
  },
  {
    title: "Part II: Research Intent",
    questions: [
      { q: "What draws you to this particular opening?", type: "long" },
      { q: "Where do you expect to be in five years?", type: "short" },
    ],
  },
];

function loadExam(): ExamSection[] {
  try {
    return JSON.parse(localStorage.getItem(EXAM_KEY) ?? "null") ?? DEFAULT_EXAM;
  } catch {
    return DEFAULT_EXAM;
  }
}

function saveExam(e: ExamSection[]) {
  localStorage.setItem(EXAM_KEY, JSON.stringify(e));
}

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Not listed";
}

const TABS = [
  { k: "openings", label: "Research projects", Icon: Microscope },
  { k: "applicants", label: "Collaboration requests", Icon: Users },
  { k: "works", label: "Required readings & gate", Icon: BookOpen },
  { k: "exam", label: "Screening template", Icon: ClipboardList },
  { k: "inbox", label: "Messages", Icon: Mail },
  { k: "profile", label: "Academic profile", Icon: User },
] as const;

type TabKey = (typeof TABS)[number]["k"];

function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="py-4">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="my-3 h-4 rounded-full motion-safe:animate-pulse"
          style={{ background: "var(--rule-strong)", width: `${80 - i * 10}%`, opacity: 0.55 }}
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

function statusPillStyle(status?: string): { color: string; background: string } {
  if (status === "OPEN" || status === "APPROVED") {
    return {
      color: "var(--moss)",
      background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
    };
  }
  if (status === "CLOSED" || status === "REJECTED") {
    return {
      color: "var(--oxblood)",
      background: "color-mix(in srgb, var(--oxblood) 12%, var(--paper-raised))",
    };
  }
  return {
    color: "var(--ink-soft)",
    background: "var(--paper-deep)",
  };
}

export default function Researcher() {
  const toast = useToast();
  const { session } = useSession();
  const { query } = useRouter();
  const [tab, setTab] = useState<TabKey>(
    () => TABS.find((t) => t.k === query.get("tab"))?.k ?? "openings"
  );

  useEffect(() => {
    const requested = TABS.find((t) => t.k === query.get("tab"));
    if (requested) setTab(requested.k);
  }, [query]);

  const [openings, setOpenings] = useState<ResearchProjectDto[]>([]);
  const [openingsLoading, setOpeningsLoading] = useState(true);
  const [openingsError, setOpeningsError] = useState("");

  const [applicants, setApplicants] = useState<ResearchRequestDto[]>([]);
  const [applicantsLoading, setApplicantsLoading] = useState(true);
  const [applicantsError, setApplicantsError] = useState("");

  const [inbox, setInbox] = useState<ConversationDto[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);

  const [exam, setExam] = useState<ExamSection[]>(loadExam);

  const [openingDrawer, setOpeningDrawer] = useState<{ open: boolean; editing?: ResearchProjectDto }>({
    open: false,
  });
  const [confirmAction, setConfirmAction] = useState<{
    project: ResearchProjectDto;
    action: "CLOSED" | "OPEN" | "ARCHIVED";
  } | null>(null);
  const [applicantDrawer, setApplicantDrawer] = useState<ResearchRequestDto | null>(null);
  const [confirmReview, setConfirmReview] = useState<{
    req: ResearchRequestDto;
    status: "APPROVED" | "REJECTED";
  } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [editQ, setEditQ] = useState<{ si: number; qi: number; q: string; type: string } | null>(null);
  const [addSection, setAddSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");

  const loadOpenings = useCallback(async () => {
    setOpeningsLoading(true);
    setOpeningsError("");
    try {
      const data = await researchList({ page: 0, size: 100 });
      const mine = session.user?.id
        ? data.content.filter((r) => r.createdBy?.id === session.user!.id)
        : data.content;
      setOpenings(mine);
    } catch (e) {
      setOpeningsError(e instanceof ApiError ? e.message : "Failed to load openings.");
    } finally {
      setOpeningsLoading(false);
    }
  }, [session.user?.id]);

  const loadApplicants = useCallback(async () => {
    setApplicantsLoading(true);
    setApplicantsError("");
    try {
      const data = await researchRequestsOwned();
      setApplicants(data);
    } catch (e) {
      setApplicantsError(e instanceof ApiError ? e.message : "Failed to load collaboration requests.");
    } finally {
      setApplicantsLoading(false);
    }
  }, []);

  const loadInbox = useCallback(async () => {
    setInboxLoading(true);
    try {
      const data = await messagesList({ page: 0, size: 4 });
      setInbox(data.content.slice(0, 4));
    } catch {
      // silent
    } finally {
      setInboxLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOpenings();
    loadApplicants();
    loadInbox();
  }, [loadOpenings, loadApplicants, loadInbox]);

  const doReview = async () => {
    if (!confirmReview) return;
    setReviewing(true);
    try {
      await researchRequestReview(confirmReview.req.id, { status: confirmReview.status });
      toast(
        confirmReview.status === "APPROVED" ? "Collaborator shortlisted" : "Request declined",
        confirmReview.status === "APPROVED" ? "ok" : "info"
      );
      setConfirmReview(null);
      await loadApplicants();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed.", "err");
    } finally {
      setReviewing(false);
    }
  };

  const pendingApplicants = applicants.filter((a) => a.status === "PENDING").length;
  const shortlisted = applicants.filter((a) => a.status === "APPROVED").length;
  const lastName = session.name.split(" ").slice(-1)[0] || "Researcher";

  return (
    <>
      <PageIntro
        index="Faculty Portal"
        kicker="Researcher Workspace"
        title={
          <>
            <span style={{ color: "var(--ink-soft)" }}>Welcome,</span> {lastName}.
          </>
        }
        lede="Manage research openings, collaboration requests, prerequisite reading gates, and your academic profile."
        meta={session.email}
      />

      <section className="mx-auto grid max-w-[1280px] grid-cols-12 gap-6 px-5 pb-24 sm:px-8 md:gap-8">
        {/* Sidebar */}
        <aside className="sticky-rail col-span-12 space-y-5 lg:col-span-3">
          <BezelCard innerClassName="p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--paper-deep)] text-lg font-bold text-[var(--oxford)]">
                {session.initial}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--ink)]">{session.name}</div>
                <div className="truncate text-xs text-[var(--ink-faint)]">Principal Investigator</div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--rule)] pt-3">
              <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
                Faculty
              </span>
              <a
                href={session.user?.id ? `#/faculty/${session.user.id}` : "#/faculty"}
                className="text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)]"
              >
                Public Hub
              </a>
            </div>
          </BezelCard>

          {/* Mobile pills */}
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {TABS.map(({ k, label, Icon }) => {
              const active = k === tab;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all"
                  style={{
                    background: active ? "var(--ink)" : "var(--paper-raised)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                    boxShadow: active ? "none" : "inset 0 0 0 1px var(--rule-strong)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Desktop vertical nav */}
          <BezelCard className="hidden lg:block" innerClassName="p-2.5">
            <nav aria-label="Researcher portal sections" className="space-y-1">
              {TABS.map(({ k, label, Icon }) => {
                const active = k === tab;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all"
                    style={{
                      background: active
                        ? "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))"
                        : "transparent",
                      color: active ? "var(--oxford)" : "var(--ink-soft)",
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1 truncate">{label}</span>
                    {k === "applicants" && pendingApplicants > 0 && (
                      <span className="rounded-full bg-[var(--oxford)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-foreground)]">
                        {pendingApplicants}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </BezelCard>

          <BezelCard innerClassName="p-5 space-y-3">
            <div className="text-xs font-semibold text-[var(--ink-faint)]">
              Researcher tools
            </div>
            <div className="divide-y divide-[var(--rule)] text-sm font-medium">
              <a
                href={session.user?.id ? `#/faculty/${session.user.id}` : "#/faculty"}
                className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                  Public Faculty Hub
                </span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
              <a
                href="#/publishing"
                className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                  Publishing Studio
                </span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
              <a
                href="#/funding"
                className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Coins className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                  Pitch Research Funding
                </span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </BezelCard>
        </aside>

        {/* Main Column */}
        <div className="col-span-12 space-y-8 lg:col-span-9">
          {/* Stat tiles */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { l: "Research projects", n: openings.length, p: 2, busy: openingsLoading, error: openingsError },
              { l: "Collaboration requests", n: applicants.length, p: 2, busy: applicantsLoading, error: applicantsError },
              { l: "Approved collaborators", n: shortlisted, p: 2, busy: applicantsLoading, error: applicantsError },
              { l: "Awaiting review", n: pendingApplicants, p: 2, busy: applicantsLoading, error: applicantsError },
            ].map((s) => (
              <BezelCard key={s.l} innerClassName="p-5">
                <div className="text-xs font-medium text-[var(--ink-soft)]">{s.l}</div>
                <div
                  className="tabular mt-3 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl"
                  style={{ lineHeight: 1 }}
                >
                  {s.busy ? "..." : s.error ? "N/A" : <SplitFlap value={s.n} pad={s.p} />}
                </div>
              </BezelCard>
            ))}
          </div>

          {/* Openings Tab */}
          {tab === "openings" && (
            <section className="space-y-6">
              <div className="grid min-w-0 gap-5 xl:grid-cols-2">
                <InsightChart
                  title="Research portfolio"
                  description="Status of your published research projects."
                  data={["OPEN", "CLOSED", "ARCHIVED"].map((status) => ({
                    label: status.charAt(0) + status.slice(1).toLowerCase(),
                    value: openings.filter((o) => o.status === status).length,
                  }))}
                  loading={openingsLoading}
                  error={openingsError}
                  onRetry={loadOpenings}
                />
                <InsightChart
                  title="Collaboration pipeline"
                  description="Current status of requests to join your lab."
                  data={["PENDING", "APPROVED", "REJECTED"].map((status) => ({
                    label:
                      status === "PENDING"
                        ? "Awaiting review"
                        : status === "APPROVED"
                        ? "Approved"
                        : "Declined",
                    value: applicants.filter((a) => a.status === status).length,
                  }))}
                  loading={applicantsLoading}
                  error={applicantsError}
                  onRetry={loadApplicants}
                />
              </div>

              <BezelCard innerClassName="flex flex-wrap items-center justify-between gap-4 p-6">
                <div>
                  <h2 className="!text-lg !font-bold text-[var(--ink)]">Next steps for your lab</h2>
                  <p className="mt-1 !text-sm text-[var(--ink-soft)]">
                    Upload prerequisite readings, match target venues, pitch funded milestones, or review collaborator requests.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <PillButton
                    variant="accent"
                    withIcon={false}
                    onClick={() => setTab("works")}
                  >
                    Required readings &amp; works
                  </PillButton>
                  <PillButton
                    variant="ghost"
                    withIcon={false}
                    onClick={() => setTab("applicants")}
                  >
                    Review requests ({applicantsLoading || applicantsError ? "0" : pendingApplicants})
                  </PillButton>
                  <PillLink href="#/publishing" variant="ghost">
                    Publishing Studio
                  </PillLink>
                  <PillLink href="#/funding" variant="ghost">
                    Funding Hub
                  </PillLink>
                </div>
              </BezelCard>

              <BezelCard>
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                  <div>
                    <h2 className="!text-xl !font-bold text-[var(--ink)]">Open positions</h2>
                    <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                      Publish research projects and update recruitment availability.
                    </p>
                  </div>
                  <PillButton
                    variant="accent"
                    withIcon={false}
                    onClick={() => setOpeningDrawer({ open: true })}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                      Open new position
                    </span>
                  </PillButton>
                </header>

                {openingsLoading && <Skeleton lines={4} />}
                {!openingsLoading && openingsError && (
                  <ErrorRetry message={openingsError} onRetry={loadOpenings} />
                )}
                {!openingsLoading && !openingsError && openings.length === 0 && (
                  <p className="py-8 text-center !text-sm text-[var(--ink-soft)]">
                    No research positions published yet.
                  </p>
                )}

                <ul className="divide-y divide-[var(--rule)]">
                  {openings.map((o) => {
                    const tags = o.tags
                      ? o.tags
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean)
                      : [];
                    return (
                      <li
                        key={o.id}
                        className="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <a
                            href={`#/research/${o.id}`}
                            className="block truncate text-base font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
                          >
                            {o.title}
                          </a>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
                            {o.lab && <span>{o.lab}</span>}
                            {o.openings != null && (
                              <span>
                                · {o.openings} opening{o.openings !== 1 ? "s" : ""}
                              </span>
                            )}
                            {o.deadline && <span>· Deadline {safeDate(o.deadline)}</span>}
                          </div>
                          {tags.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {tags.map((t) => (
                                <span
                                  key={t}
                                  className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-full px-3 py-1 text-xs font-semibold"
                            style={statusPillStyle(o.status ?? "OPEN")}
                          >
                            {o.status ?? "OPEN"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setOpeningDrawer({ open: true, editing: o })}
                            className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                          >
                            Edit
                          </button>
                          {o.status !== "CLOSED" ? (
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ project: o, action: "CLOSED" })}
                              className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
                            >
                              Close
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ project: o, action: "OPEN" })}
                              className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--moss)] hover:text-[var(--moss)]"
                            >
                              Reopen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ project: o, action: "ARCHIVED" })}
                            className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
                          >
                            Archive
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </BezelCard>
            </section>
          )}

          {/* Applicants Tab */}
          {tab === "applicants" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Collaboration review queue</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Shortlist or decline candidates requesting to join your research projects.
                  </p>
                </div>
                <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
                  {applicants.length} total
                </span>
              </header>

              {applicantsLoading && <Skeleton lines={4} />}
              {!applicantsLoading && applicantsError && (
                <ErrorRetry message={applicantsError} onRetry={loadApplicants} />
              )}
              {!applicantsLoading && !applicantsError && applicants.length === 0 && (
                <p className="py-8 text-center !text-sm text-[var(--ink-soft)]">
                  No collaboration requests yet.
                </p>
              )}

              <ul className="divide-y divide-[var(--rule)]">
                {applicants.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-col gap-4 py-5 md:flex-row md:items-start md:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setApplicantDrawer(a)}
                        className="text-left text-base font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
                      >
                        {a.requester?.fullName ?? `Applicant #${a.id}`}
                      </button>
                      <div className="mt-1 text-xs text-[var(--ink-soft)]">
                        {a.project.title} · Submitted {safeDate(a.createdAt)}
                      </div>
                      {a.message && (
                        <p className="mt-2 line-clamp-2 !text-sm text-[var(--ink-soft)]">
                          &ldquo;{a.message}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
                      <span
                        className="rounded-full px-3 py-1 text-xs font-semibold"
                        style={statusPillStyle(a.status ?? "PENDING")}
                      >
                        {a.status ?? "PENDING"}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setApplicantDrawer(a)}
                          className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)]"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReview({ req: a, status: "APPROVED" })}
                          className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--moss)] hover:border-[var(--moss)]"
                        >
                          Shortlist
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReview({ req: a, status: "REJECTED" })}
                          className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)] hover:border-[var(--oxblood)]"
                        >
                          Decline
                        </button>
                      </div>
                      <a
                        href={
                          a.requester?.id
                            ? `#/messages/new?recipientId=${a.requester.id}`
                            : "#/messages"
                        }
                        className="text-xs font-semibold text-[var(--oxford)] hover:underline"
                      >
                        Send message
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </BezelCard>
          )}

          {/* Required Readings & Uploaded Works Tab (PRESERVED!) */}
          {tab === "works" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">
                    Required readings &amp; uploaded works
                  </h2>
                  <p className="mt-1 max-w-[65ch] !text-sm text-[var(--ink-soft)]">
                    Upload papers, preprints, and lab reading guides. Materials marked{" "}
                    <strong>required for contact</strong> must be read by prospective learners before they can send you a direct message, and also ground the Faculty Interview Simulator.
                  </p>
                </div>
                <PillLink
                  href={session.user?.id ? `#/faculty/${session.user.id}` : "#/faculty"}
                  variant="ghost"
                >
                  Preview public hub
                </PillLink>
              </header>
              <div className="mt-6">
                <FacultyMaterialsManager />
              </div>
            </BezelCard>
          )}

          {/* Screening Template Tab */}
          {tab === "exam" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Screening question template</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Stored locally on this device. Candidate responses arrive inside collaboration requests.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <PillButton
                    variant="ghost"
                    withIcon={false}
                    onClick={() => toast("Template preview ready", "info")}
                  >
                    Preview
                  </PillButton>
                  <PillButton
                    variant="accent"
                    withIcon={false}
                    onClick={() => {
                      setNewSectionTitle("");
                      setAddSection(true);
                    }}
                  >
                    Add section
                  </PillButton>
                </div>
              </header>

              <div className="mt-6 space-y-5">
                {exam.map((sec, si) => (
                  <div
                    key={si}
                    className="rounded-2xl border border-[var(--rule-strong)] bg-[var(--paper)] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="!text-base !font-bold text-[var(--ink)]">{sec.title}</h3>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-medium text-[var(--ink-soft)]">
                          Section {si + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = exam.filter((_, k) => k !== si);
                            setExam(updated);
                            saveExam(updated);
                            toast("Section removed", "info");
                          }}
                          className="font-semibold text-[var(--oxblood)] hover:underline"
                        >
                          Remove section
                        </button>
                      </div>
                    </div>
                    <ul className="mt-4 divide-y divide-[var(--rule)]">
                      {sec.questions.map((q, qi) => (
                        <li
                          key={qi}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                        >
                          <div className="flex items-baseline gap-3">
                            <span className="font-mono text-xs font-semibold text-[var(--oxford)]">
                              {si + 1}.{qi + 1}
                            </span>
                            <span className="text-[var(--ink)]">{q.q}</span>
                          </div>
                          <div className="flex items-center gap-3 text-xs">
                            <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-medium text-[var(--ink-soft)]">
                              {q.type}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditQ({ si, qi, q: q.q, type: q.type })}
                              className="font-semibold text-[var(--oxford)] hover:underline"
                            >
                              Edit
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = exam.map((s, k) =>
                          k === si
                            ? {
                                ...s,
                                questions: [
                                  ...s.questions,
                                  { q: "New screening question (edit prompt).", type: "short" },
                                ],
                              }
                            : s
                        );
                        setExam(updated);
                        saveExam(updated);
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Add question to this section
                    </button>
                  </div>
                ))}
              </div>
            </BezelCard>
          )}

          {/* Inbox Tab */}
          {tab === "inbox" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Recent messages</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Latest direct conversations with prospective researchers.
                  </p>
                </div>
                <PillLink href="#/messages" variant="ghost">
                  Open inbox
                </PillLink>
              </header>
              {inboxLoading && <Skeleton lines={3} />}
              {!inboxLoading && inbox.length === 0 && (
                <p className="py-8 text-center !text-sm text-[var(--ink-soft)]">
                  No messages yet.{" "}
                  <a href="#/messages" className="font-semibold text-[var(--oxford)] hover:underline">
                    Open inbox
                  </a>
                </p>
              )}
              <ul className="divide-y divide-[var(--rule)]">
                {inbox.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-[var(--ink)]">
                        {c.otherParty?.fullName ?? "Member"}: {c.subject ?? "(no subject)"}
                      </div>
                      {c.lastPreview && (
                        <div className="mt-0.5 truncate text-xs text-[var(--ink-soft)]">
                          &ldquo;{c.lastPreview.slice(0, 70)}
                          {c.lastPreview.length > 70 ? "..." : ""}&rdquo;
                        </div>
                      )}
                    </div>
                    <a
                      href={`#/messages/${c.id}`}
                      className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                    >
                      Reply
                    </a>
                  </li>
                ))}
              </ul>
            </BezelCard>
          )}

          {/* Profile Tab */}
          {tab === "profile" && <FacultyProfileSection />}
        </div>
      </section>

      {/* Drawers & Dialogs */}
      <OpeningDrawer
        open={openingDrawer.open}
        editing={openingDrawer.editing}
        onClose={() => setOpeningDrawer({ open: false })}
        onSave={async (data) => {
          try {
            if (openingDrawer.editing) {
              await researchPatchStatus(openingDrawer.editing.id, "OPEN");
              toast("Position status refreshed to OPEN.", "info");
            } else {
              await researchCreate(data);
              toast("Research position published", "ok");
            }
            setOpeningDrawer({ open: false });
            await loadOpenings();
          } catch (e) {
            toast(e instanceof ApiError ? e.message : "Failed to save position.", "err");
          }
        }}
      />

      <Confirm
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (!confirmAction) return;
          try {
            await researchPatchStatus(confirmAction.project.id, confirmAction.action);
            toast(`Status updated to ${confirmAction.action}`, "ok");
            setConfirmAction(null);
            await loadOpenings();
          } catch (e) {
            toast(e instanceof ApiError ? e.message : "Status update failed.", "err");
          }
        }}
        title={`Set position to ${confirmAction?.action ?? ""}?`}
        body="This updates the visibility and recruitment state of the project across the catalogue."
        confirmLabel={`Confirm ${confirmAction?.action ?? ""}`}
        danger={confirmAction?.action === "ARCHIVED"}
      />

      {applicantDrawer && (
        <ActionDrawer
          open={!!applicantDrawer}
          onClose={() => setApplicantDrawer(null)}
          kicker={`Request #${applicantDrawer.id}`}
          title={applicantDrawer.requester?.fullName ?? `Applicant #${applicantDrawer.id}`}
          footer={
            <>
              <a
                href={
                  applicantDrawer.requester?.id
                    ? `#/messages/new?recipientId=${applicantDrawer.requester.id}`
                    : "#/messages"
                }
                className="btn-ink btn-ghost"
              >
                <span>Message</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setConfirmReview({ req: applicantDrawer, status: "REJECTED" });
                  setApplicantDrawer(null);
                }}
                className="btn-ink"
                style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)", background: "transparent" }}
              >
                <span>Decline</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReview({ req: applicantDrawer, status: "APPROVED" });
                  setApplicantDrawer(null);
                }}
                className="btn-ink btn-gold"
              >
                <span>Shortlist</span>
              </button>
            </>
          }
        >
          <DSection title="Project details" index="01">
            <dl className="divide-y divide-[var(--rule)] text-sm">
              {[
                ["Project", applicantDrawer.project.title],
                ["Status", applicantDrawer.status ?? "PENDING"],
                ["Submitted", safeDate(applicantDrawer.createdAt)],
                ...(applicantDrawer.skills ? [["Skills", applicantDrawer.skills]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs font-medium text-[var(--ink-faint)]">{k}</dt>
                  <dd className="text-right font-medium text-[var(--ink)]">{v}</dd>
                </div>
              ))}
            </dl>
          </DSection>
          {applicantDrawer.message && (
            <DSection title="Candidate statement" index="02">
              <blockquote
                className="whitespace-pre-wrap border-l-2 pl-4 text-sm leading-relaxed text-[var(--ink-soft)]"
                style={{ borderColor: "var(--oxford)" }}
              >
                {applicantDrawer.message}
              </blockquote>
            </DSection>
          )}
        </ActionDrawer>
      )}

      <Confirm
        open={!!confirmReview}
        onClose={() => setConfirmReview(null)}
        onConfirm={doReview}
        title={
          confirmReview?.status === "APPROVED"
            ? "Shortlist this applicant?"
            : "Decline this applicant?"
        }
        body={
          confirmReview?.status === "APPROVED"
            ? "The applicant will be marked as approved for collaboration."
            : "The applicant will receive a status update that their request was declined."
        }
        confirmLabel={
          reviewing
            ? "Updating..."
            : confirmReview?.status === "APPROVED"
            ? "Confirm shortlist"
            : "Confirm decline"
        }
        danger={confirmReview?.status === "REJECTED"}
      />

      {editQ && (
        <ActionDrawer
          open={!!editQ}
          onClose={() => setEditQ(null)}
          kicker={`Question ${editQ.si + 1}.${editQ.qi + 1}`}
          title="Edit screening question"
          footer={
            <>
              <button type="button" onClick={() => setEditQ(null)} className="btn-ink btn-ghost">
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const updated = exam.map((s, k) =>
                    k === editQ.si
                      ? {
                          ...s,
                          questions: s.questions.map((qq, qi) =>
                            qi === editQ.qi ? { q: editQ.q, type: editQ.type } : qq
                          ),
                        }
                      : s
                  );
                  setExam(updated);
                  saveExam(updated);
                  toast("Question updated", "ok");
                  setEditQ(null);
                }}
                className="btn-ink btn-gold"
              >
                <span>Save question</span>
              </button>
            </>
          }
        >
          <DSection title="Prompt" index="01">
            <DField
              label="Question"
              value={editQ.q}
              onChange={(q) => setEditQ({ ...editQ, q })}
              textarea
            />
            <DField
              label="Answer type"
              value={editQ.type}
              onChange={(t) => setEditQ({ ...editQ, type: t })}
              options={["short", "long", "select"]}
            />
          </DSection>
        </ActionDrawer>
      )}

      <ActionDrawer
        open={addSection}
        onClose={() => setAddSection(false)}
        kicker="New Section"
        title="Add a screening section"
        footer={
          <>
            <button type="button" onClick={() => setAddSection(false)} className="btn-ink btn-ghost">
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const title = newSectionTitle.trim() || "New Section";
                const updated = [...exam, { title, questions: [] }];
                setExam(updated);
                saveExam(updated);
                toast("Section added", "ok");
                setAddSection(false);
              }}
              className="btn-ink btn-gold"
            >
              <span>Add section</span>
            </button>
          </>
        }
      >
        <DSection title="Section title" index="01">
          <DField
            label="Section heading"
            value={newSectionTitle}
            onChange={setNewSectionTitle}
            placeholder="Part III: Methodology"
          />
        </DSection>
      </ActionDrawer>
    </>
  );
}

function OpeningDrawer({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing?: ResearchProjectDto;
  onClose: () => void;
  onSave: (data: Partial<ResearchProjectDto>) => void;
}) {
  const [v, setV] = useState<Partial<ResearchProjectDto>>({
    title: "",
    description: "",
    requiredSkills: "",
    tags: "",
    lab: "",
    institution: "",
    openings: 1,
    field: "Life Sciences",
    deadline: "",
  });

  useEffect(() => {
    if (editing) {
      setV({
        title: editing.title ?? "",
        description: editing.description ?? "",
        requiredSkills: editing.requiredSkills ?? "",
        tags: editing.tags ?? "",
        lab: editing.lab ?? "",
        institution: editing.institution ?? "",
        openings: editing.openings ?? 1,
        field: editing.field ?? "Life Sciences",
        deadline: editing.deadline ?? "",
      });
    } else {
      setV({
        title: "",
        description: "",
        requiredSkills: "",
        tags: "",
        lab: "",
        institution: "",
        openings: 1,
        field: "Life Sciences",
        deadline: "",
      });
    }
  }, [open, editing?.id]);

  return (
    <ActionDrawer
      open={open}
      onClose={onClose}
      kicker={editing ? "Edit Position" : "New Position"}
      title={editing ? "Editing position" : "Open a new research position"}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button type="button" onClick={() => onSave(v)} className="btn-ink btn-gold">
            <span>{editing ? "Save changes" : "Publish position"}</span>
          </button>
        </>
      }
    >
      <DSection title="Identity" index="01">
        <DField
          label="Project title"
          value={v.title ?? ""}
          onChange={(t) => setV({ ...v, title: t })}
          placeholder="Single-cell atlas of cortical organoids"
        />
        <DGrid>
          <DField label="Lab" value={v.lab ?? ""} onChange={(t) => setV({ ...v, lab: t })} />
          <DField
            label="Field"
            value={v.field ?? ""}
            onChange={(t) => setV({ ...v, field: t })}
            options={[
              "Life Sciences",
              "Computer Science",
              "Earth Sciences",
              "Engineering",
              "Humanities",
              "Social Sciences",
            ]}
          />
        </DGrid>
        <DField
          label="Institution"
          value={v.institution ?? ""}
          onChange={(t) => setV({ ...v, institution: t })}
        />
      </DSection>
      <DSection title="Terms" index="02">
        <DGrid>
          <DField
            label="Openings"
            value={String(v.openings ?? 1)}
            onChange={(t) => setV({ ...v, openings: parseInt(t, 10) || 1 })}
            type="number"
          />
          <DField
            label="Deadline (YYYY-MM-DD)"
            value={v.deadline ?? ""}
            onChange={(t) => setV({ ...v, deadline: t })}
            placeholder="2026-09-01"
          />
        </DGrid>
      </DSection>
      <DSection title="Details" index="03">
        <DField
          label="Description"
          value={v.description ?? ""}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
        />
        <DField
          label="Required skills"
          value={v.requiredSkills ?? ""}
          onChange={(t) => setV({ ...v, requiredSkills: t })}
          placeholder="Python, single-cell RNA-seq"
        />
        <DField
          label="Tags (comma-separated)"
          value={v.tags ?? ""}
          onChange={(t) => setV({ ...v, tags: t })}
        />
      </DSection>
    </ActionDrawer>
  );
}

function FacultyProfileSection() {
  const toast = useToast();
  const [v, setV] = useState<FacultyProfileDto>({
    expertise: "",
    department: "",
    researchInterests: "",
    website: "",
    linkedIn: "",
    taughtCourses: "",
    bio: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    facultyProfileGet()
      .then((data) =>
        setV({
          expertise: data.expertise ?? "",
          department: data.department ?? "",
          researchInterests: data.researchInterests ?? "",
          website: data.website ?? "",
          linkedIn: data.linkedIn ?? "",
          taughtCourses: data.taughtCourses ?? "",
          bio: data.bio ?? "",
        })
      )
      .catch(() => {
        // use empty defaults
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await facultyProfilePut(v);
      toast("Academic profile saved", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Public academic profile</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Displayed on your public Faculty Hub and research discovery cards.
          </p>
        </div>
        <PillButton
          variant="accent"
          withIcon={false}
          onClick={handleSave}
          disabled={saving || loading}
        >
          {saving ? "Saving..." : "Save profile"}
        </PillButton>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && (
        <div className="mt-6 space-y-6">
          <DGrid>
            <DField
              label="Area of expertise"
              value={v.expertise ?? ""}
              onChange={(t) => setV({ ...v, expertise: t })}
            />
            <DField
              label="Department"
              value={v.department ?? ""}
              onChange={(t) => setV({ ...v, department: t })}
            />
          </DGrid>
          <DGrid>
            <DField
              label="Website"
              value={v.website ?? ""}
              onChange={(t) => setV({ ...v, website: t })}
            />
            <DField
              label="LinkedIn"
              value={v.linkedIn ?? ""}
              onChange={(t) => setV({ ...v, linkedIn: t })}
            />
          </DGrid>
          <DField
            label="Research interests"
            value={v.researchInterests ?? ""}
            onChange={(t) => setV({ ...v, researchInterests: t })}
            placeholder="Single-cell biology, neural development"
          />
          <DField
            label="Courses taught"
            value={v.taughtCourses ?? ""}
            onChange={(t) => setV({ ...v, taughtCourses: t })}
          />
          <DField
            label="Short bio"
            value={v.bio ?? ""}
            onChange={(t) => setV({ ...v, bio: t })}
            textarea
          />
        </div>
      )}
    </BezelCard>
  );
}

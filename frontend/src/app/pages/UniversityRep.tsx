import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Building2,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  Mail,
  Plus,
  Search,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { SplitFlap } from "../components/SplitFlap";
import { ActionDrawer, Confirm, DField, DGrid, DSection } from "../components/ActionDrawer";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { ApiError } from "../api/client";
import { fmtDate, fmtMoney, statusLabel } from "../api/format";
import { BezelCard, CleanEmptyState, PillButton } from "../components/DesignPrimitives";
import {
  programsList,
  programsCreate,
  programsUpdate,
  scholarshipsList,
  scholarshipsCreate,
  scholarshipsUpdate,
  webinarsList,
  webinarsCreate,
  messagesList,
  messagesGet,
  messagesReply,
  universitiesList,
  programApplicationsAll,
  programApplicationReview,
  scholarshipApplicationsAll,
  scholarshipApplicationReview,
  type ProgramDto,
  type ScholarshipDto,
  type WebinarDto,
  type ConversationDto,
  type ConversationDetailDto,
  type UniversityDto,
  type ProgramApplicationDto,
  type ScholarshipApplicationDto,
} from "../api/endpoints";

const TABS = [
  { k: "programs", label: "Programmes", Icon: GraduationCap },
  { k: "scholarships", label: "Scholarships", Icon: Award },
  { k: "applications", label: "Applications", Icon: ClipboardCheck },
  { k: "events", label: "Webinars & office hours", Icon: Calendar },
  { k: "enquiries", label: "Enquiries", Icon: Mail },
  { k: "profile", label: "Institution", Icon: Building2 },
] as const;

type TabKey = (typeof TABS)[number]["k"];

const INST_KEY = "insightnest.rep.institution";
type InstProfile = {
  name: string;
  founded: string;
  contact: string;
  description: string;
  accepting: boolean;
};
const DEFAULT_INST: InstProfile = {
  name: "",
  founded: "",
  contact: "",
  description: "",
  accepting: true,
};
function loadInst(): InstProfile {
  try {
    return JSON.parse(localStorage.getItem(INST_KEY) ?? "null") ?? DEFAULT_INST;
  } catch {
    return DEFAULT_INST;
  }
}
function saveInst(v: InstProfile) {
  localStorage.setItem(INST_KEY, JSON.stringify(v));
}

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
  if (status === "APPROVED") {
    return {
      color: "var(--moss)",
      background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
    };
  }
  if (status === "REJECTED") {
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

export default function UniversityRep() {
  const toast = useToast();
  const { session } = useSession();
  const [tab, setTab] = useState<TabKey>("programs");

  const [programTotal, setProgramTotal] = useState(0);
  const [scholarshipTotal, setScholarshipTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveApps, setLiveApps] = useState<number | null>(null);

  const refreshCounts = useCallback(() => {
    programsList({ size: 1 })
      .then((d) => setProgramTotal(d.page.totalElements))
      .catch(() => {});
    scholarshipsList({ size: 1 })
      .then((d) => setScholarshipTotal(d.page.totalElements))
      .catch(() => {});
    messagesList({ page: 0, size: 50 })
      .then((d) => {
        const total = d.content.reduce((s, c) => s + (c.unreadCount ?? 0), 0);
        setUnreadCount(total);
      })
      .catch(() => {});

    Promise.allSettled([
      programApplicationsAll({ size: 1 }),
      scholarshipApplicationsAll({ size: 1 }),
    ]).then(([progRes, scholRes]) => {
      const progCount = progRes.status === "fulfilled" ? progRes.value.page.totalElements : null;
      const scholCount = scholRes.status === "fulfilled" ? scholRes.value.page.totalElements : null;
      if (progCount === null && scholCount === null) {
        setLiveApps(null);
      } else {
        setLiveApps((progCount ?? 0) + (scholCount ?? 0));
      }
    });
  }, []);

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  const repName = session.name ? session.name.split(" ").slice(-1)[0] : "Representative";

  return (
    <>
      <PageIntro
        index="Institutional Desk"
        kicker="University Representative Portal"
        title={<>The {repName} desk.</>}
        lede={`Managing ${programTotal} programmes, ${scholarshipTotal} scholarships, and ${unreadCount} unread candidate enquiries.`}
      />

      <section className="mx-auto grid max-w-[1280px] grid-cols-12 gap-6 px-5 pb-24 sm:px-8 md:gap-8">
        <aside className="sticky-rail col-span-12 space-y-5 lg:col-span-3">
          <BezelCard innerClassName="p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--paper-deep)] text-lg font-bold text-[var(--oxford)]">
                {session.initial}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--ink)]">{session.name}</div>
                <div className="truncate text-xs text-[var(--ink-faint)]">University Representative</div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--rule)] pt-3">
              <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
                Admissions Desk
              </span>
              <a
                href="#/settings"
                className="text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)]"
              >
                Settings
              </a>
            </div>
          </BezelCard>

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

          <BezelCard className="hidden lg:block" innerClassName="p-2.5">
            <nav aria-label="Representative portal sections" className="space-y-1">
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
                    {k === "applications" && liveApps != null && liveApps > 0 && (
                      <span className="rounded-full bg-[var(--oxford)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-foreground)]">
                        {liveApps}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </BezelCard>
        </aside>

        <div className="col-span-12 space-y-8 lg:col-span-9">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { l: "Programmes", n: programTotal, p: 2 },
              { l: "Scholarships", n: scholarshipTotal, p: 2 },
              { l: "Unread enquiries", n: unreadCount, p: 2 },
            ].map((s) => (
              <BezelCard key={s.l} innerClassName="p-5">
                <div className="text-xs font-medium text-[var(--ink-soft)]">{s.l}</div>
                <div
                  className="tabular mt-3 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl"
                  style={{ lineHeight: 1 }}
                >
                  <SplitFlap value={s.n} pad={s.p} />
                </div>
              </BezelCard>
            ))}
            <BezelCard innerClassName="p-5">
              <div className="text-xs font-medium text-[var(--ink-soft)]">Live applications</div>
              <div
                className="tabular mt-3 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl"
                style={{ lineHeight: 1 }}
              >
                {liveApps !== null ? (
                  <SplitFlap value={liveApps} pad={2} />
                ) : (
                  <span className="text-2xl text-[var(--ink-faint)]">N/A</span>
                )}
              </div>
            </BezelCard>
          </div>

          {tab === "programs" && <ProgramsTab toast={toast} onChanged={refreshCounts} />}
          {tab === "scholarships" && <ScholarshipsTab toast={toast} onChanged={refreshCounts} />}
          {tab === "applications" && <ApplicationsReviewTab toast={toast} onChanged={refreshCounts} />}
          {tab === "events" && <EventsTab toast={toast} />}
          {tab === "enquiries" && <EnquiriesTab toast={toast} />}
          {tab === "profile" && <InstitutionSection toast={toast} />}
        </div>
      </section>
    </>
  );
}

// Live Applications Review Tab (Program + Scholarship applications)
function ApplicationsReviewTab({
  toast,
  onChanged,
}: {
  toast: ReturnType<typeof useToast>;
  onChanged: () => void;
}) {
  const [kind, setKind] = useState<"programs" | "scholarships">("programs");
  const [progApps, setProgApps] = useState<ProgramApplicationDto[]>([]);
  const [scholApps, setScholApps] = useState<ScholarshipApplicationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [restricted, setRestricted] = useState(false);

  const [selectedProg, setSelectedProg] = useState<ProgramApplicationDto | null>(null);
  const [selectedSchol, setSelectedSchol] = useState<ScholarshipApplicationDto | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setRestricted(false);
    try {
      const [pRes, sRes] = await Promise.allSettled([
        programApplicationsAll({ page: 0, size: 50 }),
        scholarshipApplicationsAll({ page: 0, size: 50 }),
      ]);

      const p403 = pRes.status === "rejected" && pRes.reason instanceof ApiError && pRes.reason.status === 403;
      const s403 = sRes.status === "rejected" && sRes.reason instanceof ApiError && sRes.reason.status === 403;

      if (p403 && s403) {
        setRestricted(true);
        setProgApps([]);
        setScholApps([]);
        return;
      }

      if (pRes.status === "fulfilled") {
        setProgApps(pRes.value.content);
      } else if (!p403) {
        throw pRes.reason;
      }

      if (sRes.status === "fulfilled") {
        setScholApps(sRes.value.content);
      } else if (!s403) {
        throw sRes.reason;
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load applications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReviewProgram = async (status: "APPROVED" | "REJECTED" | "NEEDS_INFO") => {
    if (!selectedProg) return;
    setSubmitting(true);
    try {
      await programApplicationReview(selectedProg.id, {
        status,
        notes: notes.trim() || undefined,
      });
      toast(`Programme application marked ${statusLabel(status).toLowerCase()}`, "ok");
      setSelectedProg(null);
      setNotes("");
      await load();
      onChanged();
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
      toast(`Scholarship application marked ${statusLabel(status).toLowerCase()}`, "ok");
      setSelectedSchol(null);
      setNotes("");
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Review failed.", "err");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Application review queue</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Approve, request additional details, or decline incoming programme and scholarship applications.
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
            Programmes ({progApps.length})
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
            Scholarships ({scholApps.length})
          </button>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && restricted && (
        <div className="py-10 text-center">
          <h3 className="!text-base !font-semibold text-[var(--ink)]">Review access restricted</h3>
          <p className="mx-auto mt-2 max-w-[48ch] !text-sm text-[var(--ink-soft)]">
            Your current account role does not have permission to view institution-wide applications. Sign in with a University Representative or Administrator account to review submissions.
          </p>
        </div>
      )}
      {!loading && !restricted && error && <ErrorRetry message={error} onRetry={load} />}

      {!loading && !restricted && !error && kind === "programs" && (
        <>
          {progApps.length === 0 ? (
            <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
              No programme applications in the queue yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--rule)]">
              {progApps.map((app) => (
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
        </>
      )}

      {!loading && !restricted && !error && kind === "scholarships" && (
        <>
          {scholApps.length === 0 ? (
            <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">
              No scholarship applications in the queue yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--rule)]">
              {scholApps.map((app) => (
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
        </>
      )}

      {/* Program Application Review Drawer */}
      <ActionDrawer
        open={!!selectedProg}
        onClose={() => setSelectedProg(null)}
        kicker={selectedProg ? `Programme Application AP-${String(selectedProg.id).padStart(3, "0")}` : ""}
        title={selectedProg?.program.name ?? "Application"}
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
            <DSection title="Applicant summary" index="01">
              <dl className="divide-y divide-[var(--rule)] text-sm">
                {[
                  ["Applicant", selectedProg.learner?.fullName ?? `Applicant #${selectedProg.id}`],
                  ["Programme", selectedProg.program.name],
                  ["Status", statusLabel(selectedProg.status)],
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
            <DSection title="Reviewer decision note" index="03">
              <DField
                label="Notes for the applicant (optional)"
                value={notes}
                onChange={setNotes}
                textarea
                placeholder="Share feedback or specify missing documents..."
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
            <DSection title="Applicant summary" index="01">
              <dl className="divide-y divide-[var(--rule)] text-sm">
                {[
                  ["Applicant", selectedSchol.learner?.fullName ?? `Applicant #${selectedSchol.id}`],
                  ["Scholarship", selectedSchol.scholarship.title],
                  ["Status", statusLabel(selectedSchol.status)],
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
            <DSection title="Reviewer decision note" index="03">
              <DField
                label="Notes for the applicant (optional)"
                value={notes}
                onChange={setNotes}
                textarea
                placeholder="Share committee notes or follow-up requests..."
              />
            </DSection>
          </>
        )}
      </ActionDrawer>
    </BezelCard>
  );
}

// Programmes Tab
function ProgramsTab({
  toast,
  onChanged,
}: {
  toast: ReturnType<typeof useToast>;
  onChanged: () => void;
}) {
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
      onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  const handleArchive = async () => {
    if (!confirmArchive) return;
    try {
      await programsUpdate(confirmArchive.item.id, { archived: confirmArchive.archive });
      toast(
        confirmArchive.archive ? "Programme unpublished" : "Programme published",
        confirmArchive.archive ? "info" : "ok"
      );
      setConfirmArchive(null);
      load(page);
      onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Programmes managed</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} total listings</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-2">
            <Search className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} />
            <input
              aria-label="Filter programmes"
              placeholder="Filter programmes..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                load(0, e.target.value);
              }}
              className="w-40 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
            />
          </div>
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

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((p) => (
          <li
            key={p.id}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <a
                href={`#/programs/${p.id}`}
                className="block truncate text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                {p.name}
              </a>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {[p.type, p.university?.name, p.applicationDeadline ? `Deadline ${safeDate(p.applicationDeadline)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  color: p.archived ? "var(--oxblood)" : "var(--moss)",
                  background: p.archived
                    ? "color-mix(in srgb, var(--oxblood) 12%, var(--paper-raised))"
                    : "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
                }}
              >
                {p.archived ? "Unpublished" : "Published"}
              </span>
              <button
                type="button"
                onClick={() => setDrawer({ open: true, editing: p })}
                className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
              >
                Edit
              </button>
              {p.archived ? (
                <button
                  type="button"
                  onClick={() => setConfirmArchive({ item: p, archive: false })}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--moss)] hover:border-[var(--moss)]"
                >
                  Publish
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmArchive({ item: p, archive: true })}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)] hover:border-[var(--oxblood)]"
                >
                  Unpublish
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {total > 20 && (
        <div className="mt-5 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-xs">
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={page === 0}
            onClick={() => load(page - 1)}
          >
            Previous
          </PillButton>
          <span className="text-[var(--ink-soft)]">
            Page {page + 1} of {Math.ceil(total / 20)}
          </span>
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={(page + 1) * 20 >= total}
            onClick={() => load(page + 1)}
          >
            Next
          </PillButton>
        </div>
      )}

      <RepProgramDrawer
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

function RepProgramDrawer({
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
      title={editing ? "Editing programme" : "New programme listing"}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ink btn-ghost">
            <span>Cancel</span>
          </button>
          <button type="button" onClick={() => onSave(v)} className="btn-ink btn-gold">
            <span>{editing ? "Save changes" : "Publish"}</span>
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
      <DSection title="Overview" index="03">
        <DField
          label="Description"
          value={v.description ?? ""}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
          placeholder="A clear two to three sentence summary."
        />
      </DSection>
    </ActionDrawer>
  );
}

// Scholarships Tab
function ScholarshipsTab({
  toast,
  onChanged,
}: {
  toast: ReturnType<typeof useToast>;
  onChanged: () => void;
}) {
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
      onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    }
  };

  const handleArchive = async () => {
    if (!confirmArchive) return;
    try {
      await scholarshipsUpdate(confirmArchive.item.id, { archived: confirmArchive.archive });
      toast(
        confirmArchive.archive ? "Scholarship unpublished" : "Scholarship published",
        confirmArchive.archive ? "info" : "ok"
      );
      setConfirmArchive(null);
      load(page);
      onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed.", "err");
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Scholarships managed</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} total listings</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-3.5 py-2">
            <Search className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} />
            <input
              aria-label="Filter scholarships"
              placeholder="Filter scholarships..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                load(0, e.target.value);
              }}
              className="w-40 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-faint)]"
            />
          </div>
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

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((s) => (
          <li
            key={s.id}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <a
                href={`#/scholarships/${s.id}`}
                className="block truncate text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                {s.title}
              </a>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {[s.funder, safeMoney(s.amount, s.currency), s.deadline ? `Deadline ${safeDate(s.deadline)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  color: s.archived ? "var(--oxblood)" : "var(--moss)",
                  background: s.archived
                    ? "color-mix(in srgb, var(--oxblood) 12%, var(--paper-raised))"
                    : "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
                }}
              >
                {s.archived ? "Unpublished" : "Published"}
              </span>
              <button
                type="button"
                onClick={() => setDrawer({ open: true, editing: s })}
                className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
              >
                Edit
              </button>
              {s.archived ? (
                <button
                  type="button"
                  onClick={() => setConfirmArchive({ item: s, archive: false })}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--moss)] hover:border-[var(--moss)]"
                >
                  Publish
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmArchive({ item: s, archive: true })}
                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxblood)] hover:border-[var(--oxblood)]"
                >
                  Unpublish
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {total > 20 && (
        <div className="mt-5 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-xs">
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={page === 0}
            onClick={() => load(page - 1)}
          >
            Previous
          </PillButton>
          <span className="text-[var(--ink-soft)]">
            Page {page + 1} of {Math.ceil(total / 20)}
          </span>
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={(page + 1) * 20 >= total}
            onClick={() => load(page + 1)}
          >
            Next
          </PillButton>
        </div>
      )}

      <RepScholarshipDrawer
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
            ? "The listing will be removed from the public catalogue immediately. Existing applications remain intact."
            : "The scholarship will appear in the public catalogue immediately."
        }
        confirmLabel={confirmArchive?.archive ? "Unpublish" : "Publish"}
        danger={!!confirmArchive?.archive}
      />
    </BezelCard>
  );
}

function RepScholarshipDrawer({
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
      title={editing ? "Editing scholarship" : "New scholarship listing"}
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
            <span>{editing ? "Save changes" : "Publish"}</span>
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

// Events Tab
function EventsTab({ toast }: { toast: ReturnType<typeof useToast> }) {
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
      setError(e instanceof ApiError ? e.message : "Failed to load events.");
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
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Webinars &amp; office hours</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} scheduled sessions</p>
        </div>
        <PillButton variant="accent" withIcon={false} onClick={() => setDrawer(true)}>
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Schedule event
          </span>
        </PillButton>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && items.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No events scheduled yet.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {items.map((w) => (
          <li
            key={w.id}
            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <a
                href={`#/webinars/${w.id}`}
                className="block truncate text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
              >
                {w.title}
              </a>
              <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                {[
                  safeDate(w.scheduledAt),
                  w.durationMinutes ? `${w.durationMinutes} min` : null,
                  w.speakerAffiliation,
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

      {total > 20 && (
        <div className="mt-5 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-xs">
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={page === 0}
            onClick={() => load(page - 1)}
          >
            Previous
          </PillButton>
          <span className="text-[var(--ink-soft)]">
            Page {page + 1} of {Math.ceil(total / 20)}
          </span>
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={(page + 1) * 20 >= total}
            onClick={() => load(page + 1)}
          >
            Next
          </PillButton>
        </div>
      )}

      <RepWebinarDrawer open={drawer} onClose={() => setDrawer(false)} onSave={handleCreate} />
    </BezelCard>
  );
}

function RepWebinarDrawer({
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
      kicker="New Event"
      title="Schedule a webinar or office hour"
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
        <DField
          label="Title"
          value={v.title ?? ""}
          onChange={(t) => setV({ ...v, title: t })}
          placeholder="Open office hours: January admissions round"
        />
        <DField
          label="Speaker / affiliation"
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
          placeholder="Short overview of topics and Q&A."
        />
      </DSection>
    </ActionDrawer>
  );
}

// Enquiries Tab
function EnquiriesTab({ toast }: { toast: ReturnType<typeof useToast> }) {
  const [convs, setConvs] = useState<ConversationDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openConv, setOpenConv] = useState<ConversationDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async (p = 0) => {
    setLoading(true);
    setError("");
    try {
      const data = await messagesList({ page: p, size: 20 });
      setConvs(data.content);
      setTotal(data.page.totalElements);
      setPage(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load enquiries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(0);
  }, [load]);

  const openEnquiry = async (c: ConversationDto) => {
    setDetailLoading(true);
    setReply("");
    try {
      const detail = await messagesGet(c.id);
      setOpenConv(detail);
      setConvs((p) => p.map((x) => (x.id === c.id ? { ...x, unreadCount: 0 } : x)));
    } catch {
      toast("Failed to open enquiry.", "err");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSendReply = async () => {
    if (!openConv || !reply.trim()) return;
    setSending(true);
    try {
      await messagesReply(openConv.id, { body: reply });
      toast("Reply sent", "ok");
      setReply("");
      const detail = await messagesGet(openConv.id);
      setOpenConv(detail);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to send reply.", "err");
    } finally {
      setSending(false);
    }
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Candidate enquiries</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">{total} active conversations</p>
        </div>
      </header>

      {loading && <Skeleton lines={4} />}
      {!loading && error && <ErrorRetry message={error} onRetry={() => load(page)} />}
      {!loading && !error && convs.length === 0 && (
        <p className="py-10 text-center !text-sm text-[var(--ink-soft)]">No enquiries yet.</p>
      )}

      <ul className="divide-y divide-[var(--rule)]">
        {convs.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <button
              type="button"
              onClick={() => openEnquiry(c)}
              className="min-w-0 flex-1 text-left"
            >
              <div className="flex items-center gap-2">
                {(c.unreadCount ?? 0) > 0 && (
                  <span className="h-2 w-2 rounded-full bg-[var(--oxford)]" />
                )}
                <span className="truncate text-sm font-semibold text-[var(--ink)]">
                  {c.otherParty?.fullName ?? "Candidate"}
                </span>
              </div>
              <div className="mt-0.5 truncate text-xs text-[var(--ink-soft)]">
                {c.subject ?? "(no subject)"}
                {c.lastPreview ? `: "${c.lastPreview.slice(0, 50)}..."` : ""}
              </div>
            </button>
            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--ink-faint)]">{safeDate(c.lastMessageAt)}</span>
              <button
                type="button"
                onClick={() => openEnquiry(c)}
                className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
              >
                Open
              </button>
            </div>
          </li>
        ))}
      </ul>

      {total > 20 && (
        <div className="mt-5 flex items-center justify-between border-t border-[var(--rule)] pt-4 text-xs">
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={page === 0}
            onClick={() => load(page - 1)}
          >
            Previous
          </PillButton>
          <span className="text-[var(--ink-soft)]">
            Page {page + 1} of {Math.ceil(total / 20)}
          </span>
          <PillButton
            variant="ghost"
            withIcon={false}
            disabled={(page + 1) * 20 >= total}
            onClick={() => load(page + 1)}
          >
            Next
          </PillButton>
        </div>
      )}

      <ActionDrawer
        open={!!openConv}
        onClose={() => setOpenConv(null)}
        kicker={openConv?.otherParty?.fullName ?? "Candidate Enquiry"}
        title={openConv?.subject ?? "(no subject)"}
        footer={
          <>
            <button type="button" onClick={() => setOpenConv(null)} className="btn-ink btn-ghost">
              <span>Close</span>
            </button>
            <button
              type="button"
              onClick={handleSendReply}
              disabled={sending || !reply.trim()}
              className="btn-ink btn-gold"
              style={{ opacity: sending ? 0.65 : 1 }}
            >
              <span>{sending ? "Sending..." : "Send reply"}</span>
            </button>
          </>
        }
      >
        {detailLoading && <Skeleton lines={3} />}
        {!detailLoading && openConv && (
          <>
            <DSection title="Conversation thread" index="01">
              <div className="space-y-3">
                {(openConv.messages ?? []).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-[var(--rule)] bg-[var(--paper-raised)] p-4"
                  >
                    <div className="mb-1.5 text-xs font-medium text-[var(--ink-faint)]">
                      {m.sender?.fullName ?? "Member"} · {safeDate(m.sentAt)}
                    </div>
                    <p className="!text-sm !leading-relaxed text-[var(--ink)]">{m.body}</p>
                  </div>
                ))}
                {(openConv.messages ?? []).length === 0 && (
                  <p className="!text-sm text-[var(--ink-soft)]">No messages in this thread yet.</p>
                )}
              </div>
            </DSection>
            <DSection title="Your reply" index="02">
              <DField
                label="Reply"
                value={reply}
                onChange={setReply}
                textarea
                placeholder="Write a clear, helpful response..."
              />
            </DSection>
          </>
        )}
      </ActionDrawer>
    </BezelCard>
  );
}

// Institution Profile (localStorage)
function InstitutionSection({ toast }: { toast: ReturnType<typeof useToast> }) {
  const [v, setV] = useState<InstProfile>(loadInst);

  const handleSave = () => {
    saveInst(v);
    toast("Institution profile saved on this device.", "ok");
  };

  return (
    <BezelCard>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
        <div>
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Institution profile</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Stored locally on this device for your representative workspace.
          </p>
        </div>
        <PillButton variant="accent" withIcon={false} onClick={handleSave}>
          Save profile
        </PillButton>
      </header>

      <div className="mt-6 space-y-6">
        <DGrid>
          <DField
            label="Institution name"
            value={v.name}
            onChange={(t) => setV({ ...v, name: t })}
          />
          <DField label="Founded" value={v.founded} onChange={(t) => setV({ ...v, founded: t })} />
        </DGrid>
        <DField
          label="Public contact"
          value={v.contact}
          onChange={(t) => setV({ ...v, contact: t })}
          placeholder="admissions@university.edu"
        />
        <DField
          label="Description"
          value={v.description}
          onChange={(t) => setV({ ...v, description: t })}
          textarea
        />
        <label className="flex items-center justify-between rounded-2xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm font-medium text-[var(--ink)]">
          <span>Accepting applications this cycle</span>
          <input
            type="checkbox"
            checked={v.accepting}
            onChange={(e) => setV({ ...v, accepting: e.target.checked })}
            className="h-4 w-4 accent-[var(--oxford)]"
          />
        </label>
      </div>
    </BezelCard>
  );
}

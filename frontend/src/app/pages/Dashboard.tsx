import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Bookmark,
  CalendarClock,
  Check,
  FileCheck2,
  LayoutDashboard,
  Trash2,
  User,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { AcademicTools, InsightChart } from "../components/AcademicInsights";
import { useRouter } from "../router";
import { SplitFlap } from "../components/SplitFlap";
import { ActionDrawer, Confirm, DField, DSection } from "../components/ActionDrawer";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { ApiError } from "../api/client";
import { statusLabel, fmtDate } from "../api/format";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  programApplicationsMe,
  scholarshipApplicationsMe,
  programApplicationWithdraw,
  scholarshipApplicationWithdraw,
  savedItemsList,
  savedItemsDelete,
  notificationsList,
  notificationsMarkRead,
  notificationsReadAll,
  agentDigest,
  learnerProfileGet,
  learnerProfilePut,
  type ProgramApplicationDto,
  type ScholarshipApplicationDto,
  type SavedItemDto,
  type NotificationDto,
  type DigestResponse,
  type LearnerProfileDto,
} from "../api/endpoints";

const TABS = [
  { key: "overview", label: "Overview", Icon: LayoutDashboard },
  { key: "applications", label: "Applications", Icon: FileCheck2 },
  { key: "saved", label: "Saved", Icon: Bookmark },
  { key: "notifications", label: "Notifications", Icon: Bell },
  { key: "digest", label: "Digest", Icon: CalendarClock },
  { key: "profile", label: "Profile", Icon: User },
] as const;

type TabKey = (typeof TABS)[number]["key"];

type AppRow = {
  id: number;
  targetId: number;
  ref: string;
  kind: "program" | "scholarship";
  title: string;
  subtitle?: string;
  submitted: string;
  status: string;
  displayStatus: string;
};

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Not listed";
}

function buildRows(
  progApps: ProgramApplicationDto[],
  scholApps: ScholarshipApplicationDto[]
): AppRow[] {
  const rows: AppRow[] = [];
  for (const a of progApps) {
    rows.push({
      id: a.id,
      targetId: a.program.id,
      ref: `AP-${String(a.id).padStart(3, "0")}`,
      kind: "program",
      title: a.program.name,
      subtitle: a.program.university?.name,
      submitted: safeDate(a.createdAt),
      status: a.status,
      displayStatus: statusLabel(a.status),
    });
  }
  for (const a of scholApps) {
    rows.push({
      id: a.id,
      targetId: a.scholarship.id,
      ref: `SC-${String(a.id).padStart(3, "0")}`,
      kind: "scholarship",
      title: a.scholarship.title,
      submitted: safeDate(a.createdAt),
      status: a.status,
      displayStatus: statusLabel(a.status),
    });
  }
  return rows;
}

function Skeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="my-3 h-4 rounded-full motion-safe:animate-pulse"
          style={{ background: "var(--rule-strong)", width: `${85 - i * 12}%`, opacity: 0.55 }}
        />
      ))}
    </div>
  );
}

function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <CleanEmptyState
      title="Could not load data"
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

export default function Dashboard() {
  const toast = useToast();
  const { session } = useSession();
  const { query } = useRouter();
  const [tab, setTab] = useState<TabKey>(
    () => TABS.find((t) => t.key === query.get("tab"))?.key ?? "overview"
  );

  useEffect(() => {
    const requested = TABS.find((t) => t.key === query.get("tab"));
    if (requested) setTab(requested.key);
  }, [query]);

  const [appRows, setAppRows] = useState<AppRow[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsError, setAppsError] = useState("");

  const [saved, setSaved] = useState<SavedItemDto[]>([]);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState("");

  const [notifs, setNotifs] = useState<NotificationDto[]>([]);
  const [notifsLoading, setNotifsLoading] = useState(true);
  const [notifsError, setNotifsError] = useState("");

  const [digest, setDigest] = useState<DigestResponse | null>(null);
  const [digestLoading, setDigestLoading] = useState(true);
  const [digestError, setDigestError] = useState("");

  const [viewApp, setViewApp] = useState<AppRow | null>(null);
  const [withdrawApp, setWithdrawApp] = useState<AppRow | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const loadApps = useCallback(async () => {
    setAppsLoading(true);
    setAppsError("");
    try {
      const [prog, schol] = await Promise.all([
        programApplicationsMe(),
        scholarshipApplicationsMe(),
      ]);
      setAppRows(buildRows(prog, schol));
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setAppRows([]);
      } else {
        setAppsError(e instanceof ApiError ? e.message : "Failed to load applications.");
      }
    } finally {
      setAppsLoading(false);
    }
  }, []);

  const loadSaved = useCallback(async () => {
    setSavedLoading(true);
    setSavedError("");
    try {
      const items = await savedItemsList();
      setSaved(items);
    } catch (e) {
      setSavedError(e instanceof ApiError ? e.message : "Failed to load saved items.");
    } finally {
      setSavedLoading(false);
    }
  }, []);

  const loadNotifs = useCallback(async () => {
    setNotifsLoading(true);
    setNotifsError("");
    try {
      const data = await notificationsList({ page: 0, size: 50 });
      setNotifs(data.content);
    } catch (e) {
      setNotifsError(e instanceof ApiError ? e.message : "Failed to load notifications.");
    } finally {
      setNotifsLoading(false);
    }
  }, []);

  const loadDigest = useCallback(async () => {
    setDigestLoading(true);
    setDigestError("");
    try {
      const data = await agentDigest();
      setDigest(data);
    } catch (e) {
      setDigestError(e instanceof ApiError ? e.message : "Failed to load digest.");
    } finally {
      setDigestLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApps();
    loadSaved();
    loadNotifs();
    loadDigest();
  }, [loadApps, loadSaved, loadNotifs, loadDigest]);

  const unreadNotifCount = notifs.filter((n) => !n.readAt).length;
  const digestUrgentCount = digest?.urgent.length ?? 0;

  const handleWithdraw = async () => {
    if (!withdrawApp) return;
    setWithdrawing(true);
    try {
      if (withdrawApp.kind === "program") {
        await programApplicationWithdraw(withdrawApp.id);
      } else {
        await scholarshipApplicationWithdraw(withdrawApp.id);
      }
      toast("Application withdrawn", "info");
      setWithdrawApp(null);
      await loadApps();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Withdrawal failed.", "err");
    } finally {
      setWithdrawing(false);
    }
  };

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 6 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  })();

  const firstName = session.name.split(" ")[0] || "Friend";

  const quickActions =
    session.role === "Funder"
      ? [
          {
            label: "Research Funding",
            to: "#/funding",
            desc: "Review disclosure-scored campaigns and manage pledges.",
          },
          {
            label: "Explore Labs & Faculty",
            to: "#/explore",
            desc: "Search universities, laboratories, and principal investigators.",
          },
          {
            label: "Academic Blogs",
            to: "#/blogs",
            desc: "Read field notes and follow research teams.",
          },
        ]
      : [
          {
            label: "Explore & Search",
            to: "#/explore",
            desc: "Search universities, laboratories, professors, and active projects.",
          },
          {
            label: "Faculty & Interviews",
            to: "#/faculty",
            desc: "Complete prerequisite readings and rehearse faculty interviews.",
          },
          {
            label: "Publishing & Funding",
            to: "#/publishing",
            desc: "Match journals and conferences or explore funded research.",
          },
        ];

  return (
    <>
      <PageIntro
        index="Workspace"
        kicker={`${session.role} Dashboard`}
        title={
          <>
            <span style={{ color: "var(--ink-soft)" }}>{greeting},</span> {firstName}.
          </>
        }
        lede="Track applications, saved opportunities, upcoming deadlines, and advisory tools in one place."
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
                <div className="truncate text-xs text-[var(--ink-faint)]">{session.email}</div>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--rule)] pt-3">
              <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
                {session.role}
              </span>
              <a
                href="#/profile/me"
                className="text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)]"
              >
                View profile
              </a>
            </div>
          </BezelCard>

          {/* Mobile pill tabs */}
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {TABS.map(({ key, label, Icon }) => {
              const active = key === tab;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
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
            <nav aria-label="Dashboard sections" className="space-y-1">
              {TABS.map(({ key, label, Icon }) => {
                const active = key === tab;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all"
                    style={{
                      background: active
                        ? "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))"
                        : "transparent",
                      color: active ? "var(--oxford)" : "var(--ink-soft)",
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1">{label}</span>
                    {key === "notifications" && unreadNotifCount > 0 && (
                      <span className="rounded-full bg-[var(--oxford)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-foreground)]">
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </BezelCard>
        </aside>

        {/* Main Column */}
        <div className="col-span-12 space-y-8 lg:col-span-9">
          {/* Stat cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { l: "Applications", n: appRows.length, p: 2, busy: appsLoading, error: appsError },
              { l: "Saved items", n: saved.length, p: 2, busy: savedLoading, error: savedError },
              { l: "Unread notices", n: unreadNotifCount, p: 2, busy: notifsLoading, error: notifsError },
              { l: "Urgent deadlines", n: digestUrgentCount, p: 2, busy: digestLoading, error: digestError },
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

          {/* Overview Tab */}
          {tab === "overview" && (
            <section className="space-y-8">
              <div className="grid min-w-0 gap-5 xl:grid-cols-2">
                <InsightChart
                  title="Your application pipeline"
                  description="Current status of your program and scholarship applications."
                  data={["PENDING", "NEEDS_INFO", "APPROVED", "REJECTED", "WITHDRAWN"].map((status) => ({
                    label: statusLabel(status),
                    value: appRows.filter((a) => a.status === status).length,
                  }))}
                  loading={appsLoading}
                  error={appsError}
                  onRetry={loadApps}
                />
                <InsightChart
                  title="Your opportunity shortlist"
                  description="Saved items grouped by opportunity type."
                  data={[
                    { label: "Universities", value: saved.filter((s) => s.itemType === "UNIVERSITY").length },
                    { label: "Programs", value: saved.filter((s) => s.itemType === "PROGRAM").length },
                    { label: "Scholarships", value: saved.filter((s) => s.itemType === "SCHOLARSHIP").length },
                    { label: "Research projects", value: saved.filter((s) => s.itemType === "RESEARCH_PROJECT").length },
                    {
                      label: "Funding & venues",
                      value: saved.filter(
                        (s) => s.itemType === "FUNDING_CAMPAIGN" || s.itemType === "VENUE"
                      ).length,
                    },
                    {
                      label: "Blogs & webinars",
                      value: saved.filter(
                        (s) =>
                          s.itemType === "BLOG_POST" ||
                          s.itemType === "WEBINAR" ||
                          s.itemType === "RESOURCE"
                      ).length,
                    },
                  ]}
                  loading={savedLoading}
                  error={savedError}
                  onRetry={loadSaved}
                />
              </div>

              <div>
                <h2 className="mb-4 !text-xl !font-bold text-[var(--ink)]">Academic advisory tools</h2>
                <AcademicTools />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {quickActions.map((c) => (
                  <a key={c.label} href={c.to} className="block h-full">
                    <BezelCard interactive innerClassName="flex h-full flex-col justify-between p-5">
                      <div>
                        <h3 className="!text-base !font-semibold text-[var(--ink)]">{c.label}</h3>
                        <p className="mt-2 !text-xs !leading-relaxed text-[var(--ink-soft)]">{c.desc}</p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)]">
                        Open <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    </BezelCard>
                  </a>
                ))}
              </div>

              <BezelCard>
                <header className="flex items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                  <h2 className="!text-lg !font-semibold text-[var(--ink)]">Recent applications</h2>
                  <button
                    type="button"
                    onClick={() => setTab("applications")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)] hover:underline"
                  >
                    View all <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </header>
                {appsLoading && <Skeleton lines={3} className="py-4" />}
                {!appsLoading && appsError && (
                  <p className="py-4 !text-sm" style={{ color: "var(--oxblood)" }}>
                    {appsError}
                  </p>
                )}
                {!appsLoading && !appsError && appRows.length === 0 && (
                  <p className="py-6 !text-sm text-[var(--ink-soft)]">
                    No applications yet.{" "}
                    <a href="#/programs" className="font-semibold text-[var(--oxford)] hover:underline">
                      Browse programmes
                    </a>
                  </p>
                )}
                <ul className="divide-y divide-[var(--rule)]">
                  {appRows.slice(0, 4).map((a) => (
                    <li key={a.ref} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[var(--ink)]">{a.title}</div>
                        {a.subtitle && (
                          <div className="truncate text-xs text-[var(--ink-soft)]">{a.subtitle}</div>
                        )}
                      </div>
                      <span
                        className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold"
                        style={statusPillStyle(a.status)}
                      >
                        {a.displayStatus}
                      </span>
                    </li>
                  ))}
                </ul>
              </BezelCard>
            </section>
          )}

          {/* Applications Tab */}
          {tab === "applications" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Applications</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Program and scholarship submissions linked to your account.
                  </p>
                </div>
                <PillLink href="#/programs" variant="accent">
                  Browse programmes
                </PillLink>
              </header>

              {appsLoading && <Skeleton lines={4} className="py-4" />}
              {!appsLoading && appsError && <ErrorRetry message={appsError} onRetry={loadApps} />}
              {!appsLoading && !appsError && appRows.length === 0 && (
                <div className="py-10 text-center">
                  <p className="!text-sm text-[var(--ink-soft)]">You have not submitted any applications yet.</p>
                  <div className="mt-5 flex justify-center">
                    <PillLink href="#/programs" variant="primary">
                      Explore programmes
                    </PillLink>
                  </div>
                </div>
              )}

              {!appsLoading && !appsError && appRows.length > 0 && (
                <div className="mt-4 overflow-x-auto no-scrollbar">
                  <table className="w-full min-w-[600px] text-left">
                    <thead>
                      <tr className="border-b border-[var(--rule)] text-xs font-semibold text-[var(--ink-faint)]">
                        <th className="py-3 pr-3">Ref</th>
                        <th className="py-3 pr-3">Opportunity</th>
                        <th className="hidden py-3 pr-3 md:table-cell">Submitted</th>
                        <th className="py-3 pr-3">Status</th>
                        <th className="py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--rule)] text-sm">
                      {appRows.map((a) => (
                        <tr key={a.ref}>
                          <td className="py-4 pr-3 font-mono text-xs font-semibold text-[var(--oxford)]">
                            {a.ref}
                          </td>
                          <td className="py-4 pr-3">
                            <div className="font-semibold text-[var(--ink)]">{a.title}</div>
                            {a.subtitle && (
                              <div className="text-xs text-[var(--ink-soft)]">{a.subtitle}</div>
                            )}
                          </td>
                          <td className="hidden py-4 pr-3 text-xs text-[var(--ink-soft)] md:table-cell">
                            {a.submitted}
                          </td>
                          <td className="py-4 pr-3">
                            <span
                              className="inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold"
                              style={statusPillStyle(a.status)}
                            >
                              {a.displayStatus}
                            </span>
                          </td>
                          <td className="py-4 text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setViewApp(a)}
                                className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                              >
                                View
                              </button>
                              {(a.status === "PENDING" || a.status === "NEEDS_INFO") && (
                                <button
                                  type="button"
                                  onClick={() => setWithdrawApp(a)}
                                  className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
                                >
                                  Withdraw
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </BezelCard>
          )}

          {/* Saved Tab */}
          {tab === "saved" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Saved items</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Bookmarked universities, programmes, scholarships, and research listings.
                  </p>
                </div>
                {saved.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await Promise.all(saved.map((s) => savedItemsDelete(s.id)));
                        setSaved([]);
                        toast("Cleared saved list", "info");
                      } catch {
                        toast("Failed to clear saved list", "err");
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Clear all
                  </button>
                )}
              </header>

              {savedLoading && <Skeleton lines={3} className="py-4" />}
              {!savedLoading && savedError && <ErrorRetry message={savedError} onRetry={loadSaved} />}
              {!savedLoading && !savedError && saved.length === 0 && (
                <div className="py-10 text-center">
                  <p className="!text-sm text-[var(--ink-soft)]">Nothing saved yet.</p>
                  <div className="mt-5 flex justify-center">
                    <PillLink href="#/programs" variant="primary">
                      Browse programmes
                    </PillLink>
                  </div>
                </div>
              )}

              <ul className="divide-y divide-[var(--rule)]">
                {saved.map((s) => {
                  const typeLabel = s.itemType
                    .replace(/_/g, " ")
                    .toLowerCase()
                    .replace(/\b\w/g, (c) => c.toUpperCase());
                  const href = (() => {
                    switch (s.itemType) {
                      case "UNIVERSITY":
                        return `#/universities/${s.itemId}`;
                      case "PROGRAM":
                        return `#/programs/${s.itemId}`;
                      case "SCHOLARSHIP":
                        return `#/scholarships/${s.itemId}`;
                      case "RESEARCH_PROJECT":
                        return `#/research/${s.itemId}`;
                      case "WEBINAR":
                        return `#/webinars/${s.itemId}`;
                      case "RESOURCE":
                        return `#/resources/${s.itemId}`;
                      case "BLOG_POST":
                        return `#/blogs/${s.itemId}`;
                      case "FUNDING_CAMPAIGN":
                        return `#/funding/${s.itemId}`;
                      case "VENUE":
                        return "#/publishing";
                      default:
                        return "#/";
                    }
                  })();
                  return (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <a
                          href={href}
                          className="block truncate text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)]"
                        >
                          {s.title ?? `${typeLabel} #${s.itemId}`}
                        </a>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
                          <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium">
                            {typeLabel}
                          </span>
                          <span>Saved {safeDate(s.createdAt)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await savedItemsDelete(s.id);
                            setSaved((prev) => prev.filter((x) => x.id !== s.id));
                            toast("Removed from saved list", "info");
                          } catch {
                            toast("Failed to remove item", "err");
                          }
                        }}
                        className="rounded-full border border-[var(--rule-strong)] px-3 py-1 text-xs font-semibold text-[var(--ink-soft)] hover:border-[var(--oxblood)] hover:text-[var(--oxblood)]"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            </BezelCard>
          )}

          {/* Notifications Tab */}
          {tab === "notifications" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Notifications</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Status updates, messages, and deadline alerts.
                  </p>
                </div>
                {notifs.some((n) => !n.readAt) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await notificationsReadAll();
                        setNotifs((prev) =>
                          prev.map((n) => ({ ...n, readAt: new Date().toISOString() }))
                        );
                        toast("Marked all as read", "ok");
                      } catch {
                        toast("Failed to mark all read", "err");
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </header>

              {notifsLoading && <Skeleton lines={3} className="py-4" />}
              {!notifsLoading && notifsError && (
                <ErrorRetry message={notifsError} onRetry={loadNotifs} />
              )}
              {!notifsLoading && !notifsError && notifs.length === 0 && (
                <p className="py-8 text-center !text-sm text-[var(--ink-soft)]">
                  No notifications yet.
                </p>
              )}

              <ul className="divide-y divide-[var(--rule)]">
                {notifs.map((n) => {
                  const unread = !n.readAt;
                  return (
                    <li key={n.id} className="flex items-start gap-3.5 py-4">
                      <span
                        className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          background: unread ? "var(--oxford)" : "var(--rule-strong)",
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        {n.title && (
                          <div className="text-sm font-semibold text-[var(--ink)]">{n.title}</div>
                        )}
                        <button
                          type="button"
                          className="mt-0.5 text-left text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
                          onClick={async () => {
                            if (unread) {
                              try {
                                await notificationsMarkRead(n.id);
                                setNotifs((prev) =>
                                  prev.map((x) =>
                                    x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x
                                  )
                                );
                              } catch {
                                // silent
                              }
                            }
                          }}
                        >
                          {n.message}
                        </button>
                      </div>
                      <span className="shrink-0 text-xs text-[var(--ink-faint)]">
                        {safeDate(n.createdAt)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </BezelCard>
          )}

          {/* Digest Tab */}
          {tab === "digest" && (
            <BezelCard>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-4">
                <div>
                  <h2 className="!text-xl !font-bold text-[var(--ink)]">Weekly Deadline Digest</h2>
                  <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
                    Closing dates across your saved opportunities and registered webinars.
                  </p>
                </div>
                <PillLink href="#/digest" variant="ghost">
                  Open full digest
                </PillLink>
              </header>

              {digestLoading && <Skeleton lines={5} className="py-4" />}
              {!digestLoading && digestError && (
                <ErrorRetry message={digestError} onRetry={loadDigest} />
              )}

              {!digestLoading && !digestError && digest && (
                <div className="mt-5 space-y-6">
                  {digest.urgent.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-semibold" style={{ color: "var(--oxblood)" }}>
                        Urgent: closing within 30 days
                      </div>
                      <ul className="divide-y divide-[var(--rule)] rounded-2xl border border-[var(--rule)] px-4">
                        {digest.urgent.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-3 py-3.5 text-sm">
                            <span className="font-semibold text-[var(--ink)]">{item.title}</span>
                            {item.deadline && (
                              <span className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ color: "var(--oxblood)", background: "color-mix(in srgb, var(--oxblood) 10%, var(--paper-raised))" }}>
                                {safeDate(item.deadline)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {digest.approaching.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-semibold text-[var(--oxford)]">
                        Approaching: within 90 days
                      </div>
                      <ul className="divide-y divide-[var(--rule)] rounded-2xl border border-[var(--rule)] px-4">
                        {digest.approaching.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-3 py-3.5 text-sm">
                            <span className="font-semibold text-[var(--ink)]">{item.title}</span>
                            {item.deadline && (
                              <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-semibold text-[var(--oxford)]">
                                {safeDate(item.deadline)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {digest.webinars.length > 0 && (
                    <div>
                      <div className="mb-2 text-xs font-semibold text-[var(--ink-faint)]">
                        Upcoming webinars
                      </div>
                      <ul className="divide-y divide-[var(--rule)] rounded-2xl border border-[var(--rule)] px-4">
                        {digest.webinars.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-3 py-3.5 text-sm">
                            <span className="font-semibold text-[var(--ink)]">{item.title}</span>
                            {item.deadline && (
                              <span className="shrink-0 text-xs text-[var(--ink-soft)]">
                                {safeDate(item.deadline)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {digest.urgent.length === 0 &&
                    digest.approaching.length === 0 &&
                    digest.webinars.length === 0 && (
                      <p className="py-6 text-center !text-sm text-[var(--ink-soft)]">
                        Save programmes, scholarships, or register for webinars to populate your weekly digest.
                      </p>
                    )}
                </div>
              )}

              <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[var(--rule)] pt-5">
                <PillLink href="#/webinars" variant="ghost">
                  Browse webinars
                </PillLink>
                <PillLink href="#/digest" variant="accent">
                  Configure Sentinel
                </PillLink>
              </div>
            </BezelCard>
          )}

          {/* Profile Tab */}
          {tab === "profile" &&
            (session.role === "Learner" ? (
              <LearnerProfile />
            ) : (
              <BezelCard>
                <h2 className="!text-xl !font-bold text-[var(--ink)]">Profile settings</h2>
                <p className="mt-2 !text-sm text-[var(--ink-soft)]">
                  Manage your account preferences and role-specific profile fields in Settings.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <PillLink href="#/settings" variant="accent">
                    Open Settings
                  </PillLink>
                  {session.role === "Funder" && (
                    <PillLink href="#/funding" variant="ghost">
                      Manage Research Funding
                    </PillLink>
                  )}
                </div>
              </BezelCard>
            ))}
        </div>
      </section>

      <ApplicationView app={viewApp} onClose={() => setViewApp(null)} />

      <Confirm
        open={!!withdrawApp}
        onClose={() => setWithdrawApp(null)}
        onConfirm={handleWithdraw}
        title="Withdraw this application?"
        body="You can submit a new application later, but this submission will be removed from the active review queue."
        confirmLabel={withdrawing ? "Withdrawing..." : "Withdraw"}
        danger
      />
    </>
  );
}

function ApplicationView({ app, onClose }: { app: AppRow | null; onClose: () => void }) {
  if (!app) return null;
  return (
    <ActionDrawer
      open={!!app}
      onClose={onClose}
      kicker={`Application ${app.ref}`}
      title={app.title}
      footer={
        <>
          <a
            href={
              app.kind === "program"
                ? `#/programs/${app.targetId}`
                : `#/scholarships/${app.targetId}`
            }
            className="btn-ink btn-ghost"
          >
            <span>Open {app.kind}</span>
          </a>
          <a href="#/messages" className="btn-ink">
            <span>Message admissions</span>
          </a>
          <button type="button" onClick={onClose} className="btn-ink btn-gold">
            <span>Done</span>
          </button>
        </>
      }
    >
      <DSection title="Submission record" index="01">
        <dl className="divide-y divide-[var(--rule)] text-sm">
          {([
            ["Reference", app.ref],
            ["Type", app.kind === "program" ? "Programme" : "Scholarship"],
            ["Opportunity", app.title],
            ...(app.subtitle ? [["Institution", app.subtitle]] : []),
            ["Submitted", app.submitted],
            ["Status", app.displayStatus],
          ] as [string, string][]).map(([k, vv]) => (
            <div key={k} className="flex items-center justify-between gap-3 py-3">
              <dt className="text-xs font-medium text-[var(--ink-faint)]">{k}</dt>
              <dd className="text-right font-medium text-[var(--ink)]">{vv}</dd>
            </div>
          ))}
        </dl>
      </DSection>
    </ActionDrawer>
  );
}

function LearnerProfile() {
  const toast = useToast();
  const { session } = useSession();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [v, setV] = useState<LearnerProfileDto>({
    educationHistory: "",
    cgpa: "",
    ieltsScore: "",
    projects: "",
    publications: "",
    hobbies: "",
    nationality: "",
    socialLinks: "",
    bio: "",
  });

  useEffect(() => {
    learnerProfileGet()
      .then((data) => {
        setV({
          educationHistory: data.educationHistory ?? "",
          cgpa: data.cgpa ?? "",
          ieltsScore: data.ieltsScore ?? "",
          projects: data.projects ?? "",
          publications: data.publications ?? "",
          hobbies: data.hobbies ?? "",
          nationality: data.nationality ?? "",
          socialLinks: data.socialLinks ?? "",
          bio: data.bio ?? "",
        });
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load profile."))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await learnerProfilePut(v);
      toast("Profile saved", "ok");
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
          <h2 className="!text-xl !font-bold text-[var(--ink)]">Learner profile</h2>
          <p className="mt-0.5 !text-xs text-[var(--ink-soft)]">
            Used for personalized university recommendations and programme applications.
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

      {loading && <Skeleton lines={5} className="mt-4" />}
      {error && (
        <p className="mt-4 !text-sm" style={{ color: "var(--oxblood)" }}>
          {error}
        </p>
      )}

      {!loading && !error && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <DField label="Display name" value={session.name} onChange={() => {}} />
            <DField label="Email" value={session.email} onChange={() => {}} />
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <DField
              label="Nationality"
              value={v.nationality ?? ""}
              onChange={(t) => setV({ ...v, nationality: t })}
            />
            <DField
              label="CGPA"
              value={v.cgpa ?? ""}
              onChange={(t) => setV({ ...v, cgpa: t })}
            />
            <DField
              label="IELTS / English score"
              value={v.ieltsScore ?? ""}
              onChange={(t) => setV({ ...v, ieltsScore: t })}
            />
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <DField
              label="Social / portfolio links"
              value={v.socialLinks ?? ""}
              onChange={(t) => setV({ ...v, socialLinks: t })}
            />
            <DField
              label="Interests & hobbies"
              value={v.hobbies ?? ""}
              onChange={(t) => setV({ ...v, hobbies: t })}
            />
          </div>
          <DField
            label="Education history"
            value={v.educationHistory ?? ""}
            onChange={(t) => setV({ ...v, educationHistory: t })}
            textarea
          />
          <DField
            label="Projects & publications"
            value={v.projects ?? ""}
            onChange={(t) => setV({ ...v, projects: t })}
            textarea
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

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  CalendarClock,
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
} from "lucide-react";
import { ApiError } from "../api/client";
import {
  agentDigest,
  agentSentinelRun,
  type DigestItem,
  type DigestResponse,
  type SavedItemType,
} from "../api/endpoints";
import { fmtDate } from "../api/format";
import { AcademicToolNav } from "../components/AcademicInsights";
import { downloadIcsFile, type IcsEventInput } from "../components/AcademicPrimitives";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useSavedItems } from "../hooks/useSavedItems";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

function getISOWeek(): string {
  const d = new Date();
  const day = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - day);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

const HIDDEN_KEY = "insightnest.digest.hidden";
const SNOOZED_KEY = "insightnest.digest.snoozed";

function getHiddenIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

function saveHiddenIds(ids: Set<string>) {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...ids]));
  } catch {}
}

type SnoozedEntry = { key: string; until: string };

function getSnoozedEntries(): SnoozedEntry[] {
  try {
    return JSON.parse(localStorage.getItem(SNOOZED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function saveSnoozedEntries(entries: SnoozedEntry[]) {
  try {
    localStorage.setItem(SNOOZED_KEY, JSON.stringify(entries));
  } catch {}
}

function itemKey(item: DigestItem): string {
  return `${item.type.toUpperCase()}-${item.id}`;
}

function parseDeadlineMs(raw?: string | null): number {
  if (!raw) return Number.MAX_SAFE_INTEGER;
  const trimmed = raw.trim().replace(/\./g, "-");
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const t = Date.parse(`${trimmed}T23:59:59Z`);
    return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  }
  const t = Date.parse(trimmed);
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

function daysRemaining(raw?: string | null): number | null {
  const ms = parseDeadlineMs(raw);
  if (ms === Number.MAX_SAFE_INTEGER) return null;
  return Math.ceil((ms - Date.now()) / 86_400_000);
}

function sortChronologically(items: DigestItem[]): DigestItem[] {
  return [...items].sort((a, b) => {
    const da = parseDeadlineMs(a.deadline);
    const db = parseDeadlineMs(b.deadline);
    if (da !== db) return da - db;
    return a.title.localeCompare(b.title);
  });
}

function itemTypeLabel(type: string): string {
  switch (type.toUpperCase()) {
    case "PROGRAM":
      return "Programme";
    case "SCHOLARSHIP":
      return "Scholarship";
    case "WEBINAR":
      return "Webinar";
    case "RESEARCH_PROJECT":
      return "Research Project";
    case "FUNDING_CAMPAIGN":
      return "Research Grant";
    case "VENUE":
      return "Academic Venue";
    case "SUBMISSION_PLAN":
      return "Submission Plan";
    default:
      return "Opportunity";
  }
}

function toSaveableType(type: string): SavedItemType | null {
  const upper = type.toUpperCase();
  if (
    upper === "PROGRAM" ||
    upper === "SCHOLARSHIP" ||
    upper === "WEBINAR" ||
    upper === "RESEARCH_PROJECT" ||
    upper === "FUNDING_CAMPAIGN" ||
    upper === "VENUE"
  ) {
    return upper;
  }
  return null;
}

function applyRoute(item: DigestItem): string {
  switch (item.type.toUpperCase()) {
    case "PROGRAM":
      return `#/programs/${item.id}`;
    case "SCHOLARSHIP":
      return `#/scholarships/${item.id}`;
    case "WEBINAR":
      return `#/webinars/${item.id}`;
    case "RESEARCH_PROJECT":
      return `#/research/${item.id}`;
    case "FUNDING_CAMPAIGN":
      return `#/funding/${item.id}`;
    case "VENUE":
    case "SUBMISSION_PLAN":
      return "#/publishing";
    default:
      return "#/";
  }
}

function DaysLeftBadge({ deadline, urgent = false }: { deadline?: string; urgent?: boolean }) {
  if (!deadline) {
    return (
      <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-soft)]">
        TBD
      </span>
    );
  }
  const days = daysRemaining(deadline);
  const dateLabel = fmtDate(deadline).replace(/[\u2013\u2014]/g, "-");

  if (days != null && days < 0) {
    return (
      <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-faint)] tabular-nums">
        Passed · {dateLabel}
      </span>
    );
  }
  if (days === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--oxblood)_12%,transparent)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--oxblood)] tabular-nums">
        <CalendarClock className="h-3 w-3" strokeWidth={1.75} />
        <span>Due today · {dateLabel}</span>
      </span>
    );
  }
  if (days != null && (days <= 30 || urgent)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--oxblood)_11%,transparent)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--oxblood)] tabular-nums">
        <CalendarClock className="h-3 w-3" strokeWidth={1.75} />
        <span>{days}d left · {dateLabel}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--oxford)] tabular-nums">
      <span>{days != null ? `${days}d · ` : ""}{dateLabel}</span>
    </span>
  );
}

export default function Digest() {
  const { session } = useSession();
  const { items: savedItems, isSaved, toggle } = useSavedItems();
  const toast = useToast();
  const reduceMotion = useReducedMotion();

  const [digest, setDigest] = useState<DigestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [delivering, setDelivering] = useState(false);

  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(getHiddenIds);
  const [snoozedList, setSnoozedList] = useState<SnoozedEntry[]>(getSnoozedEntries);
  const [showSnoozed, setShowSnoozed] = useState(false);

  const load = useCallback(async () => {
    if (!session.signedIn) {
      setDigest(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await agentDigest();
      setDigest(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load your weekly digest.");
    } finally {
      setLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    void load();
  }, [load]);

  const deliver = async () => {
    setDelivering(true);
    try {
      const data = await agentSentinelRun();
      setDigest(data);
      toast("Digest delivered to your notifications.", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not deliver the digest.", "err");
    } finally {
      setDelivering(false);
    }
  };

  const todayIso = new Date().toISOString().split("T")[0];

  const isKeySnoozedOrHidden = useCallback(
    (k: string): boolean => {
      if (hiddenKeys.has(k)) return true;
      return snoozedList.some((e) => e.key === k && e.until > todayIso);
    },
    [hiddenKeys, snoozedList, todayIso]
  );

  const handleDismiss = (item: DigestItem) => {
    const k = itemKey(item);
    const next = new Set(hiddenKeys);
    next.add(k);
    setHiddenKeys(next);
    saveHiddenIds(next);
    toast("Dismissed from Sentinel (you can restore anytime).", "info");
  };

  const handleSnooze = (item: DigestItem) => {
    const k = itemKey(item);
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const next = snoozedList.filter((e) => e.key !== k);
    next.push({ key: k, until: d.toISOString().split("T")[0] });
    setSnoozedList(next);
    saveSnoozedEntries(next);
    toast("Snoozed for 7 days.", "info");
  };

  const handleRestoreOne = (item: DigestItem) => {
    const k = itemKey(item);
    const nextHidden = new Set(hiddenKeys);
    nextHidden.delete(k);
    setHiddenKeys(nextHidden);
    saveHiddenIds(nextHidden);

    const nextSnoozed = snoozedList.filter((e) => e.key !== k);
    setSnoozedList(nextSnoozed);
    saveSnoozedEntries(nextSnoozed);
    toast(`Restored "${item.title}" to Sentinel.`, "ok");
  };

  const handleRestoreAll = () => {
    const empty = new Set<string>();
    setHiddenKeys(empty);
    saveHiddenIds(empty);
    setSnoozedList([]);
    saveSnoozedEntries([]);
    setShowSnoozed(false);
    toast("Restored all snoozed and dismissed deadlines.", "ok");
  };

  // Merge backend digest + saved items with deadlines (webinars/research/funding/programmes/scholarships), sorted strictly ASC
  const mergedBuckets = useMemo(() => {
    if (!digest) return { urgent: [], approaching: [], webinars: [], mutedCount: 0 };

    const seen = new Set<string>();
    const rawUrgent: DigestItem[] = [];
    const rawApproaching: DigestItem[] = [];
    const rawWebinars: DigestItem[] = [];

    for (const u of digest.urgent ?? []) {
      seen.add(itemKey(u));
      rawUrgent.push(u);
    }
    for (const a of digest.approaching ?? []) {
      const k = itemKey(a);
      if (!seen.has(k)) {
        seen.add(k);
        rawApproaching.push(a);
      }
    }
    for (const w of digest.webinars ?? []) {
      const k = itemKey(w);
      if (!seen.has(k)) {
        seen.add(k);
        rawWebinars.push(w);
      }
    }

    // Supplement with any saved items carrying deadlines not already returned
    for (const sv of savedItems) {
      if (!sv.deadline || !sv.title) continue;
      const candidate: DigestItem = {
        type: sv.itemType,
        id: sv.itemId,
        title: sv.title,
        subtitle: sv.subtitle ?? undefined,
        deadline: sv.deadline,
        tracked: true,
      };
      const k = itemKey(candidate);
      if (seen.has(k)) continue;
      const days = daysRemaining(sv.deadline);
      if (days != null && days < 0) continue;
      seen.add(k);

      if (sv.itemType === "WEBINAR") {
        rawWebinars.push(candidate);
      } else if (days != null && days <= 30) {
        rawUrgent.push(candidate);
      } else {
        rawApproaching.push(candidate);
      }
    }

    const allCombined = [...rawUrgent, ...rawApproaching, ...rawWebinars];
    const mutedCount = allCombined.filter((i) => isKeySnoozedOrHidden(itemKey(i))).length;

    const filterFn = (i: DigestItem) =>
      showSnoozed ? true : !isKeySnoozedOrHidden(itemKey(i));

    return {
      urgent: sortChronologically(rawUrgent.filter(filterFn)),
      approaching: sortChronologically(rawApproaching.filter(filterFn)),
      webinars: sortChronologically(rawWebinars.filter(filterFn)),
      mutedCount,
    };
  }, [digest, savedItems, isKeySnoozedOrHidden, showSnoozed]);

  const allVisibleForCalendar = useMemo(
    () => [
      ...mergedBuckets.urgent,
      ...mergedBuckets.approaching,
      ...mergedBuckets.webinars,
    ].filter((i) => Boolean(i.deadline)),
    [mergedBuckets]
  );

  const handleExportIcs = () => {
    if (allVisibleForCalendar.length === 0) {
      toast("No dated deadlines available to export yet.", "info");
      return;
    }
    const events: IcsEventInput[] = allVisibleForCalendar.map((item) => ({
      uid: `sentinel-${item.type.toLowerCase()}-${item.id}@insightnest.org`,
      title: `[InsightNest ${itemTypeLabel(item.type)}] ${item.title}`,
      startIso: item.deadline!,
      durationMinutes: item.type.toUpperCase() === "WEBINAR" ? 60 : undefined,
      description: [
        itemTypeLabel(item.type),
        item.subtitle ? item.subtitle.replace(/[\u2013\u2014]/g, "-") : null,
      ]
        .filter(Boolean)
        .join(" · "),
      location: `${window.location.origin}/${applyRoute(item)}`,
    }));
    downloadIcsFile("insightnest-sentinel-deadlines.ics", events);
    toast(`Exported ${events.length} deadlines to .ics calendar file`, "ok");
  };

  const isItemTracked = (item: DigestItem): boolean => {
    if (item.tracked) return true;
    if (item.type.toUpperCase() === "SUBMISSION_PLAN") return true;
    const st = toSaveableType(item.type);
    return st ? isSaved(st, item.id) : false;
  };

  const displayName = session.name.split(" ")[0] || "Researcher";
  const firstName = displayName.charAt(0).toUpperCase() + displayName.slice(1);
  const dateline = digest?.generatedAt
    ? fmtDate(digest.generatedAt).replace(/[\u2013\u2014]/g, "-")
    : new Date().toISOString().split("T")[0];

  const allEmpty =
    mergedBuckets.urgent.length === 0 &&
    mergedBuckets.approaching.length === 0 &&
    mergedBuckets.webinars.length === 0;

  return (
    <main className="relative z-[1] pb-28 text-[var(--ink)]">
      <PageIntro
        kicker="Deadline Sentinel"
        title="Upcoming deadlines in chronological order"
        lede="Closing programmes, scholarships, research grants, webinars, and manuscript submission milestones sorted earliest-first with 1-click .ics calendar export."
        meta={`Updated ${dateline}`}
      />

      <section className="mx-auto max-w-[1280px] space-y-7 px-5 sm:px-8">
        <AcademicToolNav />

        {/* Summary, .ics Export, Snooze Restore & Notification Delivery Bar */}
        <BezelCard innerClassName="surface-academic-aura px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-soft)]">
              <span>
                Prepared for <strong className="text-[var(--ink)]">{firstName}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Week <strong className="text-[var(--ink)]">{getISOWeek()}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Sorted <strong className="text-[var(--oxford)]">Earliest First</strong>
              </span>
            </div>

            {!loading && !error && (
              <div className="flex flex-wrap items-center gap-2">
                {mergedBuckets.mutedCount > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowSnoozed((prev) => !prev)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-xs font-semibold text-[var(--ink-soft)] transition-colors hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                    >
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>
                        {showSnoozed
                          ? "Hide snoozed"
                          : `Show ${mergedBuckets.mutedCount} snoozed/hidden`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestoreAll}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 text-xs font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Restore all</span>
                    </button>
                  </>
                )}

                <PillButton
                  variant="ghost"
                  onClick={handleExportIcs}
                  disabled={allVisibleForCalendar.length === 0}
                  withIcon={false}
                  className="!px-3.5 !py-2 !text-xs"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} />
                    <span>Download .ics ({allVisibleForCalendar.length})</span>
                  </span>
                </PillButton>

                <PillButton
                  variant="accent"
                  onClick={() => void deliver()}
                  disabled={delivering}
                  withIcon={false}
                  className="!px-4 !py-2 !text-xs"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Bell className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{delivering ? "Delivering..." : "Send to notifications"}</span>
                  </span>
                </PillButton>
              </div>
            )}
          </div>
        </BezelCard>

        {loading && (
          <div
            className="grid gap-8 lg:grid-cols-2"
            role="status"
            aria-label="Loading deadline digest"
          >
            {[0, 1].map((i) => (
              <BezelCard key={i} innerClassName="p-6">
                <div className="space-y-4 motion-safe:animate-pulse">
                  <div className="h-6 w-40 rounded-lg bg-[var(--paper-deep)]" />
                  <div className="h-24 rounded-2xl bg-[var(--paper-deep)]" />
                  <div className="h-24 rounded-2xl bg-[var(--paper-deep)]" />
                </div>
              </BezelCard>
            ))}
          </div>
        )}

        {!loading && error && (
          <CleanEmptyState
            title="Could not load your digest"
            description={error}
            action={
              <PillButton variant="ghost" onClick={load}>
                Retry
              </PillButton>
            }
          />
        )}

        {!loading && !error && digest && allEmpty && (
          <CleanEmptyState
            title={
              mergedBuckets.mutedCount > 0
                ? "All current items are snoozed or hidden"
                : "Your deadline calendar is clear"
            }
            description={
              mergedBuckets.mutedCount > 0
                ? `You have ${mergedBuckets.mutedCount} snoozed or dismissed items on this device. Restore them below or browse new opportunities.`
                : "Save programmes, scholarships, funding campaigns, webinars, or create a manuscript submission plan to track upcoming dates here."
            }
            action={
              <div className="flex flex-wrap justify-center gap-3">
                {mergedBuckets.mutedCount > 0 && (
                  <PillButton variant="accent" withIcon={false} onClick={handleRestoreAll}>
                    Restore {mergedBuckets.mutedCount} hidden items
                  </PillButton>
                )}
                <PillLink href="#/programs" variant="primary">
                  Browse programmes
                </PillLink>
                <PillLink href="#/publishing" variant="ghost">
                  Open Publishing Studio
                </PillLink>
              </div>
            }
          />
        )}

        {!loading && !error && digest && !allEmpty && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: FLUID_EASE }}
            className="grid items-start gap-8 lg:grid-cols-2"
          >
            {/* Column 1: Closing soon (Chronological ASC) */}
            <BezelCard innerClassName="p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="serif text-xl font-medium text-[var(--ink)] sm:text-2xl">
                  Closing within 30 days
                </h2>
                <span
                  className="rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums"
                  style={{
                    background:
                      mergedBuckets.urgent.length > 0
                        ? "color-mix(in srgb, var(--oxblood) 10%, transparent)"
                        : "color-mix(in srgb, var(--moss) 12%, transparent)",
                    color:
                      mergedBuckets.urgent.length > 0 ? "var(--oxblood)" : "var(--moss)",
                  }}
                >
                  {mergedBuckets.urgent.length} urgent
                </span>
              </div>

              {mergedBuckets.urgent.length === 0 ? (
                <p className="mt-5 text-sm text-[var(--ink-soft)]">
                  No urgent items closing within 30 days.
                </p>
              ) : (
                <ul className="mt-5 space-y-3.5">
                  {mergedBuckets.urgent.map((item) => {
                    const k = itemKey(item);
                    const muted = isKeySnoozedOrHidden(k);
                    const tracked = isItemTracked(item);
                    const saveType = toSaveableType(item.type);

                    return (
                      <li
                        key={k}
                        className={`rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4 sm:p-5 ${
                          muted ? "opacity-65" : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)]">
                              {itemTypeLabel(item.type)}
                            </span>
                            {tracked ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--moss)_12%,transparent)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--moss)]">
                                <Check className="h-3 w-3" strokeWidth={2} />
                                <span>Tracked</span>
                              </span>
                            ) : (
                              <span className="rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-faint)]">
                                Suggested
                              </span>
                            )}
                          </div>

                          <DaysLeftBadge deadline={item.deadline} urgent />
                        </div>

                        <h3 className="serif mt-3 text-lg font-medium leading-snug text-[var(--ink)]">
                          <a href={applyRoute(item)} className="hover:text-[var(--oxford)]">
                            {item.title}
                          </a>
                        </h3>
                        {item.subtitle && (
                          <p className="mt-1 text-xs text-[var(--ink-soft)]">
                            {item.subtitle.replace(/[\u2013\u2014]/g, "-")}
                          </p>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <a
                            href={applyRoute(item)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--oxford)] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-92"
                          >
                            <span>
                              {item.type.toUpperCase() === "SUBMISSION_PLAN"
                                ? "Open roadmap"
                                : "View & apply"}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </a>

                          {!tracked && saveType && (
                            <button
                              type="button"
                              onClick={() =>
                                void toggle(saveType, item.id, {
                                  title: item.title,
                                  subtitle: item.subtitle,
                                  deadline: item.deadline,
                                  route: applyRoute(item),
                                })
                              }
                              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--oxford)] bg-[var(--paper-raised)] px-3 text-xs font-semibold text-[var(--oxford)] hover:bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)]"
                            >
                              <Plus className="h-3 w-3" strokeWidth={2} />
                              <span>Save</span>
                            </button>
                          )}

                          {muted ? (
                            <button
                              type="button"
                              onClick={() => handleRestoreOne(item)}
                              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-xs font-semibold text-[var(--oxford)]"
                            >
                              <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                              <span>Restore</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSnooze(item)}
                                className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
                              >
                                <Clock className="h-3 w-3" strokeWidth={1.75} />
                                <span>Snooze 7d</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismiss(item)}
                                className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--ink-faint)] hover:text-[var(--oxblood)]"
                              >
                                <EyeOff className="h-3 w-3" strokeWidth={1.75} />
                                <span>Dismiss</span>
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </BezelCard>

            {/* Column 2: Approaching + Webinars (Chronological ASC) */}
            <div className="space-y-6">
              <BezelCard innerClassName="p-6 sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="serif text-xl font-medium text-[var(--ink)] sm:text-2xl">
                    Approaching deadlines
                  </h2>
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-3 py-1 font-mono text-xs font-semibold text-[var(--oxford)] tabular-nums">
                    {mergedBuckets.approaching.length} upcoming
                  </span>
                </div>

                {mergedBuckets.approaching.length === 0 ? (
                  <p className="mt-5 text-sm text-[var(--ink-soft)]">
                    No additional deadlines within the upcoming horizon.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-[var(--rule)]">
                    {mergedBuckets.approaching.map((item) => {
                      const k = itemKey(item);
                      const muted = isKeySnoozedOrHidden(k);
                      const tracked = isItemTracked(item);
                      const saveType = toSaveableType(item.type);

                      return (
                        <li
                          key={k}
                          className={`py-4 first:pt-2 last:pb-1 ${muted ? "opacity-65" : ""}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <a
                                href={applyRoute(item)}
                                className="inline-flex items-baseline gap-1 text-sm font-semibold text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                              >
                                <span>{item.title}</span>
                                <ArrowUpRight
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]"
                                  strokeWidth={1.75}
                                />
                              </a>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
                                <span>
                                  {[
                                    itemTypeLabel(item.type),
                                    item.subtitle?.replace(/[\u2013\u2014]/g, "-"),
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                                {tracked ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--moss)_12%,transparent)] px-2 py-0.2 text-[10.5px] font-semibold text-[var(--moss)]">
                                    <Bookmark className="h-2.5 w-2.5 fill-current" />
                                    <span>Tracked</span>
                                  </span>
                                ) : (
                                  saveType && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void toggle(saveType, item.id, {
                                          title: item.title,
                                          subtitle: item.subtitle,
                                          deadline: item.deadline,
                                          route: applyRoute(item),
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] px-2 py-0.2 text-[10.5px] font-semibold text-[var(--oxford)] hover:border-[var(--oxford)]"
                                    >
                                      <Plus className="h-2.5 w-2.5" />
                                      <span>Suggested · Save</span>
                                    </button>
                                  )
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1.5">
                              <DaysLeftBadge deadline={item.deadline} />
                              {muted ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreOne(item)}
                                  className="text-[11px] font-semibold text-[var(--oxford)] hover:underline"
                                >
                                  Restore
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSnooze(item)}
                                  className="text-[11px] text-[var(--ink-faint)] hover:text-[var(--ink)]"
                                >
                                  Snooze 7d
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </BezelCard>

              {mergedBuckets.webinars.length > 0 && (
                <BezelCard innerClassName="p-6 sm:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="serif text-xl font-medium text-[var(--ink)] sm:text-2xl">
                      Upcoming webinars
                    </h2>
                    <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 font-mono text-xs font-semibold text-[var(--ink-soft)] tabular-nums">
                      {mergedBuckets.webinars.length}
                    </span>
                  </div>
                  <ul className="mt-4 divide-y divide-[var(--rule)]">
                    {mergedBuckets.webinars.map((item) => {
                      const tracked = isItemTracked(item);
                      return (
                        <li
                          key={itemKey(item)}
                          className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <a
                              href={`#/webinars/${item.id}`}
                              className="block truncate text-sm font-semibold text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                            >
                              {item.title}
                            </a>
                            <div className="mt-1 flex items-center gap-2 text-xs text-[var(--ink-faint)]">
                              <span>{tracked ? "Tracked webinar" : "Suggested session"}</span>
                              {!tracked && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void toggle("WEBINAR", item.id, {
                                      title: item.title,
                                      deadline: item.deadline,
                                      route: `#/webinars/${item.id}`,
                                    })
                                  }
                                  className="font-semibold text-[var(--oxford)] hover:underline"
                                >
                                  + Save
                                </button>
                              )}
                            </div>
                          </div>
                          <DaysLeftBadge deadline={item.deadline} />
                        </li>
                      );
                    })}
                  </ul>
                </BezelCard>
              )}
            </div>
          </motion.div>
        )}
      </section>
    </main>
  );
}

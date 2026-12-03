import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Bell, CalendarClock, Clock, EyeOff } from "lucide-react";
import { ApiError } from "../api/client";
import { agentDigest, agentSentinelRun, DigestItem, DigestResponse } from "../api/endpoints";
import { fmtDate } from "../api/format";
import { AcademicToolNav } from "../components/AcademicInsights";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

// UI-local snooze / dismiss helpers (localStorage)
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

function addHiddenId(key: string) {
  const s = getHiddenIds();
  s.add(key);
  localStorage.setItem(HIDDEN_KEY, JSON.stringify([...s]));
}

type SnoozedEntry = { key: string; until: string };

function getSnoozedEntries(): SnoozedEntry[] {
  try {
    return JSON.parse(localStorage.getItem(SNOOZED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function addSnoozed(key: string) {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  const entries = getSnoozedEntries().filter((e) => e.key !== key);
  entries.push({ key, until: d.toISOString().split("T")[0] });
  localStorage.setItem(SNOOZED_KEY, JSON.stringify(entries));
}

function isSnoozedNow(key: string): boolean {
  const today = new Date().toISOString().split("T")[0];
  return getSnoozedEntries().some((e) => e.key === key && e.until > today);
}

function itemKey(item: DigestItem): string {
  return `${item.type}-${item.id}`;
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
      return "Research";
    case "SUBMISSION_PLAN":
      return "Submission plan";
    default:
      return "Opportunity";
  }
}

export default function Digest() {
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [digest, setDigest] = useState<DigestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [delivering, setDelivering] = useState(false);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(getHiddenIds);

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
    load();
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

  const handleRemove = (item: DigestItem) => {
    const k = itemKey(item);
    addHiddenId(k);
    setHiddenKeys((prev) => new Set([...prev, k]));
    toast("Item dismissed from this digest on this device.", "info");
  };

  const handleSnooze = (item: DigestItem) => {
    const k = itemKey(item);
    addSnoozed(k);
    setHiddenKeys((prev) => new Set([...prev, k]));
    toast("Snoozed for 7 days on this device.", "info");
  };

  const isHidden = (item: DigestItem) => {
    const k = itemKey(item);
    return hiddenKeys.has(k) || isSnoozedNow(k);
  };

  const applyRoute = (item: DigestItem): string => {
    switch (item.type.toUpperCase()) {
      case "PROGRAM":
        return `#/programs/${item.id}`;
      case "SCHOLARSHIP":
        return `#/scholarships/${item.id}`;
      case "WEBINAR":
        return `#/webinars/${item.id}`;
      case "RESEARCH_PROJECT":
        return `#/research/${item.id}`;
      case "SUBMISSION_PLAN":
        return "#/publishing";
      default:
        return "#/";
    }
  };

  const displayName = session.name.split(" ")[0] || "Researcher";
  const firstName = displayName.charAt(0).toUpperCase() + displayName.slice(1);
  const dateline = digest?.generatedAt
    ? fmtDate(digest.generatedAt)
    : new Date().toISOString().split("T")[0];

  const urgentFiltered = (digest?.urgent ?? []).filter((i) => !isHidden(i));
  const approachingFiltered = (digest?.approaching ?? []).filter((i) => !isHidden(i));
  const webinarsFiltered = (digest?.webinars ?? []).filter((i) => !isHidden(i));
  const allEmpty =
    urgentFiltered.length === 0 &&
    approachingFiltered.length === 0 &&
    webinarsFiltered.length === 0;

  return (
    <main className="pb-28">
      <PageIntro
        index="Deadlines"
        kicker="Deadline Sentinel"
        title="Upcoming deadlines at a glance."
        lede="Closing programmes, scholarships, webinars, and manuscript submission plans gathered in one calm view."
        meta={`Updated ${dateline}`}
      />

      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 md:px-10 space-y-8">
        <AcademicToolNav />

        {/* Summary & delivery bar */}
        <BezelCard innerClassName="px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--ink-soft)]">
              <span>
                Prepared for <strong className="text-[var(--ink)]">{firstName}</strong>
              </span>
              <span className="tabular">
                Week <strong className="text-[var(--ink)]">{getISOWeek()}</strong>
              </span>
              <span className="tabular">
                Updated <strong className="text-[var(--ink)]">{dateline}</strong>
              </span>
            </div>

            {!loading && !error && (
              <PillButton
                variant="accent"
                onClick={deliver}
                disabled={delivering}
                withIcon={false}
                className="!px-4 !py-2.5 !text-xs"
              >
                <span className="inline-flex items-center gap-2">
                  <Bell className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{delivering ? "Delivering..." : "Send to notifications"}</span>
                </span>
              </PillButton>
            )}
          </div>
        </BezelCard>

        {loading && (
          <div className="grid gap-8 lg:grid-cols-2" role="status" aria-label="Loading deadline digest">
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
            title="Your deadline calendar is clear"
            description="Save programmes, scholarships, webinars, or create a manuscript submission plan to track upcoming dates here."
            action={
              <div className="flex flex-wrap justify-center gap-3">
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
            {/* Column 1: Closing soon */}
            <BezelCard innerClassName="p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="!text-xl font-semibold text-[var(--ink)]">Closing soon</h2>
                <span
                  className="rounded-full px-3 py-1 text-xs font-semibold tabular"
                  style={{
                    background:
                      urgentFiltered.length > 0
                        ? "color-mix(in srgb, var(--oxblood) 10%, transparent)"
                        : "color-mix(in srgb, var(--moss) 12%, transparent)",
                    color: urgentFiltered.length > 0 ? "var(--oxblood)" : "var(--moss)",
                  }}
                >
                  {urgentFiltered.length} urgent
                </span>
              </div>

              {urgentFiltered.length === 0 ? (
                <p className="mt-5 !text-sm text-[var(--ink-soft)]">
                  No urgent items right now. All tracked deadlines are more than 30 days away.
                </p>
              ) : (
                <ul className="mt-5 space-y-3.5">
                  {urgentFiltered.map((item) => (
                    <li
                      key={itemKey(item)}
                      className="rounded-2xl bg-[var(--paper)] p-4 sm:p-5 ring-1 ring-[var(--rule)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)]">
                          {itemTypeLabel(item.type)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--oxblood)_10%,transparent)] px-2.5 py-0.5 text-[11px] font-semibold tabular text-[var(--oxblood)]">
                          <CalendarClock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>Closes {item.deadline ? fmtDate(item.deadline) : "TBD"}</span>
                        </span>
                      </div>

                      <h3 className="mt-3 !text-base font-semibold leading-snug text-[var(--ink)]">
                        {item.title}
                      </h3>
                      {item.subtitle && (
                        <p className="mt-1 !text-xs text-[var(--ink-soft)]">{item.subtitle}</p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <a
                          href={applyRoute(item)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--ink)] px-3.5 text-xs font-semibold text-[var(--paper)] transition-colors hover:bg-[var(--oxford)] hover:text-[var(--primary-foreground)]"
                        >
                          <span>{item.type.toUpperCase() === "SUBMISSION_PLAN" ? "Open plan" : "View & apply"}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleSnooze(item)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--paper-raised)] px-3 text-xs font-medium text-[var(--ink-soft)] ring-1 ring-[var(--rule)] transition-colors hover:text-[var(--ink)]"
                        >
                          <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>Snooze 7d</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(item)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-[var(--ink-faint)] transition-colors hover:text-[var(--oxblood)]"
                        >
                          <EyeOff className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </BezelCard>

            {/* Column 2: Approaching + Standing webinars */}
            <div className="space-y-6">
              <BezelCard innerClassName="p-6 sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="!text-xl font-semibold text-[var(--ink)]">Approaching deadlines</h2>
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-3 py-1 text-xs font-semibold tabular text-[var(--oxford)]">
                    {approachingFiltered.length} upcoming
                  </span>
                </div>

                {approachingFiltered.length === 0 ? (
                  <p className="mt-5 !text-sm text-[var(--ink-soft)]">
                    No additional deadlines within the next 90 days.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-[var(--rule)]">
                    {approachingFiltered.map((item) => (
                      <li key={itemKey(item)} className="flex items-start justify-between gap-4 py-4">
                        <div className="min-w-0 flex-1">
                          <a
                            href={applyRoute(item)}
                            className="inline-flex items-baseline gap-1 text-sm font-semibold text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                          >
                            <span>{item.title}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
                          </a>
                          <div className="mt-1 text-xs text-[var(--ink-soft)]">
                            {[itemTypeLabel(item.type), item.subtitle].filter(Boolean).join(" · ")}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold tabular text-[var(--ink)]">
                          {item.deadline ? fmtDate(item.deadline) : "TBD"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </BezelCard>

              {webinarsFiltered.length > 0 && (
                <BezelCard innerClassName="p-6 sm:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="!text-xl font-semibold text-[var(--ink)]">Upcoming webinars</h2>
                    <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold tabular text-[var(--ink-soft)]">
                      {webinarsFiltered.length}
                    </span>
                  </div>
                  <ul className="mt-4 divide-y divide-[var(--rule)]">
                    {webinarsFiltered.map((item) => (
                      <li key={itemKey(item)} className="flex items-center justify-between gap-4 py-3.5">
                        <a
                          href={`#/webinars/${item.id}`}
                          className="text-sm font-semibold text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                        >
                          {item.title}
                        </a>
                        {item.deadline && (
                          <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-3 py-1 text-xs font-semibold tabular text-[var(--oxford)]">
                            {fmtDate(item.deadline)}
                          </span>
                        )}
                      </li>
                    ))}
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

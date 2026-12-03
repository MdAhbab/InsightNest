import { useCallback, useEffect, useState } from "react";
import { Calendar, Clock, PlayCircle, User } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { webinarsList, type WebinarDto } from "../api/endpoints";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Date TBA";
}

function isUpcomingWebinar(w: WebinarDto): boolean {
  if (w.status === "UPCOMING") return true;
  if (w.status === "PAST" || w.status === "COMPLETED") return false;
  if (w.scheduledAt) {
    const d = new Date(w.scheduledAt);
    return !isNaN(d.getTime()) && d > new Date();
  }
  return false;
}

function Skeleton() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 pb-24 sm:px-8">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <BezelCard key={i} innerClassName="p-6">
            <div className="h-4 w-28 rounded-full bg-[var(--paper-deep)] motion-safe:animate-pulse" />
            <div className="mt-4 h-6 w-3/4 rounded-full bg-[var(--paper-deep)] motion-safe:animate-pulse" />
            <div className="mt-3 h-4 w-2/3 rounded-full bg-[var(--paper-deep)] motion-safe:animate-pulse" />
          </BezelCard>
        ))}
      </div>
    </section>
  );
}

export default function Webinars() {
  const [items, setItems] = useState<WebinarDto[]>([]);
  const [filter, setFilter] = useState<"all" | "upcoming" | "past">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await webinarsList({ page: 0, size: 100 });
      setItems(data.content);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load webinars.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const upcoming = items.filter(isUpcomingWebinar);
  const past = items.filter((w) => !isUpcomingWebinar(w));
  const visible = filter === "upcoming" ? upcoming : filter === "past" ? past : [...upcoming, ...past];

  return (
    <>
      <PageIntro
        index="Events"
        kicker="Webinars & Office Hours"
        title={<>Live talks and recorded sessions.</>}
        lede="Join admissions officers, scholarship trustees, and faculty supervisors for Q&A sessions and research briefings."
        meta={loading ? "Loading..." : `${items.length} sessions`}
      />

      {loading && <Skeleton />}

      {!loading && error && (
        <section className="mx-auto max-w-[1280px] px-5 pb-24 sm:px-8">
          <CleanEmptyState
            title="Could not load webinars"
            description={error}
            action={
              <PillButton variant="ghost" onClick={load}>
                Retry
              </PillButton>
            }
          />
        </section>
      )}

      {!loading && !error && (
        <section className="mx-auto max-w-[1280px] px-5 pb-24 sm:px-8">
          {/* Filter bar */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex gap-1 rounded-full bg-[var(--paper-deep)] p-1">
              {(
                [
                  ["all", `All (${items.length})`],
                  ["upcoming", `Upcoming (${upcoming.length})`],
                  ["past", `Recordings (${past.length})`],
                ] as const
              ).map(([key, label]) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className="rounded-full px-4 py-2 text-xs font-semibold transition-all"
                    style={{
                      background: active ? "var(--paper-raised)" : "transparent",
                      color: active ? "var(--ink)" : "var(--ink-soft)",
                      boxShadow: active ? "var(--bezel-shadow)" : "none",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2.5">
              <PillLink href="#/faculty" variant="ghost">
                Faculty Directory
              </PillLink>
              <PillLink href="#/funding" variant="ghost">
                Research Funding
              </PillLink>
            </div>
          </div>

          {visible.length === 0 ? (
            <CleanEmptyState
              title="No sessions in this category"
              description="Check back soon for newly scheduled webinars and admissions office hours."
              action={
                filter !== "all" ? (
                  <PillButton variant="ghost" withIcon={false} onClick={() => setFilter("all")}>
                    Show all sessions
                  </PillButton>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {visible.map((wb) => {
                const isUp = isUpcomingWebinar(wb);
                const refCode = `WB-${String(wb.id).padStart(4, "0")}`;
                return (
                  <BezelCard key={wb.id} interactive innerClassName="flex h-full flex-col p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                        style={{
                          color: isUp ? "var(--oxford)" : "var(--ink-soft)",
                          background: isUp
                            ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                            : "var(--paper-deep)",
                        }}
                      >
                        {isUp ? (
                          <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        {isUp ? "Upcoming" : "Archived"}
                      </span>
                      <span className="font-mono text-xs text-[var(--ink-faint)]">{refCode}</span>
                    </div>

                    <h2 className="mt-4 !text-xl !font-bold !leading-snug text-[var(--ink)]">
                      <a
                        href={`#/webinars/${wb.id}`}
                        className="transition-colors hover:text-[var(--oxford)]"
                      >
                        {wb.title}
                      </a>
                    </h2>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-soft)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} />
                        {safeDate(wb.scheduledAt)}
                      </span>
                      {wb.durationMinutes && (
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} />
                          {wb.durationMinutes} min
                        </span>
                      )}
                      {wb.host?.fullName && (
                        <span className="inline-flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} />
                          {wb.host.fullName}
                          {wb.speakerAffiliation ? `, ${wb.speakerAffiliation}` : ""}
                        </span>
                      )}
                    </div>

                    {wb.description && (
                      <p className="mt-3 line-clamp-2 !text-sm text-[var(--ink-soft)]">
                        {wb.description}
                      </p>
                    )}

                    <div className="mt-auto pt-5">
                      <PillLink
                        href={`#/webinars/${wb.id}`}
                        variant={isUp ? "accent" : "ghost"}
                      >
                        {isUp ? "Reserve a seat" : "Watch recording"}
                      </PillLink>
                    </div>
                  </BezelCard>
                );
              })}
            </div>
          )}
        </section>
      )}
    </>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Bookmark, CalendarCheck, ExternalLink } from "lucide-react";
import { HeroPlate } from "../components/HeroPlate";
import { useRouter } from "../router";
import { DetailShell, DataList, H2, Para } from "../components/DetailShell";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import {
  webinarsGet,
  webinarsRegister,
  webinarsCancel,
  webinarRegistrationsMe,
  savedItemsList,
  savedItemsCreate,
  savedItemsDelete,
  type WebinarDto,
} from "../api/endpoints";

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Date TBA";
}

function Skeleton() {
  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-28 sm:px-8">
      <BezelCard>
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="my-4 h-4 rounded-full motion-safe:animate-pulse"
            style={{ background: "var(--rule-strong)", width: `${80 - i * 10}%`, opacity: 0.55 }}
          />
        ))}
      </BezelCard>
    </main>
  );
}

export default function WebinarDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [w, setW] = useState<WebinarDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const [registrationId, setRegistrationId] = useState<number | null>(null);
  const [regPending, setRegPending] = useState(false);

  const [savedId, setSavedId] = useState<number | null>(null);
  const [savePending, setSavePending] = useState(false);

  const [questionText, setQuestionText] = useState("");

  const loadDetail = useCallback(async () => {
    if (!id || isNaN(id)) {
      setError({ status: 404, message: "Invalid webinar ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await webinarsGet(id);
      setW(data);
      if (session.signedIn) {
        if (session.role === "Learner") {
          try {
            const regs = await webinarRegistrationsMe();
            const found = regs.find((r) => r.webinar.id === id && r.status === "REGISTERED");
            setRegistrationId(found?.id ?? null);
          } catch {
            // silent
          }
        }
        try {
          const saved = await savedItemsList();
          const mine = saved.find((s) => s.itemType === "WEBINAR" && s.itemId === id);
          setSavedId(mine ? mine.id : null);
        } catch {
          // silent
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Failed to load webinar." });
      }
    } finally {
      setLoading(false);
    }
  }, [id, session.signedIn, session.role]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const isUpcoming = w
    ? w.status === "UPCOMING" ||
      (w.status !== "PAST" &&
        w.status !== "COMPLETED" &&
        w.scheduledAt != null &&
        new Date(w.scheduledAt) > new Date())
    : false;

  const handleReserve = async () => {
    if (!w) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/webinars/${w.id}`;
      return;
    }
    setRegPending(true);
    try {
      const reg = await webinarsRegister(w.id);
      setRegistrationId(reg.id);
      toast("Seat reserved.", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Reservation failed.", "err");
    } finally {
      setRegPending(false);
    }
  };

  const handleCancel = async () => {
    if (!w || registrationId == null) return;
    setRegPending(true);
    try {
      await webinarsCancel(w.id);
      setRegistrationId(null);
      toast("Reservation cancelled.", "info");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Cancellation failed.", "err");
    } finally {
      setRegPending(false);
    }
  };

  const handleToggleSave = async () => {
    if (!w) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/webinars/${w.id}`;
      return;
    }
    setSavePending(true);
    try {
      if (savedId != null) {
        await savedItemsDelete(savedId);
        setSavedId(null);
        toast("Removed from Sentinel digest", "info");
      } else {
        const created = await savedItemsCreate({ itemType: "WEBINAR", itemId: w.id });
        setSavedId(created.id);
        toast("Added to Sentinel digest", "ok");
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to save webinar.", "err");
    } finally {
      setSavePending(false);
    }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-28 sm:px-8">
        <CleanEmptyState
          title={error.status === 404 ? "Webinar not found" : "Could not load webinar"}
          description={
            error.status === 404
              ? "The session you requested could not be found in the schedule."
              : error.message
          }
          action={
            error.status === 404 ? (
              <PillLink href="#/webinars" variant="primary">
                Back to webinars
              </PillLink>
            ) : (
              <PillButton variant="ghost" onClick={loadDetail}>
                Retry
              </PillButton>
            )
          }
        />
      </main>
    );
  }

  if (!w) return null;

  const refCode = `WB-${String(w.id).padStart(4, "0")}`;
  const durationLabel = w.durationMinutes ? `${w.durationMinutes} min` : "60 min";
  const speakerName = w.host?.fullName ?? "Guest Host";

  return (
    <DetailShell
      back={{ href: "#/webinars", label: "Webinars & office hours" }}
      kicker={`Webinar ${refCode}`}
      title={w.title}
      hero={
        <HeroPlate
          imageUrl={w.imageUrl}
          alt={w.title}
          caption={(w.speakerAffiliation ?? "Webinar Session").toUpperCase()}
        />
      }
      meta={`${safeDate(w.scheduledAt)} · ${durationLabel}`}
      lede={
        <>
          Hosted by <span className="font-semibold text-[var(--ink)]">{speakerName}</span>
          {w.speakerAffiliation ? `, ${w.speakerAffiliation}` : ""}.{" "}
          {isUpcoming ? "Open for live registration." : "Session archived with recording access."}
        </>
      }
      body={
        <>
          <BezelCard>
            <H2 index="01">About the session</H2>
            <div className="mt-4">
              <Para>
                {w.description
                  ? w.description
                  : "This session pairs a short prepared briefing with open candidate Q&A. Speakers share reading recommendations, admissions expectations, and practical advice for prospective applicants."}
              </Para>
            </div>
          </BezelCard>

          <BezelCard>
            <H2 index="02">Session agenda</H2>
            <ol className="mt-4 divide-y divide-[var(--rule)]">
              {[
                ["Opening briefing", "10 min: Speaker overview and key announcements."],
                ["Guided discussion", "30 min: Moderator questions and curated reading pointers."],
                ["Floor Q&A", "15 min: Live questions from registered attendees."],
                ["Wrap-up", "5 min: Follow-up links and next admissions milestones."],
              ].map(([t, d], i) => (
                <li key={t} className="grid grid-cols-12 gap-3 py-3.5 text-sm">
                  <span className="col-span-2 font-mono text-xs font-semibold text-[var(--oxford)] sm:col-span-1">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="col-span-10 font-semibold text-[var(--ink)] sm:col-span-4">{t}</span>
                  <span className="col-span-12 text-[var(--ink-soft)] sm:col-span-7">{d}</span>
                </li>
              ))}
            </ol>
          </BezelCard>

          <BezelCard>
            <H2 index="03">Submit a question</H2>
            <p className="mt-3 !text-sm text-[var(--ink-soft)]">
              Jot down a question for the session host to consider during floor Q&amp;A.
            </p>
            <div className="mt-4">
              <label htmlFor="webinar-question" className="sr-only">
                Your question for the speaker
              </label>
              <textarea
                id="webinar-question"
                rows={3}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Ask about programme eligibility, supervisor outreach, or funding timelines..."
                className="w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] p-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:border-[var(--oxford)] focus:outline-none"
              />
              <div className="mt-4 flex justify-end">
                <PillButton
                  variant="primary"
                  withIcon={false}
                  onClick={() => {
                    if (!questionText.trim()) {
                      toast("Enter a question first.", "info");
                      return;
                    }
                    setQuestionText("");
                    toast("Question noted for the session chair.", "ok");
                  }}
                >
                  Send to chair
                </PillButton>
              </div>
            </div>
          </BezelCard>
        </>
      }
      rail={
        <>
          <BezelCard innerClassName="p-6">
            <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--oxford)]">
              Schedule
            </div>
            <div className="tabular mt-4 text-2xl font-bold text-[var(--ink)]">
              {safeDate(w.scheduledAt)}
            </div>
            <div className="mt-1 text-xs font-medium text-[var(--ink-soft)]">
              {durationLabel} · {isUpcoming ? "Upcoming" : "Past session"}
            </div>
            <div className="mt-4">
              <DataList
                rows={[
                  { k: "Reference", v: <span className="tabular">{refCode}</span> },
                  { k: "Host", v: speakerName },
                  { k: "Affiliation", v: w.speakerAffiliation ?? "Not listed" },
                  {
                    k: "Status",
                    v: (
                      <span
                        className="font-semibold"
                        style={{ color: isUpcoming ? "var(--oxford)" : "var(--ink-faint)" }}
                      >
                        {isUpcoming ? "Upcoming" : "Archived"}
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          </BezelCard>

          <BezelCard innerClassName="p-6">
            <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--oxford)]">
              Registration
            </div>
            <div className="mt-4 space-y-3">
              {isUpcoming ? (
                session.signedIn ? (
                  session.role === "Learner" ? (
                    registrationId != null ? (
                      <>
                        <div
                          className="flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
                          style={{
                            color: "var(--moss)",
                            background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
                          }}
                        >
                          <CalendarCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Seat reserved
                        </div>
                        {w.meetingLink && (
                          <PillLink
                            href={w.meetingLink}
                            external
                            variant="accent"
                            className="w-full justify-center"
                          >
                            Join meeting link
                          </PillLink>
                        )}
                        <PillButton
                          variant="ghost"
                          withIcon={false}
                          disabled={regPending}
                          onClick={handleCancel}
                          className="w-full justify-center"
                        >
                          {regPending ? "Cancelling..." : "Cancel reservation"}
                        </PillButton>
                      </>
                    ) : (
                      <PillButton
                        variant="accent"
                        withIcon={false}
                        disabled={regPending}
                        onClick={handleReserve}
                        className="w-full justify-center"
                      >
                        {regPending ? "Reserving..." : "Reserve a seat"}
                      </PillButton>
                    )
                  ) : (
                    <div className="rounded-xl bg-[var(--paper-deep)] p-3.5 text-center text-xs text-[var(--ink-soft)]">
                      Seat registration is available for Learner accounts.
                    </div>
                  )
                ) : (
                  <PillLink
                    href={`#/login?next=/webinars/${w.id}`}
                    variant="accent"
                    className="w-full justify-center"
                  >
                    Sign in to reserve
                  </PillLink>
                )
              ) : w.meetingLink ? (
                <PillLink
                  href={w.meetingLink}
                  external
                  variant="accent"
                  className="w-full justify-center"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Watch recording
                  </span>
                </PillLink>
              ) : (
                <div className="rounded-xl bg-[var(--paper-deep)] p-3.5 text-center text-xs text-[var(--ink-soft)]">
                  Recording link unavailable
                </div>
              )}

              <PillButton
                variant="ghost"
                withIcon={false}
                disabled={savePending}
                onClick={handleToggleSave}
                className="w-full justify-center"
              >
                <span className="inline-flex items-center gap-2">
                  <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {savedId != null ? "Saved to Sentinel" : "Add to Sentinel"}
                </span>
              </PillButton>
            </div>
          </BezelCard>
        </>
      }
    />
  );
}

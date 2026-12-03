import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import { ApiError } from "../api/client";
import {
  type ScholarshipDto,
  type ScholarshipApplicationDto,
  scholarshipApply,
  scholarshipApplicationsMe,
  scholarshipsGet,
} from "../api/endpoints";
import { fmtDate, fmtMoney, statusLabel } from "../api/format";
import { ApplyFlow, hasSavedApplyDraft } from "../components/ApplyFlow";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { DetailShell, H2, Para } from "../components/DetailShell";
import { InstitutionTag } from "../components/AcademicPrimitives";
import { useSavedItems } from "../hooks/useSavedItems";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

function isExpiredDeadline(iso?: string | null): boolean {
  if (!iso) return false;
  const clean = iso.trim().replace(/\./g, "-").split("T")[0];
  const d = new Date(`${clean}T23:59:59Z`);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() < Date.now();
}

function daysRemaining(iso?: string | null): number | null {
  if (!iso) return null;
  const clean = iso.trim().replace(/\./g, "-").split("T")[0];
  const d = new Date(`${clean}T23:59:59Z`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

function Skeleton() {
  return (
    <main className="mx-auto max-w-[1280px] px-5 pt-28 pb-24 sm:px-8">
      <div
        className="grid grid-cols-12 gap-6 motion-safe:animate-pulse md:gap-10"
        role="status"
        aria-label="Loading scholarship"
      >
        <div className="col-span-12 space-y-5 md:col-span-8">
          <div className="h-4 w-32 rounded-full bg-[var(--paper-deep)]" />
          <div className="h-11 w-4/5 rounded-xl bg-[var(--paper-deep)]" />
          <div className="h-40 w-full rounded-3xl bg-[var(--paper-deep)]" />
          <div className="h-24 w-full rounded-2xl bg-[var(--paper-deep)]" />
        </div>
        <div className="col-span-12 md:col-span-4">
          <BezelCard innerClassName="space-y-4 p-6 sm:p-7">
            <div className="h-10 w-36 rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-24 w-full rounded-xl bg-[var(--paper-deep)]" />
            <div className="h-11 w-full rounded-full bg-[var(--paper-deep)]" />
          </BezelCard>
        </div>
      </div>
    </main>
  );
}

export default function ScholarshipDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const { isSaved, toggle } = useSavedItems();
  const toast = useToast();
  const id = Number(params.id);

  const [s, setS] = useState<ScholarshipDto | null>(null);
  const [existingApp, setExistingApp] = useState<ScholarshipApplicationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [apply, setApply] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applyPending, setApplyPending] = useState(false);
  const [draftTick, setDraftTick] = useState(0);

  const loadDetail = useCallback(async () => {
    if (!id || Number.isNaN(id)) {
      setError({ status: 404, message: "Invalid scholarship ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await scholarshipsGet(id);
      setS(data);
      if (session.signedIn && session.role === "Learner") {
        try {
          const apps = await scholarshipApplicationsMe();
          const found = apps.find(
            (a) => a.scholarship.id === id && a.status !== "WITHDRAWN"
          );
          setExistingApp(found ?? null);
        } catch {
          setExistingApp(null);
        }
      } else {
        setExistingApp(null);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Failed to load scholarship." });
      }
    } finally {
      setLoading(false);
    }
  }, [id, session.signedIn, session.role]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const refCode = `SC-${String(id || 0).padStart(4, "0")}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hasDraft = useMemo(() => hasSavedApplyDraft(refCode), [refCode, apply, draftTick]);

  const handleApplySubmit = async (answers: Record<string, string>) => {
    if (!s) return;
    setApplyPending(true);
    setApplyError("");
    try {
      const educationSummary = [
        answers.deg ? `Degree: ${answers.deg}` : "",
        answers.year ? `Award year: ${answers.year}` : "",
        answers.gpa ? `CGPA: ${answers.gpa}` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      const statement = [
        `Applicant: ${answers.name ?? ""}, Nationality: ${answers.nat ?? ""}`,
        educationSummary,
        `Personal statement:\n${answers.stmt ?? ""}`,
        answers.proj ? `Proposed research / study plan:\n${answers.proj}` : "",
        answers.ref1 || answers.ref2
          ? `Academic referees: ${[answers.ref1, answers.ref2].filter(Boolean).join("; ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const created = await scholarshipApply(s.id, {
        statement,
        educationSummary: educationSummary || undefined,
        supportingDocumentPath: answers.supportingDocumentPath,
      });
      setExistingApp(created);
      setDraftTick((n) => n + 1);
      toast("Scholarship application submitted", "ok");
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Submission failed.";
      setApplyError(msg);
      throw new Error(msg);
    } finally {
      setApplyPending(false);
    }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pt-28 pb-24 sm:px-8">
        <a
          href="#/scholarships"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--oxford)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
          <span>Back to scholarships</span>
        </a>
        <div className="mt-10">
          <CleanEmptyState
            title={error.status === 404 ? "Scholarship not found" : "Unable to load scholarship"}
            description={error.message}
            action={
              error.status === 404 ? (
                <PillLink href="#/scholarships" variant="accent">
                  Back to scholarships
                </PillLink>
              ) : (
                <PillButton onClick={loadDetail} withIcon={false}>
                  Retry
                </PillButton>
              )
            }
          />
        </div>
      </main>
    );
  }

  if (!s) return null;

  const saved = isSaved("SCHOLARSHIP", s.id);
  const expired = isExpiredDeadline(s.deadline);
  const daysLeft = daysRemaining(s.deadline);
  const deadlineText = s.deadline ? fmtDate(s.deadline).replace(/[\u2013\u2014]/g, "-") : "Rolling";
  const amountText = s.amount != null ? fmtMoney(s.amount, s.currency ?? "USD") : "Varies by candidate";
  const funderText = s.funder ?? "Awarding Trust";
  const regionText = s.region ?? "Worldwide";
  const levelText = s.level ?? "All levels";
  const parsedYear = s.deadline
    ? parseInt(s.deadline.split("-")[0] || s.deadline.split(".")[0] || "2026", 10)
    : 2026;
  const deadlineYear = Number.isNaN(parsedYear) ? 2026 : parsedYear;

  const handleToggleSave = () => {
    void toggle("SCHOLARSHIP", s.id, {
      title: s.title,
      subtitle: `${funderText} · ${regionText}`,
      deadline: s.deadline ?? undefined,
      route: `#/scholarships/${s.id}`,
    });
  };

  const handleSaveAndTrackDigest = async () => {
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/scholarships/${s.id}`;
      return;
    }
    if (!saved) {
      await toggle("SCHOLARSHIP", s.id, {
        title: s.title,
        subtitle: `${funderText} · ${regionText}`,
        deadline: s.deadline ?? undefined,
        route: `#/scholarships/${s.id}`,
      });
      toast("Saved award and added deadline to Sentinel Digest", "ok");
    }
    window.location.hash = "#/digest";
  };

  const eligibilityItems = [
    `Meet nationality or residency criteria${
      s.region && s.region.toLowerCase() !== "worldwide" ? ` (${s.region})` : " (open worldwide)"
    }.`,
    `Hold (or expect to hold) the prerequisite degree for ${levelText} admission prior to ${
      deadlineYear + 1
    } matriculation.`,
    "Meet the host institution's academic entry standards for the target cohort.",
    "Not hold a concurrent full-tuition award covering identical expenses during the same academic year.",
  ];

  const selectionStages = [
    {
      step: "Stage 01",
      title: "Written dossier",
      detail: "Initial review of academic transcripts, personal statement, and formal eligibility.",
    },
    {
      step: "Stage 02",
      title: "Specialist shortlist",
      detail: "Subject assessors evaluate research promise, academic trajectory, and clarity of plan.",
    },
    {
      step: "Stage 03",
      title: "Panel interview",
      detail: "Structured academic interview covering proposed study goals and public or scientific impact.",
    },
    {
      step: "Stage 04",
      title: "Award confirmation",
      detail: "Trust board confirms cohort stipends and issues formal award letters ahead of enrollment.",
    },
  ];

  const canApplyRole = !session.signedIn || session.role === "Learner";

  return (
    <div className="pb-24 md:pb-0">
      <DetailShell
        back={{ href: "#/scholarships", label: "Scholarships" }}
        kicker={`Scholarship · ${refCode}`}
        title={s.title}
        meta={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs tabular-nums">
              {expired ? `Closed ${deadlineText}` : `Deadline ${deadlineText}`}
            </span>
            {hasDraft && !existingApp && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[var(--oxford)]">
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                <span>Saved draft ready</span>
              </span>
            )}
          </span>
        }
        lede={
          <>
            An award of {amountText}, offered by {funderText} to {levelText} candidates{" "}
            {regionText.toLowerCase() === "worldwide" ? "worldwide" : `from ${regionText}`}.
          </>
        }
        hero={
          /* Above-the-Fold Award Summary Banner (replaces oversized stock photo) */
          <BezelCard innerClassName="surface-academic-aura p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rule)] pb-4">
              <InstitutionTag
                name={funderText}
                subtitle={`Eligible region: ${regionText}`}
              />

              <div className="flex flex-wrap items-center gap-2">
                {existingApp ? (
                  <a
                    href="#/dashboard?tab=applications"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--moss)_13%,var(--paper-raised))] px-3.5 py-1.5 text-xs font-semibold text-[var(--moss)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Applied · {statusLabel(existingApp.status)}</span>
                  </a>
                ) : expired ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-deep)] px-3 py-1 font-mono text-xs font-medium text-[var(--ink-faint)]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Award cycle closed</span>
                  </span>
                ) : daysLeft != null ? (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums ${
                      daysLeft <= 14
                        ? "bg-[color-mix(in_srgb,var(--oxblood)_12%,var(--paper-raised))] text-[var(--oxblood)]"
                        : "bg-[color-mix(in_srgb,var(--oxford)_11%,var(--paper-raised))] text-[var(--oxford)]"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>{daysLeft} days left</span>
                  </span>
                ) : null}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)]/90 p-4">
                <div className="text-[11px] font-medium text-[var(--ink-faint)]">Award Value</div>
                <div className="mt-1 font-mono text-xl font-bold text-[var(--oxford)] tabular-nums sm:text-2xl">
                  {amountText}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)]/90 p-4">
                <div className="text-[11px] font-medium text-[var(--ink-faint)]">Degree Level</div>
                <div className="mt-1 text-sm font-semibold text-[var(--ink)] sm:text-base">
                  {levelText}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)]/90 p-4">
                <div className="text-[11px] font-medium text-[var(--ink-faint)]">Eligible Region</div>
                <div className="mt-1 text-sm font-semibold text-[var(--ink)] sm:text-base">
                  {regionText}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)]/90 p-4">
                <div className="text-[11px] font-medium text-[var(--ink-faint)]">Closing Date</div>
                <div className="mt-1 font-mono text-sm font-semibold text-[var(--ink)] tabular-nums sm:text-base">
                  {deadlineText}
                </div>
              </div>
            </div>
          </BezelCard>
        }
        body={
          <>
            <section className="space-y-4">
              <H2>About the award</H2>
              {s.description ? (
                <Para>{s.description}</Para>
              ) : (
                <Para>
                  The {s.title} is awarded annually by {funderText}. It supports tuition, a living stipend, return travel, and research expenses. Recipients participate in the trust&apos;s scholarly seminar series throughout their tenure.
                </Para>
              )}
            </section>

            <section className="space-y-4">
              <H2>Eligibility criteria</H2>
              {s.eligibility && <Para>{s.eligibility}</Para>}
              <ul className="divide-y divide-[var(--rule)]">
                {eligibilityItems.map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3.5 py-3.5 text-sm leading-relaxed text-[var(--ink)]"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_11%,transparent)] font-mono text-xs font-semibold text-[var(--oxford)] tabular-nums">
                      {i + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-4">
              <H2>Selection stages</H2>
              <ol className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {selectionStages.map((stage) => (
                  <li key={stage.step} className="h-full">
                    <BezelCard className="h-full" innerClassName="p-5 sm:p-6">
                      <div className="font-mono text-xs font-semibold text-[var(--oxford)]">
                        {stage.step}
                      </div>
                      <div className="mt-1.5 text-base font-bold tracking-tight text-[var(--ink)]">
                        {stage.title}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                        {stage.detail}
                      </p>
                    </BezelCard>
                  </li>
                ))}
              </ol>
            </section>

            <section className="space-y-4">
              <H2>How to apply</H2>
              <Para>
                Submit a single online application before {deadlineText}. The selection committee requests supplementary materials if you advance to interview, and academic reference letters may follow up to two weeks after the written submission round.
              </Para>
            </section>
          </>
        }
        rail={
          <BezelCard innerClassName="p-6 sm:p-7">
            <div>
              <div className="text-xs font-semibold text-[var(--oxford)]">Annual award value</div>
              <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--ink)] tabular-nums sm:text-4xl">
                {amountText}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-soft)]">
                Tuition &amp; stipend support
              </div>
            </div>

            <dl className="mt-6 divide-y divide-[var(--rule)] text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="whitespace-nowrap text-[var(--ink-soft)]">Reference</dt>
                <dd className="font-mono font-semibold whitespace-nowrap text-[var(--ink)] tabular-nums">
                  {refCode}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="whitespace-nowrap text-[var(--ink-soft)]">Funder</dt>
                <dd className="truncate text-right font-semibold text-[var(--ink)]">
                  {funderText}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="whitespace-nowrap text-[var(--ink-soft)]">Region</dt>
                <dd className="font-semibold whitespace-nowrap text-[var(--ink)]">{regionText}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="whitespace-nowrap text-[var(--ink-soft)]">Level</dt>
                <dd className="font-semibold whitespace-nowrap text-[var(--ink)]">{levelText}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="whitespace-nowrap text-[var(--ink-soft)]">Deadline</dt>
                <dd className="font-mono font-semibold whitespace-nowrap text-[var(--oxford)] tabular-nums">
                  {deadlineText}
                </dd>
              </div>
            </dl>

            <div className="mt-6 space-y-2.5 border-t border-[var(--rule)] pt-5">
              {existingApp ? (
                <PillLink
                  href="#/dashboard?tab=applications"
                  variant="primary"
                  className="w-full justify-between"
                >
                  Applied ({statusLabel(existingApp.status)})
                </PillLink>
              ) : expired ? (
                <PillButton
                  variant="ghost"
                  disabled
                  withIcon={false}
                  className="w-full justify-center"
                >
                  Applications closed ({deadlineText})
                </PillButton>
              ) : !session.signedIn ? (
                <PillLink
                  href={`#/login?next=/scholarships/${s.id}`}
                  variant="accent"
                  className="w-full justify-between"
                >
                  Sign in to apply
                </PillLink>
              ) : !canApplyRole ? (
                <p className="rounded-xl bg-[var(--paper-deep)] p-3 text-xs text-[var(--ink-soft)]">
                  Scholarship applications are submitted from Learner accounts.
                </p>
              ) : (
                <PillButton
                  variant="accent"
                  disabled={applyPending}
                  onClick={() => {
                    setApplyError("");
                    setApply(true);
                  }}
                  className="w-full justify-between"
                >
                  {applyPending
                    ? "Submitting..."
                    : hasDraft
                    ? "Resume saved draft"
                    : "Begin application"}
                </PillButton>
              )}

              <PillButton
                variant="ghost"
                withIcon={false}
                onClick={handleToggleSave}
                className="w-full justify-center"
              >
                <span className="inline-flex items-center gap-2">
                  {saved ? (
                    <>
                      <Check className="h-4 w-4 text-[var(--oxford)]" strokeWidth={2} />
                      <span>Saved to shortlist</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                      <span>Save scholarship</span>
                    </>
                  )}
                </span>
              </PillButton>

              <button
                type="button"
                onClick={() => void handleSaveAndTrackDigest()}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--rule)] bg-[var(--paper)] py-2.5 text-xs font-semibold text-[var(--ink-soft)] transition-colors hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
              >
                <CalendarClock className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} />
                <span>{saved ? "Open in Sentinel Digest" : "Save & track in Digest"}</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </BezelCard>
        }
      />

      {/* Sticky 390px Mobile Apply Bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-[var(--rule-strong)] bg-[var(--paper-raised)]/95 px-4 pt-3 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="min-w-0">
          <div className="truncate font-mono text-sm font-bold text-[var(--ink)] tabular-nums">
            {amountText}
          </div>
          <div className="truncate font-mono text-[11px] text-[var(--ink-faint)] tabular-nums">
            {expired ? "Award closed" : `Due ${deadlineText}`}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSave}
            aria-pressed={saved}
            aria-label={saved ? "Remove from saved" : "Save scholarship"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full border ${
              saved
                ? "border-[var(--oxford)] bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] text-[var(--oxford)]"
                : "border-[var(--rule-strong)] bg-[var(--paper)] text-[var(--ink)]"
            }`}
          >
            <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
          </button>

          {existingApp ? (
            <PillLink href="#/dashboard?tab=applications" variant="primary" className="!text-xs">
              View application
            </PillLink>
          ) : expired ? (
            <PillButton variant="ghost" disabled withIcon={false} className="!text-xs">
              Closed
            </PillButton>
          ) : !session.signedIn ? (
            <PillLink
              href={`#/login?next=/scholarships/${s.id}`}
              variant="accent"
              className="!text-xs"
            >
              Sign in to apply
            </PillLink>
          ) : canApplyRole ? (
            <PillButton
              variant="accent"
              withIcon={false}
              onClick={() => {
                setApplyError("");
                setApply(true);
              }}
              className="!px-4 !py-2.5 !text-xs"
            >
              {hasDraft ? "Resume draft" : "Apply now"}
            </PillButton>
          ) : null}
        </div>
      </div>

      {apply && (
        <ApplyFlow
          title={s.title}
          refCode={refCode}
          onClose={() => {
            setApply(false);
            setApplyError("");
            setDraftTick((n) => n + 1);
          }}
          submitError={applyError}
          onSubmit={handleApplySubmit}
          steps={[
            {
              title: "Particulars",
              fields: [
                { key: "name", label: "Full name", required: true },
                { key: "email", label: "Email address", required: true },
                { key: "nat", label: "Nationality", required: true },
              ],
            },
            {
              title: "Academic eligibility",
              fields: [
                { key: "deg", label: "Most recent or current degree", required: true },
                { key: "gpa", label: "CGPA / classification", required: true },
                { key: "year", label: "Graduation / expected year", required: true },
              ],
            },
            {
              title: "Written round",
              fields: [
                {
                  key: "stmt",
                  label: "Personal statement (500-1,000 words)",
                  type: "long",
                  required: true,
                },
                {
                  key: "proj",
                  label: "Proposed study or research plan",
                  type: "long",
                },
              ],
            },
            {
              title: "References & dossier",
              fields: [
                { key: "ref1", label: "Academic referee 1 (name & institution)" },
                { key: "ref2", label: "Academic referee 2 (name & institution)" },
                { key: "cv", label: "Curriculum vitae / transcript", type: "file" },
              ],
            },
            {
              title: "Declaration & submit",
              fields: [
                {
                  key: "agree",
                  label: "I confirm the details above are accurate",
                  type: "select",
                  options: ["Yes", "No"],
                  required: true,
                },
              ],
            },
          ]}
        />
      )}
    </div>
  );
}

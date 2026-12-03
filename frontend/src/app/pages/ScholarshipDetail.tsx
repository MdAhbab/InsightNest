import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Bookmark, Check } from "lucide-react";
import { ApiError } from "../api/client";
import {
  ScholarshipDto,
  savedItemsCreate,
  savedItemsDelete,
  savedItemsList,
  scholarshipApply,
  scholarshipsGet,
} from "../api/endpoints";
import { fmtDate, fmtMoney } from "../api/format";
import { ApplyFlow } from "../components/ApplyFlow";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { DetailShell, H2, Para } from "../components/DetailShell";
import { HeroPlate } from "../components/HeroPlate";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

function Skeleton() {
  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 pt-28 pb-24">
      <div className="grid grid-cols-12 gap-6 md:gap-10 motion-safe:animate-pulse" role="status" aria-label="Loading scholarship">
        <div className="col-span-12 md:col-span-8 space-y-5">
          <div className="h-4 w-32 rounded-full bg-[var(--paper-deep)]" />
          <div className="h-11 w-4/5 rounded-xl bg-[var(--paper-deep)]" />
          <div className="h-56 w-full rounded-3xl bg-[var(--paper-deep)]" />
          <div className="h-24 w-full rounded-2xl bg-[var(--paper-deep)]" />
        </div>
        <div className="col-span-12 md:col-span-4">
          <BezelCard innerClassName="p-6 sm:p-7 space-y-4">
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
  const toast = useToast();
  const id = Number(params.id);

  const [s, setS] = useState<ScholarshipDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [apply, setApply] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applyPending, setApplyPending] = useState(false);

  const [savedId, setSavedId] = useState<number | null>(null);
  const [savePending, setSavePending] = useState(false);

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
      if (session.signedIn) {
        const saved = await savedItemsList();
        const found = saved.find((sv) => sv.itemType === "SCHOLARSHIP" && sv.itemId === id);
        setSavedId(found?.id ?? null);
      } else {
        setSavedId(null);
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
  }, [id, session.signedIn]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleApplySubmit = async (answers: Record<string, string>) => {
    if (!s) return;
    setApplyPending(true);
    setApplyError("");
    try {
      const statement = [
        `Particulars: ${answers.name ?? ""}, DOB: ${answers.dob ?? ""}, Nationality: ${answers.nat ?? ""}`,
        `Eligibility: Degree: ${answers.deg ?? ""}, Year: ${answers.year ?? ""}, Confirm: ${answers.elig ?? ""}`,
        `Personal statement: ${answers.stmt ?? ""}`,
        `Proposed project: ${answers.proj ?? ""}`,
        `References: ${answers.ref1 ?? ""}, ${answers.ref2 ?? ""}`,
      ].join("\n\n");
      await scholarshipApply(s.id, { statement });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Submission failed.";
      setApplyError(msg);
      throw new Error(msg);
    } finally {
      setApplyPending(false);
    }
  };

  const handleSave = async () => {
    if (!s) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/scholarships/${s.id}`;
      return;
    }
    setSavePending(true);
    try {
      if (savedId != null) {
        await savedItemsDelete(savedId);
        setSavedId(null);
        toast("Removed from shortlist", "info");
      } else {
        const saved = await savedItemsCreate({ itemType: "SCHOLARSHIP", itemId: s.id });
        setSavedId(saved.id);
        toast("Saved to shortlist", "ok");
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update saved state.", "err");
    } finally {
      setSavePending(false);
    }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 pt-28 pb-24">
        <a
          href="#/scholarships"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
        >
          <span aria-hidden="true">←</span> Scholarships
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

  const refCode = `SC-${String(s.id).padStart(4, "0")}`;
  const deadlineText = s.deadline ? fmtDate(s.deadline) : "Rolling";
  const amountText = s.amount != null ? fmtMoney(s.amount, s.currency) : "Varies by candidate";
  const funderText = s.funder ?? "Awarding Trust";
  const regionText = s.region ?? "Worldwide";
  const levelText = s.level ?? "All levels";
  const parsedYear = s.deadline ? parseInt(s.deadline.split("-")[0] || s.deadline.split(".")[0] || "2026", 10) : 2026;
  const deadlineYear = Number.isNaN(parsedYear) ? 2026 : parsedYear;

  const eligibilityItems = [
    `Be a national of an eligible country${s.region && s.region.toLowerCase() !== "worldwide" ? ` in ${s.region}` : ""}.`,
    `Hold (or expect to hold) an honours undergraduate degree by 1 October ${deadlineYear + 1}.`,
    "Meet the host institution's academic admission criteria for the target cohort.",
    "Not have previously held a comparable award from the same funder.",
  ];

  const selectionStages = [
    { step: "Stage 1", title: "Written application", detail: "Initial review of academic transcripts, research statement, and eligibility." },
    { step: "Stage 2", title: "Shortlist assessment", detail: "Subject specialists evaluate research potential and methodological clarity." },
    { step: "Stage 3", title: "Regional interview", detail: "Structured interview covering academic trajectory and proposed impact." },
    { step: "Stage 4", title: "Final panel decision", detail: "Trust board confirms cohort allocations ahead of enrollment." },
  ];

  return (
    <>
      <DetailShell
        back={{ href: "#/scholarships", label: "Scholarships" }}
        kicker={`Scholarship · ${refCode}`}
        title={s.title}
        hero={
          <BezelCard innerClassName="p-0 overflow-hidden">
            <HeroPlate
              imageUrl={s.imageUrl}
              alt={s.title}
              caption={`${funderText.toUpperCase()} · ${regionText.toUpperCase()}`}
            />
          </BezelCard>
        }
        meta={`Deadline ${deadlineText}`}
        lede={
          <>
            An award of {amountText} per year, offered by {funderText} to {levelText.toLowerCase()} candidates{" "}
            {regionText.toLowerCase() === "worldwide" ? "worldwide" : `from ${regionText}`}.
          </>
        }
        body={
          <>
            <section className="space-y-4">
              <H2>About the award</H2>
              {s.description ? (
                <Para>{s.description}</Para>
              ) : (
                <Para>
                  The {s.title} is awarded annually by {funderText}. It supports tuition, a living stipend,
                  return travel, and a settling allowance. Recipients participate in the trust&apos;s seminar
                  programme throughout their tenure.
                </Para>
              )}
            </section>

            <section className="space-y-4">
              <H2>Eligibility</H2>
              {s.eligibility && <Para>{s.eligibility}</Para>}
              <ul className="divide-y divide-[var(--rule)]">
                {eligibilityItems.map((item, i) => (
                  <li key={i} className="flex items-start gap-3.5 py-3.5 text-sm leading-relaxed text-[var(--ink)]">
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular"
                      style={{
                        background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                        color: "var(--oxford)",
                      }}
                    >
                      {i + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-4">
              <H2>Selection stages</H2>
              <ol className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {selectionStages.map((stage) => (
                  <li key={stage.step} className="h-full">
                    <BezelCard className="h-full" innerClassName="p-5 sm:p-6">
                      <div className="text-xs font-semibold text-[var(--oxford)]">{stage.step}</div>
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
                File a single online application before {deadlineText}. The awarding committee requests
                supplementary materials if you progress to interview, and reference letters may follow up
                to two weeks after the written round.
              </Para>
            </section>
          </>
        }
        rail={
          <BezelCard innerClassName="p-6 sm:p-7">
            <div>
              <div className="text-xs font-semibold text-[var(--oxford)]">Annual award</div>
              <div className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight tabular text-[var(--ink)]">
                {amountText}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-soft)]">
                Per annum, tuition &amp; stipend coverage
              </div>
            </div>

            <dl className="mt-6 divide-y divide-[var(--rule)] text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Reference</dt>
                <dd className="font-semibold tabular text-[var(--ink)] whitespace-nowrap">{refCode}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Funder</dt>
                <dd className="font-semibold text-[var(--ink)] text-right truncate">{funderText}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Region</dt>
                <dd className="font-semibold text-[var(--ink)] whitespace-nowrap">{regionText}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Level</dt>
                <dd className="font-semibold text-[var(--ink)] whitespace-nowrap">{levelText}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--ink-soft)] whitespace-nowrap">Deadline</dt>
                <dd className="font-semibold tabular text-[var(--oxford)] whitespace-nowrap">{deadlineText}</dd>
              </div>
            </dl>

            <div className="mt-6 pt-5 border-t border-[var(--rule)] space-y-2.5">
              {session.signedIn ? (
                <PillButton
                  variant="accent"
                  disabled={applyPending}
                  onClick={() => {
                    setApplyError("");
                    setApply(true);
                  }}
                  className="w-full justify-between"
                >
                  {applyPending ? "Submitting..." : "Begin application"}
                </PillButton>
              ) : (
                <PillLink
                  href={`#/login?next=/scholarships/${s.id}`}
                  variant="accent"
                  className="w-full justify-between"
                >
                  Sign in to apply
                </PillLink>
              )}

              <PillButton
                variant="ghost"
                disabled={savePending}
                onClick={handleSave}
                className="w-full"
              >
                <span className="inline-flex items-center gap-2">
                  {savedId != null ? (
                    <>
                      <Check className="h-4 w-4 text-[var(--oxford)]" strokeWidth={2} aria-hidden="true" />
                      Saved to shortlist
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      Save scholarship
                    </>
                  )}
                </span>
              </PillButton>

              <a
                href="#/digest"
                className="flex items-center justify-center gap-1.5 pt-2 text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
              >
                Track deadline in Sentinel
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          </BezelCard>
        }
      />

      {apply && (
        <ApplyFlow
          title={s.title}
          refCode={refCode}
          onClose={() => {
            setApply(false);
            setApplyError("");
          }}
          submitError={applyError}
          onSubmit={handleApplySubmit}
          steps={[
            {
              title: "Step 1: Particulars",
              fields: [
                { key: "name", label: "Full name" },
                { key: "dob", label: "Date of birth" },
                { key: "nat", label: "Nationality" },
              ],
            },
            {
              title: "Step 2: Eligibility",
              fields: [
                { key: "deg", label: "Awarded degree" },
                { key: "year", label: "Year of award" },
                {
                  key: "elig",
                  label: "Confirm eligibility statement",
                  type: "select",
                  options: ["Yes", "Need clarification"],
                },
              ],
            },
            {
              title: "Step 3: Written round",
              fields: [
                { key: "stmt", label: "Personal statement (1,000 words)", type: "long" },
                { key: "proj", label: "Proposed project (500 words)", type: "long" },
              ],
            },
            {
              title: "Step 4: References",
              fields: [
                { key: "ref1", label: "Referee one (name & address)" },
                { key: "ref2", label: "Referee two (name & address)" },
              ],
            },
            {
              title: "Step 5: File & submit",
              fields: [
                { key: "cv", label: "Curriculum vitae", type: "file" },
                {
                  key: "agree",
                  label: "I confirm the above is accurate",
                  type: "select",
                  options: ["Yes", "No"],
                },
              ],
            },
          ]}
        />
      )}
    </>
  );
}

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Bookmark, Coins, FileText, GraduationCap } from "lucide-react";
import { HeroPlate } from "../components/HeroPlate";
import { useRouter } from "../router";
import { DetailShell, DataList, H2, Para } from "../components/DetailShell";
import { ApplyFlow } from "../components/ApplyFlow";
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
  programsGet,
  programApply,
  savedItemsList,
  savedItemsCreate,
  savedItemsDelete,
  type ProgramDto,
} from "../api/endpoints";

function safeDate(iso?: string | null): string {
  return iso ? fmtDate(iso) : "Rolling";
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

export default function ProgramDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [p, setP] = useState<ProgramDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [apply, setApply] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applyPending, setApplyPending] = useState(false);

  const [savedId, setSavedId] = useState<number | null>(null);
  const [savePending, setSavePending] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id || isNaN(id)) {
      setError({ status: 404, message: "Invalid programme ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await programsGet(id);
      setP(data);
      if (session.signedIn) {
        try {
          const saved = await savedItemsList();
          const found = saved.find((s) => s.itemType === "PROGRAM" && s.itemId === id);
          setSavedId(found?.id ?? null);
        } catch {
          // non-critical
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Failed to load programme." });
      }
    } finally {
      setLoading(false);
    }
  }, [id, session.signedIn]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleApplySubmit = async (answers: Record<string, string>) => {
    if (!p) return;
    setApplyPending(true);
    setApplyError("");
    try {
      const educationSummary = `Prior study: ${answers.degree ?? ""} at ${answers.inst ?? ""}, GPA/mark: ${answers.gpa ?? ""}`;
      const statement = [
        `Identification: ${answers.name ?? ""}, ${answers.email ?? ""}, ${answers.nat ?? ""}`,
        educationSummary,
        `Research proposal: ${answers.title ?? ""}\nAbstract: ${answers.abstract ?? ""}\nSupervisor: ${answers.sup ?? ""}`,
        `Statement of purpose: ${answers.statement ?? ""}`,
      ].join("\n\n");
      await programApply(p.id, { statement, educationSummary });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Submission failed.";
      setApplyError(msg);
      throw new Error(msg);
    } finally {
      setApplyPending(false);
    }
  };

  const handleSave = async () => {
    if (!p) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/programs/${p.id}`;
      return;
    }
    setSavePending(true);
    try {
      if (savedId != null) {
        await savedItemsDelete(savedId);
        setSavedId(null);
        toast("Removed from saved list", "info");
      } else {
        const saved = await savedItemsCreate({ itemType: "PROGRAM", itemId: p.id });
        setSavedId(saved.id);
        toast("Saved to your workspace", "ok");
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Save failed.", "err");
    } finally {
      setSavePending(false);
    }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-28 sm:px-8">
        <CleanEmptyState
          title={error.status === 404 ? "Programme not found" : "Could not load programme"}
          description={
            error.status === 404
              ? "The degree programme you requested could not be found in the catalogue."
              : error.message
          }
          action={
            error.status === 404 ? (
              <PillLink href="#/programs" variant="primary">
                Back to programmes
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

  if (!p) return null;

  return (
    <>
      <DetailShell
        back={{ href: "#/programs", label: "Degree programmes" }}
        kicker={`Programme · ${p.department ?? "Academic"}`}
        index={p.type ?? "Degree"}
        title={p.name}
        hero={
          <HeroPlate
            imageUrl={p.imageUrl ?? p.university?.imageUrl}
            alt={p.name}
            caption={(p.university?.name ?? "Programme").toUpperCase()}
          />
        }
        meta={`Deadline: ${safeDate(p.applicationDeadline)}`}
        lede={
          <>
            A {(p.duration ?? "full-time").toLowerCase()} programme in{" "}
            {(p.department ?? "advanced studies").toLowerCase()} at{" "}
            {p.university?.name ?? "the host university"}, combining core seminars, electives, and supervised research.
          </>
        }
        body={
          <>
            <BezelCard>
              <H2 index="01">Programme outline</H2>
              <div className="mt-4 space-y-4">
                {p.description ? (
                  <Para>{p.description}</Para>
                ) : (
                  <Para>
                    The programme combines foundational coursework in the first year with an independent research dissertation supervised by departmental faculty. Students participate in regular research seminars and present work in progress prior to final examination.
                  </Para>
                )}
                <Para>
                  Teaching and supervision are led by the {p.department ?? "academic"} department alongside affiliated research groups.
                </Para>
              </div>
            </BezelCard>

            <BezelCard>
              <H2 index="02">Curriculum structure</H2>
              <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {[
                  {
                    t: "Core foundations",
                    d: "Required disciplinary methods and theoretical seminars in term 1.",
                  },
                  {
                    t: "Research methods",
                    d: "Quantitative, experimental, or archival training chosen with your advisor.",
                  },
                  {
                    t: "Elective track",
                    d: "Specialized graduate modules including cross-departmental options.",
                  },
                  {
                    t: "Dissertation",
                    d: "Supervised independent thesis project with oral examination.",
                  },
                ].map((c, i) => (
                  <li
                    key={c.t}
                    className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-5"
                  >
                    <div className="font-mono text-xs font-semibold text-[var(--oxford)]">
                      {String(i + 1).padStart(2, "0")}
                    </div>
                    <div className="mt-2 text-base font-semibold text-[var(--ink)]">{c.t}</div>
                    <p className="mt-1 !text-sm text-[var(--ink-soft)]">{c.d}</p>
                  </li>
                ))}
              </ul>
            </BezelCard>

            <BezelCard>
              <H2 index="03">Entry requirements</H2>
              <ul className="mt-4 divide-y divide-[var(--rule)]">
                {[
                  "An honours undergraduate degree in a related discipline, typically 2:1 or international equivalent.",
                  "A concise research proposal of 1,500 to 2,500 words aligned with a prospective supervisor.",
                  "Two academic letters of reference; relevant industry references are accepted with explanation.",
                  "Proof of English-language proficiency where required by institutional regulations.",
                ].map((s, i) => (
                  <li key={i} className="flex items-start gap-3 py-3.5 text-sm text-[var(--ink)]">
                    <span className="font-mono text-xs font-semibold text-[var(--oxford)]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </BezelCard>

            <BezelCard>
              <H2 index="04">How to apply</H2>
              <ol className="mt-4 divide-y divide-[var(--rule)]">
                {[
                  "Sign in to InsightNest and complete your learner profile.",
                  "Save this programme and review prospective faculty supervisors.",
                  "Prepare your research proposal and supporting transcripts.",
                  "Submit the guided application directly using the Apply button in the side panel.",
                ].map((s, i) => (
                  <li key={i} className="flex items-start gap-3 py-3.5 text-sm text-[var(--ink)]">
                    <span className="font-mono text-xs font-semibold text-[var(--oxford)]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </BezelCard>
          </>
        }
        rail={
          <>
            <BezelCard innerClassName="p-6">
              <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--oxford)]">
                Programme details
              </div>
              <div className="mt-2">
                <DataList
                  rows={[
                    { k: "Level", v: p.type ?? "Not listed" },
                    {
                      k: "Institution",
                      v: (
                        <a
                          href={
                            p.university?.id ? `#/universities/${p.university.id}` : "#/universities"
                          }
                          className="font-semibold text-[var(--oxford)] hover:underline"
                        >
                          {p.university?.name ?? "Not listed"}
                        </a>
                      ),
                    },
                    { k: "Country", v: p.university?.country ?? "Not listed" },
                    { k: "Discipline", v: p.department ?? "Not listed" },
                    { k: "Duration", v: p.duration ?? "Not listed" },
                    { k: "Tuition", v: p.tuition ?? "Not listed" },
                    {
                      k: "Deadline",
                      v: (
                        <span className="font-semibold text-[var(--oxford)]">
                          {safeDate(p.applicationDeadline)}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            </BezelCard>

            <BezelCard innerClassName="p-6">
              <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--oxford)]">
                Actions
              </div>
              <div className="mt-4 space-y-3">
                {session.signedIn ? (
                  <PillButton
                    variant="accent"
                    withIcon={false}
                    onClick={() => {
                      setApplyError("");
                      setApply(true);
                    }}
                    disabled={applyPending}
                    className="w-full justify-center"
                  >
                    {applyPending ? "Submitting..." : "Apply now"}
                  </PillButton>
                ) : (
                  <PillLink
                    href={`#/login?next=/programs/${p.id}`}
                    variant="accent"
                    className="w-full justify-center"
                  >
                    Sign in to apply
                  </PillLink>
                )}

                <PillButton
                  variant="primary"
                  withIcon={false}
                  onClick={handleSave}
                  disabled={savePending}
                  className="w-full justify-center"
                >
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {savedId != null ? "Saved to workspace" : "Save programme"}
                  </span>
                </PillButton>

                <PillLink href="#/messages" variant="ghost" className="w-full justify-center">
                  Ask admissions
                </PillLink>
              </div>
            </BezelCard>

            <BezelCard innerClassName="p-6">
              <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--ink-faint)]">
                Related hubs
              </div>
              <div className="mt-2 divide-y divide-[var(--rule)] text-sm font-medium">
                <a
                  href="#/faculty"
                  className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                    Faculty supervisors
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
                <a
                  href="#/funding"
                  className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Coins className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                    Research funding
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
                <a
                  href="#/publishing"
                  className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                    Publishing studio
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
              </div>
            </BezelCard>
          </>
        }
      />

      {apply && (
        <ApplyFlow
          title={p.name}
          refCode={`AP-${String(p.id).padStart(3, "0")}`}
          onClose={() => {
            setApply(false);
            setApplyError("");
          }}
          submitError={applyError}
          onSubmit={handleApplySubmit}
          steps={[
            {
              title: "Step 1: Identification",
              fields: [
                { key: "name", label: "Full name" },
                { key: "email", label: "Email address", type: "short" },
                { key: "nat", label: "Nationality" },
              ],
            },
            {
              title: "Step 2: Prior study",
              fields: [
                { key: "degree", label: "Most recent degree" },
                { key: "inst", label: "Awarding institution" },
                { key: "gpa", label: "Final mark / GPA" },
              ],
            },
            {
              title: "Step 3: Research proposal",
              fields: [
                { key: "title", label: "Proposed title" },
                { key: "abstract", label: "Abstract (300 words)", type: "long" },
                { key: "sup", label: "Preferred supervisor" },
              ],
            },
            {
              title: "Step 4: Supporting documents",
              fields: [
                { key: "cv", label: "Curriculum vitae", type: "file" },
                { key: "transcript", label: "Transcript", type: "file" },
                { key: "letters", label: "Two reference letters", type: "file" },
              ],
            },
            {
              title: "Step 5: Statement & declaration",
              fields: [
                { key: "statement", label: "Statement of purpose", type: "long" },
                {
                  key: "agree",
                  label: "I confirm the details above are accurate",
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

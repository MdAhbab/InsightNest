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
  researchGet,
  researchJoin,
  savedItemsList,
  savedItemsCreate,
  savedItemsDelete,
  type ResearchProjectDto,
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

export default function ResearchDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [r, setR] = useState<ResearchProjectDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);
  const [apply, setApply] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applyPending, setApplyPending] = useState(false);

  const [savedId, setSavedId] = useState<number | null>(null);
  const [savePending, setSavePending] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id || isNaN(id)) {
      setError({ status: 404, message: "Invalid project ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await researchGet(id);
      setR(data);
      if (session.signedIn) {
        try {
          const saved = await savedItemsList();
          const found = saved.find((sv) => sv.itemType === "RESEARCH_PROJECT" && sv.itemId === id);
          setSavedId(found?.id ?? null);
        } catch {
          // non-critical
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Failed to load research project." });
      }
    } finally {
      setLoading(false);
    }
  }, [id, session.signedIn]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleApplySubmit = async (answers: Record<string, string>) => {
    if (!r) return;
    setApplyPending(true);
    setApplyError("");
    try {
      const message = [
        `Particulars: ${answers.name ?? ""}, Email: ${answers.email ?? ""}`,
        `Background (recent project): ${answers.exp ?? ""}`,
        `Background (methodology): ${answers.method ?? ""}`,
        `Reading response: ${answers.paper ?? ""}`,
        `Method confidence: ${answers.conf ?? ""}`,
        `Publication goal: ${answers.pub ?? ""}`,
        `Availability: ${answers.when ?? ""}`,
      ].join("\n\n");
      await researchJoin(r.id, { message, skills: answers.method || undefined });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Submission failed.";
      setApplyError(msg);
      throw new Error(msg);
    } finally {
      setApplyPending(false);
    }
  };

  const handleSave = async () => {
    if (!r) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/research/${r.id}`;
      return;
    }
    setSavePending(true);
    try {
      if (savedId != null) {
        await savedItemsDelete(savedId);
        setSavedId(null);
        toast("Removed from saved list", "info");
      } else {
        const saved = await savedItemsCreate({ itemType: "RESEARCH_PROJECT", itemId: r.id });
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
          title={error.status === 404 ? "Project not found" : "Could not load research project"}
          description={
            error.status === 404
              ? "The research listing you requested could not be found."
              : error.message
          }
          action={
            error.status === 404 ? (
              <PillLink href="#/research" variant="primary">
                Back to research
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

  if (!r) return null;

  const refCode = `RX-${String(r.id).padStart(4, "0")}`;
  const tags = r.tags
    ? r.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];
  const piName = r.pi ?? r.createdBy?.fullName ?? "Principal Investigator";
  const piLastName = piName.split(" ").slice(-1)[0] || "PI";

  const canApply = session.signedIn && session.role === "Learner";
  const isNonLearner = session.signedIn && session.role !== "Learner";

  return (
    <>
      <DetailShell
        back={{ href: "#/research", label: "Research projects" }}
        kicker={`Project ${refCode}`}
        title={r.title}
        hero={
          <HeroPlate
            imageUrl={r.imageUrl}
            alt={r.title}
            caption={(r.field ?? "Research").toUpperCase()}
          />
        }
        meta={`${r.status ?? "OPEN"} · ${
          r.openings != null ? `${r.openings} positions` : "Open intake"
        }`}
        lede={
          <>
            Collaboration opening with {r.lab ?? "the research lab"} at{" "}
            {r.institution ?? "the host institution"}, supervised by {piName}, in{" "}
            {(r.field ?? "interdisciplinary research").toLowerCase()}.
          </>
        }
        body={
          <>
            <BezelCard>
              <H2 index="01">Project overview</H2>
              <div className="mt-4">
                <Para>
                  {r.description
                    ? r.description
                    : `${r.title}. The research group welcomes ${
                        r.openings ?? "motivated"
                      } doctoral or postdoctoral collaborators with backgrounds spanning ${
                        tags.length ? tags.join(", ") : r.requiredSkills ?? "related fields"
                      }. Expected deliverables include an open dataset, a methodology paper, and thesis chapters for contributors.`}
                </Para>
              </div>
            </BezelCard>

            {r.requiredSkills && (
              <BezelCard>
                <H2 index="02">Required skills</H2>
                <div className="mt-4">
                  <Para>{r.requiredSkills}</Para>
                </div>
              </BezelCard>
            )}

            <BezelCard>
              <H2 index={r.requiredSkills ? "03" : "02"}>Ideal collaborator profile</H2>
              {tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--ink)]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-4">
                <Para>
                  We look for evidence of methodological independence, such as a published preprint, maintained open-source code, or a thesis chapter. Relevant industry R&amp;D experience is welcome.
                </Para>
              </div>
            </BezelCard>

            <BezelCard>
              <H2 index={r.requiredSkills ? "04" : "03"}>Selection process</H2>
              <ol className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {[
                  ["Written screening", "Short background questions plus one reading response."],
                  ["Conversation with PI", "Thirty-minute video call focused on methodology."],
                  ["Optional lab visit", "Meet the team and inspect ongoing workflows."],
                  ["Offer & start date", "Decision shared within ten working days."],
                ].map(([t, d], i) => (
                  <li
                    key={t}
                    className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-5"
                  >
                    <div className="font-mono text-xs font-semibold text-[var(--oxford)]">
                      {String(i + 1).padStart(2, "0")}
                    </div>
                    <div className="mt-2 text-base font-semibold text-[var(--ink)]">{t}</div>
                    <p className="mt-1 !text-sm text-[var(--ink-soft)]">{d}</p>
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
                Project record
              </div>
              <div className="mt-2">
                <DataList
                  rows={[
                    { k: "Reference", v: <span className="tabular">{refCode}</span> },
                    { k: "Lab", v: r.lab ?? "Not listed" },
                    { k: "Institution", v: r.institution ?? "Not listed" },
                    {
                      k: "Supervisor",
                      v: r.createdBy?.id ? (
                        <a
                          href={`#/faculty/${r.createdBy.id}`}
                          className="font-semibold text-[var(--oxford)] hover:underline"
                        >
                          {piName}
                        </a>
                      ) : (
                        piName
                      ),
                    },
                    { k: "Field", v: r.field ?? "Not listed" },
                    {
                      k: "Openings",
                      v: (
                        <span className="tabular font-semibold">
                          {r.openings != null ? r.openings : "Open"}
                        </span>
                      ),
                    },
                    { k: "Status", v: r.status ?? "OPEN" },
                    {
                      k: "Deadline",
                      v: (
                        <span className="font-semibold text-[var(--oxford)]">
                          {safeDate(r.deadline)}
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
                {!session.signedIn && (
                  <PillLink
                    href={`#/login?next=/research/${r.id}`}
                    variant="accent"
                    className="w-full justify-center"
                  >
                    Sign in to apply
                  </PillLink>
                )}

                {canApply && (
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
                    {applyPending ? "Submitting..." : "Apply to collaborate"}
                  </PillButton>
                )}

                {isNonLearner && (
                  <div className="rounded-xl bg-[var(--paper-deep)] p-3 text-center text-xs text-[var(--ink-soft)]">
                    Collaboration requests are open to Learner accounts.
                  </div>
                )}

                <PillLink
                  href={
                    r.createdBy?.id
                      ? `#/messages/new?recipientId=${r.createdBy.id}`
                      : "#/messages"
                  }
                  variant="primary"
                  className="w-full justify-center"
                >
                  Message {piLastName}
                </PillLink>

                <PillButton
                  variant="ghost"
                  withIcon={false}
                  onClick={handleSave}
                  disabled={savePending}
                  className="w-full justify-center"
                >
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {savedId != null ? "Saved to workspace" : "Save project"}
                  </span>
                </PillButton>
              </div>
            </BezelCard>

            <BezelCard innerClassName="p-6">
              <div className="border-b border-[var(--rule)] pb-3 text-xs font-semibold text-[var(--ink-faint)]">
                Connected hubs
              </div>
              <div className="mt-2 divide-y divide-[var(--rule)] text-sm font-medium">
                <a
                  href={r.createdBy?.id ? `#/faculty/${r.createdBy.id}` : "#/faculty"}
                  className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                    {r.createdBy?.id ? `${piLastName} Faculty Hub` : "Faculty Directory"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </a>
                <a
                  href="#/funding"
                  className="flex items-center justify-between py-2.5 text-[var(--ink)] hover:text-[var(--oxford)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Coins className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                    Research Funding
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
              </div>
            </BezelCard>
          </>
        }
      />

      {apply && (
        <ApplyFlow
          title={r.title}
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
                { key: "email", label: "Email address" },
              ],
            },
            {
              title: "Step 2: Research background",
              fields: [
                {
                  key: "exp",
                  label: "Describe your most recent research project in 200 words.",
                  type: "long",
                },
                { key: "method", label: "Which methodology do you bring to this group?" },
              ],
            },
            {
              title: "Step 3: Prerequisite reading",
              fields: [
                {
                  key: "paper",
                  label: "Respond to one recent paper or protocol from this lab.",
                  type: "long",
                },
                {
                  key: "conf",
                  label: "Confidence with the method (1 to 5)",
                  type: "select",
                  options: ["1", "2", "3", "4", "5"],
                },
              ],
            },
            {
              title: "Step 4: Research intent",
              fields: [
                {
                  key: "pub",
                  label: "What do you hope to publish during your collaboration?",
                  type: "long",
                },
                {
                  key: "when",
                  label: "Availability window",
                  type: "select",
                  options: ["Fall 2026", "Spring 2027", "Fall 2027"],
                },
              ],
            },
            {
              title: "Step 5: Documents",
              fields: [
                { key: "cv", label: "Curriculum vitae", type: "file" },
                { key: "writing", label: "Writing sample", type: "file" },
              ],
            },
          ]}
        />
      )}
    </>
  );
}

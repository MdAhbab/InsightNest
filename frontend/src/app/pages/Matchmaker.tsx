import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Bookmark, Check, ChevronDown, X } from "lucide-react";
import { ApiError } from "../api/client";
import {
  agentMatchmaker,
  MatchmakerEntry,
  researchJoin,
  savedItemsCreate,
} from "../api/endpoints";
import { fmtDate } from "../api/format";
import { AcademicToolNav } from "../components/AcademicInsights";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useInView } from "../hooks/useScrollProgress";
import { useSession } from "../providers/SessionProvider";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export default function Matchmaker() {
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [matches, setMatches] = useState<MatchmakerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [draftFor, setDraftFor] = useState<MatchmakerEntry | null>(null);

  const load = useCallback(async () => {
    if (!session.signedIn) {
      setMatches([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await agentMatchmaker();
      setMatches(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load project matches right now.");
    } finally {
      setLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="pb-28">
      <PageIntro
        index="Matchmaker"
        kicker="Research Fit"
        title="Open projects ranked for your profile."
        lede="Each project is scored against your stated research interests with a clear rationale you can inspect."
        meta={session.signedIn ? (loading ? "Loading..." : `${matches.length} matches`) : undefined}
      />

      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 md:px-10">
        <AcademicToolNav />

        {!session.signedIn ? (
          <CleanEmptyState
            title="Sign in to view your ranked research matches"
            description="Research Matchmaker scores open projects against your learner profile and lets you send tailored join requests."
            action={
              <PillLink href={`#/login?next=${encodeURIComponent("/research/matchmaker")}`} variant="primary">
                Sign in to Matchmaker
              </PillLink>
            }
          />
        ) : loading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <BezelCard key={i} innerClassName="p-6">
                <div className="flex items-start gap-5 motion-safe:animate-pulse">
                  <div className="h-16 w-16 shrink-0 rounded-full bg-[var(--paper-deep)]" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-28 rounded-full bg-[var(--paper-deep)]" />
                    <div className="h-6 w-2/3 rounded-lg bg-[var(--paper-deep)]" />
                    <div className="h-4 w-1/2 rounded-lg bg-[var(--paper-deep)]" />
                  </div>
                </div>
              </BezelCard>
            ))}
          </div>
        ) : error ? (
          <CleanEmptyState
            title="Could not load project matches"
            description={error}
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <PillButton variant="ghost" onClick={load}>
                  Retry
                </PillButton>
                <PillLink href="#/research" variant="primary">
                  Browse all research
                </PillLink>
              </div>
            }
          />
        ) : matches.length === 0 ? (
          <CleanEmptyState
            title="No matches found yet"
            description="Complete your academic interests and profile details so Matchmaker can rank relevant open research projects for you."
            action={
              <PillLink href="#/dashboard" variant="primary">
                Update your profile
              </PillLink>
            }
          />
        ) : (
          <motion.ul
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: FLUID_EASE }}
            className="space-y-5"
          >
            {matches.map((entry) => (
              <MatchRow
                key={entry.project.id}
                entry={entry}
                onDraft={() => setDraftFor(entry)}
                onSaved={() => toast("Saved project to your shortlist.", "ok")}
              />
            ))}
          </motion.ul>
        )}
      </section>

      {draftFor && (
        <JoinModal
          entry={draftFor}
          onClose={() => setDraftFor(null)}
          onSent={() => {
            toast("Join request submitted.", "ok");
            setDraftFor(null);
          }}
        />
      )}
    </main>
  );
}

function MatchRow({
  entry,
  onDraft,
  onSaved,
}: {
  entry: MatchmakerEntry;
  onDraft: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const { ref, inView } = useInView<HTMLLIElement>(0.2);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const r = entry.project;
  const score = entry.score;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dash = inView ? circumference * (Math.min(100, Math.max(0, score)) / 100) : 0;

  const handleSave = async () => {
    setSaving(true);
    try {
      await savedItemsCreate({ itemType: "RESEARCH_PROJECT", itemId: r.id });
      setSaved(true);
      onSaved();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not save this project.", "err");
    } finally {
      setSaving(false);
    }
  };

  const tags = r.tags
    ? r.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <li ref={ref}>
      <BezelCard interactive innerClassName="p-6">
        <div className="grid items-start gap-6 md:grid-cols-[72px_minmax(0,1fr)_auto]">
          {/* Score ring */}
          <div className="flex items-center gap-3 md:block">
            <svg width="68" height="68" viewBox="0 0 68 68" aria-label={`Match score ${score} percent`}>
              <circle cx="34" cy="34" r={radius} fill="none" stroke="var(--rule-strong)" strokeWidth="4" />
              <circle
                cx="34"
                cy="34"
                r={radius}
                fill="none"
                stroke={score >= 75 ? "var(--moss)" : "var(--oxford)"}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference}`}
                transform="rotate(-90 34 34)"
                style={{ transition: "stroke-dasharray 0.9s cubic-bezier(0.32,0.72,0,1)" }}
              />
              <text
                x="34"
                y="38"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="var(--ink)"
              >
                {score}%
              </text>
            </svg>
          </div>

          {/* Project summary */}
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--oxford)]">
                {r.status ? r.status.charAt(0) + r.status.slice(1).toLowerCase() : "Open"}
              </span>
              {r.deadline && (
                <span className="text-xs text-[var(--ink-faint)]">
                  Deadline {fmtDate(r.deadline)}
                  {r.openings != null ? ` · ${r.openings} opening${r.openings !== 1 ? "s" : ""}` : ""}
                </span>
              )}
            </div>

            <h3 className="!text-xl font-semibold leading-snug text-[var(--ink)]">
              <a
                href={`#/research/${r.id}`}
                className="inline-flex items-baseline gap-1.5 transition-colors hover:text-[var(--oxford)]"
              >
                <span>{r.title}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </h3>

            <p className="!text-xs text-[var(--ink-soft)]">
              {[r.lab, r.institution, r.pi ?? r.createdBy?.fullName].filter(Boolean).join(" · ")}
            </p>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {tags.slice(0, 5).map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] transition-opacity hover:underline"
              >
                <span>{open ? "Hide match rationale" : "Why this matches"}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    open ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {open && (
                <blockquote className="mt-3 rounded-2xl border-l-2 border-[var(--oxford)] bg-[var(--paper)] px-4 py-3 text-sm leading-relaxed text-[var(--ink-soft)]">
                  {entry.rationale}
                </blockquote>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2.5 md:flex-col md:items-stretch">
            <PillButton variant="accent" onClick={onDraft} withIcon={false} className="!px-4 !py-2.5 !text-xs">
              Draft join request
            </PillButton>
            <PillButton
              variant="ghost"
              onClick={handleSave}
              disabled={saving || saved}
              withIcon={false}
              className="!px-4 !py-2.5 !text-xs"
            >
              <span className="inline-flex items-center gap-1.5">
                {saved ? (
                  <Check className="h-3.5 w-3.5 text-[var(--moss)]" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{saved ? "Saved" : saving ? "Saving..." : "Save"}</span>
              </span>
            </PillButton>
          </div>
        </div>
      </BezelCard>
    </li>
  );
}

function JoinModal({
  entry,
  onClose,
  onSent,
}: {
  entry: MatchmakerEntry;
  onClose: () => void;
  onSent: () => void;
}) {
  const r = entry.project;
  const piName = r.pi ?? r.createdBy?.fullName ?? "the PI";
  const piLast = piName.split(" ").slice(-1)[0];

  const defaultLetter = `Dear ${piLast},\n\nI write following the description of your group's current opening on ${r.title.toLowerCase()}. My own work over the past two years has concerned adjacent questions, and the methodology you describe would extend it in a direction I have been hoping to take.\n\nI would be grateful for thirty minutes of conversation at a time convenient to you.\n\nYours sincerely`;

  const [letter, setLetter] = useState(defaultLetter);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSend = async () => {
    setSending(true);
    setError("");
    try {
      await researchJoin(r.id, { message: letter });
      onSent();
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 409 || e.message?.toLowerCase().includes("already")) {
          setError("You have already submitted a join request for this project.");
        } else {
          setError(e.message);
        }
      } else {
        setError("Failed to submit join request.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-modal-title"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6"
      style={{ background: "color-mix(in srgb, var(--ink) 62%, transparent)" }}
      onClick={onClose}
    >
      <div className="w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <BezelCard innerClassName="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="join-modal-title" className="!text-xl font-semibold text-[var(--ink)]">
                Draft join request
              </h2>
              <p className="mt-1 !text-xs text-[var(--ink-soft)]">
                To {piName} · Subject: Enquiry about {r.title}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--paper-deep)] text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5">
            <label htmlFor="join-letter" className="block text-xs font-semibold text-[var(--ink-soft)]">
              Message
            </label>
            <textarea
              id="join-letter"
              rows={10}
              value={letter}
              onChange={(e) => setLetter(e.target.value)}
              className="mt-2 w-full rounded-2xl border border-[var(--rule-strong)] bg-[var(--paper)] p-4 text-sm leading-relaxed text-[var(--ink)] outline-none transition-[border-color,box-shadow] focus:border-[var(--oxford)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--oxford)_20%,transparent)]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--oxblood)_8%,transparent)] px-3.5 py-2.5 text-xs font-medium text-[var(--oxblood)]"
            >
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <PillButton variant="ghost" onClick={onClose}>
              Discard
            </PillButton>
            <PillButton variant="accent" disabled={sending} onClick={handleSend}>
              {sending ? "Submitting..." : "Send join request"}
            </PillButton>
          </div>
        </BezelCard>
      </div>
    </div>
  );
}

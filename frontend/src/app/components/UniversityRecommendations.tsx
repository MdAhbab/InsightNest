import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Cpu,
  GraduationCap,
  Microscope,
  RefreshCw,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  RecommendedProfessorDto,
  RecommendedResearchDto,
  RecommendedSubjectDto,
  universityRecommendations,
  UniversityRecommendationsDto,
} from "../api/discoveryApi";
import { useSession } from "../providers/SessionProvider";

type SubView = "all" | "subjects" | "research" | "professors";

function scoreTone(score: number): { fg: string; border: string } {
  if (score >= 78) return { fg: "var(--moss)", border: "var(--moss)" };
  if (score >= 55) return { fg: "var(--gold)", border: "var(--gold)" };
  return { fg: "var(--oxford)", border: "var(--rule-strong)" };
}

export function UniversityRecommendations({
  universityId,
  universityName,
}: {
  universityId: number;
  universityName: string;
}) {
  const { session } = useSession();
  const [data, setData] = useState<UniversityRecommendationsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<SubView>("all");

  const load = useCallback(async () => {
    if (!universityId || Number.isNaN(universityId)) return;
    setLoading(true);
    setError("");
    try {
      const res = await universityRecommendations(universityId);
      setData(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load personalized recommendations.");
    } finally {
      setLoading(false);
    }
  }, [universityId]);

  useEffect(() => {
    load();
  }, [load, session.signedIn]);

  const subjects = data?.subjects ?? [];
  const research = data?.research ?? [];
  const professors = data?.professors ?? [];

  return (
    <section
      data-university-id={universityId}
      aria-label={`Recommendations for ${universityName}`}
      className="mt-8 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-6 sm:p-7"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--rule)] pb-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em]"
              style={{
                borderColor: data?.personalized ? "var(--moss)" : "var(--gold)",
                color: data?.personalized ? "var(--moss)" : "var(--gold)",
              }}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {data?.personalized ? "Classical ML · Personalized" : "Classical ML · Institutional Fit"}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-faint)]">
              {data?.engine ?? "TF-IDF + BM25 + Keyword Priority"}
            </span>
          </div>

          <h2 className="serif mt-3 !text-2xl sm:!text-3xl !leading-tight">
            Recommended Pathways at {universityName}
          </h2>
          <p className="mt-2 max-w-[68ch] !text-sm text-[var(--ink-soft)]">
            {data?.profileSummary ??
              "Computing local TF-IDF cosine similarity and keyword overlap across programmes, active labs, and faculty."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!session.signedIn && (
            <a
              href={`#/login?next=${encodeURIComponent(`/universities/${universityId}`)}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded border border-[var(--gold)] px-3.5 text-xs font-medium text-[var(--gold)] hover:bg-[var(--paper-deep)]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Sign in to personalize
            </a>
          )}
          <a
            href={`#/explore?q=${encodeURIComponent(universityName)}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded border border-[var(--rule-strong)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--paper-deep)]"
          >
            Unified search
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Sub-view switcher */}
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Recommendation categories">
        {(
          [
            { id: "all", label: "All 3 Pillars", count: subjects.length + research.length + professors.length },
            { id: "subjects", label: "Recommended Subjects", count: subjects.length },
            { id: "research", label: "Ongoing Research", count: research.length },
            { id: "professors", label: "Professors to Connect With", count: professors.length },
          ] as { id: SubView; label: string; count: number }[]
        ).map((tab) => {
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setView(tab.id)}
              className="inline-flex min-h-9 items-center gap-2 rounded border px-3 py-1.5 text-xs font-medium transition-colors"
              style={{
                background: active ? "var(--ink)" : "var(--paper)",
                color: active ? "var(--paper)" : "var(--ink-soft)",
                borderColor: active ? "var(--ink)" : "var(--rule)",
              }}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[10px] tabular opacity-80">{loading ? "…" : tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* States */}
      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-3" role="status" aria-label="Loading recommendations">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-3 rounded border border-[var(--rule)] bg-[var(--paper)] p-5 motion-safe:animate-pulse">
              <div className="h-4 w-2/3 bg-[var(--paper-deep)]" />
              <div className="h-14 bg-[var(--paper-deep)]" />
              <div className="h-14 bg-[var(--paper-deep)]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="mt-6 rounded border border-dashed border-[var(--rule-strong)] bg-[var(--paper)] p-6" role="alert">
          <div className="mono text-[var(--oxblood)]">RECOMMENDATION ENGINE UNAVAILABLE</div>
          <p className="mt-2 !text-sm text-[var(--ink-soft)]">{error}</p>
          <button
            type="button"
            onClick={load}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded border border-[var(--rule-strong)] px-4 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
          </button>
        </div>
      ) : (
        <div className={`mt-6 grid gap-5 ${view === "all" ? "lg:grid-cols-3" : "grid-cols-1"}`}>
          {(view === "all" || view === "subjects") && (
            <PillarColumn
              icon={<GraduationCap className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />}
              kicker="01 · SUBJECTS"
              title="Recommended Subjects"
              emptyText={`No active programmes listed for ${universityName} yet.`}
              count={subjects.length}
            >
              {(view === "all" ? subjects.slice(0, 3) : subjects).map((s) => (
                <SubjectCard key={s.programId} item={s} />
              ))}
            </PillarColumn>
          )}

          {(view === "all" || view === "research") && (
            <PillarColumn
              icon={<Microscope className="h-4 w-4 text-[var(--oxford)]" aria-hidden="true" />}
              kicker="02 · LABS & PROJECTS"
              title="Ongoing Research"
              emptyText="No active research projects matched yet."
              count={research.length}
            >
              {(view === "all" ? research.slice(0, 3) : research).map((r) => (
                <ResearchCard key={r.projectId} item={r} />
              ))}
            </PillarColumn>
          )}

          {(view === "all" || view === "professors") && (
            <PillarColumn
              icon={<UserCheck className="h-4 w-4 text-[var(--moss)]" aria-hidden="true" />}
              kicker="03 · FACULTY"
              title="Professors to Connect With"
              emptyText="No faculty profiles available to recommend yet."
              count={professors.length}
            >
              {(view === "all" ? professors.slice(0, 3) : professors).map((p) => (
                <ProfessorCard key={p.userId} item={p} />
              ))}
            </PillarColumn>
          )}
        </div>
      )}
    </section>
  );
}

function PillarColumn({
  icon,
  kicker,
  title,
  count,
  emptyText,
  children,
}: {
  icon: React.ReactNode;
  kicker: string;
  title: string;
  count: number;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded border border-[var(--rule)] bg-[var(--paper)] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
        <div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-[var(--ink-faint)]">
            {icon}
            <span>{kicker}</span>
          </div>
          <h3 className="serif mt-1 !text-lg">{title}</h3>
        </div>
        <span className="font-mono text-xs tabular text-[var(--gold)]">{count}</span>
      </div>

      {count === 0 ? (
        <div className="py-8 text-center">
          <BookOpen className="mx-auto h-5 w-5 text-[var(--ink-faint)]" aria-hidden="true" />
          <p className="mt-2 !text-xs text-[var(--ink-soft)]">{emptyText}</p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">{children}</div>
      )}
    </div>
  );
}

function MatchScoreBadge({ score }: { score: number }) {
  const tone = scoreTone(score);
  return (
    <span
      className="shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] tabular"
      style={{ color: tone.fg, borderColor: tone.border }}
    >
      {score}% match
    </span>
  );
}

function KeywordChips({ keywords }: { keywords: string[] }) {
  if (!keywords || keywords.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {keywords.slice(0, 4).map((kw) => (
        <span
          key={kw}
          className="rounded border border-[var(--rule)] bg-[var(--paper-deep)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-soft)]"
        >
          {kw}
        </span>
      ))}
    </div>
  );
}

function SubjectCard({ item }: { item: RecommendedSubjectDto }) {
  return (
    <article className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <a
          href={`#/programs/${item.programId}`}
          className="serif text-sm font-semibold leading-snug hover:text-[var(--gold)]"
        >
          {item.name}
        </a>
        <MatchScoreBadge score={item.matchScore} />
      </div>
      <div className="mt-1 text-xs text-[var(--ink-soft)]">
        {item.department} · {item.type}
        {item.duration ? ` · ${item.duration}` : ""}
      </div>
      <p className="mt-2 !text-xs leading-relaxed text-[var(--ink-soft)]">{item.reason}</p>
      <KeywordChips keywords={item.matchedKeywords} />
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--rule)] pt-2.5 text-[11px]">
        <span className="font-mono text-[var(--ink-faint)]">
          {item.deadline ? `DL ${fmtDate(item.deadline)}` : item.tuition ?? "Rolling admissions"}
        </span>
        <a
          href={`#/programs/${item.programId}`}
          className="inline-flex items-center gap-1 font-medium text-[var(--oxford)] hover:underline"
        >
          Programme <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

function ResearchCard({ item }: { item: RecommendedResearchDto }) {
  return (
    <article className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <a
          href={`#/research/${item.projectId}`}
          className="serif text-sm font-semibold leading-snug hover:text-[var(--gold)]"
        >
          {item.title}
        </a>
        <MatchScoreBadge score={item.matchScore} />
      </div>
      <div className="mt-1 text-xs text-[var(--ink-soft)]">
        {[item.lab, item.field].filter(Boolean).join(" · ") || "Active Research"}
      </div>
      <p className="mt-2 !text-xs leading-relaxed text-[var(--ink-soft)]">{item.reason}</p>
      <KeywordChips keywords={item.matchedKeywords} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule)] pt-2.5 text-[11px]">
        <span className="text-[var(--ink-soft)]">
          {item.piName && item.piUserId ? (
            <a href={`#/faculty/${item.piUserId}`} className="underline underline-offset-2 hover:text-[var(--gold)]">
              {item.piName}
            </a>
          ) : (
            item.piName ?? (item.openings != null ? `${item.openings} openings` : "Open collaboration")
          )}
        </span>
        <a
          href={`#/research/${item.projectId}`}
          className="inline-flex items-center gap-1 font-medium text-[var(--oxford)] hover:underline"
        >
          Inspect project <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

function ProfessorCard({ item }: { item: RecommendedProfessorDto }) {
  return (
    <article className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <a
          href={`#/faculty/${item.userId}`}
          className="serif text-sm font-semibold leading-snug hover:text-[var(--gold)]"
        >
          {item.fullName}
        </a>
        <MatchScoreBadge score={item.matchScore} />
      </div>
      <div className="mt-1 text-xs text-[var(--ink-soft)]">
        {[item.department, item.labName].filter(Boolean).join(" · ") || item.expertise || "Faculty Researcher"}
      </div>
      <p className="mt-2 !text-xs leading-relaxed text-[var(--ink-soft)]">{item.reason}</p>
      <KeywordChips keywords={item.matchedKeywords} />
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--rule)] pt-2.5 text-[11px]">
        <span className="font-mono text-[var(--ink-faint)] tabular">
          {item.activeProjectCount} active {item.activeProjectCount === 1 ? "project" : "projects"}
        </span>
        <a
          href={`#/faculty/${item.userId}`}
          className="inline-flex items-center gap-1 font-medium text-[var(--oxford)] hover:underline"
        >
          Faculty hub <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

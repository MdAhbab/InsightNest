import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  Lock,
  Search,
  Sparkles,
  Unlock,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { ApiError } from "../api/client";
import { facultyList, type FacultyDirectoryItemDto } from "../api/facultyApi";
import { useRouter } from "../router";
import { useSession } from "../providers/SessionProvider";

type GateFilter = "ALL" | "UNLOCKED" | "LOCKED";

function DirectorySkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 py-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="border border-[var(--rule)] p-6 space-y-4"
          style={{ background: "var(--paper-raised)" }}
        >
          <div className="h-5 w-1/2 rounded" style={{ background: "var(--rule-strong)", opacity: 0.5 }} />
          <div className="h-3 w-1/3 rounded" style={{ background: "var(--rule)", opacity: 0.7 }} />
          <div className="h-12 w-full rounded" style={{ background: "var(--rule)", opacity: 0.4 }} />
          <div className="h-8 w-2/3 rounded" style={{ background: "var(--rule-strong)", opacity: 0.35 }} />
        </div>
      ))}
    </div>
  );
}

export default function FacultyDirectory() {
  const { query } = useRouter();
  const { session } = useSession();

  const [q, setQ] = useState(query.get("q") ?? "");
  const [gateFilter, setGateFilter] = useState<GateFilter>("ALL");
  const [departmentFilter, setDepartmentFilter] = useState<string>("ALL");
  const [items, setItems] = useState<FacultyDirectoryItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await facultyList();
      setItems(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load faculty directory.");
    } finally {
      setLoading(false);
    }
  }, [session.signedIn]);

  useEffect(() => {
    load();
  }, [load]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const f of items) {
      const dept = f.profile?.department?.trim();
      if (dept) set.add(dept);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((f) => {
      if (departmentFilter !== "ALL" && (f.profile?.department ?? "").trim() !== departmentFilter) {
        return false;
      }
      if (gateFilter === "UNLOCKED" && !f.dmUnlocked) return false;
      if (gateFilter === "LOCKED" && f.dmUnlocked) return false;
      if (!needle) return true;

      const haystack = [
        f.fullName,
        f.institution,
        ...f.labs,
        f.profile?.department,
        f.profile?.expertise,
        f.profile?.researchInterests,
        f.profile?.bio,
        ...f.projects.map((p) => `${p.title} ${p.field ?? ""} ${p.tags ?? ""}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(needle);
    });
  }, [items, q, gateFilter, departmentFilter]);

  const totalWorks = useMemo(
    () => items.reduce((sum, f) => sum + f.totalMaterialsCount, 0),
    [items]
  );
  const unlockedCount = useMemo(
    () => items.filter((f) => f.dmUnlocked).length,
    [items]
  );

  return (
    <main>
      <PageIntro
        index="02"
        kicker="FACULTY HUB · READING PROTOCOL & AI INTERVIEW"
        title={
          <>
            Read the work.{" "}
            <span style={{ color: "var(--ink-soft)" }}>Earn the conversation.</span>
          </>
        }
        lede="Explore professors and research labs across InsightNest. Complete each faculty member's required prerequisite readings to unlock direct messaging and rehearse with an AI interview simulator grounded in their published works."
        meta={loading ? "LOADING…" : `${filtered.length} OF ${items.length} FACULTY`}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-28 space-y-8">
        {/* Protocol Summary Strip */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-px border border-[var(--rule-strong)]"
          style={{ background: "var(--rule)" }}
        >
          <div className="p-5 flex items-start gap-4" style={{ background: "var(--paper-raised)" }}>
            <BookOpen className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--gold)" }} />
            <div>
              <div className="mono" style={{ color: "var(--gold)", fontSize: 10 }}>
                STEP 01 · PREREQUISITE READING
              </div>
              <div className="serif mt-1" style={{ fontSize: "1.05rem" }}>
                {totalWorks} uploaded papers &amp; lab guides
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--ink-soft)" }}>
                Read each professor&apos;s curated foundation works directly on-platform.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-4" style={{ background: "var(--paper-raised)" }}>
            <Unlock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--moss)" }} />
            <div>
              <div className="mono" style={{ color: "var(--moss)", fontSize: 10 }}>
                STEP 02 · DIRECT MESSAGE GATE
              </div>
              <div className="serif mt-1" style={{ fontSize: "1.05rem" }}>
                {session.signedIn
                  ? `${unlockedCount} of ${items.length} professors unlocked`
                  : "Sign in to track unlock progress"}
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--ink-soft)" }}>
                Direct messaging opens automatically once you complete required readings.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-4" style={{ background: "var(--paper-raised)" }}>
            <Sparkles className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--oxford)" }} />
            <div>
              <div className="mono" style={{ color: "var(--oxford)", fontSize: 10 }}>
                STEP 03 · GEMINI INTERVIEW PREP
              </div>
              <div className="serif mt-1" style={{ fontSize: "1.05rem" }}>
                Work-grounded screening simulation
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--ink-soft)" }}>
                Practice answering paper-specific questions and generate an outreach brief.
              </p>
            </div>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div
          className="border border-[var(--rule-strong)] p-5 md:p-6 space-y-5"
          style={{ background: "var(--paper-raised)" }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
            <div className="lg:col-span-6">
              <div className="field-underline flex items-center gap-3" style={{ paddingTop: 0 }}>
                <Search className="w-4 h-4 shrink-0" style={{ color: "var(--ink-faint)" }} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by professor, lab, institution, expertise, or research topic…"
                  aria-label="Search faculty directory"
                  style={{ fontSize: "1.05rem" }}
                />
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="mono block mb-1.5" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                DEPARTMENT
              </label>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full border border-[var(--rule-strong)] px-3 py-2 text-sm"
                style={{ background: "var(--paper)", color: "var(--ink)" }}
              >
                <option value="ALL" style={{ background: "var(--paper-raised)", color: "var(--ink)" }}>
                  All departments ({departments.length})
                </option>
                {departments.map((d) => (
                  <option
                    key={d}
                    value={d}
                    style={{ background: "var(--paper-raised)", color: "var(--ink)" }}
                  >
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 flex flex-wrap gap-2 lg:justify-end">
              {(
                [
                  { k: "ALL", label: "All" },
                  { k: "UNLOCKED", label: "DM Unlocked" },
                  { k: "LOCKED", label: "Reading Required" },
                ] as const
              ).map((f) => {
                const active = gateFilter === f.k;
                return (
                  <button
                    key={f.k}
                    onClick={() => setGateFilter(f.k)}
                    className="mono px-3 py-2 border transition-colors"
                    style={{
                      fontSize: 10,
                      borderColor: active ? "var(--ink)" : "var(--rule-strong)",
                      background: active ? "var(--ink)" : "transparent",
                      color: active ? "var(--paper)" : "var(--ink-soft)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Directory Listing */}
        {loading && <DirectorySkeleton />}

        {!loading && error && (
          <div
            className="border border-[var(--rule-strong)] p-8 flex flex-col items-center gap-4 text-center"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
              {error}
            </div>
            <button onClick={load} className="btn-ink btn-ghost">
              <span>Retry</span>
            </button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div
            className="border border-[var(--rule)] p-12 text-center space-y-3"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="mono" style={{ color: "var(--ink-faint)" }}>
              NO MATCHING FACULTY FOUND
            </div>
            <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
              Try clearing your search query or switching the reading gate filter.
            </p>
            {(q || gateFilter !== "ALL" || departmentFilter !== "ALL") && (
              <button
                onClick={() => {
                  setQ("");
                  setGateFilter("ALL");
                  setDepartmentFilter("ALL");
                }}
                className="btn-ink btn-ghost mt-2"
              >
                <span>Reset filters</span>
              </button>
            )}
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filtered.map((f) => (
              <FacultyCard key={f.userId} faculty={f} signedIn={session.signedIn} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function FacultyCard({
  faculty,
  signedIn,
}: {
  faculty: FacultyDirectoryItemDto;
  signedIn: boolean;
}) {
  const initials = faculty.fullName
    .split(/\s+/)
    .filter((w) => !w.endsWith("."))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "F";

  const interests = (faculty.profile?.researchInterests ?? "")
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);

  const reqTotal = faculty.requiredMaterialsCount;
  const reqRead = faculty.readRequiredCount;
  const pct = reqTotal === 0 ? 100 : Math.min(100, Math.round((reqRead / reqTotal) * 100));

  return (
    <article
      className="border border-[var(--rule-strong)] p-6 flex flex-col justify-between gap-5 transition-colors hover:border-[var(--gold)]"
      style={{ background: "var(--paper-raised)" }}
    >
      <div className="space-y-4">
        {/* Top Row: Identity + Gate Pill */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-12 h-12 shrink-0 border border-[var(--ink)] flex items-center justify-center serif"
              style={{ fontSize: 18, background: "var(--paper)" }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <a
                href={`#/faculty/${faculty.userId}`}
                className="serif hover:text-[var(--gold)] transition-colors block truncate"
                style={{ fontSize: "1.3rem", lineHeight: 1.2 }}
              >
                {faculty.fullName}
              </a>
              <div className="mono mt-1 flex flex-wrap items-center gap-x-2 gap-y-1" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
                {faculty.profile?.department && <span>{faculty.profile.department}</span>}
                {faculty.institution && (
                  <span>
                    {faculty.profile?.department ? "· " : ""}
                    {faculty.institution}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Reading Gate Progress Pill */}
          {faculty.dmUnlocked ? (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border mono shrink-0"
              style={{
                fontSize: 10,
                borderColor: "var(--moss)",
                color: "var(--moss)",
                background: "color-mix(in srgb, var(--moss) 10%, transparent)",
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {reqTotal === 0 ? "DM OPEN" : `DM UNLOCKED · ${reqRead}/${reqTotal}`}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border mono shrink-0"
              style={{
                fontSize: 10,
                borderColor: "var(--gold)",
                color: "var(--gold)",
                background: "color-mix(in srgb, var(--gold) 10%, transparent)",
              }}
            >
              <Lock className="w-3.5 h-3.5" />
              {signedIn ? `LOCKED · ${reqRead}/${reqTotal} READ` : `${reqTotal} REQUIRED READS`}
            </span>
          )}
        </div>

        {/* Expertise & Labs */}
        {(faculty.profile?.expertise || faculty.labs.length > 0) && (
          <div className="space-y-1.5">
            {faculty.profile?.expertise && (
              <div className="flex items-center gap-2 text-sm">
                <GraduationCap className="w-4 h-4 shrink-0" style={{ color: "var(--gold)" }} />
                <span style={{ color: "var(--ink)" }}>{faculty.profile.expertise}</span>
              </div>
            )}
            {faculty.labs.length > 0 && (
              <div className="flex items-center gap-2 text-xs" style={{ color: "var(--ink-soft)" }}>
                <FlaskConical className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--oxford)" }} />
                <span>{faculty.labs.join(" · ")}</span>
              </div>
            )}
          </div>
        )}

        {/* Bio excerpt */}
        {faculty.profile?.bio && (
          <p className="text-sm line-clamp-2" style={{ color: "var(--ink-soft)" }}>
            {faculty.profile.bio}
          </p>
        )}

        {/* Interest chips */}
        {interests.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {interests.map((topic) => (
              <span
                key={topic}
                className="mono px-2 py-0.5 border border-[var(--rule)]"
                style={{ fontSize: 9, color: "var(--ink-soft)", background: "var(--paper)" }}
              >
                {topic}
              </span>
            ))}
          </div>
        )}

        {/* Reading Gate Progress Bar + Counts */}
        <div className="pt-3 border-t border-[var(--rule)] space-y-2">
          <div className="flex items-center justify-between mono" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
            <span>
              {faculty.totalMaterialsCount} UPLOADED WORK{faculty.totalMaterialsCount === 1 ? "" : "S"} ·{" "}
              {faculty.projects.length} ACTIVE PROJECT{faculty.projects.length === 1 ? "" : "S"}
            </span>
            {reqTotal > 0 && (
              <span style={{ color: faculty.dmUnlocked ? "var(--moss)" : "var(--gold)" }}>
                {signedIn ? `${pct}% PREREQUISITES` : `${reqTotal} PREREQUISITE${reqTotal === 1 ? "" : "S"}`}
              </span>
            )}
          </div>
          {reqTotal > 0 && (
            <div className="h-1.5 w-full overflow-hidden" style={{ background: "var(--paper-deep)" }}>
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${signedIn ? pct : 0}%`,
                  background: faculty.dmUnlocked ? "var(--moss)" : "var(--gold)",
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Footer CTAs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <a
          href={`#/faculty/${faculty.userId}?tab=interview`}
          className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)] transition-colors"
          style={{ fontSize: 10, color: "var(--oxford)" }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          PRACTICE AI INTERVIEW
        </a>

        <a href={`#/faculty/${faculty.userId}`} className="btn-ink btn-gold">
          <span className="inline-flex items-center gap-2">
            Open Faculty Hub
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </a>
      </div>
    </article>
  );
}

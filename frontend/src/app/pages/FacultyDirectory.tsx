import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  Lock,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { ApiError } from "../api/client";
import { facultyList, type FacultyDirectoryItemDto } from "../api/facultyApi";
import { useRouter } from "../router";
import { useSession } from "../providers/SessionProvider";

type GateFilter = "ALL" | "UNLOCKED" | "LOCKED";

function getInitials(fullName: string): string {
  const letters = fullName
    .split(/\s+/)
    .filter((w) => w && !w.endsWith("."))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "F";
}

function DirectorySkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" aria-busy="true" aria-label="Loading faculty directory">
      {Array.from({ length: 4 }).map((_, i) => (
        <BezelCard key={i} innerClassName="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4 animate-pulse">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="h-12 w-12 rounded-2xl bg-[var(--paper-deep)] shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-5 w-44 rounded-lg bg-[var(--paper-deep)]" />
                <div className="h-3.5 w-32 rounded-lg bg-[var(--paper-deep)]" />
              </div>
            </div>
            <div className="h-7 w-28 rounded-full bg-[var(--paper-deep)] shrink-0" />
          </div>
          <div className="space-y-2 animate-pulse">
            <div className="h-3.5 w-full rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-3.5 w-4/5 rounded-lg bg-[var(--paper-deep)]" />
          </div>
          <div className="flex items-center justify-between pt-2 animate-pulse">
            <div className="h-4 w-32 rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-10 w-32 rounded-full bg-[var(--paper-deep)]" />
          </div>
        </BezelCard>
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

  const hasFilters = Boolean(q.trim() || gateFilter !== "ALL" || departmentFilter !== "ALL");

  const resetFilters = () => {
    setQ("");
    setGateFilter("ALL");
    setDepartmentFilter("ALL");
  };

  return (
    <main className="min-h-[100dvh]">
      <PageIntro
        index="Faculty"
        kicker="Directory"
        title="Connect with faculty"
        lede="Read a professor's key works to unlock direct messaging and practice mock interviews."
        meta={loading ? "Loading..." : `${filtered.length} of ${items.length} professors`}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-28 space-y-8">
        {/* Single-Row Search & Filter Toolbar */}
        <BezelCard innerClassName="p-3 sm:p-4">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            {/* Search */}
            <div className="flex-1 min-w-0 flex items-center gap-2.5 rounded-xl bg-[var(--paper)] px-3.5 py-2.5 ring-1 ring-[var(--rule)] focus-within:ring-2 focus-within:ring-[var(--oxford)] transition-shadow duration-300">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by professor, lab, institution, or topic..."
                aria-label="Search faculty directory"
                className="w-full min-w-0 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  aria-label="Clear search"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)] transition-colors"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>

            {/* Department dropdown */}
            <div className="lg:w-56 shrink-0">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                aria-label="Filter by department"
                className="w-full rounded-xl bg-[var(--paper)] px-3.5 py-2.5 text-sm text-[var(--ink)] ring-1 ring-[var(--rule)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
              >
                <option value="ALL">All departments ({departments.length})</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Compact Segmented Pill Filter */}
            <div
              role="group"
              aria-label="Filter by messaging status"
              className="inline-flex items-center rounded-full bg-[var(--paper-deep)] p-1 ring-1 ring-[var(--rule)] shrink-0 self-start lg:self-auto"
            >
              {(
                [
                  { k: "ALL", label: "All" },
                  { k: "UNLOCKED", label: "Unlocked" },
                  { k: "LOCKED", label: "Reading required" },
                ] as const
              ).map((f) => {
                const active = gateFilter === f.k;
                return (
                  <button
                    key={f.k}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGateFilter(f.k)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-300 active:scale-[0.98] ${
                      active
                        ? "bg-[var(--ink)] text-[var(--paper)] shadow-sm"
                        : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </BezelCard>

        {/* Directory Listing */}
        {loading && <DirectorySkeleton />}

        {!loading && error && (
          <CleanEmptyState
            title="Could not load faculty directory"
            description={error}
            action={
              <PillButton variant="ghost" onClick={load}>
                Try again
              </PillButton>
            }
          />
        )}

        {!loading && !error && filtered.length === 0 && (
          <CleanEmptyState
            title="No matching faculty found"
            description="Try a different search keyword or reset your active department and reading filters."
            action={
              hasFilters ? (
                <PillButton variant="ghost" onClick={resetFilters}>
                  Reset filters
                </PillButton>
              ) : undefined
            }
          />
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
  const initials = getInitials(faculty.fullName);
  const reqTotal = faculty.requiredMaterialsCount;
  const reqRead = faculty.readRequiredCount;
  const remaining = Math.max(0, reqTotal - reqRead);

  const affiliation = [faculty.profile?.department, faculty.institution]
    .filter(Boolean)
    .join(" · ");

  const focusSummary =
    faculty.profile?.bio?.trim() ||
    faculty.profile?.expertise?.trim() ||
    faculty.profile?.researchInterests?.trim() ||
    "Explore research papers, lab guides, and mock interview practice in this faculty hub.";

  const metaParts = [
    faculty.labs.length > 0 ? faculty.labs[0] : null,
    faculty.totalMaterialsCount > 0
      ? `${faculty.totalMaterialsCount} ${faculty.totalMaterialsCount === 1 ? "work" : "works"}`
      : null,
    faculty.projects.length > 0
      ? `${faculty.projects.length} open ${faculty.projects.length === 1 ? "project" : "projects"}`
      : null,
  ].filter(Boolean);

  return (
    <article className="h-full">
      <BezelCard
        interactive
        className="h-full"
        innerClassName="p-6 sm:p-7 flex flex-col justify-between gap-6"
      >
        <div className="space-y-4">
          {/* Identity + Status Pill */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                aria-hidden="true"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold tracking-tight"
                style={{
                  background: "color-mix(in srgb, var(--oxford) 10%, var(--paper))",
                  color: "var(--oxford)",
                  boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 18%, transparent)",
                }}
              >
                {initials}
              </div>

              <div className="min-w-0">
                <a
                  href={`#/faculty/${faculty.userId}`}
                  className="block truncate text-lg font-semibold tracking-tight text-[var(--ink)] hover:text-[var(--oxford)] transition-colors"
                >
                  {faculty.fullName}
                </a>
                {affiliation && (
                  <p className="mt-0.5 truncate text-sm text-[var(--ink-soft)]">
                    {affiliation}
                  </p>
                )}
              </div>
            </div>

            {faculty.dmUnlocked ? (
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap"
                style={{
                  background: "color-mix(in srgb, var(--moss) 12%, transparent)",
                  color: "var(--moss)",
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                DM unlocked
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)] whitespace-nowrap">
                <Lock className="h-3.5 w-3.5 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
                {signedIn
                  ? `${remaining} ${remaining === 1 ? "reading" : "readings"} left`
                  : `${reqTotal} ${reqTotal === 1 ? "reading" : "readings"} required`}
              </span>
            )}
          </div>

          {/* Concise 2-line research focus */}
          <p className="line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
            {focusSummary}
          </p>

          {/* Subtle single-line lab & activity meta */}
          {metaParts.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-[var(--ink-faint)]">
              <FlaskConical className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{metaParts.join(" · ")}</span>
            </div>
          )}
        </div>

        {/* Clean Footer CTAs: 1 primary pill + 1 subtle text link */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--rule)]">
          <a
            href={`#/faculty/${faculty.userId}?tab=interview`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Practice interview
          </a>

          <PillLink href={`#/faculty/${faculty.userId}`} variant="primary">
            Open hub
          </PillLink>
        </div>
      </BezelCard>
    </article>
  );
}

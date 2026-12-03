import { ArrowUpRight, BookOpen, GraduationCap, Microscope, Sparkles } from "lucide-react";
import { useRouter } from "../router";

export const academicTools = [
  { title: "Academic Counsellor", description: "Explore study paths, programs, and scholarship options.", href: "#/counsellor", icon: GraduationCap },
  { title: "Research Matchmaker", description: "Find projects aligned with your academic profile.", href: "#/research/matchmaker", icon: Microscope },
  { title: "Research Librarian", description: "Ask questions and explore cited library resources.", href: "#/resources/librarian", icon: BookOpen },
  { title: "Opportunity Digest", description: "Keep saved opportunities and upcoming deadlines in view.", href: "#/digest", icon: Sparkles },
];

export function AcademicToolNav() {
  const { path } = useRouter();
  return (
    <div className="col-span-full mb-4 min-w-0">
      <nav aria-label="Academic advisory tools" className="flex flex-wrap gap-2 border-b border-[var(--rule)] pb-4">
        {academicTools.map(({ title, href, icon: Icon }) => (
          <a key={href} href={href} aria-current={href === `#${path}` ? "page" : undefined} className={`inline-flex min-h-11 items-center gap-2 border px-4 text-sm focus-visible:ring-2 ${href === `#${path}` ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]" : "border-[var(--rule)] bg-[var(--paper-raised)]"}`}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{title}
          </a>
        ))}
      </nav>
      <p className="mt-3 !text-sm text-[var(--ink-soft)]">Academic guidance, not a substitute for official requirements. Review sources before acting; responses may use heuristic recommendations.</p>
    </div>
  );
}

export function AcademicTools() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {academicTools.map(({ title, description, href, icon: Icon }) => (
        <a key={title} href={href} className="group min-w-0 border border-[var(--rule)] bg-[var(--paper-raised)] p-5 transition-colors hover:border-[var(--ink-soft)] focus-visible:ring-2">
          <div className="flex items-center justify-between">
            <Icon className="h-5 w-5 shrink-0 text-[var(--oxford)]" aria-hidden="true" />
            <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)] transition-transform group-hover:-translate-y-0.5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 !text-xl">{title}</h3>
          <p className="mt-2 !text-sm text-[var(--ink-soft)]">{description}</p>
        </a>
      ))}
    </div>
  );
}

export type InsightDatum = { label: string; value: number; color?: string };

/** A zero-based chart. Missing data is not silently represented as zero. */
export function InsightChart({
  title, description, data, loading = false, error = "", onRetry,
}: {
  title: string;
  description: string;
  data: InsightDatum[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(1, ...data.map(item => item.value));
  return (
    <section className="min-w-0 border border-[var(--rule)] bg-[var(--paper-raised)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="!text-2xl">{title}</h3>
          <p className="mt-2 !text-sm text-[var(--ink-soft)]">{description}</p>
        </div>
        <span className="border border-[var(--rule)] px-2 py-1 text-xs text-[var(--ink-soft)]">Live records</span>
      </div>
      {loading ? (
        <div className="mt-6 space-y-5" role="status" aria-label={`Loading ${title}`}>
          {[80, 55, 70].map((width, i) => <div key={i} className="h-5 bg-[var(--paper-deep)] motion-safe:animate-pulse" style={{ width: `${width}%` }} />)}
        </div>
      ) : error ? (
        <div className="mt-6" role="status">
          <p className="!text-sm text-[var(--ink-soft)]">Data is currently unavailable. No estimates are shown.</p>
          {onRetry && <button onClick={onRetry} className="mt-3 min-h-11 text-sm underline underline-offset-4 focus-visible:ring-2">Retry loading data</button>}
        </div>
      ) : total === 0 ? (
        <div className="mt-6 border border-dashed border-[var(--rule-strong)] p-5 text-sm text-[var(--ink-soft)]">
          No records to chart yet. Your activity will appear here as you get started.
        </div>
      ) : (
        <div className="mt-6 space-y-4" role="img" aria-label={`${title}: ${data.map(d => `${d.label} ${d.value}`).join(", ")}.`}>
          {data.map((item, index) => (
            <div key={item.label}>
              <div className="mb-2 flex justify-between gap-3 text-sm">
                <span>{item.label}</span>
                <span className="tabular-nums">{item.value.toLocaleString()}</span>
              </div>
              <div className="h-2.5 overflow-hidden bg-[var(--paper-deep)]">
                <div className="h-full" style={{ width: `${item.value / max * 100}%`, background: item.color ?? ["var(--oxford)", "var(--moss)", "var(--gold)", "var(--ink-soft)"][index % 4] }} />
              </div>
            </div>
          ))}
          <div className="flex justify-between border-t border-[var(--rule)] pt-3 text-xs text-[var(--ink-soft)]">
            <span>Scale starts at 0</span><span>Largest category: {max.toLocaleString()}</span>
          </div>
        </div>
      )}
    </section>
  );
}

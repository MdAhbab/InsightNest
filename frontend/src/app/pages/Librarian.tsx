import { useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, BookOpen, Download, Search } from "lucide-react";
import { ApiError } from "../api/client";
import {
  agentLibrarian,
  LibrarianResponse,
  resourceDownloadUrl,
} from "../api/endpoints";
import { AcademicToolNav } from "../components/AcademicInsights";
import { BezelCard, CleanEmptyState, PillButton } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const SAMPLE_QUESTIONS = [
  "How long should a research proposal be for a UK PhD?",
  "What sources do scholarship committees value most?",
  "What is the difference between an MSc and an MRes?",
];

export default function Librarian() {
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [q, setQ] = useState("");
  const [result, setResult] = useState<LibrarianResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const ask = async (question?: string) => {
    const finalQ = (question ?? q).trim();
    if (!finalQ || loading) return;
    if (!session.signedIn) {
      toast("Sign in to query the Archive Librarian.", "info");
      window.location.hash = `#/login?next=${encodeURIComponent("/resources/librarian")}`;
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await agentLibrarian({ question: finalQ });
      setResult(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The archive could not be consulted. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleExample = (ex: string) => {
    setQ(ex);
    inputRef.current?.focus();
  };

  return (
    <main className="pb-28">
      <PageIntro
        index="Librarian"
        kicker="Archive Research"
        title="Find answers grounded in library sources."
        lede="Ask a research question and review cited explanations alongside downloadable archive materials."
      />

      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 md:px-10 space-y-8">
        <AcademicToolNav />

        {/* Calm query composer */}
        <BezelCard innerClassName="p-6 sm:p-7">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
            className="space-y-4"
          >
            <label htmlFor="librarian-query" className="block text-sm font-semibold text-[var(--ink)]">
              Ask the archive
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="librarian-query"
                  ref={inputRef}
                  aria-label="Ask the academic resource librarian"
                  placeholder="Ask a question about proposals, methods, or scholarships..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  disabled={loading}
                  className="min-h-12 w-full rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] pl-11 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none transition-[border-color,box-shadow] focus:border-[var(--oxford)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--oxford)_20%,transparent)] disabled:opacity-60"
                />
              </div>
              <PillButton type="submit" disabled={loading || !q.trim()} variant="primary">
                {loading ? "Searching..." : "Search archive"}
              </PillButton>
            </div>

            {!session.signedIn && (
              <p className="!text-xs text-[var(--ink-soft)]">
                Sign in is required to run archive queries.{" "}
                <a
                  href={`#/login?next=${encodeURIComponent("/resources/librarian")}`}
                  className="font-semibold text-[var(--oxford)] underline underline-offset-4"
                >
                  Sign in
                </a>
              </p>
            )}

            {!result && !loading && !error && (
              <div className="pt-2">
                <div className="text-xs font-medium text-[var(--ink-faint)]">Try a sample question:</div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {SAMPLE_QUESTIONS.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => handleExample(ex)}
                      className="rounded-full bg-[var(--paper-deep)] px-3.5 py-2 text-left text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] hover:text-[var(--oxford)]"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </BezelCard>

        {/* Loading skeleton */}
        {loading && (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]" role="status" aria-label="Searching library archive">
            <BezelCard innerClassName="p-6 sm:p-8">
              <div className="space-y-3 motion-safe:animate-pulse">
                <div className="h-5 w-28 rounded-full bg-[var(--paper-deep)]" />
                <div className="h-4 w-full rounded-lg bg-[var(--paper-deep)]" />
                <div className="h-4 w-11/12 rounded-lg bg-[var(--paper-deep)]" />
                <div className="h-4 w-4/5 rounded-lg bg-[var(--paper-deep)]" />
              </div>
            </BezelCard>
            <BezelCard innerClassName="p-6">
              <div className="space-y-3 motion-safe:animate-pulse">
                <div className="h-5 w-24 rounded-full bg-[var(--paper-deep)]" />
                <div className="h-16 rounded-2xl bg-[var(--paper-deep)]" />
                <div className="h-16 rounded-2xl bg-[var(--paper-deep)]" />
              </div>
            </BezelCard>
          </div>
        )}

        {/* Error state */}
        {!loading && error && (
          <CleanEmptyState
            title="Could not consult the archive"
            description={error}
            action={
              <PillButton variant="ghost" onClick={() => ask()}>
                Retry search
              </PillButton>
            }
          />
        )}

        {/* Answer + Sources */}
        {!loading && !error && result && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: FLUID_EASE }}
            className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]"
          >
            <BezelCard innerClassName="p-6 sm:p-8">
              <article className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-4">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                    <BookOpen className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Archive answer</span>
                  </div>
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-3 py-1 text-xs font-semibold tabular text-[var(--oxford)]">
                    {result.sources.length} source{result.sources.length !== 1 ? "s" : ""}
                  </span>
                </div>

                {result.answer ? (
                  <div className="max-w-[66ch] text-[0.98rem] leading-relaxed text-[var(--ink)]">
                    {renderAnswerWithCitations(result.answer, result.sources.length)}
                  </div>
                ) : (
                  <p className="!text-sm text-[var(--ink-soft)]">
                    No relevant material was found in the archive for that question. Try phrasing it with broader academic terms.
                  </p>
                )}
              </article>
            </BezelCard>

            {result.sources.length > 0 && (
              <aside className="sticky-rail">
                <BezelCard innerClassName="p-6">
                  <h2 className="!text-base font-semibold text-[var(--ink)]">Referenced sources</h2>
                  <ol className="mt-4 space-y-3">
                    {result.sources.map((src, i) => (
                      <li
                        key={src.resourceId}
                        className="rounded-2xl bg-[var(--paper)] p-4 ring-1 ring-[var(--rule)]"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-1.5 text-[11px] font-semibold tabular text-[var(--oxford)]">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <a
                              href={`#/resources/${src.resourceId}`}
                              className="inline-flex items-start gap-1 text-sm font-semibold leading-snug text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
                            >
                              <span>{src.title}</span>
                              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
                            </a>
                            {(src.author || src.year) && (
                              <div className="mt-1 text-xs text-[var(--ink-soft)]">
                                {[src.author, src.year].filter(Boolean).join(" · ")}
                              </div>
                            )}
                            {src.relevance && (
                              <p className="mt-1.5 !text-xs text-[var(--ink-faint)]">{src.relevance}</p>
                            )}
                            <a
                              href={resourceDownloadUrl(src.resourceId)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-raised)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] ring-1 ring-[var(--rule-strong)] transition-colors hover:bg-[var(--paper-deep)]"
                            >
                              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              <span>Download</span>
                            </a>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </BezelCard>
              </aside>
            )}
          </motion.div>
        )}
      </section>
    </main>
  );
}

function renderAnswerWithCitations(answer: string, sourceCount: number) {
  if (!/\[\d+\]/.test(answer)) {
    return <p className="whitespace-pre-line">{answer}</p>;
  }

  const parts = answer.split(/(\[\d+\])/g);
  return (
    <p className="whitespace-pre-line">
      {parts.map((part, i) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n >= 1 && n <= sourceCount) {
            return (
              <sup
                key={i}
                className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_12%,transparent)] px-1 text-[10px] font-semibold tabular text-[var(--oxford)]"
              >
                {n}
              </sup>
            );
          }
        }
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

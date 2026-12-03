import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUp, CheckCircle2, MessageSquare, Search, X } from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  ForumQaThreadDto,
  forumThreadToggleUpvote,
  forumThreadsCreateQa,
  forumThreadsListQa,
  parseThreadTags,
} from "../api/forumQaApi";
import { ActionDrawer } from "../components/ActionDrawer";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

type StatusFilter = "all" | "answered" | "open";
type SortMode = "recent" | "upvoted";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export default function Forums() {
  const { query: routeQuery } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();

  const [items, setItems] = useState<ForumQaThreadDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [upvotingIds, setUpvotingIds] = useState<Record<number, boolean>>({});

  // Filtering & sorting state
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeTag, setActiveTag] = useState<string>(routeQuery.get("tag") ?? "");
  const [searchQuery, setSearchQuery] = useState(routeQuery.get("q") ?? "");
  const [sortMode, setSortMode] = useState<SortMode>("recent");

  // Compose drawer state
  const [composing, setComposing] = useState(false);
  const [composeTitle, setComposeTitle] = useState("");
  const [composeCategory, setComposeCategory] = useState("");
  const [composeTags, setComposeTags] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composePending, setComposePending] = useState(false);
  const [composeError, setComposeError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await forumThreadsListQa({ page: 0, size: 50 });
      setItems(data.content);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load forum threads.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const answeredCount = useMemo(
    () => items.filter((t) => t.acceptedCommentId != null).length,
    [items]
  );

  const topTags = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const thread of items) {
      for (const tag of parseThreadTags(thread.tags)) {
        const key = tag.toLowerCase();
        const prev = counts.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          counts.set(key, { label: tag, count: 1 });
        }
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 10);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tagLower = activeTag.toLowerCase();
    const list = items.filter((t) => {
      if (statusFilter === "answered" && t.acceptedCommentId == null) return false;
      if (statusFilter === "open" && t.acceptedCommentId != null) return false;
      if (tagLower) {
        const tags = parseThreadTags(t.tags).map((x) => x.toLowerCase());
        if (!tags.includes(tagLower)) return false;
      }
      if (q) {
        const haystack = [
          t.title,
          t.body ?? "",
          t.category ?? "",
          t.tags ?? "",
          t.author?.fullName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    if (sortMode === "upvoted") {
      return [...list].sort(
        (a, b) =>
          (b.upvoteCount ?? 0) - (a.upvoteCount ?? 0) ||
          (b.replyCount ?? 0) - (a.replyCount ?? 0)
      );
    }
    return list;
  }, [items, statusFilter, activeTag, searchQuery, sortMode]);

  const handleUpvote = async (threadId: number) => {
    if (!session.signedIn) {
      toast("Sign in to upvote academic Q&A threads.", "info");
      window.location.hash = "#/login?next=/forums";
      return;
    }
    if (upvotingIds[threadId]) return;
    setUpvotingIds((prev) => ({ ...prev, [threadId]: true }));
    try {
      const res = await forumThreadToggleUpvote(threadId);
      setItems((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? { ...t, upvotedByMe: res.upvoted, upvoteCount: res.upvoteCount }
            : t
        )
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update upvote.", "err");
    } finally {
      setUpvotingIds((prev) => ({ ...prev, [threadId]: false }));
    }
  };

  const handleCompose = async () => {
    if (!composeTitle.trim() || !composeBody.trim()) {
      setComposeError("Title and question body are required.");
      return;
    }
    setComposePending(true);
    setComposeError("");
    try {
      const created = await forumThreadsCreateQa({
        title: composeTitle.trim(),
        body: composeBody.trim(),
        category: composeCategory.trim() || undefined,
        tags: composeTags.trim() || undefined,
      });
      toast("Question posted.", "ok");
      setComposing(false);
      setComposeTitle("");
      setComposeCategory("");
      setComposeTags("");
      setComposeBody("");
      load();
      if (created?.id) {
        window.location.hash = `#/forums/${created.id}`;
      }
    } catch (e) {
      setComposeError(e instanceof ApiError ? e.message : "Failed to post question.");
    } finally {
      setComposePending(false);
    }
  };

  const resetFilters = () => {
    setStatusFilter("all");
    setActiveTag("");
    setSearchQuery("");
  };

  const hasFilters = statusFilter !== "all" || activeTag !== "" || searchQuery.trim() !== "";

  return (
    <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-24">
      <div className="max-w-[1040px] mx-auto px-5 sm:px-8">
        {/* Clean Editorial Q&A Header */}
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--rule)]"
        >
          <div className="max-w-[60ch]">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[var(--ink)]">
              Academic Q&amp;A
            </h1>
            <p className="mt-3 text-base text-[var(--ink-soft)] leading-relaxed">
              Ask methodology questions, compare experimental setups, and find verified answers from faculty and peers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="#/blogs"
              className="rounded-full px-4 py-2.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors"
            >
              Academic blogs
            </a>
            {session.signedIn ? (
              <PillButton variant="accent" onClick={() => setComposing(true)}>
                Ask a question
              </PillButton>
            ) : (
              <PillLink href="#/login?next=/forums" variant="accent">
                Ask a question
              </PillLink>
            )}
          </div>
        </motion.header>

        {/* Decluttered Filter & Search Bar */}
        <div className="mt-7 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0 md:max-w-md">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-faint)]"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <input
                aria-label="Search forum questions"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search questions, methods, or authors..."
                className="w-full h-11 rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] pl-11 pr-10 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none transition-colors focus:border-[var(--oxford)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--ink-faint)] hover:text-[var(--ink)]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.65} />
                </button>
              )}
            </div>

            {/* Resolution + Sort Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="group"
                aria-label="Filter by status"
                className="inline-flex items-center rounded-full p-1 bg-[var(--paper-deep)]"
              >
                {(
                  [
                    { id: "all", label: "All", count: items.length },
                    { id: "answered", label: "Solved", count: answeredCount },
                    { id: "open", label: "Open", count: Math.max(0, items.length - answeredCount) },
                  ] as const
                ).map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      aria-pressed={active}
                      className="rounded-full px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
                      style={{
                        background: active ? "var(--paper-raised)" : "transparent",
                        color: active ? "var(--ink)" : "var(--ink-soft)",
                        boxShadow: active ? "var(--bezel-shadow)" : "none",
                      }}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[11px] text-[var(--ink-faint)] tabular">{opt.count}</span>
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label="Sort questions"
                className="inline-flex items-center rounded-full p-1 bg-[var(--paper-deep)]"
              >
                {(
                  [
                    { id: "recent", label: "Recent" },
                    { id: "upvoted", label: "Top upvoted" },
                  ] as const
                ).map((mode) => {
                  const active = sortMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setSortMode(mode.id)}
                      aria-pressed={active}
                      className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                      style={{
                        background: active ? "var(--paper-raised)" : "transparent",
                        color: active ? "var(--ink)" : "var(--ink-soft)",
                        boxShadow: active ? "var(--bezel-shadow)" : "none",
                      }}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Topic Tag Pills */}
          {topTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {topTags.map((tag) => {
                const selected = activeTag.toLowerCase() === tag.label.toLowerCase();
                return (
                  <button
                    key={tag.label}
                    type="button"
                    onClick={() => setActiveTag(selected ? "" : tag.label)}
                    aria-pressed={selected}
                    className="rounded-full px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.98]"
                    style={{
                      background: selected ? "var(--oxford)" : "var(--paper-raised)",
                      color: selected ? "var(--primary-foreground)" : "var(--ink-soft)",
                      boxShadow: selected ? "none" : "inset 0 0 0 1px var(--rule-strong)",
                    }}
                  >
                    #{tag.label}
                  </button>
                );
              })}

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>

        {/* Q&A Double-Bezel List */}
        <div className="mt-8 space-y-4">
          {loading ? (
            <div className="space-y-4" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <BezelCard key={i} innerClassName="p-5 sm:p-6">
                  <div className="flex items-start gap-4 sm:gap-5 motion-safe:animate-pulse">
                    <div className="h-14 w-13 shrink-0 rounded-2xl bg-[var(--paper-deep)]" />
                    <div className="flex-1 space-y-3">
                      <div className="h-3.5 w-32 rounded-full bg-[var(--paper-deep)]" />
                      <div className="h-6 w-3/4 rounded-lg bg-[var(--paper-deep)]" />
                      <div className="flex gap-2 pt-1">
                        <div className="h-6 w-16 rounded-full bg-[var(--paper-deep)]" />
                        <div className="h-6 w-20 rounded-full bg-[var(--paper-deep)]" />
                      </div>
                    </div>
                  </div>
                </BezelCard>
              ))}
            </div>
          ) : error ? (
            <CleanEmptyState
              title="Unable to load discussions"
              description={error}
              action={
                <PillButton variant="primary" withIcon={false} onClick={load}>
                  Try again
                </PillButton>
              }
            />
          ) : filteredItems.length === 0 ? (
            <CleanEmptyState
              title={hasFilters ? "No questions match your filters" : "No questions yet"}
              description={
                hasFilters
                  ? "Try adjusting your search query or clearing the status and tag filters."
                  : "Start the first academic discussion by asking a research or methodology question."
              }
              action={
                hasFilters ? (
                  <PillButton variant="primary" withIcon={false} onClick={resetFilters}>
                    Clear filters
                  </PillButton>
                ) : session.signedIn ? (
                  <PillButton variant="accent" onClick={() => setComposing(true)}>
                    Ask a question
                  </PillButton>
                ) : undefined
              }
            />
          ) : (
            filteredItems.map((thread, idx) => {
              const tags = parseThreadTags(thread.tags).slice(0, 3);
              const isSolved = thread.acceptedCommentId != null;
              const upvoted = Boolean(thread.upvotedByMe);
              const upvoteCount = thread.upvoteCount ?? 0;
              const upvotePending = Boolean(upvotingIds[thread.id]);
              const replyCount = thread.replyCount ?? 0;
              const authorName = thread.author?.fullName ?? "Scholar";

              return (
                <motion.article
                  key={thread.id}
                  id={`thread-${thread.id}`}
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.38, delay: Math.min(idx * 0.035, 0.2), ease: FLUID_EASE }}
                >
                  <BezelCard interactive innerClassName="p-5 sm:p-6">
                    <div className="flex items-start gap-4 sm:gap-5">
                      {/* Compact Left Upvote Pill */}
                      <button
                        type="button"
                        onClick={() => handleUpvote(thread.id)}
                        disabled={upvotePending}
                        aria-pressed={upvoted}
                        aria-label={
                          upvoted
                            ? `Remove upvote (${upvoteCount})`
                            : `Upvote question (${upvoteCount})`
                        }
                        className="shrink-0 w-13 py-2.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.96]"
                        style={{
                          background: upvoted
                            ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                            : "var(--paper-deep)",
                          color: upvoted ? "var(--oxford)" : "var(--ink-soft)",
                          boxShadow: upvoted
                            ? "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 35%, transparent)"
                            : "inset 0 0 0 1px var(--rule)",
                          opacity: upvotePending ? 0.6 : 1,
                        }}
                      >
                        <ArrowUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span
                          className="text-xs font-bold tabular"
                          style={{ color: upvoted ? "var(--oxford)" : "var(--ink)" }}
                        >
                          {upvoteCount}
                        </span>
                      </button>

                      {/* Main Question Content */}
                      <div className="flex-1 min-w-0">
                        {/* Metadata + Solved Emerald Pill */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {isSolved && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold"
                              style={{
                                background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
                                color: "var(--moss)",
                                boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--moss) 32%, transparent)",
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              Solved
                            </span>
                          )}
                          {thread.category && (
                            <span className="font-medium text-[var(--oxford)]">{thread.category}</span>
                          )}
                          {thread.category && (
                            <span className="text-[var(--ink-faint)]" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span className="text-[var(--ink-soft)]">{authorName}</span>
                          <span className="text-[var(--ink-faint)]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[var(--ink-faint)]">
                            {fmtDate(thread.lastReplyAt ?? thread.createdAt)}
                          </span>
                        </div>

                        {/* Bold Question Title */}
                        <h2 className="mt-2 text-lg sm:text-xl font-bold tracking-tight leading-snug text-[var(--ink)]">
                          <a
                            href={`#/forums/${thread.id}`}
                            className="hover:text-[var(--oxford)] transition-colors"
                          >
                            {thread.title}
                          </a>
                        </h2>

                        {/* Up to 3 Topic Tags + Reply Count */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {tags.map((tag) => {
                              const selected = activeTag.toLowerCase() === tag.toLowerCase();
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => setActiveTag(selected ? "" : tag)}
                                  className="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                                  style={{
                                    background: selected
                                      ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                                      : "var(--paper-deep)",
                                    color: selected ? "var(--oxford)" : "var(--ink-soft)",
                                  }}
                                >
                                  #{tag}
                                </button>
                              );
                            })}
                          </div>

                          <a
                            href={`#/forums/${thread.id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)] tabular transition-colors"
                          >
                            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                            <span>
                              {replyCount} {replyCount === 1 ? "reply" : "replies"}
                            </span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </BezelCard>
                </motion.article>
              );
            })
          )}
        </div>
      </div>

      {/* Ask a Question ActionDrawer */}
      <ActionDrawer
        open={composing}
        onClose={() => setComposing(false)}
        kicker="Academic Q&A"
        title="Ask a question"
        footer={
          <>
            <PillButton variant="ghost" onClick={() => setComposing(false)}>
              Cancel
            </PillButton>
            <PillButton
              variant="accent"
              withIcon={false}
              disabled={composePending}
              onClick={handleCompose}
            >
              {composePending ? "Posting..." : "Post question"}
            </PillButton>
          </>
        }
      >
        <div className="space-y-6">
          {composeError && (
            <div
              role="alert"
              className="rounded-xl px-4 py-3 text-sm font-medium"
              style={{
                background: "color-mix(in srgb, var(--oxblood) 10%, var(--paper-raised))",
                color: "var(--oxblood)",
                boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxblood) 30%, transparent)",
              }}
            >
              {composeError}
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="forum-title" className="block text-sm font-medium text-[var(--ink)]">
              Question title
            </label>
            <input
              id="forum-title"
              value={composeTitle}
              onChange={(e) => setComposeTitle(e.target.value)}
              placeholder="How do you validate out-of-distribution climate time series?"
              className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="forum-category" className="block text-sm font-medium text-[var(--ink)]">
                Category
              </label>
              <input
                id="forum-category"
                value={composeCategory}
                onChange={(e) => setComposeCategory(e.target.value)}
                placeholder="e.g. Methodology, Admissions"
                className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="forum-tags" className="block text-sm font-medium text-[var(--ink)]">
                Topic tags
              </label>
              <input
                id="forum-tags"
                value={composeTags}
                onChange={(e) => setComposeTags(e.target.value)}
                placeholder="Comma-separated, e.g. ml, statistics"
                className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="forum-body" className="block text-sm font-medium text-[var(--ink)]">
              Question details
            </label>
            <textarea
              id="forum-body"
              rows={7}
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              placeholder="Include your experimental context, assumptions, and what you have tried so far..."
              className="w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-3.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
            />
          </div>
        </div>
      </ActionDrawer>
    </main>
  );
}

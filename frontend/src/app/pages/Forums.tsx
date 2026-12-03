import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUp, CheckCircle2, MessageSquare, Search, Tag } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import {
  forumThreadsListQa,
  forumThreadsCreateQa,
  forumThreadToggleUpvote,
  parseThreadTags,
  ForumQaThreadDto,
} from "../api/forumQaApi";

type StatusFilter = "all" | "answered" | "open";
type SortMode = "recent" | "upvoted";

function Skeleton() {
  return (
    <div className="py-4 space-y-6" aria-busy="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="py-6 border-b border-[var(--rule)] space-y-3">
          <div className="h-3 rounded" style={{ background: "var(--rule-strong)", width: "22%", opacity: 0.55 }} />
          <div className="h-6 rounded" style={{ background: "var(--rule-strong)", width: `${78 - i * 7}%`, opacity: 0.45 }} />
          <div className="h-3 rounded" style={{ background: "var(--rule-strong)", width: "54%", opacity: 0.35 }} />
        </div>
      ))}
    </div>
  );
}

export default function Forums() {
  const { session } = useSession();
  const toast = useToast();

  const [items, setItems] = useState<ForumQaThreadDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [upvotingIds, setUpvotingIds] = useState<Record<number, boolean>>({});

  // Filtering & sorting state
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeTag, setActiveTag] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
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
      setError(e instanceof ApiError ? e.message : "Failed to load threads.");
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

  const allTags = useMemo(() => {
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
      .slice(0, 14);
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
        (a, b) => (b.upvoteCount ?? 0) - (a.upvoteCount ?? 0) || (b.replyCount ?? 0) - (a.replyCount ?? 0)
      );
    }
    return list;
  }, [items, statusFilter, activeTag, searchQuery, sortMode]);

  const scrollToThread = (id: number) => {
    const el = document.getElementById(`thread-${id}`);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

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

  const handleCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTitle.trim() || !composeBody.trim()) {
      setComposeError("Title and body are required.");
      return;
    }
    setComposePending(true);
    setComposeError("");
    try {
      await forumThreadsCreateQa({
        title: composeTitle.trim(),
        body: composeBody.trim(),
        category: composeCategory.trim() || undefined,
        tags: composeTags.trim() || undefined,
      });
      toast("Thread posted.", "ok");
      setComposing(false);
      setComposeTitle("");
      setComposeCategory("");
      setComposeTags("");
      setComposeBody("");
      load();
    } catch (e) {
      setComposeError(e instanceof ApiError ? e.message : "Failed to post thread.");
    } finally {
      setComposePending(false);
    }
  };

  const hasFilters = statusFilter !== "all" || activeTag !== "" || searchQuery.trim() !== "";

  return (
    <>
      <PageIntro
        index="06"
        kicker="THE CORRESPONDENCE · ACADEMIC Q&A"
        title={<>Letters &amp; peer answers.</>}
        lede="A structured scholarly forum kept in the manner of a printed letters page — topic-tagged, peer-upvoted, and marked with verified faculty and author solutions."
        meta={
          loading
            ? "LOADING…"
            : `${items.length} THREADS · ${answeredCount} VERIFIED SOLUTIONS`
        }
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-32 grid grid-cols-12 gap-6 md:gap-10">
        <aside className="col-span-12 md:col-span-3 md:sticky md:top-28 self-start space-y-8">
          <div>
            {session.signedIn ? (
              <button
                type="button"
                onClick={() => setComposing((c) => !c)}
                className="btn-ink btn-gold w-full justify-center"
              >
                <span>{composing ? "Close compose" : "Ask or compose letter"}</span>
              </button>
            ) : (
              <a href="#/login?next=/forums" className="btn-ink w-full justify-center">
                <span>Sign in to compose</span>
              </a>
            )}
          </div>

          <div className="border-t border-[var(--rule)] pt-5">
            <div className="mono" style={{ color: "var(--ink-faint)" }}>RESOLUTION</div>
            <div className="mt-3 flex flex-col gap-1.5">
              {(
                [
                  { id: "all", label: "All discussions", count: items.length },
                  { id: "answered", label: "Verified solution", count: answeredCount },
                  { id: "open", label: "Open questions", count: items.length - answeredCount },
                ] as const
              ).map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className="flex items-center justify-between px-3 py-2 text-left text-xs border transition-colors"
                    style={{
                      background: active ? "var(--paper-raised)" : "transparent",
                      borderColor: active ? "var(--gold)" : "var(--rule)",
                      color: active ? "var(--ink)" : "var(--ink-soft)",
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      {opt.id === "answered" && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--moss)" }} aria-hidden="true" />
                      )}
                      {opt.label}
                    </span>
                    <span className="mono tabular" style={{ color: active ? "var(--gold)" : "var(--ink-faint)" }}>
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {allTags.length > 0 && (
            <div className="border-t border-[var(--rule)] pt-5">
              <div className="flex items-center justify-between">
                <span className="mono inline-flex items-center gap-1.5" style={{ color: "var(--ink-faint)" }}>
                  <Tag className="h-3 w-3" aria-hidden="true" /> TOPIC TAGS
                </span>
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => setActiveTag("")}
                    className="mono hover:underline"
                    style={{ color: "var(--gold)", fontSize: 10 }}
                  >
                    CLEAR
                  </button>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {allTags.map((tag) => {
                  const selected = activeTag.toLowerCase() === tag.label.toLowerCase();
                  return (
                    <button
                      key={tag.label}
                      type="button"
                      onClick={() => setActiveTag(selected ? "" : tag.label)}
                      className="px-2.5 py-1 text-xs border transition-colors"
                      style={{
                        background: selected ? "var(--oxford)" : "var(--paper-raised)",
                        borderColor: selected ? "var(--oxford)" : "var(--rule-strong)",
                        color: selected ? "var(--paper)" : "var(--ink-soft)",
                      }}
                    >
                      #{tag.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="border-t border-[var(--rule)] pt-5 hidden md:block">
            <div className="mono" style={{ color: "var(--ink-faint)" }}>INDEX</div>
            <ul className="mt-3 space-y-2">
              {filteredItems.slice(0, 12).map((t, i) => (
                <li key={t.id} className="text-sm">
                  <button
                    type="button"
                    className="flex gap-3 hover:text-[var(--gold)] w-full text-left"
                    onClick={() => scrollToThread(t.id)}
                  >
                    <span className="mono tabular" style={{ color: "var(--gold)" }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate">{t.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="col-span-12 md:col-span-9">
          {/* Compose drawer — signed-in only */}
          {composing && session.signedIn && (
            <div
              className="mb-8 p-6 border border-[var(--rule-strong)]"
              style={{ background: "var(--paper-raised)" }}
            >
              <div className="mono mb-4" style={{ color: "var(--gold)" }}>NEW ACADEMIC THREAD</div>
              <form className="space-y-4" onSubmit={handleCompose}>
                <ComposeField label="Title" value={composeTitle} onChange={setComposeTitle} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ComposeField
                    label="Category (e.g. Methodology, Admissions)"
                    value={composeCategory}
                    onChange={setComposeCategory}
                  />
                  <ComposeField
                    label="Academic tags (comma-separated, e.g. Machine Learning, Climate)"
                    value={composeTags}
                    onChange={setComposeTags}
                  />
                </div>
                <ComposeField label="Question or letter body" value={composeBody} onChange={setComposeBody} textarea />
                {composeError && (
                  <div className="mono" style={{ color: "var(--oxblood)", fontSize: 10 }}>
                    {composeError}
                  </div>
                )}
                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => setComposing(false)}
                    className="btn-ink btn-ghost"
                  >
                    <span>Cancel</span>
                  </button>
                  <button
                    type="submit"
                    disabled={composePending}
                    className="btn-ink btn-gold"
                    style={{ opacity: composePending ? 0.65 : 1 }}
                  >
                    <span>{composePending ? "Posting…" : "Post thread"}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Filter & sort bar */}
          <div
            className="mb-6 p-4 border border-[var(--rule)] flex flex-col sm:flex-row gap-3 sm:items-center justify-between"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="flex items-center gap-2.5 flex-1 min-w-0 border border-[var(--rule-strong)] px-3 py-2" style={{ background: "var(--paper)" }}>
              <Search className="h-4 w-4 shrink-0" style={{ color: "var(--ink-faint)" }} aria-hidden="true" />
              <input
                aria-label="Filter forum threads"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search questions, tags, methodology, authors…"
                className="w-full text-sm outline-none bg-transparent"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="mono" style={{ color: "var(--ink-faint)", fontSize: 10 }}>SORT</span>
              <button
                type="button"
                onClick={() => setSortMode("recent")}
                className="px-3 py-1.5 text-xs border transition-colors"
                style={{
                  background: sortMode === "recent" ? "var(--ink)" : "transparent",
                  borderColor: sortMode === "recent" ? "var(--ink)" : "var(--rule-strong)",
                  color: sortMode === "recent" ? "var(--paper)" : "var(--ink-soft)",
                }}
              >
                Recent
              </button>
              <button
                type="button"
                onClick={() => setSortMode("upvoted")}
                className="px-3 py-1.5 text-xs border transition-colors"
                style={{
                  background: sortMode === "upvoted" ? "var(--ink)" : "transparent",
                  borderColor: sortMode === "upvoted" ? "var(--ink)" : "var(--rule-strong)",
                  color: sortMode === "upvoted" ? "var(--paper)" : "var(--ink-soft)",
                }}
              >
                Top upvoted
              </button>
            </div>
          </div>

          {loading && <Skeleton />}

          {!loading && error && (
            <div className="py-10 flex flex-col items-center gap-4">
              <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>{error}</div>
              <button type="button" onClick={load} className="btn-ink btn-ghost">
                <span>Retry</span>
              </button>
            </div>
          )}

          {!loading && !error && filteredItems.length === 0 && (
            <div className="py-14 px-6 border border-[var(--rule)] text-center space-y-4" style={{ background: "var(--paper-raised)" }}>
              <div className="mono" style={{ color: "var(--ink-faint)" }}>
                {hasFilters
                  ? "No threads match the active filters."
                  : "No threads yet. Be the first to write in."}
              </div>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("all");
                    setActiveTag("");
                    setSearchQuery("");
                  }}
                  className="btn-ink btn-ghost"
                >
                  <span>Clear filters</span>
                </button>
              )}
            </div>
          )}

          {!loading && !error && filteredItems.length > 0 && (
            <ul>
              {filteredItems.map((t, i) => {
                const tags = parseThreadTags(t.tags);
                const isAnswered = t.acceptedCommentId != null;
                const upvoted = Boolean(t.upvotedByMe);
                const upvoteCount = t.upvoteCount ?? 0;
                const upvotePending = Boolean(upvotingIds[t.id]);

                return (
                  <li
                    id={`thread-${t.id}`}
                    key={t.id}
                    className="py-7 border-b border-[var(--rule)] grid grid-cols-12 gap-4 sm:gap-6 items-start"
                  >
                    {/* Live Upvote Column */}
                    <div className="col-span-3 sm:col-span-2 md:col-span-1 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpvote(t.id)}
                        disabled={upvotePending}
                        aria-pressed={upvoted}
                        aria-label={upvoted ? `Remove upvote (${upvoteCount})` : `Upvote thread (${upvoteCount})`}
                        className="w-12 py-2.5 flex flex-col items-center justify-center gap-1 border transition-colors"
                        style={{
                          background: upvoted
                            ? "color-mix(in srgb, var(--gold) 14%, var(--paper-raised))"
                            : "var(--paper-raised)",
                          borderColor: upvoted ? "var(--gold)" : "var(--rule-strong)",
                          color: upvoted ? "var(--gold)" : "var(--ink-soft)",
                          opacity: upvotePending ? 0.65 : 1,
                        }}
                      >
                        <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="mono tabular" style={{ color: upvoted ? "var(--gold)" : "var(--ink)", fontSize: 11 }}>
                          {upvoteCount}
                        </span>
                      </button>
                      <span className="mono tabular hidden sm:inline" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </div>

                    {/* Thread Content Column */}
                    <div className="col-span-9 sm:col-span-10 md:col-span-8 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {t.category && (
                          <span
                            className="mono px-2 py-0.5 border"
                            style={{
                              borderColor: "var(--rule-strong)",
                              color: "var(--ink-soft)",
                              fontSize: 10,
                            }}
                          >
                            {t.category}
                          </span>
                        )}
                        {isAnswered && (
                          <span
                            className="mono inline-flex items-center gap-1 px-2 py-0.5 border"
                            style={{
                              borderColor: "color-mix(in srgb, var(--moss) 55%, var(--rule))",
                              background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
                              color: "var(--moss)",
                              fontSize: 10,
                            }}
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                            VERIFIED SOLUTION
                          </span>
                        )}
                      </div>

                      <a href={`#/forums/${t.id}`} className="block group mt-2">
                        <h3
                          className="serif group-hover:text-[var(--gold)] transition-colors"
                          style={{
                            fontSize: "clamp(1.25rem, 2.1vw, 1.7rem)",
                            fontWeight: 400,
                            lineHeight: 1.2,
                          }}
                        >
                          {t.title}
                        </h3>
                      </a>

                      <p className="mt-2.5 text-sm max-w-[64ch]" style={{ color: "var(--ink-soft)" }}>
                        Opened by <em style={{ color: "var(--ink)" }}>{t.author?.fullName ?? "—"}</em> · Last activity{" "}
                        {fmtDate(t.lastReplyAt ?? t.createdAt)}.
                      </p>

                      {tags.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {tags.map((tag) => {
                            const selected = activeTag.toLowerCase() === tag.toLowerCase();
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setActiveTag(selected ? "" : tag)}
                                className="px-2 py-0.5 text-xs border transition-colors"
                                style={{
                                  background: selected ? "var(--oxford)" : "var(--paper-raised)",
                                  borderColor: selected ? "var(--oxford)" : "var(--rule)",
                                  color: selected ? "var(--paper)" : "var(--oxford)",
                                }}
                              >
                                #{tag}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Metrics & Link Column */}
                    <div
                      className="col-span-12 md:col-span-3 md:text-right flex md:flex-col items-center md:items-end justify-between gap-2 mono"
                      style={{ color: "var(--ink-soft)", fontSize: 11 }}
                    >
                      <div className="inline-flex items-center gap-1.5 tabular" style={{ color: "var(--ink)" }}>
                        <MessageSquare className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} aria-hidden="true" />
                        {t.replyCount ?? 0} REPLIES
                      </div>
                      <div style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                        {fmtDate(t.lastReplyAt ?? t.createdAt)}
                      </div>
                      <a
                        href={`#/forums/${t.id}`}
                        className="hover:text-[var(--gold)] transition-colors"
                        style={{ color: "var(--oxford)", fontSize: 10 }}
                      >
                        OPEN THREAD →
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

function ComposeField({
  label,
  value,
  onChange,
  textarea = false,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  textarea?: boolean;
}) {
  return (
    <div className={"field-underline " + (value ? "has-value" : "")}>
      <label>{label}</label>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={6}
          style={{
            resize: "vertical",
            fontFamily: "var(--font-serif)",
            fontSize: "1.0625rem",
          }}
        />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

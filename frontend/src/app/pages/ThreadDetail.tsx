import { useCallback, useEffect, useState } from "react";
import { ArrowUp, Award, CheckCircle2, Tag } from "lucide-react";
import { useRouter } from "../router";
import { DetailShell, DataList, H2 } from "../components/DetailShell";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import { forumCommentsCreate, ForumCommentDto } from "../api/endpoints";
import {
  forumThreadsGetQa,
  forumCommentsListSafe,
  forumThreadToggleUpvote,
  forumCommentToggleAccept,
  parseThreadTags,
  ForumQaThreadDto,
} from "../api/forumQaApi";

function Skeleton() {
  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-36 pb-32" aria-busy="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="my-4 h-4 rounded"
          style={{ background: "var(--rule-strong)", width: `${80 - i * 10}%`, opacity: 0.5 }}
        />
      ))}
    </main>
  );
}

export default function ThreadDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const id = Number(params.id);

  const [thread, setThread] = useState<ForumQaThreadDto | null>(null);
  const [comments, setComments] = useState<ForumCommentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const [reply, setReply] = useState("");
  const [replyPending, setReplyPending] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [upvotePending, setUpvotePending] = useState(false);
  const [acceptPendingId, setAcceptPendingId] = useState<number | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id || isNaN(id)) {
      setError({ status: 404, message: "Invalid thread ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [t, c] = await Promise.all([
        forumThreadsGetQa(id),
        forumCommentsListSafe(id),
      ]);
      setThread(t);
      setComments(c);
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Failed to load thread." });
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleUpvote = async () => {
    if (!thread) return;
    if (!session.signedIn) {
      toast("Sign in to upvote this thread.", "info");
      window.location.hash = `#/login?next=/forums/${thread.id}`;
      return;
    }
    if (upvotePending) return;
    setUpvotePending(true);
    try {
      const res = await forumThreadToggleUpvote(thread.id);
      setThread((prev) =>
        prev
          ? { ...prev, upvotedByMe: res.upvoted, upvoteCount: res.upvoteCount }
          : prev
      );
      toast(res.upvoted ? "Thread upvoted." : "Upvote removed.", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update upvote.", "err");
    } finally {
      setUpvotePending(false);
    }
  };

  const handleAcceptToggle = async (commentId: number) => {
    if (!thread) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/forums/${thread.id}`;
      return;
    }
    if (acceptPendingId != null) return;
    setAcceptPendingId(commentId);
    try {
      const updated = await forumCommentToggleAccept(thread.id, commentId);
      setThread(updated);
      toast(
        updated.acceptedCommentId === commentId
          ? "Marked as verified solution."
          : "Accepted answer removed.",
        "ok"
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update accepted answer.", "err");
    } finally {
      setAcceptPendingId(null);
    }
  };

  const handleReply = async () => {
    if (!reply.trim()) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/forums/${id}`;
      return;
    }
    setReplyPending(true);
    setReplyError("");
    try {
      const newComment = await forumCommentsCreate(id, { body: reply.trim() });
      setComments((prev) => [...prev, newComment]);
      setReply("");
      toast("Reply posted.", "ok");
    } catch (e) {
      setReplyError(e instanceof ApiError ? e.message : "Failed to post reply.");
    } finally {
      setReplyPending(false);
    }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-36 pb-32">
        <a href="#/forums" className="mono inline-flex items-center gap-2" style={{ color: "var(--ink-soft)" }}>
          <span style={{ color: "var(--gold)" }}>←</span> The correspondence
        </a>
        <div className="mt-20 text-center">
          {error.status === 404 ? (
            <>
              <div className="mono" style={{ color: "var(--gold)", fontSize: 11 }}>404 — NOT FOUND</div>
              <h1 className="serif mt-6" style={{ fontSize: "clamp(2rem, 5vw, 4rem)", fontWeight: 300 }}>
                Thread not found.
              </h1>
              <a href="#/forums" className="btn-ink mt-8 inline-flex">
                <span>Back to correspondence</span>
              </a>
            </>
          ) : (
            <>
              <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>{error.message}</div>
              <button type="button" onClick={loadDetail} className="btn-ink mt-6">
                <span>Retry</span>
              </button>
            </>
          )}
        </div>
      </main>
    );
  }

  if (!thread) return null;

  const totalReplies = comments.length;
  const refCode = `TH-${String(thread.id).padStart(4, "0")}`;
  const tags = parseThreadTags(thread.tags);
  const upvoteCount = thread.upvoteCount ?? 0;
  const upvoted = Boolean(thread.upvotedByMe);
  const isSolved = thread.acceptedCommentId != null;

  const userRoles = session.user?.roles ?? [];
  const isThreadAuthor =
    session.user?.id != null && thread.author?.id === session.user.id;
  const canAcceptAnswer =
    session.signedIn &&
    (isThreadAuthor ||
      userRoles.includes("FACULTY") ||
      userRoles.includes("ADMIN"));

  const scrollToElement = (elId: string) => {
    const el = document.getElementById(elId);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <DetailShell
      back={{ href: "#/forums", label: "The correspondence" }}
      kicker={`THREAD · ${refCode}`}
      index={thread.category ?? "GENERAL"}
      title={thread.title}
      meta={`${totalReplies} REPLIES · ${upvoteCount} UPVOTES${isSolved ? " · VERIFIED SOLUTION" : ""}`}
      lede={
        <>
          Opened by <em>{thread.author?.fullName ?? "—"}</em> on {fmtDate(thread.createdAt)}.
          {isSolved ? " A verified solution has been marked below." : " Read clockwise."}
        </>
      }
      body={
        <>
          <H2 index="01">Opening letter</H2>
          <article
            className="p-6 border border-[var(--rule-strong)]"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mono" style={{ color: "var(--ink-faint)" }}>
              <span>{thread.author?.fullName ?? "—"} · AUTHOR</span>
              <div className="flex items-center gap-3">
                {isSolved && (
                  <button
                    type="button"
                    onClick={() => scrollToElement(`comment-${thread.acceptedCommentId}`)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border"
                    style={{
                      borderColor: "color-mix(in srgb, var(--moss) 55%, var(--rule))",
                      background: "color-mix(in srgb, var(--moss) 12%, var(--paper))",
                      color: "var(--moss)",
                      fontSize: 10,
                    }}
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    VERIFIED SOLUTION ↓
                  </button>
                )}
                <span>{fmtDate(thread.createdAt)}</span>
              </div>
            </div>

            <p
              className="serif mt-4 whitespace-pre-line"
              style={{ fontSize: "1.0625rem", fontWeight: 400, lineHeight: 1.72 }}
            >
              {thread.body ?? "—"}
            </p>

            {tags.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[var(--rule)] flex flex-wrap items-center gap-2">
                <Tag className="h-3.5 w-3.5" style={{ color: "var(--ink-faint)" }} aria-hidden="true" />
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 text-xs border"
                    style={{
                      background: "var(--paper)",
                      borderColor: "var(--rule-strong)",
                      color: "var(--oxford)",
                    }}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleUpvote}
                disabled={upvotePending}
                aria-pressed={upvoted}
                className="inline-flex items-center gap-2.5 px-4 py-2 border text-xs mono transition-colors"
                style={{
                  background: upvoted
                    ? "color-mix(in srgb, var(--gold) 15%, var(--paper))"
                    : "var(--paper)",
                  borderColor: upvoted ? "var(--gold)" : "var(--rule-strong)",
                  color: upvoted ? "var(--gold)" : "var(--ink)",
                  opacity: upvotePending ? 0.65 : 1,
                }}
              >
                <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{upvoted ? "Upvoted" : "Upvote question"}</span>
                <span className="tabular font-semibold" style={{ color: upvoted ? "var(--gold)" : "var(--ink-soft)" }}>
                  {upvoteCount}
                </span>
              </button>
              <span className="mono" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
                {canAcceptAnswer
                  ? "YOU CAN MARK AN ACCEPTED SOLUTION BELOW"
                  : "UPVOTE TO ELEVATE HELPFUL RESEARCH QUESTIONS"}
              </span>
            </div>
          </article>

          <H2 index="02">Replies &amp; solutions</H2>
          {comments.length === 0 ? (
            <div className="py-6 mono" style={{ color: "var(--ink-faint)" }}>
              No replies yet. Be the first to contribute a scholarly answer.
            </div>
          ) : (
            <ul className="space-y-5">
              {comments.map((r, i) => {
                const isFac = Boolean(r.author?.roles?.includes("FACULTY"));
                const isAccepted = thread.acceptedCommentId != null && thread.acceptedCommentId === r.id;
                const isBusy = acceptPendingId === r.id;

                return (
                  <li
                    id={`comment-${r.id}`}
                    key={r.id ?? i}
                    className="p-6 transition-colors"
                    style={{
                      background: isAccepted
                        ? "color-mix(in srgb, var(--moss) 9%, var(--paper-raised))"
                        : isFac
                          ? "color-mix(in srgb, var(--gold) 7%, var(--paper-raised))"
                          : "var(--paper-raised)",
                      border: isAccepted
                        ? "1px solid var(--moss)"
                        : isFac
                          ? "1px solid color-mix(in srgb, var(--gold) 45%, var(--rule))"
                          : "1px solid var(--rule)",
                    }}
                  >
                    {isAccepted && (
                      <div
                        className="mb-4 pb-3 border-b flex items-center justify-between gap-2 mono"
                        style={{
                          borderColor: "color-mix(in srgb, var(--moss) 35%, var(--rule))",
                          color: "var(--moss)",
                          fontSize: 10,
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {isFac ? "VERIFIED FACULTY SOLUTION" : "VERIFIED SOLUTION · ACCEPTED ANSWER"}
                        </span>
                        <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </div>
                    )}

                    <div
                      className="flex flex-wrap items-baseline justify-between gap-2 mono"
                      style={{ color: "var(--ink-faint)", fontSize: 10 }}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span style={{ color: isFac ? "var(--gold)" : "var(--ink)" }}>
                          {r.author?.fullName ?? "—"}
                        </span>
                        {isFac && (
                          <span
                            className="px-1.5 py-0.5 border"
                            style={{
                              borderColor: "color-mix(in srgb, var(--gold) 45%, var(--rule))",
                              color: "var(--gold)",
                              fontSize: 9,
                            }}
                          >
                            FACULTY
                          </span>
                        )}
                      </span>
                      <span>{fmtDate(r.createdAt)}</span>
                    </div>

                    <p
                      className="serif mt-3 whitespace-pre-line"
                      style={{ fontSize: "1.03125rem", fontWeight: 400, lineHeight: 1.65 }}
                    >
                      {r.body}
                    </p>

                    {canAcceptAnswer && r.id != null && (
                      <div className="mt-4 pt-3 border-t border-[var(--rule)] flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleAcceptToggle(r.id)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs mono transition-colors"
                          style={{
                            borderColor: isAccepted ? "var(--moss)" : "var(--rule-strong)",
                            background: isAccepted ? "var(--moss)" : "transparent",
                            color: isAccepted ? "var(--paper)" : "var(--ink-soft)",
                            opacity: isBusy ? 0.6 : 1,
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {isBusy
                              ? "Saving…"
                              : isAccepted
                                ? "Accepted · Click to unmark"
                                : "Accept answer"}
                          </span>
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div id="reply-composer" className="scroll-mt-28">
            <H2 index="03">Write back</H2>
          </div>
          {session.signedIn ? (
            <div className="p-6 border border-[var(--rule-strong)]" style={{ background: "var(--paper-raised)" }}>
              <div className="field-underline" style={{ paddingTop: 0 }}>
                <textarea
                  rows={6}
                  placeholder="Share methodology advice, references, or a concrete answer…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  style={{
                    resize: "vertical",
                    fontFamily: "var(--font-serif)",
                    fontSize: "1.03125rem",
                  }}
                />
              </div>
              {replyError && (
                <div className="mt-2 mono" style={{ color: "var(--oxblood)", fontSize: 10 }}>
                  {replyError}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="mono" style={{ color: "var(--ink-faint)" }}>
                  SIGN AS · {session.name.toUpperCase()} · {session.role.toUpperCase()}
                </div>
                <button
                  type="button"
                  onClick={handleReply}
                  disabled={replyPending || !reply.trim()}
                  className="btn-ink"
                  style={{ opacity: replyPending ? 0.65 : 1 }}
                >
                  <span>{replyPending ? "Posting…" : "Post reply"}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 border border-[var(--rule-strong)] text-center" style={{ background: "var(--paper-raised)" }}>
              <p className="serif" style={{ color: "var(--ink-soft)" }}>
                Sign in to contribute an answer or upvote this discussion.
              </p>
              <a href={`#/login?next=/forums/${id}`} className="btn-ink mt-4 inline-flex">
                <span>Sign in</span>
              </a>
            </div>
          )}
        </>
      }
      rail={
        <>
          <div className="border border-[var(--rule-strong)] p-6" style={{ background: "var(--paper-raised)" }}>
            <div className="mono pb-3 border-b border-[var(--rule)]" style={{ color: "var(--gold)" }}>
              THREAD LEDGER
            </div>
            <DataList
              rows={[
                { k: "REF", v: <span className="tabular">{refCode}</span> },
                {
                  k: "STATUS",
                  v: isSolved ? (
                    <span className="mono" style={{ color: "var(--moss)", fontSize: 10 }}>
                      VERIFIED SOLUTION
                    </span>
                  ) : (
                    <span className="mono" style={{ color: "var(--ink-soft)", fontSize: 10 }}>
                      OPEN DISCUSSION
                    </span>
                  ),
                },
                { k: "UPVOTES", v: <span className="tabular">{upvoteCount}</span> },
                { k: "REPLIES", v: <span className="tabular">{totalReplies}</span> },
                { k: "OPENED", v: fmtDate(thread.createdAt) },
                { k: "CATEGORY", v: thread.category ?? "—" },
                { k: "AUTHOR", v: thread.author?.fullName ?? "—" },
              ]}
            />
          </div>

          {tags.length > 0 && (
            <div className="border border-[var(--rule-strong)] p-6" style={{ background: "var(--paper-raised)" }}>
              <div className="mono pb-3 border-b border-[var(--rule)]" style={{ color: "var(--gold)" }}>
                TOPIC TAGS
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 text-xs border"
                    style={{
                      background: "var(--paper)",
                      borderColor: "var(--rule-strong)",
                      color: "var(--oxford)",
                    }}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="border border-[var(--rule-strong)] p-6" style={{ background: "var(--paper-raised)" }}>
            <div className="mono pb-3 border-b border-[var(--rule)]" style={{ color: "var(--gold)" }}>
              ACTIONS
            </div>
            <div className="space-y-3 mt-4">
              <button
                type="button"
                onClick={handleUpvote}
                disabled={upvotePending}
                className={`btn-ink w-full justify-center ${upvoted ? "btn-gold" : ""}`}
                style={{ opacity: upvotePending ? 0.65 : 1 }}
              >
                <span className="inline-flex items-center gap-2">
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {upvoted ? `Upvoted (${upvoteCount})` : `Upvote (${upvoteCount})`}
                </span>
              </button>
              {isSolved && (
                <button
                  type="button"
                  onClick={() => scrollToElement(`comment-${thread.acceptedCommentId}`)}
                  className="btn-ink btn-ghost w-full justify-center"
                >
                  <span>Jump to solution</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => scrollToElement("reply-composer")}
                className="btn-ink btn-ghost w-full justify-center"
              >
                <span>Write a reply</span>
              </button>
            </div>
          </div>
        </>
      }
    />
  );
}

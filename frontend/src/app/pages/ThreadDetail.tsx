import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowUp, CheckCircle2, MessageSquare } from "lucide-react";
import { ApiError } from "../api/client";
import { forumCommentsCreate, ForumCommentDto } from "../api/endpoints";
import { fmtDate } from "../api/format";
import {
  ForumQaThreadDto,
  forumCommentToggleAccept,
  forumCommentsListSafe,
  forumThreadToggleUpvote,
  forumThreadsGetQa,
  parseThreadTags,
} from "../api/forumQaApi";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export default function ThreadDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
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
    if (!id || Number.isNaN(id)) {
      setError({ status: 404, message: "Invalid thread ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [t, c] = await Promise.all([forumThreadsGetQa(id), forumCommentsListSafe(id)]);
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
        prev ? { ...prev, upvotedByMe: res.upvoted, upvoteCount: res.upvoteCount } : prev
      );
      toast(res.upvoted ? "Question upvoted." : "Upvote removed.", "ok");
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
          ? "Marked as accepted solution."
          : "Accepted solution removed.",
        "ok"
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update accepted solution.", "err");
    } finally {
      setAcceptPendingId(null);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const scrollToElement = (elId: string) => {
    const el = document.getElementById(elId);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  if (loading) {
    return (
      <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
        <div className="max-w-[820px] mx-auto px-5 sm:px-6 space-y-6 motion-safe:animate-pulse" aria-busy="true">
          <div className="h-4 w-32 rounded-full bg-[var(--paper-deep)]" />
          <BezelCard innerClassName="p-6 sm:p-8">
            <div className="space-y-4">
              <div className="h-4 w-40 rounded-full bg-[var(--paper-deep)]" />
              <div className="h-9 w-4/5 rounded-xl bg-[var(--paper-deep)]" />
              <div className="h-4 w-full rounded bg-[var(--paper-deep)]" />
              <div className="h-4 w-11/12 rounded bg-[var(--paper-deep)]" />
            </div>
          </BezelCard>
          <BezelCard innerClassName="p-6">
            <div className="space-y-3">
              <div className="h-4 w-32 rounded bg-[var(--paper-deep)]" />
              <div className="h-4 w-full rounded bg-[var(--paper-deep)]" />
              <div className="h-4 w-3/4 rounded bg-[var(--paper-deep)]" />
            </div>
          </BezelCard>
        </div>
      </main>
    );
  }

  if (error || !thread) {
    return (
      <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
        <div className="max-w-[820px] mx-auto px-5 sm:px-6">
          <a
            href="#/forums"
            className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 -ml-3.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
            Academic Q&amp;A
          </a>
          <div className="mt-10">
            <CleanEmptyState
              title={error?.status === 404 ? "Question not found" : "Unable to load question"}
              description={error?.message ?? "This discussion could not be found."}
              action={
                error?.status === 404 ? (
                  <PillLink href="#/forums" variant="primary">
                    Back to Academic Q&amp;A
                  </PillLink>
                ) : (
                  <PillButton variant="primary" withIcon={false} onClick={loadDetail}>
                    Try again
                  </PillButton>
                )
              }
            />
          </div>
        </div>
      </main>
    );
  }

  const totalReplies = comments.length;
  const tags = parseThreadTags(thread.tags);
  const upvoteCount = thread.upvoteCount ?? 0;
  const upvoted = Boolean(thread.upvotedByMe);
  const isSolved = thread.acceptedCommentId != null;
  const authorName = thread.author?.fullName ?? "Scholar";

  const userRoles = session.user?.roles ?? [];
  const isThreadAuthor =
    session.user?.id != null && thread.author?.id === session.user.id;
  const canAcceptAnswer =
    session.signedIn &&
    (isThreadAuthor || userRoles.includes("FACULTY") || userRoles.includes("ADMIN"));

  return (
    <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
      <div className="max-w-[820px] mx-auto px-5 sm:px-6">
        {/* Clean Back Link */}
        <a
          href="#/forums"
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 -ml-3.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
          Academic Q&amp;A
        </a>

        {/* Opening Question Card */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="mt-6"
        >
          <BezelCard innerClassName="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                {isSolved && (
                  <button
                    type="button"
                    onClick={() => scrollToElement(`comment-${thread.acceptedCommentId}`)}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold transition-opacity hover:opacity-85"
                    style={{
                      background: "color-mix(in srgb, var(--moss) 12%, var(--paper-raised))",
                      color: "var(--moss)",
                      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--moss) 32%, transparent)",
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Solved
                  </button>
                )}
                {thread.category && (
                  <span className="font-semibold text-[var(--oxford)]">{thread.category}</span>
                )}
                {thread.category && (
                  <span className="text-[var(--ink-faint)]" aria-hidden="true">
                    ·
                  </span>
                )}
                <span className="text-[var(--ink-faint)]">{fmtDate(thread.createdAt)}</span>
              </div>

              <button
                type="button"
                onClick={handleUpvote}
                disabled={upvotePending}
                aria-pressed={upvoted}
                className="rounded-full px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 tabular transition-all active:scale-[0.97]"
                style={{
                  background: upvoted
                    ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                    : "var(--paper-deep)",
                  color: upvoted ? "var(--oxford)" : "var(--ink)",
                  boxShadow: upvoted
                    ? "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 35%, transparent)"
                    : "inset 0 0 0 1px var(--rule-strong)",
                  opacity: upvotePending ? 0.6 : 1,
                }}
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{upvoted ? "Upvoted" : "Upvote"}</span>
                <span>{upvoteCount}</span>
              </button>
            </div>

            <h1 className="mt-4 text-2xl sm:text-[2.1rem] font-bold tracking-tight leading-[1.15] text-[var(--ink)]">
              {thread.title}
            </h1>

            <div className="mt-4 flex items-center gap-2.5 text-sm text-[var(--ink-soft)]">
              <div
                className="h-7 w-7 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold"
                style={{ background: "var(--paper-deep)", color: "var(--ink)" }}
              >
                {authorName.charAt(0).toUpperCase()}
              </div>
              <span>
                Asked by <strong className="font-semibold text-[var(--ink)]">{authorName}</strong>
              </span>
            </div>

            <div className="mt-6 pt-6 border-t border-[var(--rule)] max-w-[65ch]">
              <p className="text-[16px] leading-[1.75] text-[var(--ink)] whitespace-pre-line">
                {thread.body ?? "No additional details provided."}
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <a
                    key={tag}
                    href={`#/forums?tag=${encodeURIComponent(tag)}`}
                    className="rounded-full px-3 py-1 text-xs font-medium bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
                  >
                    #{tag}
                  </a>
                ))}
              </div>

              <button
                type="button"
                onClick={() => scrollToElement("reply-composer")}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--oxford)] hover:bg-[var(--paper-deep)] transition-colors"
              >
                Write a reply
              </button>
            </div>
          </BezelCard>
        </motion.section>

        {/* Replies & Accepted Solution */}
        <section className="mt-12">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                Answers &amp; replies
              </h2>
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-[var(--paper-deep)] text-[var(--ink-soft)] tabular">
                {totalReplies}
              </span>
            </div>
            {canAcceptAnswer && totalReplies > 0 && (
              <span className="text-xs text-[var(--ink-faint)]">
                You can mark an accepted solution below
              </span>
            )}
          </div>

          {comments.length === 0 ? (
            <div className="mt-6">
              <CleanEmptyState
                title="No answers yet"
                description="Share methodology advice, relevant papers, or a direct solution below."
              />
            </div>
          ) : (
            <ul className="mt-6 space-y-5">
              {comments.map((comment, idx) => {
                const isFac = Boolean(comment.author?.roles?.includes("FACULTY"));
                const isAccepted =
                  thread.acceptedCommentId != null && thread.acceptedCommentId === comment.id;
                const isBusy = acceptPendingId === comment.id;
                const commenterName = comment.author?.fullName ?? "Scholar";

                return (
                  <li key={comment.id ?? idx} id={`comment-${comment.id}`} className="scroll-mt-28">
                    <div
                      className="bezel-outer"
                      style={
                        isAccepted
                          ? {
                              background: "color-mix(in srgb, var(--moss) 10%, transparent)",
                              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--moss) 42%, transparent)",
                            }
                          : undefined
                      }
                    >
                      <div
                        className="bezel-inner p-6 sm:p-7"
                        style={
                          isAccepted
                            ? {
                                boxShadow:
                                  "inset 0 0 0 1px color-mix(in srgb, var(--moss) 32%, transparent), var(--bezel-shadow)",
                              }
                            : undefined
                        }
                      >
                        {isAccepted && (
                          <div className="mb-4 pb-3.5 border-b border-[var(--rule)] flex items-center justify-between gap-2">
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                              style={{
                                background: "color-mix(in srgb, var(--moss) 13%, var(--paper-raised))",
                                color: "var(--moss)",
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              {isFac ? "Accepted faculty solution" : "Accepted solution"}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold"
                              style={{ background: "var(--paper-deep)", color: "var(--ink)" }}
                            >
                              {commenterName.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-sm font-semibold text-[var(--ink)] truncate">
                              {commenterName}
                            </span>
                            {isFac && (
                              <span
                                className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                                style={{
                                  background: "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))",
                                  color: "var(--oxford)",
                                }}
                              >
                                Faculty
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[var(--ink-faint)]">
                            {fmtDate(comment.createdAt)}
                          </span>
                        </div>

                        <p className="mt-4 max-w-[65ch] text-[15.5px] leading-[1.72] text-[var(--ink)] whitespace-pre-line">
                          {comment.body}
                        </p>

                        {canAcceptAnswer && comment.id != null && (
                          <div className="mt-5 pt-4 border-t border-[var(--rule)] flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleAcceptToggle(comment.id)}
                              disabled={isBusy}
                              aria-pressed={isAccepted}
                              className="rounded-full px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.97]"
                              style={{
                                background: isAccepted
                                  ? "color-mix(in srgb, var(--moss) 14%, var(--paper-raised))"
                                  : "transparent",
                                color: isAccepted ? "var(--moss)" : "var(--ink-soft)",
                                boxShadow: isAccepted
                                  ? "inset 0 0 0 1px color-mix(in srgb, var(--moss) 40%, transparent)"
                                  : "inset 0 0 0 1px var(--rule-strong)",
                                opacity: isBusy ? 0.6 : 1,
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              <span>
                                {isBusy
                                  ? "Saving..."
                                  : isAccepted
                                  ? "Accepted solution"
                                  : "Accept solution"}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Tidy Reply Composer */}
        <section id="reply-composer" className="mt-12 scroll-mt-28">
          {session.signedIn ? (
            <BezelCard innerClassName="p-6 sm:p-7">
              <form onSubmit={handleReply} className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <label htmlFor="thread-reply" className="text-base font-semibold text-[var(--ink)]">
                    Add your answer
                  </label>
                  <span className="text-xs text-[var(--ink-faint)]">
                    Posting as {session.name}
                  </span>
                </div>
                <textarea
                  id="thread-reply"
                  rows={5}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Share methodology advice, references, or a step-by-step answer..."
                  className="w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] p-4 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
                />
                {replyError && (
                  <div role="alert" className="text-xs font-medium text-[var(--oxblood)]">
                    {replyError}
                  </div>
                )}
                <div className="flex justify-end">
                  <PillButton
                    type="submit"
                    variant="accent"
                    withIcon={false}
                    disabled={replyPending || !reply.trim()}
                  >
                    {replyPending ? "Posting..." : "Post reply"}
                  </PillButton>
                </div>
              </form>
            </BezelCard>
          ) : (
            <BezelCard innerClassName="p-7 text-center">
              <MessageSquare
                className="h-5 w-5 mx-auto text-[var(--oxford)]"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <p className="mt-2.5 text-sm text-[var(--ink-soft)]">
                Sign in to contribute an answer or upvote this discussion.
              </p>
              <div className="mt-4 flex justify-center">
                <PillLink href={`#/login?next=/forums/${id}`} variant="primary">
                  Sign in to reply
                </PillLink>
              </div>
            </BezelCard>
          )}
        </section>
      </div>
    </main>
  );
}

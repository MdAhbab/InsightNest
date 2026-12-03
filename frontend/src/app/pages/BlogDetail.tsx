import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Clock,
  FlaskConical,
  Heart,
  HeartHandshake,
  MessageSquare,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  BlogCommentDto,
  BlogPostDto,
  blogCategoryLabel,
  blogsAddComment,
  blogsGet,
  blogsListComments,
  blogsToggleLike,
  communityFollow,
  communityUnfollow,
} from "../api/communityApi";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

/** Safe inline Markdown formatter: **bold**, *italic*, `code`. */
function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--ink)]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded-md px-1.5 py-0.5 text-[0.88em] bg-[var(--paper-deep)] text-[var(--ink)]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

/** Magazine-calm Markdown block renderer for long-form academic prose. */
function MarkdownArticle({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw) {
      i++;
      continue;
    }

    if (raw.startsWith("### ")) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="pt-4 text-xl font-semibold tracking-tight text-[var(--ink)]"
        >
          {renderInline(raw.slice(4))}
        </h3>
      );
      i++;
      continue;
    }

    if (raw.startsWith("## ")) {
      blocks.push(
        <h2
          key={`h2-${i}`}
          className="pt-6 text-2xl font-bold tracking-tight text-[var(--ink)]"
        >
          {renderInline(raw.slice(3))}
        </h2>
      );
      i++;
      continue;
    }

    if (raw.startsWith("- ") || raw.startsWith("* ")) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-6 space-y-2.5 text-[16px] leading-[1.75] text-[var(--ink)]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(raw)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-6 space-y-2.5 text-[16px] leading-[1.75] text-[var(--ink)]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("- ") &&
      !lines[i].trim().startsWith("* ") &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p-${i}`} className="text-[16px] leading-[1.75] text-[var(--ink)]">
        {renderInline(paraLines.join(" "))}
      </p>
    );
  }

  return <div className="space-y-6">{blocks}</div>;
}

export default function BlogDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const id = Number(params.id);

  const [post, setPost] = useState<BlogPostDto | null>(null);
  const [comments, setComments] = useState<BlogCommentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ status?: number; message: string } | null>(null);

  const [likePending, setLikePending] = useState(false);
  const [followPending, setFollowPending] = useState(false);

  const [commentBody, setCommentBody] = useState("");
  const [commentPending, setCommentPending] = useState(false);
  const [commentError, setCommentError] = useState("");

  const load = useCallback(async () => {
    if (!id || Number.isNaN(id)) {
      setError({ status: 404, message: "Invalid blog post ID." });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [article, thread] = await Promise.all([blogsGet(id), blogsListComments(id)]);
      setPost(article);
      setComments(thread);
    } catch (e) {
      if (e instanceof ApiError) {
        setError({ status: e.status, message: e.message });
      } else {
        setError({ message: "Could not load academic blog post." });
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleLike = async () => {
    if (!post) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/blogs/${id}`;
      return;
    }
    if (likePending) return;
    setLikePending(true);
    try {
      const res = await blogsToggleLike(post.id);
      setPost((prev) => (prev ? { ...prev, likedByMe: res.liked, likesCount: res.likesCount } : prev));
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update like.", "err");
    } finally {
      setLikePending(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!post?.author) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/blogs/${id}`;
      return;
    }
    if (followPending) return;
    setFollowPending(true);
    try {
      const res = post.followingAuthor
        ? await communityUnfollow(post.author.id)
        : await communityFollow(post.author.id);
      setPost((prev) =>
        prev
          ? {
              ...prev,
              followingAuthor: res.following,
              authorFollowerCount: res.followerCount,
            }
          : prev
      );
      toast(
        res.following
          ? `Following ${post.author.fullName}.`
          : `Unfollowed ${post.author.fullName}.`,
        res.following ? "ok" : "info"
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update follow status.", "err");
    } finally {
      setFollowPending(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=/blogs/${id}`;
      return;
    }
    setCommentPending(true);
    setCommentError("");
    try {
      const created = await blogsAddComment(id, commentBody.trim());
      setComments((prev) => [...prev, created]);
      setPost((prev) => (prev ? { ...prev, commentsCount: prev.commentsCount + 1 } : prev));
      setCommentBody("");
      toast("Comment posted.", "ok");
    } catch (e) {
      setCommentError(e instanceof ApiError ? e.message : "Failed to post comment.");
    } finally {
      setCommentPending(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
        <div className="max-w-[720px] mx-auto px-5 sm:px-6 space-y-6 motion-safe:animate-pulse" aria-busy="true">
          <div className="h-4 w-32 rounded-full bg-[var(--paper-deep)]" />
          <div className="h-10 w-5/6 rounded-xl bg-[var(--paper-deep)]" />
          <div className="h-5 w-full rounded bg-[var(--paper-deep)]" />
          <div className="py-5 border-y border-[var(--rule)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-[var(--paper-deep)]" />
              <div className="space-y-2">
                <div className="h-4 w-36 rounded bg-[var(--paper-deep)]" />
                <div className="h-3 w-24 rounded bg-[var(--paper-deep)]" />
              </div>
            </div>
            <div className="h-9 w-24 rounded-full bg-[var(--paper-deep)]" />
          </div>
          <div className="space-y-3 pt-4">
            <div className="h-4 w-full rounded bg-[var(--paper-deep)]" />
            <div className="h-4 w-11/12 rounded bg-[var(--paper-deep)]" />
            <div className="h-4 w-4/5 rounded bg-[var(--paper-deep)]" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !post) {
    return (
      <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
        <div className="max-w-[720px] mx-auto px-5 sm:px-6">
          <a
            href="#/blogs"
            className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 -ml-3.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
            Academic blogs
          </a>
          <div className="mt-10">
            <CleanEmptyState
              title={error?.status === 404 ? "Article not found" : "Unable to load article"}
              description={error?.message ?? "This article may have been moved or removed."}
              action={
                <PillLink href="#/blogs" variant="primary">
                  Back to academic blogs
                </PillLink>
              }
            />
          </div>
        </div>
      </main>
    );
  }

  const authorName = post.author?.fullName ?? "Researcher";
  const isFacultyAuthor = Boolean(post.author?.roles?.includes("FACULTY"));
  const isSelfAuthor = session.signedIn && session.user?.id === post.author?.id;
  const authorHref = isFacultyAuthor
    ? `#/faculty/${post.author?.id}`
    : post.author
    ? `#/profile/${post.author.id}`
    : undefined;

  return (
    <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-28">
      <article className="max-w-[720px] mx-auto px-5 sm:px-6">
        {/* Clean Back Link */}
        <a
          href="#/blogs"
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 -ml-3.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
          Academic blogs
        </a>

        {/* Calm Editorial Header */}
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="mt-8"
        >
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <span className="font-semibold text-[var(--oxford)]">
              {blogCategoryLabel(post.category)}
            </span>
            <span className="text-[var(--ink-faint)]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-soft)] tabular">
              <Clock className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
              {post.readMinutes} min read
            </span>
            <span className="text-[var(--ink-faint)]" aria-hidden="true">
              ·
            </span>
            <span className="text-[var(--ink-faint)]">{fmtDate(post.createdAt)}</span>
          </div>

          <h1 className="mt-4 text-3xl sm:text-[2.6rem] font-bold tracking-tight leading-[1.12] text-[var(--ink)]">
            {post.title}
          </h1>

          <p className="mt-4 text-lg leading-relaxed text-[var(--ink-soft)]">
            {post.summary}
          </p>

          {/* Clean Author Bar with Inline Follow Pill + Like Button */}
          <div className="mt-8 py-5 border-y border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-base font-semibold"
                style={{ background: "var(--paper-deep)", color: "var(--ink)" }}
              >
                {authorName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                  {authorHref ? (
                    <a href={authorHref} className="truncate hover:text-[var(--oxford)] transition-colors">
                      {authorName}
                    </a>
                  ) : (
                    <span className="truncate">{authorName}</span>
                  )}
                  {isFacultyAuthor && (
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
                <div className="text-xs text-[var(--ink-soft)] truncate">
                  {post.institution ?? "InsightNest Scholar"} · {post.authorFollowerCount} follower
                  {post.authorFollowerCount === 1 ? "" : "s"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {post.author && !isSelfAuthor && (
                <button
                  type="button"
                  disabled={followPending}
                  onClick={handleToggleFollow}
                  aria-pressed={post.followingAuthor}
                  className="rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.97]"
                  style={{
                    background: post.followingAuthor ? "var(--paper-deep)" : "var(--ink)",
                    color: post.followingAuthor ? "var(--ink)" : "var(--paper)",
                    opacity: followPending ? 0.6 : 1,
                  }}
                >
                  {post.followingAuthor ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                      Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                      Follow
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                disabled={likePending}
                onClick={handleToggleLike}
                aria-pressed={post.likedByMe}
                className="rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 tabular transition-all active:scale-[0.97]"
                style={{
                  background: post.likedByMe
                    ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                    : "var(--paper-raised)",
                  color: post.likedByMe ? "var(--oxford)" : "var(--ink-soft)",
                  boxShadow: post.likedByMe
                    ? "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 35%, transparent)"
                    : "inset 0 0 0 1px var(--rule-strong)",
                  opacity: likePending ? 0.6 : 1,
                }}
              >
                <Heart
                  className="h-3.5 w-3.5"
                  strokeWidth={1.65}
                  fill={post.likedByMe ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                {post.likedByMe ? "Liked" : "Like"} · {post.likesCount}
              </button>
            </div>
          </div>
        </motion.header>

        {/* Serene Formatted Article Prose */}
        <div className="mt-10 max-w-[65ch]">
          <MarkdownArticle content={post.bodyMarkdown} />
        </div>

        {/* Quiet Tags & End-of-Article Appreciation */}
        <div className="mt-12 pt-6 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <a
                key={tag}
                href={`#/blogs?tag=${encodeURIComponent(tag)}`}
                className="rounded-full px-3.5 py-1.5 text-xs font-medium bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
              >
                #{tag}
              </a>
            ))}
          </div>

          <button
            type="button"
            disabled={likePending}
            onClick={handleToggleLike}
            aria-pressed={post.likedByMe}
            className="rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 tabular transition-all active:scale-[0.97]"
            style={{
              background: post.likedByMe
                ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                : "var(--paper-raised)",
              color: post.likedByMe ? "var(--oxford)" : "var(--ink-soft)",
              boxShadow: post.likedByMe
                ? "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 35%, transparent)"
                : "inset 0 0 0 1px var(--rule-strong)",
            }}
          >
            <Heart
              className="h-3.5 w-3.5"
              strokeWidth={1.65}
              fill={post.likedByMe ? "currentColor" : "none"}
              aria-hidden="true"
            />
            {post.likesCount} {post.likesCount === 1 ? "like" : "likes"}
          </button>
        </div>

        {/* Subtle Linked Project / Funding CTA Cards */}
        {(post.linkedProjectId || post.linkedCampaignId) && (
          <section className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {post.linkedProjectId && (
              <a href={`#/research/${post.linkedProjectId}`} className="block group">
                <BezelCard interactive innerClassName="p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)]">
                      <FlaskConical className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                      Linked research project
                    </div>
                    <h3 className="mt-2 text-base font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--oxford)] transition-colors">
                      {post.linkedProjectTitle ?? `Explore Research Project #${post.linkedProjectId}`}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)]">
                    View lab &amp; open roles
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                  </span>
                </BezelCard>
              </a>
            )}

            {post.linkedCampaignId && (
              <a href={`#/funding/${post.linkedCampaignId}`} className="block group">
                <BezelCard interactive innerClassName="p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)]">
                      <HeartHandshake className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                      Linked funding campaign
                    </div>
                    <h3 className="mt-2 text-base font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--oxford)] transition-colors">
                      {post.linkedCampaignTitle ?? `Back Research Campaign #${post.linkedCampaignId}`}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)]">
                    Inspect disclosure &amp; fund
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                  </span>
                </BezelCard>
              </a>
            )}
          </section>
        )}

        {/* Tidy Comment Section */}
        <section className="mt-14 pt-10 border-t border-[var(--rule)]">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">Discussion</h2>
            <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-[var(--paper-deep)] text-[var(--ink-soft)] tabular">
              {comments.length}
            </span>
          </div>

          {/* Comment Composer */}
          <div className="mt-6">
            {session.signedIn ? (
              <BezelCard innerClassName="p-5 sm:p-6">
                <form onSubmit={handlePostComment} className="space-y-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="blog-comment" className="text-sm font-medium text-[var(--ink)]">
                      Add a comment
                    </label>
                    <span className="text-xs text-[var(--ink-faint)]">
                      Posting as {session.name}
                    </span>
                  </div>
                  <textarea
                    id="blog-comment"
                    rows={3}
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Share a methodological question, replication note, or follow-up resource..."
                    className="w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] p-3.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
                  />
                  {commentError && (
                    <div role="alert" className="text-xs font-medium text-[var(--oxblood)]">
                      {commentError}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <PillButton
                      type="submit"
                      variant="accent"
                      withIcon={false}
                      disabled={commentPending || !commentBody.trim()}
                    >
                      {commentPending ? "Posting..." : "Post comment"}
                    </PillButton>
                  </div>
                </form>
              </BezelCard>
            ) : (
              <BezelCard innerClassName="p-6 text-center">
                <MessageSquare
                  className="h-5 w-5 mx-auto text-[var(--oxford)]"
                  strokeWidth={1.65}
                  aria-hidden="true"
                />
                <p className="mt-2.5 text-sm text-[var(--ink-soft)]">
                  Sign in to leave a comment or follow {authorName}.
                </p>
                <div className="mt-4 flex justify-center">
                  <PillLink href={`#/login?next=/blogs/${id}`} variant="primary">
                    Sign in to join discussion
                  </PillLink>
                </div>
              </BezelCard>
            )}
          </div>

          {/* Comments List */}
          {comments.length === 0 ? (
            <p className="mt-8 text-sm text-[var(--ink-soft)]">
              No comments yet. Start a peer discussion on this article.
            </p>
          ) : (
            <ul className="mt-8 divide-y divide-[var(--rule)]">
              {comments.map((comment) => {
                const isFac = Boolean(comment.author?.roles?.includes("FACULTY"));
                const name = comment.author?.fullName ?? "Scholar";
                return (
                  <li key={comment.id} className="py-5 first:pt-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold"
                          style={{ background: "var(--paper-deep)", color: "var(--ink)" }}
                        >
                          {name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm font-semibold text-[var(--ink)] truncate">{name}</span>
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
                      <span className="text-xs text-[var(--ink-faint)] shrink-0">
                        {fmtDate(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2.5 pl-10.5 text-[15px] leading-relaxed text-[var(--ink)]">
                      {comment.body}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </article>
    </main>
  );
}

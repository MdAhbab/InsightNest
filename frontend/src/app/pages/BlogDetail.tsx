import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import {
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
import { DataList, DetailShell, H2 } from "../components/DetailShell";
import { useToast } from "../components/Toast";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

/** Safe inline Markdown formatter: **bold**, *italic*, `code`. */
function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 text-[0.88em] bg-[var(--paper-deep)]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

/** Lightweight safe Markdown block renderer for long-form academic articles. */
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
        <h3 key={`h3-${i}`} className="serif pt-3 !text-xl" style={{ color: "var(--ink)" }}>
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
          className="serif pt-4 pb-2 border-b border-[var(--rule)] !text-2xl"
          style={{ color: "var(--ink)" }}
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
        <ul key={`ul-${i}`} className="list-disc pl-6 space-y-2 text-[1.02rem] leading-relaxed">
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
        <ol key={`ol-${i}`} className="list-decimal pl-6 space-y-2 text-[1.02rem] leading-relaxed">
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
      <p key={`p-${i}`} className="text-[1.04rem] leading-[1.78]" style={{ color: "var(--ink)" }}>
        {renderInline(paraLines.join(" "))}
      </p>
    );
  }

  return <div className="space-y-4">{blocks}</div>;
}

export default function BlogDetail() {
  const { params } = useRouter();
  const { session } = useSession();
  const toast = useToast();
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
          ? `Now following ${post.author.fullName}.`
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
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-36 pb-32">
        <div className="space-y-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-5 rounded bg-[var(--rule-strong)] opacity-45"
              style={{ width: `${80 - i * 9}%` }}
            />
          ))}
        </div>
      </main>
    );
  }

  if (error || !post) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-36 pb-32">
        <a href="#/blogs" className="mono inline-flex items-center gap-2" style={{ color: "var(--ink-soft)" }}>
          <span style={{ color: "var(--gold)" }}>←</span> Academic Blogs &amp; Community
        </a>
        <div className="mt-16 text-center">
          <div className="mono" style={{ color: error?.status === 404 ? "var(--gold)" : "var(--oxblood)" }}>
            {error?.status === 404 ? "404 — NOT FOUND" : "ERROR"}
          </div>
          <h1 className="serif mt-4 !text-3xl">{error?.message ?? "Article not found."}</h1>
          <a href="#/blogs" className="btn-ink mt-6 inline-flex">
            <span>Return to academic blogs</span>
          </a>
        </div>
      </main>
    );
  }

  const isSelfAuthor = session.signedIn && session.user?.id === post.author?.id;
  const authorHref = post.author?.roles?.includes("FACULTY")
    ? `#/faculty/${post.author.id}`
    : post.author
    ? `#/profile/${post.author.id}`
    : undefined;

  return (
    <DetailShell
      back={{ href: "#/blogs", label: "Academic Blogs & Lab Notes" }}
      index={blogCategoryLabel(post.category).toUpperCase()}
      kicker={`${post.institution ?? "INSIGHTNEST COMMUNITY"} · ${post.readMinutes} MIN READ`}
      meta={fmtDate(post.createdAt)}
      title={post.title}
      lede={post.summary}
      body={
        <>
          {/* Long-form Article Container */}
          <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-6 sm:p-8 md:p-10">
            <MarkdownArticle content={post.bodyMarkdown} />

            {/* Tags + Action Bar */}
            <div className="mt-10 pt-6 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <a
                    key={tag}
                    href={`#/blogs?tag=${encodeURIComponent(tag)}`}
                    className="px-2.5 py-1 text-xs bg-[var(--paper-deep)] hover:text-[var(--gold)] transition-colors"
                    style={{ color: "var(--ink-soft)" }}
                  >
                    #{tag}
                  </a>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={likePending}
                  onClick={handleToggleLike}
                  className="px-4 py-2 border text-xs mono inline-flex items-center gap-2 tabular transition-colors"
                  style={{
                    borderColor: post.likedByMe ? "var(--oxblood)" : "var(--rule-strong)",
                    color: post.likedByMe ? "var(--oxblood)" : "var(--ink)",
                    background: post.likedByMe
                      ? "color-mix(in srgb, var(--oxblood) 8%, transparent)"
                      : "transparent",
                  }}
                >
                  <Heart
                    className="h-4 w-4"
                    fill={post.likedByMe ? "currentColor" : "none"}
                    aria-hidden="true"
                  />
                  {post.likedByMe ? "LIKED" : "APPRECIATE"} · {post.likesCount}
                </button>
              </div>
            </div>
          </div>

          {/* Linked Research Project & Funding Campaign CTA Cards */}
          {(post.linkedProjectId || post.linkedCampaignId) && (
            <section className="grid sm:grid-cols-2 gap-4">
              {post.linkedProjectId && (
                <a
                  href={`#/research/${post.linkedProjectId}`}
                  className="p-5 border border-[var(--rule-strong)] bg-[var(--paper-raised)] hover:border-[var(--oxford)] transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="mono text-[10px] flex items-center gap-1.5" style={{ color: "var(--oxford)" }}>
                      <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                      LINKED RESEARCH PROJECT
                    </div>
                    <h3 className="serif text-lg mt-2">
                      {post.linkedProjectTitle ?? `Explore Research Project #${post.linkedProjectId}`}
                    </h3>
                  </div>
                  <span className="text-xs font-semibold inline-flex items-center gap-1" style={{ color: "var(--oxford)" }}>
                    View lab &amp; open roles <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </a>
              )}

              {post.linkedCampaignId && (
                <a
                  href={`#/funding/${post.linkedCampaignId}`}
                  className="p-5 border border-[var(--rule-strong)] bg-[var(--paper-raised)] hover:border-[var(--gold)] transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="mono text-[10px] flex items-center gap-1.5" style={{ color: "var(--gold)" }}>
                      <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                      LINKED FUNDING CAMPAIGN
                    </div>
                    <h3 className="serif text-lg mt-2">
                      {post.linkedCampaignTitle ?? `Back Research Campaign #${post.linkedCampaignId}`}
                    </h3>
                  </div>
                  <span className="text-xs font-semibold inline-flex items-center gap-1" style={{ color: "var(--gold)" }}>
                    Inspect disclosure &amp; fund <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </a>
              )}
            </section>
          )}

          {/* Live Comment Thread */}
          <section className="space-y-5">
            <H2 index="02">Scholarly Discussion ({comments.length})</H2>

            {comments.length === 0 ? (
              <div className="p-6 border border-dashed border-[var(--rule)] text-sm" style={{ color: "var(--ink-soft)" }}>
                No comments yet. Start a peer discussion on this note.
              </div>
            ) : (
              <ul className="space-y-4">
                {comments.map((c) => {
                  const isFac = !!c.author?.roles?.includes("FACULTY");
                  return (
                    <li
                      key={c.id}
                      className="p-5 border"
                      style={{
                        borderColor: "var(--rule)",
                        background: isFac
                          ? "color-mix(in srgb, var(--gold) 6%, var(--paper-raised))"
                          : "var(--paper-raised)",
                      }}
                    >
                      <div className="flex items-baseline justify-between gap-2 mono text-[10px]">
                        <span>
                          <span style={{ color: isFac ? "var(--gold)" : "var(--ink)" }}>
                            {c.author?.fullName ?? "Scholar"}
                          </span>
                          {isFac && " · FACULTY"}
                        </span>
                        <span style={{ color: "var(--ink-faint)" }}>{fmtDate(c.createdAt)}</span>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed">{c.body}</p>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Comment Composer */}
            {session.signedIn ? (
              <form
                onSubmit={handlePostComment}
                className="p-5 border border-[var(--rule-strong)] bg-[var(--paper-raised)] space-y-4"
              >
                <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
                  ADD TO THE DISCUSSION · AS {session.name.toUpperCase()}
                </div>
                <textarea
                  rows={4}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Share a methodological question, replication observation, or follow-up resource…"
                  className="w-full border border-[var(--rule)] bg-[var(--paper)] p-3.5 text-sm outline-none focus:border-[var(--gold)]"
                />
                {commentError && (
                  <div className="mono text-[10px]" style={{ color: "var(--oxblood)" }}>
                    {commentError}
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={commentPending || !commentBody.trim()}
                    className="btn-ink btn-gold"
                    style={{ opacity: commentPending || !commentBody.trim() ? 0.6 : 1 }}
                  >
                    <span>{commentPending ? "Posting…" : "Post Comment"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-6 border border-[var(--rule-strong)] bg-[var(--paper-raised)] text-center">
                <MessageSquare className="h-6 w-6 mx-auto text-[var(--gold)]" aria-hidden="true" />
                <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
                  Sign in to leave a comment or follow {post.author?.fullName ?? "the author"}.
                </p>
                <a href={`#/login?next=/blogs/${id}`} className="btn-ink btn-gold mt-4 inline-flex">
                  <span>Sign in to join discussion</span>
                </a>
              </div>
            )}
          </section>
        </>
      }
      rail={
        <>
          {/* Author Profile & Follow Card */}
          <div className="border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-6 space-y-4">
            <div className="mono text-[10px]" style={{ color: "var(--gold)" }}>
              AUTHOR
            </div>
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 shrink-0 border border-[var(--rule-strong)] flex items-center justify-center serif text-xl">
                {post.author?.fullName?.charAt(0) ?? "?"}
              </div>
              <div className="min-w-0">
                <div className="serif text-lg truncate">{post.author?.fullName ?? "Researcher"}</div>
                <div className="text-xs truncate" style={{ color: "var(--ink-soft)" }}>
                  {post.institution ?? "InsightNest Community"}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--rule)]">
              <span style={{ color: "var(--ink-soft)" }}>Followers</span>
              <span className="mono tabular font-semibold">{post.authorFollowerCount}</span>
            </div>

            {post.author && !isSelfAuthor && (
              <button
                type="button"
                disabled={followPending}
                onClick={handleToggleFollow}
                className={"btn-ink w-full justify-center " + (post.followingAuthor ? "btn-ghost" : "btn-gold")}
              >
                <span className="inline-flex items-center gap-2">
                  {post.followingAuthor ? (
                    <>
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      Following Author
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Follow Author
                    </>
                  )}
                </span>
              </button>
            )}

            {authorHref && (
              <a
                href={authorHref}
                className="block text-center text-xs underline underline-offset-4 hover:text-[var(--gold)]"
                style={{ color: "var(--ink-soft)" }}
              >
                View full academic profile →
              </a>
            )}
          </div>

          {/* Article Metadata Card */}
          <div className="border border-[var(--rule)] bg-[var(--paper-raised)] p-6 space-y-4">
            <div className="mono text-[10px]" style={{ color: "var(--ink-faint)" }}>
              ARTICLE LEDGER
            </div>
            <DataList
              rows={[
                { k: "CATEGORY", v: blogCategoryLabel(post.category) },
                {
                  k: "READ TIME",
                  v: (
                    <span className="inline-flex items-center gap-1 tabular">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {post.readMinutes} min
                    </span>
                  ),
                },
                { k: "PUBLISHED", v: fmtDate(post.createdAt) },
                { k: "LIKES", v: <span className="tabular">{post.likesCount}</span> },
                { k: "COMMENTS", v: <span className="tabular">{comments.length}</span> },
              ]}
            />
          </div>
        </>
      }
    />
  );
}

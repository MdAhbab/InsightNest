import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Compass,
  FlaskConical,
  Heart,
  HeartHandshake,
  MessageSquare,
  PenSquare,
  Search,
  Sparkles,
  Tag,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  BlogCategory,
  BlogPostDto,
  CommunityNetworkDto,
  SuggestedPersonDto,
  blogCategoryLabel,
  blogsCreate,
  blogsList,
  blogsToggleLike,
  communityFollow,
  communityNetwork,
  communityUnfollow,
} from "../api/communityApi";
import { ActionDrawer, DField, DGrid, DSection } from "../components/ActionDrawer";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

const CATEGORIES: { value: "ALL" | BlogCategory; label: string }[] = [
  { value: "ALL", label: "All Notes" },
  { value: "RESEARCH_NOTE", label: "Research Note" },
  { value: "METHODOLOGY", label: "Methodology" },
  { value: "LAB_STORY", label: "Lab Story" },
  { value: "CAREER_GUIDE", label: "Career Guide" },
  { value: "OPEN_SCIENCE", label: "Open Science" },
];

function categoryAccent(cat: BlogCategory): string {
  switch (cat) {
    case "OPEN_SCIENCE":
      return "var(--moss)";
    case "METHODOLOGY":
      return "var(--oxford)";
    case "CAREER_GUIDE":
      return "var(--gold)";
    case "LAB_STORY":
      return "var(--oxblood)";
    default:
      return "var(--ink-soft)";
  }
}

export default function Blogs() {
  const { query: routeQuery } = useRouter();
  const { session } = useSession();
  const toast = useToast();

  const [query, setQuery] = useState(routeQuery.get("q") ?? "");
  const debouncedQuery = useDebouncedValue(query, 240);
  const [category, setCategory] = useState<"ALL" | BlogCategory>("ALL");
  const [activeTag, setActiveTag] = useState(routeQuery.get("tag") ?? "");

  const [posts, setPosts] = useState<BlogPostDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [network, setNetwork] = useState<CommunityNetworkDto | null>(null);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [followBusyIds, setFollowBusyIds] = useState<Record<number, boolean>>({});
  const [likeBusyIds, setLikeBusyIds] = useState<Record<number, boolean>>({});

  // Publish Note / Blog drawer state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composePending, setComposePending] = useState(false);
  const [composeError, setComposeError] = useState("");
  const [title, setTitle] = useState("");
  const [postCategory, setPostCategory] = useState<BlogCategory>("RESEARCH_NOTE");
  const [institution, setInstitution] = useState("");
  const [summary, setSummary] = useState("");
  const [tags, setTags] = useState("");
  const [bodyMarkdown, setBodyMarkdown] = useState("");
  const [linkedProjectId, setLinkedProjectId] = useState("");
  const [linkedCampaignId, setLinkedCampaignId] = useState("");

  const loadBlogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await blogsList({
        q: debouncedQuery,
        category,
        tag: activeTag || undefined,
      });
      setPosts(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load academic blogs.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, category, activeTag]);

  const loadNetwork = useCallback(async () => {
    setNetworkLoading(true);
    try {
      const data = await communityNetwork();
      setNetwork(data);
    } catch {
      // Keep sidebar gracefully non-fatal
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBlogs();
  }, [loadBlogs]);

  useEffect(() => {
    loadNetwork();
  }, [loadNetwork, session.signedIn]);

  const estReadMinutes = useMemo(() => {
    const words = bodyMarkdown.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 200));
  }, [bodyMarkdown]);

  const handleToggleLike = async (post: BlogPostDto) => {
    if (!session.signedIn) {
      window.location.hash = "#/login?next=/blogs";
      return;
    }
    if (likeBusyIds[post.id]) return;
    setLikeBusyIds((prev) => ({ ...prev, [post.id]: true }));
    try {
      const res = await blogsToggleLike(post.id);
      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id ? { ...item, likedByMe: res.liked, likesCount: res.likesCount } : item
        )
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update like.", "err");
    } finally {
      setLikeBusyIds((prev) => ({ ...prev, [post.id]: false }));
    }
  };

  const handleToggleFollow = async (person: SuggestedPersonDto) => {
    if (!session.signedIn) {
      window.location.hash = "#/login?next=/blogs";
      return;
    }
    if (followBusyIds[person.userId]) return;
    setFollowBusyIds((prev) => ({ ...prev, [person.userId]: true }));
    try {
      const res = person.following
        ? await communityUnfollow(person.userId)
        : await communityFollow(person.userId);
      setNetwork((prev) => {
        if (!prev) return prev;
        const delta = res.following ? 1 : -1;
        return {
          ...prev,
          followingCount: Math.max(0, prev.followingCount + delta),
          suggestedPeople: prev.suggestedPeople.map((p) =>
            p.userId === person.userId
              ? { ...p, following: res.following, followerCount: res.followerCount }
              : p
          ),
        };
      });
      setPosts((prev) =>
        prev.map((post) =>
          post.author?.id === person.userId
            ? { ...post, followingAuthor: res.following, authorFollowerCount: res.followerCount }
            : post
        )
      );
      toast(
        res.following ? `Following ${person.fullName}.` : `Unfollowed ${person.fullName}.`,
        res.following ? "ok" : "info"
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not update follow status.", "err");
    } finally {
      setFollowBusyIds((prev) => ({ ...prev, [person.userId]: false }));
    }
  };

  const handlePublish = async () => {
    if (!title.trim() || !summary.trim() || !bodyMarkdown.trim()) {
      setComposeError("Title, summary, and article body are required.");
      return;
    }
    setComposePending(true);
    setComposeError("");
    try {
      const created = await blogsCreate({
        title: title.trim(),
        summary: summary.trim(),
        bodyMarkdown: bodyMarkdown.trim(),
        category: postCategory,
        tags: tags.trim() || undefined,
        institution: institution.trim() || undefined,
        linkedProjectId: linkedProjectId.trim() ? Number(linkedProjectId) : null,
        linkedCampaignId: linkedCampaignId.trim() ? Number(linkedCampaignId) : null,
      });
      toast("Academic note published to the community feed.", "ok");
      setComposeOpen(false);
      setTitle("");
      setSummary("");
      setTags("");
      setBodyMarkdown("");
      setLinkedProjectId("");
      setLinkedCampaignId("");
      loadBlogs();
      window.location.hash = `#/blogs/${created.id}`;
    } catch (e) {
      setComposeError(e instanceof ApiError ? e.message : "Failed to publish blog post.");
    } finally {
      setComposePending(false);
    }
  };

  const resetFilters = () => {
    setQuery("");
    setCategory("ALL");
    setActiveTag("");
  };

  return (
    <main className="pb-24">
      <PageIntro
        index="06"
        kicker="ACADEMIC BLOGS & COMMUNITY NETWORK"
        title={
          <>
            Lab notes, methods &amp; <em>scholarly dispatches.</em>
          </>
        }
        lede="Read candid field reports, reproducible ML checklists, and grad-school guides written by InsightNest faculty and researchers — and follow collaborators across active research circles."
        meta={loading ? "LOADING…" : `${posts.length} PUBLISHED NOTES`}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10">
        {/* Top Action & Filter Strip */}
        <div className="pb-6 border-b border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Blog category filters">
            {CATEGORIES.map((c) => {
              const active = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className="px-3.5 py-2 text-xs mono border transition-colors"
                  style={{
                    borderColor: active ? "var(--ink)" : "var(--rule-strong)",
                    background: active ? "var(--ink)" : "var(--paper-raised)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                  }}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#/forums"
              className="mono text-xs underline underline-offset-4 hover:text-[var(--gold)]"
              style={{ color: "var(--ink-soft)" }}
            >
              Q&amp;A Forums →
            </a>
            {session.signedIn ? (
              <button type="button" onClick={() => setComposeOpen(true)} className="btn-ink btn-gold">
                <span className="inline-flex items-center gap-2">
                  <PenSquare className="h-4 w-4" aria-hidden="true" />
                  Publish Note / Blog
                </span>
              </button>
            ) : (
              <a href="#/login?next=/blogs" className="btn-ink btn-gold">
                <span>Sign in to publish</span>
              </a>
            )}
          </div>
        </div>

        {/* Two-Column Editorial Layout */}
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Left Main Feed */}
          <div className="min-w-0 space-y-6">
            {/* Search & active tag filter */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[240px] flex items-center gap-2.5 border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 min-h-11">
                <Search className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                <input
                  aria-label="Search blogs and lab notes"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search articles, methods, tags, or authors…"
                  className="w-full text-sm outline-none bg-transparent py-2"
                />
              </div>

              {activeTag && (
                <button
                  type="button"
                  onClick={() => setActiveTag("")}
                  className="min-h-11 px-3.5 border border-[var(--gold)] text-xs mono inline-flex items-center gap-2"
                  style={{
                    color: "var(--gold)",
                    background: "color-mix(in srgb, var(--gold) 8%, var(--paper-raised))",
                  }}
                >
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  #{activeTag}
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {(query || category !== "ALL" || activeTag) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-11 px-3 text-xs mono underline"
                  style={{ color: "var(--ink-soft)" }}
                >
                  Reset
                </button>
              )}
            </div>

            {/* Feed Items */}
            {loading ? (
              <div className="space-y-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-52 border border-[var(--rule)] bg-[var(--paper-raised)] p-6 motion-safe:animate-pulse"
                  >
                    <div className="h-3.5 w-1/4 bg-[var(--paper-deep)]" />
                    <div className="mt-4 h-7 w-3/4 bg-[var(--paper-deep)]" />
                    <div className="mt-4 h-16 bg-[var(--paper-deep)]" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="border border-dashed border-[var(--rule-strong)] p-10 text-center" role="alert">
                <div className="mono" style={{ color: "var(--oxblood)" }}>
                  FEED UNAVAILABLE
                </div>
                <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
                  {error}
                </p>
                <button onClick={loadBlogs} className="btn-ink mt-5">
                  <span>Retry</span>
                </button>
              </div>
            ) : posts.length === 0 ? (
              <div className="border border-dashed border-[var(--rule-strong)] bg-[var(--paper-raised)] p-12 text-center">
                <BookOpen className="h-8 w-8 mx-auto text-[var(--gold)]" aria-hidden="true" />
                <h2 className="serif mt-4 !text-2xl">No academic notes match your filters.</h2>
                <p className="mt-2 text-sm" style={{ color: "var(--ink-soft)" }}>
                  Try broadening your search or clearing the active tag filter.
                </p>
                <button onClick={resetFilters} className="btn-ink mt-6">
                  <span>Show all notes</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {posts.map((post) => {
                  const accent = categoryAccent(post.category);
                  const authorHref = post.author?.roles?.includes("FACULTY")
                    ? `#/faculty/${post.author.id}`
                    : post.author
                    ? `#/profile/${post.author.id}`
                    : undefined;
                  return (
                    <article
                      key={post.id}
                      className="rounded border border-[var(--rule)] bg-[var(--paper-raised)] p-6 transition-colors hover:border-[var(--rule-strong)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className="mono text-[10px] px-2 py-0.5 border"
                            style={{ borderColor: accent, color: accent }}
                          >
                            {blogCategoryLabel(post.category)}
                          </span>
                          <span className="mono text-[10px] inline-flex items-center gap-1" style={{ color: "var(--ink-soft)" }}>
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {post.readMinutes} MIN READ
                          </span>
                          <span className="mono text-[10px]" style={{ color: "var(--ink-faint)" }}>
                            {fmtDate(post.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {post.linkedProjectId && (
                            <a
                              href={`#/research/${post.linkedProjectId}`}
                              className="mono text-[9px] px-2 py-0.5 bg-[var(--paper-deep)] inline-flex items-center gap-1 hover:text-[var(--gold)]"
                            >
                              <FlaskConical className="h-3 w-3" aria-hidden="true" />
                              PROJECT
                            </a>
                          )}
                          {post.linkedCampaignId && (
                            <a
                              href={`#/funding/${post.linkedCampaignId}`}
                              className="mono text-[9px] px-2 py-0.5 bg-[var(--paper-deep)] inline-flex items-center gap-1 hover:text-[var(--gold)]"
                            >
                              <HeartHandshake className="h-3 w-3" aria-hidden="true" />
                              FUNDED LAB
                            </a>
                          )}
                        </div>
                      </div>

                      <h2 className="serif mt-3.5 !text-2xl !leading-snug">
                        <a href={`#/blogs/${post.id}`} className="hover:text-[var(--gold)] transition-colors">
                          {post.title}
                        </a>
                      </h2>

                      <p className="mt-2.5 text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                        {post.summary}
                      </p>

                      {post.tags.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {post.tags.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setActiveTag(t)}
                              className="px-2.5 py-1 text-[11px] bg-[var(--paper-deep)] hover:text-[var(--gold)] transition-colors"
                              style={{ color: activeTag.toLowerCase() === t.toLowerCase() ? "var(--gold)" : "var(--ink-soft)" }}
                            >
                              #{t}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="mt-5 pt-4 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-9 w-9 shrink-0 border border-[var(--rule-strong)] flex items-center justify-center serif text-sm">
                            {post.author?.fullName?.charAt(0) ?? "?"}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold flex items-center gap-2 flex-wrap">
                              {authorHref ? (
                                <a href={authorHref} className="hover:underline">
                                  {post.author?.fullName ?? "Researcher"}
                                </a>
                              ) : (
                                <span>{post.author?.fullName ?? "Researcher"}</span>
                              )}
                              {post.author?.roles?.includes("FACULTY") && (
                                <span className="mono text-[9px]" style={{ color: "var(--gold)" }}>
                                  FACULTY
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: "var(--ink-soft)" }}>
                              {post.institution ?? "InsightNest Scholar"} · {post.authorFollowerCount} follower
                              {post.authorFollowerCount === 1 ? "" : "s"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={!!likeBusyIds[post.id]}
                            onClick={() => handleToggleLike(post)}
                            className="px-3 py-1.5 border text-xs inline-flex items-center gap-1.5 tabular transition-colors"
                            style={{
                              borderColor: post.likedByMe ? "var(--oxblood)" : "var(--rule-strong)",
                              color: post.likedByMe ? "var(--oxblood)" : "var(--ink-soft)",
                              background: post.likedByMe
                                ? "color-mix(in srgb, var(--oxblood) 8%, transparent)"
                                : "transparent",
                            }}
                          >
                            <Heart
                              className="h-3.5 w-3.5"
                              fill={post.likedByMe ? "currentColor" : "none"}
                              aria-hidden="true"
                            />
                            {post.likesCount}
                          </button>

                          <a
                            href={`#/blogs/${post.id}`}
                            className="px-3 py-1.5 border border-[var(--rule)] text-xs inline-flex items-center gap-1.5 tabular"
                            style={{ color: "var(--ink-soft)" }}
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            {post.commentsCount}
                          </a>

                          <a
                            href={`#/blogs/${post.id}`}
                            className="text-xs font-semibold inline-flex items-center gap-1 hover:text-[var(--gold)] transition-colors"
                          >
                            Read <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Sidebar: Academic Community Network */}
          <aside className="min-w-0 space-y-6 lg:sticky lg:top-24">
            {/* Caller Network Summary */}
            <div className="border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-5">
              <div className="mono text-[10px] flex items-center gap-1.5" style={{ color: "var(--gold)" }}>
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                ACADEMIC COMMUNITY NETWORK
              </div>
              {session.signedIn ? (
                <div className="mt-3 grid grid-cols-2 gap-3 pt-3 border-t border-[var(--rule)]">
                  <div>
                    <div className="serif text-2xl tabular">{network?.followingCount ?? 0}</div>
                    <div className="mono text-[10px]">FOLLOWING</div>
                  </div>
                  <div>
                    <div className="serif text-2xl tabular">{network?.followerCount ?? 0}</div>
                    <div className="mono text-[10px]">FOLLOWERS</div>
                  </div>
                </div>
              ) : (
                <p className="mt-2.5 text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Follow principal investigators and fellow graduate scholars to track new lab notes and research openings.
                </p>
              )}
            </div>

            {/* Researchers & Collaborators to Follow */}
            <section className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)]">
                <h2 className="serif !text-lg">Researchers &amp; Collaborators</h2>
                <span className="mono text-[10px]">FOLLOW</span>
              </div>

              {networkLoading ? (
                <div className="py-6 mono text-center text-[10px]">LOADING NETWORK…</div>
              ) : !network || network.suggestedPeople.length === 0 ? (
                <p className="py-5 text-xs" style={{ color: "var(--ink-soft)" }}>
                  No suggested researchers found yet.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--rule)]">
                  {network.suggestedPeople.slice(0, 7).map((p) => {
                    const isFaculty = p.roles.includes("FACULTY");
                    const profileHref = isFaculty ? `#/faculty/${p.userId}` : `#/profile/${p.userId}`;
                    return (
                      <li key={p.userId} className="py-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="h-9 w-9 shrink-0 border border-[var(--rule-strong)] flex items-center justify-center serif text-sm">
                              {p.fullName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <a
                                href={profileHref}
                                className="text-sm font-semibold block truncate hover:text-[var(--gold)] transition-colors"
                              >
                                {p.fullName}
                              </a>
                              <div className="text-[11px] truncate" style={{ color: "var(--ink-soft)" }}>
                                {p.department}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!!followBusyIds[p.userId]}
                            onClick={() => handleToggleFollow(p)}
                            className="px-2.5 py-1.5 border text-[10px] mono inline-flex items-center gap-1 shrink-0 transition-colors"
                            style={{
                              borderColor: p.following ? "var(--moss)" : "var(--rule-strong)",
                              background: p.following
                                ? "color-mix(in srgb, var(--moss) 12%, transparent)"
                                : "transparent",
                              color: p.following ? "var(--moss)" : "var(--ink)",
                            }}
                          >
                            {p.following ? (
                              <>
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                Following
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3 w-3" aria-hidden="true" />
                                Follow
                              </>
                            )}
                          </button>
                        </div>

                        <p className="text-xs line-clamp-2" style={{ color: "var(--ink-soft)" }}>
                          {p.headline}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-[10px]">
                          {p.openToCollaborate && (
                            <span
                              className="mono px-1.5 py-0.5 border"
                              style={{ borderColor: "var(--moss)", color: "var(--moss)" }}
                            >
                              OPEN TO COLLABORATE
                            </span>
                          )}
                          <span className="mono tabular" style={{ color: "var(--ink-faint)" }}>
                            {p.followerCount} followers
                          </span>
                          {p.projectCount > 0 && (
                            <span className="mono tabular" style={{ color: "var(--ink-faint)" }}>
                              · {p.projectCount} lab{p.projectCount === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Active Research Circles */}
            <section className="border border-[var(--rule)] bg-[var(--paper-raised)] p-5">
              <div className="flex items-center gap-2 pb-3 border-b border-[var(--rule)]">
                <Compass className="h-4 w-4 text-[var(--gold)] shrink-0" aria-hidden="true" />
                <h2 className="serif !text-lg">Active Research Circles</h2>
              </div>

              <div className="mt-3 space-y-3">
                {(network?.activeCircles ?? []).map((circle) => (
                  <button
                    key={circle.name}
                    type="button"
                    onClick={() => setActiveTag(circle.topic)}
                    className="w-full text-left p-3.5 border border-[var(--rule)] hover:border-[var(--gold)] transition-colors bg-[var(--paper)]"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold">{circle.name}</span>
                      <span className="mono text-[10px] tabular" style={{ color: "var(--gold)" }}>
                        {circle.membersCount} SCHOLARS
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                      {circle.description}
                    </p>
                    <div className="mt-2 mono text-[9px] inline-flex items-center gap-1" style={{ color: "var(--oxford)" }}>
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      FILTER BY #{circle.topic.toUpperCase()}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </section>

      {/* Publish Note / Blog ActionDrawer */}
      <ActionDrawer
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        kicker="ACADEMIC PUBLISHING · COMMUNITY DISPATCH"
        title="Publish a Research Note or Blog"
        footer={
          <>
            <button type="button" onClick={() => setComposeOpen(false)} className="btn-ink btn-ghost">
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={composePending}
              className="btn-ink btn-gold"
              style={{ opacity: composePending ? 0.65 : 1 }}
            >
              <span>{composePending ? "Publishing…" : `Publish (${estReadMinutes} min read)`}</span>
            </button>
          </>
        }
      >
        {composeError && (
          <div
            className="mb-6 p-3.5 border text-xs mono"
            style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
          >
            {composeError}
          </div>
        )}

        <DSection index="01" title="Headline & Metadata">
          <DField
            label="Title *"
            value={title}
            onChange={setTitle}
            placeholder="e.g. Lessons from Calibrating Field Sensors During Monsoon"
          />
          <DGrid>
            <div className="field-underline has-value">
              <label>Category</label>
              <select
                value={postCategory}
                onChange={(e) => setPostCategory(e.target.value as BlogCategory)}
              >
                {CATEGORIES.filter((c) => c.value !== "ALL").map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <DField
              label="Institution / Lab (optional)"
              value={institution}
              onChange={setInstitution}
              placeholder="e.g. BUET · Climate Lab"
            />
          </DGrid>
          <DField
            label="Short Summary *"
            value={summary}
            onChange={setSummary}
            placeholder="2-sentence executive preview shown on the community feed."
          />
          <DField
            label="Tags (comma-separated)"
            value={tags}
            onChange={setTags}
            placeholder="e.g. ml, climate, open-science, grad-school"
          />
        </DSection>

        <DSection index="02" title={`Article Body (Markdown · ~${estReadMinutes} min read)`}>
          <DField
            label="Body Markdown *"
            value={bodyMarkdown}
            onChange={setBodyMarkdown}
            textarea
            placeholder="Use ## headings, bullet points (- item), **bold** emphasis, and concrete takeaways…"
          />
        </DSection>

        <DSection index="03" title="Optional Cross-Links">
          <DGrid>
            <DField
              label="Linked Research Project ID"
              value={linkedProjectId}
              onChange={setLinkedProjectId}
              type="number"
              placeholder="Optional numeric ID"
            />
            <DField
              label="Linked Funding Campaign ID"
              value={linkedCampaignId}
              onChange={setLinkedCampaignId}
              type="number"
              placeholder="Optional numeric ID"
            />
          </DGrid>
        </DSection>
      </ActionDrawer>
    </main>
  );
}

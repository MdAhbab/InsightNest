import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Clock,
  FlaskConical,
  Heart,
  HeartHandshake,
  MessageSquare,
  Search,
  Tag,
  UserCheck,
  UserPlus,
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
import { ActionDrawer } from "../components/ActionDrawer";
import { BezelCard, CleanEmptyState, PillButton, PillLink } from "../components/DesignPrimitives";
import { useToast } from "../components/Toast";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useSession } from "../providers/SessionProvider";
import { useRouter } from "../router";

const CATEGORIES: { value: "ALL" | BlogCategory; label: string }[] = [
  { value: "ALL", label: "All posts" },
  { value: "RESEARCH_NOTE", label: "Research Note" },
  { value: "METHODOLOGY", label: "Methodology" },
  { value: "LAB_STORY", label: "Lab Story" },
  { value: "CAREER_GUIDE", label: "Career Guide" },
  { value: "OPEN_SCIENCE", label: "Open Science" },
];

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export default function Blogs() {
  const { query: routeQuery } = useRouter();
  const { session } = useSession();
  const toast = useToast();
  const reduceMotion = useReducedMotion();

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

  // Publish Post drawer state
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
      // Keep sidebar non-fatal if network recommendations fail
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
      toast("Post published to Academic Blogs.", "ok");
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

  const hasFilters = Boolean(query.trim() || category !== "ALL" || activeTag);
  const topPeople = (network?.suggestedPeople ?? []).slice(0, 5);
  const circles = network?.activeCircles ?? [];

  return (
    <main className="min-h-[100dvh] pt-28 sm:pt-32 pb-24">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
        {/* Calm Editorial Header */}
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: FLUID_EASE }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--rule)]"
        >
          <div className="max-w-[62ch]">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[var(--ink)]">
              Academic blogs
            </h1>
            <p className="mt-3 text-base text-[var(--ink-soft)] leading-relaxed">
              Field notes, reproducible methods, and candid research guides shared by InsightNest faculty and scholars.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="#/forums"
              className="rounded-full px-4 py-2.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors"
            >
              Q&amp;A Forums
            </a>
            {session.signedIn ? (
              <PillButton variant="accent" onClick={() => setComposeOpen(true)}>
                Write a post
              </PillButton>
            ) : (
              <PillLink href="#/login?next=/blogs" variant="accent">
                Write a post
              </PillLink>
            )}
          </div>
        </motion.header>

        {/* Top Bar: Clean Search + Compact Rounded-Full Category Pills */}
        <div className="mt-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-faint)]"
              strokeWidth={1.65}
              aria-hidden="true"
            />
            <input
              aria-label="Search blogs and lab notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search articles, methods, or authors..."
              className="w-full h-11 rounded-full border border-[var(--rule-strong)] bg-[var(--paper-raised)] pl-11 pr-10 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none transition-colors focus:border-[var(--oxford)]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--ink-faint)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.65} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Blog category filters">
            {CATEGORIES.map((c) => {
              const active = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  aria-pressed={active}
                  className="rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-300 active:scale-[0.98]"
                  style={{
                    background: active ? "var(--ink)" : "var(--paper-raised)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                    boxShadow: active ? "none" : "inset 0 0 0 1px var(--rule-strong)",
                  }}
                >
                  {c.label}
                </button>
              );
            })}

            {activeTag && (
              <button
                type="button"
                onClick={() => setActiveTag("")}
                className="rounded-full px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                style={{
                  background: "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))",
                  color: "var(--oxford)",
                  boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 35%, transparent)",
                }}
              >
                <Tag className="h-3 w-3" strokeWidth={1.65} aria-hidden="true" />
                #{activeTag}
                <X className="h-3 w-3" strokeWidth={1.65} aria-hidden="true" />
              </button>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full px-3 py-2 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* 8 / 4 Editorial Feed + Calm Network Sidebar */}
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Main Left Column (8 cols) */}
          <div className="lg:col-span-8 min-w-0 space-y-5">
            {loading ? (
              <div className="space-y-5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <BezelCard key={i} innerClassName="p-6 sm:p-8">
                    <div className="space-y-4 motion-safe:animate-pulse">
                      <div className="h-3 w-36 rounded-full bg-[var(--paper-deep)]" />
                      <div className="h-7 w-4/5 rounded-lg bg-[var(--paper-deep)]" />
                      <div className="space-y-2">
                        <div className="h-4 w-full rounded bg-[var(--paper-deep)]" />
                        <div className="h-4 w-3/4 rounded bg-[var(--paper-deep)]" />
                      </div>
                      <div className="pt-4 border-t border-[var(--rule)] flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[var(--paper-deep)]" />
                          <div className="h-3.5 w-32 rounded bg-[var(--paper-deep)]" />
                        </div>
                        <div className="h-8 w-24 rounded-full bg-[var(--paper-deep)]" />
                      </div>
                    </div>
                  </BezelCard>
                ))}
              </div>
            ) : error ? (
              <CleanEmptyState
                title="Unable to load articles"
                description={error}
                action={
                  <PillButton variant="primary" withIcon={false} onClick={loadBlogs}>
                    Try again
                  </PillButton>
                }
              />
            ) : posts.length === 0 ? (
              <CleanEmptyState
                title="No articles match your filters"
                description="Try broadening your search terms or clearing the selected category and topic filters."
                action={
                  <PillButton variant="primary" withIcon={false} onClick={resetFilters}>
                    Show all posts
                  </PillButton>
                }
              />
            ) : (
              posts.map((post, idx) => {
                const authorName = post.author?.fullName ?? "Researcher";
                const isFaculty = Boolean(post.author?.roles?.includes("FACULTY"));
                const authorHref = isFaculty
                  ? `#/faculty/${post.author?.id}`
                  : post.author
                  ? `#/profile/${post.author.id}`
                  : undefined;

                return (
                  <motion.article
                    key={post.id}
                    initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: Math.min(idx * 0.04, 0.2), ease: FLUID_EASE }}
                  >
                    <BezelCard interactive innerClassName="p-6 sm:p-8">
                      {/* Subtle Category + Read Time Line */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span className="font-semibold text-[var(--oxford)]">
                            {blogCategoryLabel(post.category)}
                          </span>
                          <span className="text-[var(--ink-faint)]" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--ink-soft)] tabular">
                            <Clock className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                            {post.readMinutes} min read
                          </span>
                          <span className="text-[var(--ink-faint)]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[var(--ink-faint)]">{fmtDate(post.createdAt)}</span>
                        </div>

                        {(post.linkedProjectId || post.linkedCampaignId) && (
                          <div className="flex items-center gap-2">
                            {post.linkedProjectId && (
                              <a
                                href={`#/research/${post.linkedProjectId}`}
                                className="rounded-full px-2.5 py-1 text-[11px] font-medium bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--oxford)] inline-flex items-center gap-1 transition-colors"
                              >
                                <FlaskConical className="h-3 w-3" strokeWidth={1.65} aria-hidden="true" />
                                Project
                              </a>
                            )}
                            {post.linkedCampaignId && (
                              <a
                                href={`#/funding/${post.linkedCampaignId}`}
                                className="rounded-full px-2.5 py-1 text-[11px] font-medium bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--oxford)] inline-flex items-center gap-1 transition-colors"
                              >
                                <HeartHandshake className="h-3 w-3" strokeWidth={1.65} aria-hidden="true" />
                                Funding
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Bold Headline */}
                      <h2 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight leading-snug text-[var(--ink)]">
                        <a
                          href={`#/blogs/${post.id}`}
                          className="hover:text-[var(--oxford)] transition-colors"
                        >
                          {post.title}
                        </a>
                      </h2>

                      {/* Concise 2-Line Summary */}
                      <p className="mt-2.5 max-w-[65ch] text-[15px] leading-relaxed text-[var(--ink-soft)] line-clamp-2">
                        {post.summary}
                      </p>

                      {/* Quiet Topic Tags */}
                      {post.tags.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {post.tags.slice(0, 3).map((tag) => {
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
                      )}

                      {/* Author + Like Toggle + Comments Count */}
                      <div className="mt-6 pt-5 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-sm font-semibold"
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
                              {isFaculty && (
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
                            <div className="text-xs text-[var(--ink-faint)] truncate">
                              {post.institution ?? "InsightNest Scholar"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!!likeBusyIds[post.id]}
                            onClick={() => handleToggleLike(post)}
                            aria-pressed={post.likedByMe}
                            aria-label={post.likedByMe ? `Unlike (${post.likesCount})` : `Like (${post.likesCount})`}
                            className="rounded-full px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 tabular transition-all active:scale-[0.97]"
                            style={{
                              background: post.likedByMe
                                ? "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))"
                                : "transparent",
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
                            {post.likesCount}
                          </button>

                          <a
                            href={`#/blogs/${post.id}`}
                            aria-label={`${post.commentsCount} comments`}
                            className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] inline-flex items-center gap-1.5 tabular transition-colors"
                          >
                            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                            {post.commentsCount}
                          </a>
                        </div>
                      </div>
                    </BezelCard>
                  </motion.article>
                );
              })
            )}
          </div>

          {/* Right Sidebar (4 cols): ONE Calm "People to follow" BezelCard + Compact "Research circles" */}
          <aside className="lg:col-span-4 min-w-0 space-y-8 lg:sticky lg:top-24">
            <BezelCard innerClassName="p-6">
              <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-[var(--rule)]">
                <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
                  People to follow
                </h2>
                {session.signedIn && network && (
                  <span className="text-xs text-[var(--ink-faint)] tabular">
                    {network.followingCount} following
                  </span>
                )}
              </div>

              {networkLoading ? (
                <div className="mt-4 space-y-4 motion-safe:animate-pulse" aria-busy="true">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="h-9 w-9 shrink-0 rounded-full bg-[var(--paper-deep)]" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-28 rounded bg-[var(--paper-deep)]" />
                          <div className="h-3 w-20 rounded bg-[var(--paper-deep)]" />
                        </div>
                      </div>
                      <div className="h-7 w-16 rounded-full bg-[var(--paper-deep)]" />
                    </div>
                  ))}
                </div>
              ) : topPeople.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--ink-soft)]">
                  Suggested researchers will appear here as the community grows.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[var(--rule)]">
                  {topPeople.map((person) => {
                    const isFaculty = person.roles.includes("FACULTY");
                    const profileHref = isFaculty
                      ? `#/faculty/${person.userId}`
                      : `#/profile/${person.userId}`;
                    const busy = Boolean(followBusyIds[person.userId]);

                    return (
                      <li key={person.userId} className="py-3.5 first:pt-3 last:pb-1 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-sm font-semibold"
                            style={{ background: "var(--paper-deep)", color: "var(--ink)" }}
                          >
                            {person.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <a
                              href={profileHref}
                              className="block truncate text-sm font-semibold text-[var(--ink)] hover:text-[var(--oxford)] transition-colors"
                            >
                              {person.fullName}
                            </a>
                            <div className="truncate text-xs text-[var(--ink-soft)]">
                              {person.department || person.headline}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleFollow(person)}
                          aria-pressed={person.following}
                          className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.97]"
                          style={{
                            background: person.following ? "var(--paper-deep)" : "var(--ink)",
                            color: person.following ? "var(--ink)" : "var(--paper)",
                            opacity: busy ? 0.6 : 1,
                          }}
                        >
                          {person.following ? (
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
                      </li>
                    );
                  })}
                </ul>
              )}
            </BezelCard>

            {/* Compact Research Circles List */}
            {circles.length > 0 && (
              <section className="px-1">
                <h2 className="text-sm font-semibold text-[var(--ink)]">Research circles</h2>
                <div className="mt-3 space-y-2">
                  {circles.map((circle) => {
                    const selected = activeTag.toLowerCase() === circle.topic.toLowerCase();
                    return (
                      <button
                        key={circle.name}
                        type="button"
                        onClick={() => setActiveTag(selected ? "" : circle.topic)}
                        className="w-full text-left rounded-2xl px-4 py-3.5 transition-all duration-300"
                        style={{
                          background: selected
                            ? "color-mix(in srgb, var(--oxford) 9%, var(--paper-raised))"
                            : "var(--paper-raised)",
                          boxShadow: selected
                            ? "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 35%, transparent)"
                            : "inset 0 0 0 1px var(--rule)",
                        }}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className="text-sm font-semibold"
                            style={{ color: selected ? "var(--oxford)" : "var(--ink)" }}
                          >
                            {circle.name}
                          </span>
                          <span className="text-xs text-[var(--ink-faint)] tabular shrink-0">
                            {circle.membersCount} scholars
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)] line-clamp-2">
                          {circle.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </aside>
        </div>
      </div>

      {/* Write a Post ActionDrawer */}
      <ActionDrawer
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        kicker="Academic publishing"
        title="Write a post"
        footer={
          <>
            <PillButton variant="ghost" onClick={() => setComposeOpen(false)}>
              Cancel
            </PillButton>
            <PillButton
              variant="accent"
              withIcon={false}
              disabled={composePending}
              onClick={handlePublish}
            >
              {composePending ? "Publishing..." : `Publish (${estReadMinutes} min read)`}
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
            <label htmlFor="blog-title" className="block text-sm font-medium text-[var(--ink)]">
              Title
            </label>
            <input
              id="blog-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Lessons from calibrating field sensors during monsoon"
              className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="blog-category" className="block text-sm font-medium text-[var(--ink)]">
                Category
              </label>
              <select
                id="blog-category"
                value={postCategory}
                onChange={(e) => setPostCategory(e.target.value as BlogCategory)}
                className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--oxford)]"
              >
                {CATEGORIES.filter((c) => c.value !== "ALL").map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="blog-institution" className="block text-sm font-medium text-[var(--ink)]">
                Institution or lab
              </label>
              <input
                id="blog-institution"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Optional, e.g. BUET Climate Lab"
                className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="blog-summary" className="block text-sm font-medium text-[var(--ink)]">
              Summary
            </label>
            <input
              id="blog-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="A brief two-sentence overview for the feed."
              className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="blog-tags" className="block text-sm font-medium text-[var(--ink)]">
              Topic tags
            </label>
            <input
              id="blog-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Comma-separated, e.g. ml, climate, open-science"
              className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor="blog-body" className="block text-sm font-medium text-[var(--ink)]">
                Article body (Markdown)
              </label>
              <span className="text-xs text-[var(--ink-faint)] tabular">
                About {estReadMinutes} min read
              </span>
            </div>
            <textarea
              id="blog-body"
              rows={8}
              value={bodyMarkdown}
              onChange={(e) => setBodyMarkdown(e.target.value)}
              placeholder="Write with ## headings, bullet lists, **bold** emphasis, and clear takeaways..."
              className="w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-3.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
            />
          </div>

          <div className="pt-4 border-t border-[var(--rule)] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="blog-project-id" className="block text-sm font-medium text-[var(--ink)]">
                Linked project ID
              </label>
              <input
                id="blog-project-id"
                type="number"
                value={linkedProjectId}
                onChange={(e) => setLinkedProjectId(e.target.value)}
                placeholder="Optional numeric ID"
                className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="blog-campaign-id" className="block text-sm font-medium text-[var(--ink)]">
                Linked funding campaign ID
              </label>
              <input
                id="blog-campaign-id"
                type="number"
                value={linkedCampaignId}
                onChange={(e) => setLinkedCampaignId(e.target.value)}
                placeholder="Optional numeric ID"
                className="w-full h-11 rounded-xl border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none focus:border-[var(--oxford)]"
              />
            </div>
          </div>
        </div>
      </ActionDrawer>
    </main>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Lock,
  MessageSquare,
  PenSquare,
  Save,
  Send,
} from "lucide-react";
import { PageIntro } from "../components/PageIntro";
import {
  BezelCard,
  CleanEmptyState,
  PillButton,
  PillLink,
} from "../components/DesignPrimitives";
import { useRouter } from "../router";
import { useSession } from "../providers/SessionProvider";
import { useToast } from "../components/Toast";
import { ApiError } from "../api/client";
import { fmtDate } from "../api/format";
import {
  messagesList,
  messagesGet,
  messagesCreate,
  messagesReply,
  usersGetPublic,
  type ConversationDto,
  type ConversationDetailDto,
  type ConversationMessageDto,
  type PublicUserDto,
} from "../api/endpoints";
import {
  facultyGetGateStatus,
  formatMaterialType,
  type GateStatusDto,
} from "../api/facultyApi";

function getInitials(name?: string | null): string {
  if (!name) return "?";
  const letters = name
    .split(/\s+/)
    .filter((w) => w && !w.endsWith("."))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

function resolveRoleLabel(roles: string[]): string {
  if (roles.includes("ADMIN")) return "Admin";
  if (roles.includes("UNIVERSITY_REP")) return "Rep";
  if (roles.includes("FACULTY")) return "Faculty";
  if (roles.includes("FUNDER")) return "Funder";
  return "Learner";
}

function extractFacultyRoute(message: string, recipientId: number | null): string {
  const match = message.match(/#\/faculty\/\d+/);
  if (match) return match[0];
  if (recipientId != null) return `#/faculty/${recipientId}`;
  return "#/faculty";
}

function InboxSkeleton() {
  return (
    <div className="divide-y divide-[var(--rule)]" aria-busy="true" aria-label="Loading conversations">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="p-4 sm:p-5 flex items-start gap-3 animate-pulse">
          <div className="h-10 w-10 rounded-xl bg-[var(--paper-deep)] shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-4 w-48 rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-3 w-full rounded-lg bg-[var(--paper-deep)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div className="p-6 sm:p-8 space-y-5 animate-pulse" aria-busy="true" aria-label="Loading conversation">
      <div className="space-y-2 pb-4 border-b border-[var(--rule)]">
        <div className="h-6 w-56 rounded-lg bg-[var(--paper-deep)]" />
        <div className="h-4 w-40 rounded-lg bg-[var(--paper-deep)]" />
      </div>
      <div className="h-20 w-3/4 rounded-2xl bg-[var(--paper-deep)]" />
      <div className="ml-auto h-16 w-2/3 rounded-2xl bg-[var(--paper-deep)]" />
      <div className="h-24 w-4/5 rounded-2xl bg-[var(--paper-deep)]" />
    </div>
  );
}

export default function Messages() {
  const { params, query } = useRouter();
  const compose = params.id === "new";
  const convId = !params.id || params.id === "new" ? null : parseInt(params.id, 10);
  const presetTo = query.get("to") ?? "";
  const presetRecipientIdRaw = query.get("recipientId");
  const presetRecipientId =
    presetRecipientIdRaw && /^\d+$/.test(presetRecipientIdRaw)
      ? parseInt(presetRecipientIdRaw, 10)
      : null;
  const presetSubject = query.get("subject") ?? "";
  const presetBody = query.get("body") ?? "";

  const [convList, setConvList] = useState<ConversationDto[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [totalUnread, setTotalUnread] = useState(0);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError("");
    try {
      const data = await messagesList({ page: 0, size: 50 });
      setConvList(data.content);
      setTotalUnread(data.content.reduce((s, c) => s + (c.unreadCount ?? 0), 0));
    } catch (e) {
      setListError(e instanceof ApiError ? e.message : "Failed to load inbox.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const activeConv =
    convId != null ? convList.find((c) => c.id === convId) ?? null : null;

  return (
    <main className="min-h-[100dvh]">
      <PageIntro
        index="Inbox"
        kicker="Messages"
        title="Messages"
        lede="Direct conversations with faculty, universities, funders, and research collaborators."
        meta={totalUnread > 0 ? `${totalUnread} unread` : "All caught up"}
      />

      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Pane: Conversation List */}
          <aside className="lg:col-span-4">
            <BezelCard innerClassName="p-0 overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--rule)]">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[var(--ink)]">Inbox</h2>
                  {totalUnread > 0 && (
                    <span
                      className="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums"
                      style={{
                        background: "color-mix(in srgb, var(--oxford) 12%, transparent)",
                        color: "var(--oxford)",
                      }}
                    >
                      {totalUnread}
                    </span>
                  )}
                </div>

                <a
                  href="#/messages/new"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--oxford)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-foreground)] hover:bg-[var(--oxford-soft)] transition-all duration-300 active:scale-[0.98] whitespace-nowrap"
                >
                  <PenSquare className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  New message
                </a>
              </div>

              {listLoading && <InboxSkeleton />}

              {!listLoading && listError && (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm" style={{ color: "var(--oxblood)" }}>
                    {listError}
                  </p>
                  <PillButton variant="ghost" onClick={loadList}>
                    Try again
                  </PillButton>
                </div>
              )}

              {!listLoading && !listError && convList.length === 0 && (
                <div className="px-6 py-12 text-center space-y-3">
                  <div
                    aria-hidden="true"
                    className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--paper-deep)] text-[var(--ink-faint)]"
                  >
                    <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div className="text-sm font-semibold text-[var(--ink)]">No messages yet</div>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Start a conversation with a professor, advisor, or collaborator.
                  </p>
                  <div className="pt-1">
                    <PillLink href="#/messages/new" variant="ghost">
                      Write your first message
                    </PillLink>
                  </div>
                </div>
              )}

              {!listLoading && !listError && convList.length > 0 && (
                <ul className="divide-y divide-[var(--rule)] max-h-[68vh] overflow-y-auto ledger-scroll">
                  {convList.map((c) => {
                    const selected = c.id === convId && !compose;
                    const roleLabel = resolveRoleLabel(c.otherParty?.roles ?? []);
                    const hasUnread = (c.unreadCount ?? 0) > 0;
                    return (
                      <li key={c.id}>
                        <a
                          href={`#/messages/${c.id}`}
                          aria-current={selected ? "page" : undefined}
                          className="flex items-start gap-3 px-4 sm:px-5 py-4 transition-colors duration-200 hover:bg-[var(--paper)]"
                          style={
                            selected
                              ? {
                                  background:
                                    "color-mix(in srgb, var(--oxford) 8%, var(--paper-raised))",
                                  boxShadow: "inset 3px 0 0 var(--oxford)",
                                }
                              : undefined
                          }
                        >
                          <div
                            aria-hidden="true"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                            style={{
                              background:
                                roleLabel === "Faculty"
                                  ? "color-mix(in srgb, var(--oxford) 12%, var(--paper))"
                                  : "var(--paper-deep)",
                              color:
                                roleLabel === "Faculty" ? "var(--oxford)" : "var(--ink-soft)",
                            }}
                          >
                            {getInitials(c.otherParty?.fullName)}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="truncate text-sm font-semibold text-[var(--ink)]">
                                  {c.otherParty?.fullName ?? "Unknown"}
                                </span>
                                <span className="shrink-0 rounded-full bg-[var(--paper-deep)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                                  {roleLabel}
                                </span>
                              </div>
                              {c.lastMessageAt && (
                                <span className="shrink-0 text-[11px] text-[var(--ink-faint)] tabular-nums">
                                  {fmtDate(c.lastMessageAt)}
                                </span>
                              )}
                            </div>

                            <div className="truncate text-sm font-medium text-[var(--ink)]">
                              {c.subject ?? "(No subject)"}
                            </div>

                            {c.lastPreview && (
                              <p className="truncate text-xs text-[var(--ink-soft)]">
                                {c.lastPreview}
                              </p>
                            )}

                            {hasUnread && (
                              <div className="pt-0.5">
                                <span
                                  className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                  style={{
                                    background:
                                      "color-mix(in srgb, var(--oxford) 12%, transparent)",
                                    color: "var(--oxford)",
                                  }}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 rounded-full bg-[var(--oxford)]"
                                  />
                                  {c.unreadCount} unread
                                </span>
                              </div>
                            )}
                          </div>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </BezelCard>
          </aside>

          {/* Right Pane: Active Thread or Compose */}
          <div className="lg:col-span-8">
            <BezelCard innerClassName="p-0 overflow-hidden min-h-[62vh] flex flex-col">
              {compose ? (
                <Compose
                  presetEmail={presetTo}
                  presetRecipientId={presetRecipientId}
                  presetSubject={presetSubject}
                  presetBody={presetBody}
                  onSent={loadList}
                />
              ) : convId != null ? (
                <ConversationView
                  convId={convId}
                  convMeta={activeConv}
                  onRefresh={loadList}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center space-y-4">
                  <div
                    aria-hidden="true"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--paper-deep)] text-[var(--ink-faint)]"
                  >
                    <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-semibold text-[var(--ink)]">
                      Select a conversation
                    </h2>
                    <p className="max-w-[42ch] text-sm text-[var(--ink-soft)]">
                      Choose a thread from your inbox or start a new message to a professor or collaborator.
                    </p>
                  </div>
                  <div className="pt-1">
                    <PillLink href="#/messages/new" variant="accent">
                      New message
                    </PillLink>
                  </div>
                </div>
              )}
            </BezelCard>
          </div>
        </div>
      </section>
    </main>
  );
}

// ─── Conversation Viewer ──────────────────────────────────────────────────────

function ConversationView({
  convId,
  convMeta,
  onRefresh,
}: {
  convId: number;
  convMeta: ConversationDto | null;
  onRefresh: () => void;
}) {
  const { session } = useSession();
  const toast = useToast();
  const [detail, setDetail] = useState<ConversationDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [replying, setReplying] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const d = await messagesGet(convId);
      setDetail(d);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load conversation.");
    } finally {
      setLoading(false);
    }
  }, [convId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (detail) {
      scrollRef.current?.scrollTo({ top: 9e6 });
    }
  }, [detail]);

  const handleReply = async () => {
    if (!body.trim() || replying) return;
    setReplying(true);
    try {
      await messagesReply(convId, { body: body.trim() });
      setBody("");
      await loadDetail();
      onRefresh();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to send reply.", "err");
    } finally {
      setReplying(false);
    }
  };

  if (loading) return <ThreadSkeleton />;

  if (error) {
    return (
      <div className="p-8">
        <CleanEmptyState
          title="Could not load conversation"
          description={error}
          action={
            <PillButton variant="ghost" onClick={loadDetail}>
              Try again
            </PillButton>
          }
        />
      </div>
    );
  }

  if (!detail) return null;

  const messages: ConversationMessageDto[] = detail.messages ?? [];
  const otherParty = detail.otherParty ?? convMeta?.otherParty;
  const roleLabel = resolveRoleLabel(otherParty?.roles ?? []);
  const openedAt = messages[0]?.sentAt;

  return (
    <div className="flex flex-col flex-1 min-h-[62vh]">
      {/* Thread Header */}
      <header className="px-6 py-5 border-b border-[var(--rule)] flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold"
            style={{
              background: "color-mix(in srgb, var(--oxford) 10%, var(--paper))",
              color: "var(--oxford)",
            }}
          >
            {getInitials(otherParty?.fullName)}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--ink)] leading-snug">
              {detail.subject ?? "(No subject)"}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
              <span className="font-medium text-[var(--ink)]">
                {otherParty?.fullName ?? "Unknown"}
              </span>
              <span className="rounded-full bg-[var(--paper-deep)] px-2 py-0.5 text-[11px] font-medium">
                {roleLabel}
              </span>
              {roleLabel === "Faculty" && otherParty?.id && (
                <a
                  href={`#/faculty/${otherParty.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--oxford)] hover:underline"
                >
                  Open Faculty Hub
                  <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>

        {openedAt && (
          <div className="text-xs text-[var(--ink-faint)] tabular-nums shrink-0">
            Started {fmtDate(openedAt)}
          </div>
        )}
      </header>

      {/* Message Stream */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto ledger-scroll bg-[var(--paper)] px-5 sm:px-7 py-6 space-y-5 max-h-[54vh]"
      >
        {messages.length === 0 && (
          <div className="py-10 text-center text-sm text-[var(--ink-faint)]">
            No messages in this thread yet.
          </div>
        )}

        {messages.map((m) => {
          const fromMe = m.sender?.id === session.user?.id;
          const senderName = fromMe ? "You" : m.sender?.fullName ?? "Unknown";
          return (
            <div
              key={m.id}
              className={`flex flex-col ${fromMe ? "items-end" : "items-start"}`}
            >
              <div className="mb-1.5 px-1 text-xs text-[var(--ink-faint)]">
                <span className="font-medium">{senderName}</span>
                {m.sentAt && <span className="tabular-nums"> · {fmtDate(m.sentAt)}</span>}
              </div>
              <div
                className={`max-w-[85%] sm:max-w-[76%] rounded-2xl px-4 sm:px-5 py-3.5 text-sm leading-relaxed whitespace-pre-line ${
                  fromMe
                    ? "rounded-br-sm bg-[var(--oxford)] text-[var(--primary-foreground)]"
                    : "rounded-bl-sm bg-[var(--paper-raised)] text-[var(--ink)] ring-1 ring-[var(--rule)]"
                }`}
              >
                {m.body}
              </div>
            </div>
          );
        })}
      </div>

      {/* Reply Composer */}
      <footer className="border-t border-[var(--rule)] bg-[var(--paper-raised)] p-4 sm:p-5 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="thread-reply-input" className="sr-only">
            Write a reply
          </label>
          <textarea
            id="thread-reply-input"
            rows={3}
            placeholder="Write a reply..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                handleReply();
              }
            }}
            disabled={replying}
            className="w-full resize-y rounded-2xl bg-[var(--paper)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--ink-faint)]">
            Press Ctrl+Enter to send
          </span>
          <PillButton
            variant="accent"
            withIcon={false}
            onClick={handleReply}
            disabled={replying || !body.trim()}
          >
            <span className="inline-flex items-center gap-2">
              <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {replying ? "Sending..." : "Send reply"}
            </span>
          </PillButton>
        </div>
      </footer>
    </div>
  );
}

// ─── Compose ──────────────────────────────────────────────────────────────────

function Compose({
  presetEmail,
  presetRecipientId,
  presetSubject,
  presetBody,
  onSent,
}: {
  presetEmail: string;
  presetRecipientId: number | null;
  presetSubject: string;
  presetBody: string;
  onSent: () => void;
}) {
  const { session } = useSession();
  const toast = useToast();
  const [recipientId, setRecipientId] = useState<number | null>(presetRecipientId);
  const [recipientProfile, setRecipientProfile] = useState<PublicUserDto | null>(null);
  const [proactiveGate, setProactiveGate] = useState<GateStatusDto | null>(null);
  const [v, setV] = useState({ to: presetEmail, subject: presetSubject, body: presetBody });
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [gateBlockedMessage, setGateBlockedMessage] = useState<string>("");
  const [sending, setSending] = useState(false);

  // Sync if route query changes while on #/messages/new
  useEffect(() => {
    setRecipientId(presetRecipientId);
    setV((prev) => ({
      to: presetEmail || prev.to,
      subject: presetSubject || prev.subject,
      body: presetBody || prev.body,
    }));
    setGateBlockedMessage("");
  }, [presetEmail, presetRecipientId, presetSubject, presetBody]);

  // Resolve public recipient details when targeting by recipientId
  useEffect(() => {
    if (recipientId == null) {
      setRecipientProfile(null);
      return;
    }
    let cancelled = false;
    usersGetPublic(recipientId)
      .then((profile) => {
        if (!cancelled) setRecipientProfile(profile);
      })
      .catch(() => {
        if (!cancelled) setRecipientProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [recipientId]);

  // Proactive prerequisite reading gate check when targeting a faculty recipient
  useEffect(() => {
    if (recipientId == null || !session.signedIn) {
      setProactiveGate(null);
      return;
    }
    let cancelled = false;
    facultyGetGateStatus(Number(recipientId))
      .then((status) => {
        if (!cancelled) setProactiveGate(status);
      })
      .catch(() => {
        if (!cancelled) setProactiveGate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [recipientId, session.signedIn]);

  const isRoleExempt =
    session.signedIn && (session.role === "Admin" || session.role === "Faculty");
  const showProactiveLock = Boolean(
    proactiveGate && !proactiveGate.dmUnlocked && !isRoleExempt
  );

  const saveDraft = () => {
    try {
      localStorage.setItem(
        "insightnest.draft.compose",
        JSON.stringify({ ...v, recipientId })
      );
      toast("Draft saved to this device.", "info");
    } catch {
      toast("Could not save draft.", "err");
    }
  };

  const handleSend = async () => {
    if (sending) return;
    setFieldErr({});
    setGateBlockedMessage("");
    if (recipientId == null && !v.to.trim()) {
      setFieldErr({ to: "Recipient email is required." });
      return;
    }
    if (!v.subject.trim()) {
      setFieldErr({ subject: "Subject is required." });
      return;
    }
    if (!v.body.trim()) {
      setFieldErr({ body: "Please write your message." });
      return;
    }

    setSending(true);
    try {
      const payload =
        recipientId != null
          ? { recipientId, subject: v.subject.trim(), body: v.body.trim() }
          : { recipientEmail: v.to.trim(), subject: v.subject.trim(), body: v.body.trim() };

      await messagesCreate(payload);
      toast("Message sent.", "ok");
      localStorage.removeItem("insightnest.draft.compose");
      onSent();
      window.location.hash = "#/messages";
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 403) {
          setGateBlockedMessage(
            e.message ||
              "This professor requires you to complete their prerequisite readings before sending a direct message."
          );
        } else if (e.status === 404) {
          setFieldErr({ to: "No account found for that recipient." });
        } else if (e.fieldErrors) {
          setFieldErr(e.fieldErrors);
        } else {
          toast(e.message, "err");
        }
      } else {
        toast("Failed to send message.", "err");
      }
    } finally {
      setSending(false);
    }
  };

  const facultyTargetHref = gateBlockedMessage
    ? extractFacultyRoute(gateBlockedMessage, recipientId)
    : recipientId != null
    ? `#/faculty/${recipientId}`
    : "#/faculty";

  return (
    <div className="p-6 sm:p-8 space-y-6">
      <div className="space-y-1.5 pb-4 border-b border-[var(--rule)]">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
          New message
        </h2>
        <p className="text-sm text-[var(--ink-soft)]">
          Write directly to a professor, representative, funder, or collaborator. Faculty members may require reading key works on their hub first.
        </p>
      </div>

      {/* Proactive Faculty Prerequisite Reading Gate Callout */}
      {showProactiveLock && proactiveGate && recipientId != null && (
        <div
          role="status"
          className="rounded-2xl p-5 space-y-4"
          style={{
            background: "color-mix(in srgb, var(--oxford) 7%, var(--paper))",
            boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 22%, transparent)",
          }}
        >
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-raised)] text-[var(--oxford)] ring-1 ring-[var(--rule)]"
            >
              <Lock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <h3 className="text-base font-semibold text-[var(--ink)]">
                Complete required readings before messaging {proactiveGate.facultyName}
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
                You have completed {proactiveGate.readCount} of {proactiveGate.requiredCount}{" "}
                required {proactiveGate.requiredCount === 1 ? "reading" : "readings"}. Read the{" "}
                {proactiveGate.missingMaterials.length === 1 ? "work" : "works"} below on their Faculty Hub to unlock direct messaging:
              </p>

              {proactiveGate.missingMaterials.length > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {proactiveGate.missingMaterials.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--paper-raised)] px-3.5 py-2 text-xs ring-1 ring-[var(--rule)]"
                    >
                      <BookOpen
                        className="h-3.5 w-3.5 shrink-0 text-[var(--oxford)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-[var(--ink)]">{m.title}</span>
                      <span className="text-[var(--ink-faint)]">
                        · {formatMaterialType(m.materialType)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-2">
                <PillLink href={`#/faculty/${recipientId}`} variant="accent">
                  Open Faculty Hub to read
                </PillLink>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fallback 403 Callout (e.g. when composing by email to a faculty member) */}
      {gateBlockedMessage && (
        <div
          role="alert"
          className="rounded-2xl p-5 space-y-3"
          style={{
            background: "color-mix(in srgb, var(--oxford) 8%, var(--paper))",
            boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 26%, transparent)",
          }}
        >
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-raised)] text-[var(--oxford)] ring-1 ring-[var(--rule)]"
            >
              <Lock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1 space-y-2.5">
              <h3 className="text-base font-semibold text-[var(--ink)]">
                Required readings needed to message this professor
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-soft)] whitespace-pre-line">
                {gateBlockedMessage}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PillLink href={facultyTargetHref} variant="accent">
                  Complete required readings
                </PillLink>
                {facultyTargetHref !== "#/faculty" && (
                  <PillLink href="#/faculty" variant="ghost">
                    Browse all faculty
                  </PillLink>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Form Fields */}
      <div className="space-y-5">
        {recipientId != null ? (
          <div className="rounded-2xl bg-[var(--paper)] p-4 ring-1 ring-[var(--rule-strong)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                style={{
                  background: "color-mix(in srgb, var(--oxford) 12%, var(--paper-raised))",
                  color: "var(--oxford)",
                }}
              >
                {getInitials(recipientProfile?.fullName ?? `U${recipientId}`)}
              </div>
              <div className="min-w-0">
                <div className="text-xs text-[var(--ink-faint)]">Recipient</div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[var(--ink)]">
                    {recipientProfile ? recipientProfile.fullName : `User #${recipientId}`}
                  </span>
                  {recipientProfile && (
                    <span className="rounded-full bg-[var(--paper-deep)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                      {resolveRoleLabel(recipientProfile.roles)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              {recipientProfile?.roles?.includes("FACULTY") && (
                <a
                  href={`#/faculty/${recipientId}`}
                  className="inline-flex items-center gap-1 text-[var(--oxford)] hover:underline"
                >
                  View Faculty Hub
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setRecipientId(null);
                  setProactiveGate(null);
                  setGateBlockedMessage("");
                }}
                className="text-[var(--ink-soft)] hover:text-[var(--ink)] underline"
              >
                Use email instead
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor="compose-to" className="block text-sm font-medium text-[var(--ink)]">
              Recipient email
            </label>
            <input
              id="compose-to"
              type="email"
              value={v.to}
              onChange={(e) => {
                setV({ ...v, to: e.target.value });
                setGateBlockedMessage("");
              }}
              placeholder="recipient@university.edu"
              className="w-full rounded-xl bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
            />
            {fieldErr.to && (
              <p role="alert" className="text-xs font-medium" style={{ color: "var(--oxblood)" }}>
                {fieldErr.to}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="compose-subject" className="block text-sm font-medium text-[var(--ink)]">
            Subject
          </label>
          <input
            id="compose-subject"
            value={v.subject}
            onChange={(e) => setV({ ...v, subject: e.target.value })}
            placeholder="Concise subject line"
            className="w-full rounded-xl bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
          />
          {fieldErr.subject && (
            <p role="alert" className="text-xs font-medium" style={{ color: "var(--oxblood)" }}>
              {fieldErr.subject}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="compose-body" className="block text-sm font-medium text-[var(--ink)]">
            Message
          </label>
          <textarea
            id="compose-body"
            rows={8}
            value={v.body}
            onChange={(e) => setV({ ...v, body: e.target.value })}
            placeholder="Write your message..."
            className="w-full resize-y rounded-xl bg-[var(--paper)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
          />
          {fieldErr.body && (
            <p role="alert" className="text-xs font-medium" style={{ color: "var(--oxblood)" }}>
              {fieldErr.body}
            </p>
          )}
        </div>
      </div>

      {/* Compose Footer */}
      <div className="pt-5 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
        <a
          href="#/messages"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Back to inbox
        </a>

        <div className="flex flex-wrap items-center gap-2.5">
          <PillButton variant="ghost" onClick={saveDraft}>
            <span className="inline-flex items-center gap-1.5">
              <Save className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Save draft
            </span>
          </PillButton>
          <PillButton
            variant="accent"
            withIcon={false}
            onClick={handleSend}
            disabled={sending}
          >
            <span className="inline-flex items-center gap-2">
              <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {sending ? "Sending..." : "Send message"}
            </span>
          </PillButton>
        </div>
      </div>
    </div>
  );
}

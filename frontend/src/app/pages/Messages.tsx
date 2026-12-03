import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Lock } from "lucide-react";
import { PageIntro } from "../components/PageIntro";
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
  ConversationDto,
  ConversationDetailDto,
  ConversationMessageDto,
  PublicUserDto,
} from "../api/endpoints";

// ─── Skeleton ────────────────────────────────────────────────────────────────

function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="py-4">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="my-3 h-4 rounded"
          style={{ background: "var(--rule-strong)", width: `${85 - i * 12}%`, opacity: 0.6 }}
        />
      ))}
    </div>
  );
}

function resolveRoleBadge(roles: string[]): string {
  if (roles.includes("ADMIN")) return "ADMIN";
  if (roles.includes("UNIVERSITY_REP")) return "REP";
  if (roles.includes("FACULTY")) return "FACULTY";
  if (roles.includes("FUNDER")) return "FUNDER";
  return "LEARNER";
}

function extractFacultyRoute(message: string, recipientId: number | null): string {
  const match = message.match(/#\/faculty\/\d+/);
  if (match) return match[0];
  if (recipientId != null) return `#/faculty/${recipientId}`;
  return "#/faculty";
}

// ─── Main Messages ────────────────────────────────────────────────────────────

export default function Messages() {
  const { params, query } = useRouter();
  const compose = params.id === "new";
  const convId = !params.id || params.id === "new" ? null : parseInt(params.id, 10);
  const presetTo = query.get("to") ?? "";
  const presetRecipientIdRaw = query.get("recipientId");
  const presetRecipientId =
    presetRecipientIdRaw && /^\d+$/.test(presetRecipientIdRaw) ? parseInt(presetRecipientIdRaw, 10) : null;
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

  const activeConv = convId != null ? convList.find((c) => c.id === convId) ?? null : null;

  return (
    <>
      <PageIntro
        index="✍︎"
        kicker="CORRESPONDENCE · INBOX"
        title={<>Letters in &amp; out.</>}
        lede="A typewritten record of every message between you and the institutions, researchers, funders, and editors you have written to."
        meta={`${totalUnread} UNREAD`}
      />
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pb-32 grid grid-cols-12 gap-px" style={{ background: "var(--rule)" }}>
        {/* Inbox list */}
        <aside className="col-span-12 md:col-span-4" style={{ background: "var(--paper)" }}>
          <div
            className="p-5 flex items-center justify-between mono border-b border-[var(--rule-strong)]"
            style={{ color: "var(--ink-faint)" }}
          >
            <span>INBOX</span>
            <a href="#/messages/new" style={{ color: "var(--gold)" }}>
              + NEW LETTER
            </a>
          </div>

          {listLoading && <Skeleton lines={4} />}
          {!listLoading && listError && (
            <div className="p-5 mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
              {listError}
            </div>
          )}
          {!listLoading && !listError && convList.length === 0 && (
            <div className="p-8 text-center mono" style={{ color: "var(--ink-faint)" }}>
              NO MESSAGES YET
              <br />
              <a href="#/messages/new" style={{ color: "var(--gold)" }} className="mt-3 inline-block">
                Write your first letter →
              </a>
            </div>
          )}

          <ul>
            {convList.map((c) => {
              const sel = c.id === convId && !compose;
              const roleLabel = resolveRoleBadge(c.otherParty?.roles ?? []);
              return (
                <li key={c.id}>
                  <a
                    href={`#/messages/${c.id}`}
                    className="block p-5 border-b border-[var(--rule)]"
                    style={{ background: sel ? "var(--paper-raised)" : "transparent" }}
                  >
                    <div
                      className="flex items-baseline justify-between mono"
                      style={{ color: "var(--ink-faint)", fontSize: 10 }}
                    >
                      <span>
                        <span
                          style={{
                            color:
                              roleLabel === "FACULTY" || roleLabel === "FUNDER"
                                ? "var(--gold)"
                                : "var(--ink-soft)",
                          }}
                        >
                          {roleLabel}
                        </span>
                        {" · "}
                        {c.otherParty?.fullName ?? "Unknown"}
                      </span>
                      <span>{fmtDate(c.lastMessageAt)}</span>
                    </div>
                    <div className="serif mt-2" style={{ fontSize: "1.0625rem", color: "var(--ink)" }}>
                      {c.subject ?? "(no subject)"}
                    </div>
                    {c.lastPreview && (
                      <div className="mono mt-1 truncate" style={{ color: "var(--ink-soft)", fontSize: 10 }}>
                        {c.lastPreview}
                      </div>
                    )}
                    {(c.unreadCount ?? 0) > 0 && (
                      <div
                        className="mono mt-2 inline-flex items-center gap-2"
                        style={{ color: "var(--gold)", fontSize: 10 }}
                      >
                        <span
                          className="w-2 h-2"
                          style={{ background: "var(--gold)", display: "inline-block" }}
                        />
                        {c.unreadCount} UNREAD
                      </div>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Conversation OR compose */}
        <section className="col-span-12 md:col-span-8 min-h-[60vh]" style={{ background: "var(--paper)" }}>
          {compose ? (
            <Compose
              presetEmail={presetTo}
              presetRecipientId={presetRecipientId}
              presetSubject={presetSubject}
              presetBody={presetBody}
              onSent={loadList}
            />
          ) : convId != null ? (
            <ConversationView convId={convId} convMeta={activeConv} onRefresh={loadList} />
          ) : (
            <div
              className="flex items-center justify-center h-full py-20 mono"
              style={{ color: "var(--ink-faint)" }}
            >
              SELECT A LETTER FROM THE INBOX OR{" "}
              <a href="#/messages/new" style={{ color: "var(--gold)", marginLeft: 4 }}>
                COMPOSE A NEW ONE →
              </a>
            </div>
          )}
        </section>
      </section>
    </>
  );
}

// ─── Conversation viewer ──────────────────────────────────────────────────────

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
    if (detail) scrollRef.current?.scrollTo({ top: 9e6 });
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
      toast(e instanceof ApiError ? e.message : "Failed to send reply.", "error" as any);
    } finally {
      setReplying(false);
    }
  };

  if (loading)
    return (
      <div className="p-8">
        <Skeleton lines={5} />
      </div>
    );
  if (error)
    return (
      <div className="p-8 flex flex-col gap-4">
        <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
          {error}
        </div>
        <button onClick={loadDetail} className="btn-ink btn-ghost self-start">
          <span>Retry</span>
        </button>
      </div>
    );
  if (!detail) return null;

  const messages: ConversationMessageDto[] = detail.messages ?? [];
  const otherParty = detail.otherParty ?? convMeta?.otherParty;
  const roleLabel = resolveRoleBadge(otherParty?.roles ?? []);

  return (
    <div className="flex flex-col h-full" style={{ minHeight: "60vh" }}>
      <header className="p-6 border-b border-[var(--rule-strong)] flex items-baseline justify-between gap-4">
        <div>
          <div className="mono" style={{ color: "var(--gold)" }}>
            {roleLabel}
          </div>
          <div className="serif mt-2" style={{ fontSize: "1.5rem", fontWeight: 300 }}>
            {detail.subject ?? "(no subject)"}
          </div>
          <div className="mono mt-1" style={{ color: "var(--ink-soft)" }}>
            WITH · {otherParty?.fullName ?? "Unknown"}
            {roleLabel === "FACULTY" && otherParty?.id && (
              <>
                {" · "}
                <a href={`#/faculty/${otherParty.id}`} style={{ color: "var(--gold)" }}>
                  OPEN FACULTY HUB →
                </a>
              </>
            )}
          </div>
        </div>
        <div className="mono text-right" style={{ color: "var(--ink-faint)", fontSize: 10 }}>
          {messages.length > 0 && <>OPENED · {fmtDate(messages[0].sentAt)}</>}
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-8">
        {messages.length === 0 && (
          <div className="mono text-center py-8" style={{ color: "var(--ink-faint)" }}>
            NO MESSAGES YET
          </div>
        )}
        {messages.map((m) => {
          const fromMe = m.sender?.id === session.user?.id;
          return (
            <div key={m.id} className={fromMe ? "ml-auto max-w-[70%]" : "max-w-[80%]"}>
              <div
                className="mono mb-2"
                style={{
                  color: fromMe ? "var(--gold)" : "var(--ink-faint)",
                  textAlign: fromMe ? "right" : "left",
                  fontSize: 10,
                }}
              >
                {fromMe
                  ? `YOU — ${fmtDate(m.sentAt)}`
                  : `${(m.sender?.fullName ?? "UNKNOWN").toUpperCase()} — ${fmtDate(m.sentAt)}`}
              </div>
              <div
                className="p-4"
                style={{
                  background: fromMe ? "var(--ink)" : "var(--paper-raised)",
                  color: fromMe ? "var(--paper)" : "var(--ink)",
                  border: fromMe ? "1px solid var(--ink)" : "1px solid var(--rule)",
                }}
              >
                <p
                  className={fromMe ? "mono" : "serif"}
                  style={{
                    fontSize: fromMe ? 13 : "1.0625rem",
                    lineHeight: fromMe ? 1.6 : 1.65,
                    fontWeight: 400,
                    color: fromMe ? "var(--paper)" : "var(--ink)",
                  }}
                >
                  {m.body}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <footer className="p-6 border-t border-[var(--rule-strong)]">
        <div className="field-underline" style={{ paddingTop: 0 }}>
          <textarea
            rows={3}
            placeholder="Write a reply…"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.ctrlKey) handleReply();
            }}
            disabled={replying}
            style={{ resize: "vertical", fontFamily: "var(--font-serif)", fontSize: "1.0625rem" }}
          />
        </div>
        <div className="mt-4 flex items-center justify-end">
          <button
            onClick={handleReply}
            disabled={replying || !body.trim()}
            className="btn-ink"
            style={{ opacity: replying ? 0.65 : 1 }}
          >
            <span>{replying ? "Sending…" : "Send reply"}</span>
          </button>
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
  const toast = useToast();
  const [recipientId, setRecipientId] = useState<number | null>(presetRecipientId);
  const [recipientProfile, setRecipientProfile] = useState<PublicUserDto | null>(null);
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

  const saveDraft = () => {
    try {
      localStorage.setItem("insightnest.draft.compose", JSON.stringify({ ...v, recipientId }));
      toast("Draft saved to this device", "info");
    } catch {
      toast("Could not save draft", "error" as any);
    }
  };

  const handleSend = async () => {
    if (sending) return;
    setFieldErr({});
    setGateBlockedMessage("");
    if (recipientId == null && !v.to.trim()) {
      setFieldErr({ to: "Recipient email or user ID is required." });
      return;
    }
    if (!v.subject.trim()) {
      setFieldErr({ subject: "Subject is required." });
      return;
    }
    if (!v.body.trim()) {
      setFieldErr({ body: "Message body is required." });
      return;
    }

    setSending(true);
    try {
      const payload =
        recipientId != null
          ? { recipientId, subject: v.subject.trim(), body: v.body.trim() }
          : { recipientEmail: v.to.trim(), subject: v.subject.trim(), body: v.body.trim() };

      await messagesCreate(payload);
      toast("Letter sent", "ok");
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
          setFieldErr({ to: "No folio found for that recipient." });
        } else if (e.fieldErrors) {
          setFieldErr(e.fieldErrors);
        } else {
          toast(e.message, "error" as any);
        }
      } else {
        toast("Failed to send letter.", "error" as any);
      }
    } finally {
      setSending(false);
    }
  };

  const facultyTargetHref = gateBlockedMessage
    ? extractFacultyRoute(gateBlockedMessage, recipientId)
    : "#/faculty";

  return (
    <div className="p-8 md:p-10">
      <div className="mono" style={{ color: "var(--gold)" }}>
        NEW LETTER · DRAFT
      </div>
      <h2 className="serif mt-3" style={{ fontSize: "clamp(1.875rem, 3vw, 2.5rem)", fontWeight: 300 }}>
        Compose
      </h2>
      <p className="mt-2" style={{ color: "var(--ink-soft)" }}>
        Letters are sent under your folio&apos;s name. Note: contacting Faculty members requires completing any
        prerequisite readings they have marked on their Faculty Hub.
      </p>

      {/* Faculty Prerequisite Reading Gate 403 Callout Banner */}
      {gateBlockedMessage && (
        <div
          role="alert"
          className="mt-6 rounded-lg border-2 border-[var(--gold)] bg-[var(--paper-raised)] p-5 shadow-sm"
        >
          <div className="flex items-start gap-3.5">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--gold)] bg-[var(--paper)] text-[var(--gold)]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="mono text-[10px] text-[var(--gold)]">
                PREREQUISITE READING GATE · DIRECT MESSAGE LOCKED
              </div>
              <h3 className="mt-1 !text-lg text-[var(--ink)]">
                Complete required faculty readings to unlock messaging
              </h3>
              <p className="mt-2 !text-sm text-[var(--ink-soft)] whitespace-pre-line">
                {gateBlockedMessage}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href={facultyTargetHref}
                  className="inline-flex min-h-11 items-center gap-2 rounded bg-[var(--oxford)] px-4 text-xs font-semibold text-[var(--paper)] transition-opacity hover:opacity-90 sm:text-sm"
                >
                  <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Open Faculty Directory &amp; Complete Required Readings →
                </a>
                {facultyTargetHref !== "#/faculty" && (
                  <a
                    href="#/faculty"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded border border-[var(--rule-strong)] px-4 text-xs font-semibold text-[var(--ink)] hover:border-[var(--gold)]"
                  >
                    All Faculty
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 space-y-6">
        {recipientId != null ? (
          <div className="rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="mono text-[10px] text-[var(--gold)]">RECIPIENT (BY PROFILE ID #{recipientId})</div>
                <div className="mt-1 text-base font-semibold text-[var(--ink)]">
                  {recipientProfile
                    ? `${recipientProfile.fullName} · ${resolveRoleBadge(recipientProfile.roles)}`
                    : `User #${recipientId}`}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {recipientProfile?.roles?.includes("FACULTY") && (
                  <a
                    href={`#/faculty/${recipientId}`}
                    className="mono text-[10px] text-[var(--oxford)] hover:underline"
                  >
                    VIEW REQUIRED READINGS →
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRecipientId(null);
                    setGateBlockedMessage("");
                  }}
                  className="mono text-[10px] text-[var(--ink-soft)] underline hover:text-[var(--ink)]"
                >
                  USE EMAIL INSTEAD
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={"field-underline " + (v.to ? "has-value" : "")}>
            <label>To (email address)</label>
            <input
              value={v.to}
              onChange={(e) => {
                setV({ ...v, to: e.target.value });
                setGateBlockedMessage("");
              }}
              placeholder="recipient@example.com"
              type="email"
            />
            {fieldErr.to && (
              <div className="mono mt-1" style={{ color: "var(--oxblood)", fontSize: 10 }}>
                {fieldErr.to}
              </div>
            )}
          </div>
        )}

        <div className={"field-underline " + (v.subject ? "has-value" : "")}>
          <label>Subject</label>
          <input value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} />
          {fieldErr.subject && (
            <div className="mono mt-1" style={{ color: "var(--oxblood)", fontSize: 10 }}>
              {fieldErr.subject}
            </div>
          )}
        </div>
        <div className={"field-underline " + (v.body ? "has-value" : "")}>
          <label>Letter</label>
          <textarea
            rows={10}
            value={v.body}
            onChange={(e) => setV({ ...v, body: e.target.value })}
            style={{ resize: "vertical", fontFamily: "var(--font-serif)", fontSize: "1.0625rem" }}
          />
          {fieldErr.body && (
            <div className="mono mt-1" style={{ color: "var(--oxblood)", fontSize: 10 }}>
              {fieldErr.body}
            </div>
          )}
        </div>
      </div>

      <div className="mt-10 pt-6 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
        <a href="#/messages" className="mono" style={{ color: "var(--ink-soft)" }}>
          ← BACK TO INBOX
        </a>
        <div className="flex gap-3">
          <button type="button" onClick={saveDraft} className="btn-ink btn-ghost">
            <span>Save draft</span>
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={sending}
            className="btn-ink btn-gold"
            style={{ opacity: sending ? 0.65 : 1 }}
          >
            <span>{sending ? "Sending…" : "Send letter"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clipboard,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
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
import { messagesCreate, type ConversationDto } from "../api/endpoints";
import {
  facultyGetHub,
  facultyInterviewFinish,
  facultyInterviewReply,
  facultyInterviewsMe,
  facultyInterviewStart,
  facultyMaterialDownload,
  facultyMaterialMarkRead,
  formatMaterialType,
  type FacultyHubDto,
  type FacultyMaterialDto,
  type InterviewSessionDto,
} from "../api/facultyApi";

type HubTab = "readings" | "message" | "interview";
type ReadingFilter = "ALL" | "REQUIRED" | "UNREAD";

function normalizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function getInitials(fullName: string): string {
  const letters = fullName
    .split(/\s+/)
    .filter((w) => w && !w.endsWith("."))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "F";
}

function scoreColor(score: number): string {
  if (score >= 80) return "var(--moss)";
  if (score >= 60) return "var(--oxford)";
  return "var(--oxblood)";
}

function HubSkeleton() {
  return (
    <main className="min-h-[100dvh] max-w-5xl mx-auto px-4 sm:px-6 md:px-10 pt-24 md:pt-28 pb-28 space-y-6" aria-busy="true" aria-label="Loading faculty hub">
      <div className="h-4 w-32 rounded-lg bg-[var(--paper-deep)] animate-pulse" />
      <div className="flex items-start gap-4 animate-pulse">
        <div className="h-16 w-16 rounded-2xl bg-[var(--paper-deep)] shrink-0" />
        <div className="space-y-3 flex-1">
          <div className="h-9 w-64 rounded-xl bg-[var(--paper-deep)]" />
          <div className="h-4 w-48 rounded-lg bg-[var(--paper-deep)]" />
          <div className="h-4 w-full max-w-xl rounded-lg bg-[var(--paper-deep)]" />
        </div>
      </div>
      <BezelCard innerClassName="p-5 animate-pulse">
        <div className="h-10 w-full rounded-xl bg-[var(--paper-deep)]" />
      </BezelCard>
      <div className="h-12 w-80 rounded-full bg-[var(--paper-deep)] animate-pulse" />
      <div className="space-y-4">
        {[1, 2].map((i) => (
          <BezelCard key={i} innerClassName="p-6 space-y-3 animate-pulse">
            <div className="h-5 w-2/3 rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-4 w-1/3 rounded-lg bg-[var(--paper-deep)]" />
            <div className="h-10 w-full rounded-lg bg-[var(--paper-deep)]" />
          </BezelCard>
        ))}
      </div>
    </main>
  );
}

export default function FacultyHub() {
  const { params, query } = useRouter();
  const { session } = useSession();
  const toast = useToast();

  const facultyId = Number(params.id);
  const initialTab = ((): HubTab => {
    const t = query.get("tab");
    if (t === "message" || t === "interview" || t === "readings") return t;
    return "readings";
  })();

  const [tab, setTab] = useState<HubTab>(initialTab);
  const [hub, setHub] = useState<FacultyHubDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Readings state
  const [readingFilter, setReadingFilter] = useState<ReadingFilter>("ALL");
  const [selectedMaterialId, setSelectedMaterialId] = useState<number | null>(null);
  const [reflectionNote, setReflectionNote] = useState("");
  const [markingRead, setMarkingRead] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  // Direct Message composer state
  const [dmSubject, setDmSubject] = useState("");
  const [dmBody, setDmBody] = useState("");
  const [dmSending, setDmSending] = useState(false);
  const [dmError, setDmError] = useState("");
  const [sentConversation, setSentConversation] = useState<ConversationDto | null>(null);

  // AI Interview Simulator state
  const [pastSessions, setPastSessions] = useState<InterviewSessionDto[]>([]);
  const [activeSession, setActiveSession] = useState<InterviewSessionDto | null>(null);
  const [topicFocus, setTopicFocus] = useState("");
  const [interviewInput, setInterviewInput] = useState("");
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [showTranscriptOnScorecard, setShowTranscriptOnScorecard] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = query.get("tab");
    if (t === "message" || t === "interview" || t === "readings") {
      setTab(t);
    }
  }, [query]);

  const loadHub = useCallback(async () => {
    if (!facultyId || Number.isNaN(facultyId)) {
      setError("Invalid faculty identifier.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await facultyGetHub(facultyId);
      setHub(data);
      setDmSubject((prev) => {
        if (prev) return prev;
        const firstWork = data.materials[0]?.title;
        return firstWork
          ? `Research inquiry: ${firstWork.slice(0, 70)}`
          : "Research collaboration inquiry";
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load faculty hub.");
    } finally {
      setLoading(false);
    }
  }, [facultyId, session.signedIn]);

  const loadMyInterviews = useCallback(async () => {
    // Never call authenticated endpoint when signed out (client.ts redirects on 401)
    if (!session.signedIn || !facultyId || Number.isNaN(facultyId)) {
      setPastSessions([]);
      setActiveSession(null);
      return;
    }
    try {
      const sessions = await facultyInterviewsMe(facultyId);
      setPastSessions(sessions);
      setActiveSession((prev) => {
        if (prev) {
          return sessions.find((s) => s.id === prev.id) ?? prev;
        }
        return sessions.find((s) => s.status === "ACTIVE") ?? null;
      });
    } catch {
      // Non-fatal
    }
  }, [facultyId, session.signedIn]);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  useEffect(() => {
    loadMyInterviews();
  }, [loadMyInterviews]);

  useEffect(() => {
    if (activeSession?.turns.length) {
      chatScrollRef.current?.scrollTo({ top: 9e6, behavior: "smooth" });
    }
  }, [activeSession?.turns.length]);

  const selectedMaterial: FacultyMaterialDto | null = useMemo(() => {
    if (!hub || selectedMaterialId == null) return null;
    return hub.materials.find((m) => m.id === selectedMaterialId) ?? null;
  }, [hub, selectedMaterialId]);

  useEffect(() => {
    if (selectedMaterial) {
      setReflectionNote(selectedMaterial.myReflectionNote ?? "");
    }
  }, [selectedMaterial?.id]);

  // Modal Escape handling and body scroll lock
  useEffect(() => {
    if (!selectedMaterial) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedMaterialId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedMaterial]);

  const openMaterialReader = (material: FacultyMaterialDto) => {
    setSelectedMaterialId(material.id);
    setReflectionNote(material.myReflectionNote ?? "");
  };

  const handleMarkRead = async (material: FacultyMaterialDto) => {
    if (!session.signedIn) {
      window.location.hash = `#/login?next=${encodeURIComponent(`/faculty/${facultyId}`)}`;
      return;
    }
    setMarkingRead(true);
    try {
      const wasUnlocked = hub?.gateStatus.dmUnlocked ?? false;
      const updatedGate = await facultyMaterialMarkRead(material.id, reflectionNote);
      const nowIso = new Date().toISOString();
      setHub((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          gateStatus: updatedGate,
          materials: prev.materials.map((m) =>
            m.id === material.id
              ? {
                  ...m,
                  readByMe: true,
                  readAt: m.readAt ?? nowIso,
                  myReflectionNote: reflectionNote.trim() || m.myReflectionNote,
                }
              : m
          ),
        };
      });

      if (!wasUnlocked && updatedGate.dmUnlocked) {
        toast(`Direct messaging unlocked for ${updatedGate.facultyName}.`, "ok");
      } else {
        toast(material.readByMe ? "Reflection note updated." : "Marked as read.", "ok");
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not record reading status.", "err");
    } finally {
      setMarkingRead(false);
    }
  };

  const handleDownloadAttachment = async (material: FacultyMaterialDto) => {
    if (!session.signedIn) {
      toast("Sign in to download attached files.", "info");
      return;
    }
    setDownloadingId(material.id);
    try {
      const url = await facultyMaterialDownload(material.id);
      const a = document.createElement("a");
      a.href = url;
      a.download = material.fileName || `${material.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Download failed.", "err");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSendDirectMessage = async () => {
    if (!hub || dmSending) return;
    setDmError("");
    if (!dmSubject.trim()) {
      setDmError("Please add a concise subject line.");
      return;
    }
    if (!dmBody.trim()) {
      setDmError("Please write your message before sending.");
      return;
    }
    setDmSending(true);
    try {
      const conv = await messagesCreate({
        recipientId: hub.userId,
        subject: dmSubject.trim(),
        body: dmBody.trim(),
      });
      setSentConversation(conv);
      setDmBody("");
      toast(`Direct message sent to ${hub.fullName}.`, "ok");
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Could not send message.";
      setDmError(msg);
      toast(msg, "err");
    } finally {
      setDmSending(false);
    }
  };

  const handleStartInterview = async () => {
    if (!hub || interviewBusy) return;
    if (!session.signedIn) {
      window.location.hash = `#/login?next=${encodeURIComponent(`/faculty/${facultyId}?tab=interview`)}`;
      return;
    }
    setInterviewBusy(true);
    setShowTranscriptOnScorecard(false);
    try {
      const created = await facultyInterviewStart(hub.userId, topicFocus);
      setActiveSession(created);
      setPastSessions((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
      toast(
        created.provider === "gemini"
          ? "Practice interview started with Gemini."
          : "Practice interview started in local mode.",
        "ok"
      );
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not start interview.", "err");
    } finally {
      setInterviewBusy(false);
    }
  };

  const handleInterviewReply = async () => {
    if (!activeSession || !interviewInput.trim() || interviewBusy) return;
    const text = interviewInput.trim();
    setInterviewInput("");
    setInterviewBusy(true);
    try {
      const updated = await facultyInterviewReply(activeSession.id, text);
      setActiveSession(updated);
      setPastSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (e) {
      setInterviewInput(text);
      toast(e instanceof ApiError ? e.message : "Failed to send response.", "err");
    } finally {
      setInterviewBusy(false);
    }
  };

  const handleFinishInterview = async () => {
    if (!activeSession || finishing) return;
    setFinishing(true);
    try {
      const completed = await facultyInterviewFinish(activeSession.id);
      setActiveSession(completed);
      setPastSessions((prev) => prev.map((s) => (s.id === completed.id ? completed : s)));
      toast("Interview scorecard is ready.", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to score interview.", "err");
    } finally {
      setFinishing(false);
    }
  };

  const copyBriefToMessage = async (brief: string) => {
    setDmBody(brief);
    if (hub && !dmSubject.trim()) {
      setDmSubject(`Research inquiry following ${hub.fullName}'s readings`);
    }
    setSentConversation(null);
    setTab("message");
    try {
      await navigator.clipboard.writeText(brief);
    } catch {
      // Clipboard may be restricted; composer is already populated.
    }
    toast("Readiness brief copied into your Direct message draft.", "ok");
  };

  const copyBriefOnly = async (brief: string) => {
    try {
      await navigator.clipboard.writeText(brief);
      toast("Readiness brief copied to clipboard.", "ok");
    } catch {
      toast("Select the text directly to copy it.", "info");
    }
  };

  const latestReadinessBrief = useMemo(() => {
    if (activeSession?.readinessBrief) return activeSession.readinessBrief;
    const completed = pastSessions.find((s) => s.status === "COMPLETED" && s.readinessBrief);
    return completed?.readinessBrief ?? null;
  }, [activeSession, pastSessions]);

  const filteredMaterials = useMemo(() => {
    if (!hub) return [];
    return hub.materials.filter((m) => {
      if (readingFilter === "REQUIRED") return m.requiredForContact;
      if (readingFilter === "UNREAD") return !m.readByMe;
      return true;
    });
  }, [hub, readingFilter]);

  if (loading) return <HubSkeleton />;

  if (error || !hub) {
    return (
      <main className="min-h-[100dvh] max-w-5xl mx-auto px-4 sm:px-6 md:px-10 pt-28 pb-24 space-y-6">
        <a
          href="#/faculty"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Faculty directory
        </a>
        <CleanEmptyState
          title="Could not load faculty profile"
          description={error || "This professor profile could not be found."}
          action={
            <PillButton variant="ghost" onClick={loadHub}>
              Try again
            </PillButton>
          }
        />
      </main>
    );
  }

  const gate = hub.gateStatus;
  const isRoleExempt = session.signedIn && (session.role === "Admin" || session.role === "Faculty");
  const canSendDm = session.signedIn && (gate.dmUnlocked || isRoleExempt);
  const progressPct =
    gate.requiredCount === 0
      ? 100
      : Math.min(100, Math.round((gate.readCount / gate.requiredCount) * 100));

  const nextUnreadRequired =
    hub.materials.find((m) => m.requiredForContact && !m.readByMe) ?? null;

  const focusChips = [
    ...hub.materials.slice(0, 3).map((m) => m.title),
    ...hub.projects.slice(0, 2).map((p) => p.title),
  ];

  const activeProvider =
    activeSession?.provider ?? (hub.geminiConfigured ? "gemini" : "local-simulator");
  const isGeminiBadge = activeProvider === "gemini";

  const affiliationLine = [
    hub.profile?.department,
    hub.institution,
    hub.labs.length > 0 ? hub.labs.join(", ") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const interests = (hub.profile?.researchInterests ?? "")
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  const websiteHref = hub.profile?.website ? normalizeExternalUrl(hub.profile.website) : "";
  const linkedInHref = hub.profile?.linkedIn ? normalizeExternalUrl(hub.profile.linkedIn) : "";

  const nextOtherUnread = selectedMaterial
    ? hub.materials.find(
        (m) => m.requiredForContact && !m.readByMe && m.id !== selectedMaterial.id
      ) ?? null
    : null;

  return (
    <main className="min-h-[100dvh] max-w-5xl mx-auto px-4 sm:px-6 md:px-10 pt-24 md:pt-28 pb-28 space-y-8">
      {/* Back Navigation */}
      <div>
        <a
          href="#/faculty"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Faculty directory
        </a>
      </div>

      {/* Clean Profile Header */}
      <header className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold tracking-tight"
            style={{
              background: "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))",
              color: "var(--oxford)",
              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 18%, transparent)",
            }}
          >
            {getInitials(hub.fullName)}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
                {hub.fullName}
              </h1>
              {affiliationLine && (
                <p className="mt-1.5 text-sm sm:text-base text-[var(--ink-soft)]">
                  {affiliationLine}
                </p>
              )}
            </div>

            {hub.profile?.bio && (
              <p className="max-w-[65ch] text-sm sm:text-[0.98rem] leading-relaxed text-[var(--ink-soft)]">
                {hub.profile.bio}
              </p>
            )}

            {/* Interests + External Links */}
            {(interests.length > 0 || websiteHref || linkedInHref) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {interests.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]"
                  >
                    {topic}
                  </span>
                ))}

                {(websiteHref || linkedInHref) && (
                  <div className="flex flex-wrap items-center gap-4 ml-auto">
                    {websiteHref && (
                      <a
                        href={websiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-[var(--oxford)] hover:underline whitespace-nowrap"
                      >
                        Lab website
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </a>
                    )}
                    {linkedInHref && (
                      <a
                        href={linkedInHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-[var(--oxford)] hover:underline whitespace-nowrap"
                      >
                        LinkedIn
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Compact Horizontal Status Banner */}
        <BezelCard innerClassName="px-5 py-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                {gate.dmUnlocked ? (
                  <span
                    className="inline-flex items-center gap-1.5 text-sm font-semibold"
                    style={{ color: "var(--moss)" }}
                  >
                    <Unlock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {gate.requiredCount === 0
                      ? "Direct messaging is open"
                      : `${gate.readCount} of ${gate.requiredCount} required works read`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
                    <BookOpen className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                    {gate.readCount} of {gate.requiredCount} required works read
                  </span>
                )}
                <span className="text-xs text-[var(--ink-faint)]">
                  {gate.dmUnlocked
                    ? "Ready to message"
                    : "Complete required readings to unlock messaging"}
                </span>
              </div>

              <div
                className="h-1.5 w-full max-w-md rounded-full bg-[var(--paper-deep)] overflow-hidden"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Required readings progress"
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${progressPct}%`,
                    background: gate.dmUnlocked ? "var(--moss)" : "var(--oxford)",
                    transitionTimingFunction: "var(--ease-fluid)",
                  }}
                />
              </div>
            </div>

            <div className="shrink-0">
              {!gate.dmUnlocked && nextUnreadRequired ? (
                <PillButton
                  variant="accent"
                  onClick={() => openMaterialReader(nextUnreadRequired)}
                >
                  Read next work
                </PillButton>
              ) : (
                <PillButton variant="accent" onClick={() => setTab("message")}>
                  Message professor
                </PillButton>
              )}
            </div>
          </div>
        </BezelCard>
      </header>

      {/* Clean Pill Tab Switcher */}
      <div className="overflow-x-auto no-scrollbar -mx-1 px-1">
        <div
          role="tablist"
          aria-label="Faculty hub workspace"
          className="inline-flex items-center gap-1 rounded-full bg-[var(--paper-deep)] p-1.5 ring-1 ring-[var(--rule)]"
        >
          {(
            [
              {
                k: "readings" as const,
                label: "Required readings",
                icon: BookOpen,
                badge:
                  gate.requiredCount > 0
                    ? `${gate.readCount}/${gate.requiredCount}`
                    : `${hub.materials.length}`,
              },
              {
                k: "message" as const,
                label: "Direct message",
                icon: canSendDm ? MessageSquare : Lock,
                badge: canSendDm ? "Open" : "Locked",
              },
              {
                k: "interview" as const,
                label: "Practice interview",
                icon: Sparkles,
                badge: null,
              },
            ] as const
          ).map((item) => {
            const active = tab === item.k;
            const Icon = item.icon;
            return (
              <button
                key={item.k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.k)}
                className={`inline-flex items-center gap-2 rounded-full px-4 sm:px-5 py-2.5 text-sm font-semibold whitespace-nowrap transition-all duration-300 active:scale-[0.98] ${
                  active
                    ? "bg-[var(--ink)] text-[var(--paper)] shadow-sm"
                    : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                      active
                        ? "bg-[color-mix(in_srgb,var(--paper)_16%,transparent)] text-[var(--paper)]"
                        : "bg-[var(--paper-raised)] text-[var(--ink-soft)]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── TAB 1: REQUIRED READINGS ─── */}
      {tab === "readings" && (
        <section role="tabpanel" aria-label="Required readings" className="space-y-5">
          {hub.materials.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--ink-soft)]">
                {hub.materials.length} {hub.materials.length === 1 ? "reading" : "readings"} from {hub.fullName}
              </p>

              <div
                role="group"
                aria-label="Filter readings"
                className="inline-flex items-center rounded-full bg-[var(--paper-deep)] p-1 ring-1 ring-[var(--rule)]"
              >
                {(
                  [
                    { k: "ALL", label: "All" },
                    { k: "REQUIRED", label: "Required" },
                    { k: "UNREAD", label: "Unread" },
                  ] as const
                ).map((f) => {
                  const active = readingFilter === f.k;
                  return (
                    <button
                      key={f.k}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setReadingFilter(f.k)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-all duration-300 ${
                        active
                          ? "bg-[var(--ink)] text-[var(--paper)] shadow-sm"
                          : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredMaterials.length === 0 ? (
            <CleanEmptyState
              title={
                hub.materials.length === 0
                  ? "No uploaded works yet"
                  : "No readings match this filter"
              }
              description={
                hub.materials.length === 0
                  ? `${hub.fullName} has not added prerequisite readings yet. You can reach out directly or practice an interview.`
                  : "Switch back to all readings to see the complete list."
              }
              action={
                readingFilter !== "ALL" ? (
                  <PillButton variant="ghost" onClick={() => setReadingFilter("ALL")}>
                    Show all readings
                  </PillButton>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {filteredMaterials.map((m) => {
                const metaParts = [
                  formatMaterialType(m.materialType),
                  m.venue,
                  m.publicationYear ? String(m.publicationYear) : null,
                  `${m.estimatedReadMinutes} min read`,
                ].filter(Boolean);

                return (
                  <article key={m.id}>
                    <BezelCard
                      interactive
                      innerClassName="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {m.readByMe ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                              style={{
                                background: "color-mix(in srgb, var(--moss) 12%, transparent)",
                                color: "var(--moss)",
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              Read
                            </span>
                          ) : m.requiredForContact ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                              style={{
                                background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                                color: "var(--oxford)",
                              }}
                            >
                              <Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              Required
                            </span>
                          ) : (
                            <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-soft)]">
                              Optional
                            </span>
                          )}

                          <span className="text-xs text-[var(--ink-faint)]">
                            {metaParts.join(" · ")}
                          </span>
                        </div>

                        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink)] leading-snug">
                          <button
                            type="button"
                            onClick={() => openMaterialReader(m)}
                            className="text-left hover:text-[var(--oxford)] transition-colors"
                          >
                            {m.title}
                          </button>
                        </h2>

                        <p className="line-clamp-2 max-w-[68ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                          {m.summary}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <PillButton
                          variant={m.readByMe ? "ghost" : "primary"}
                          withIcon={!m.readByMe}
                          onClick={() => openMaterialReader(m)}
                        >
                          {m.readByMe ? "Re-read" : "Read work"}
                        </PillButton>
                      </div>
                    </BezelCard>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ─── TAB 2: DIRECT MESSAGE ─── */}
      {tab === "message" && (
        <section role="tabpanel" aria-label="Direct message">
          {!session.signedIn ? (
            <CleanEmptyState
              title={`Sign in to message ${hub.fullName}`}
              description="Track your reading progress and send messages directly from your account."
              action={
                <PillLink
                  href={`#/login?next=${encodeURIComponent(`/faculty/${facultyId}?tab=message`)}`}
                  variant="accent"
                >
                  Sign in to continue
                </PillLink>
              }
            />
          ) : !canSendDm ? (
            /* Calm Centered Lock Card */
            <BezelCard innerClassName="px-6 py-10 sm:px-10 sm:py-12 text-center">
              <div
                aria-hidden="true"
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{
                  background: "color-mix(in srgb, var(--oxford) 10%, var(--paper))",
                  color: "var(--oxford)",
                }}
              >
                <Lock className="h-5 w-5" strokeWidth={1.75} />
              </div>

              <h2 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
                Complete required readings to unlock messaging
              </h2>
              <p className="mx-auto mt-2 max-w-[52ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                Read the remaining {gate.missingMaterials.length}{" "}
                {gate.missingMaterials.length === 1 ? "work" : "works"} below ({gate.readCount} of{" "}
                {gate.requiredCount} completed) to open direct messaging with {hub.fullName}.
              </p>

              <div className="mx-auto mt-7 max-w-lg space-y-2.5 text-left">
                {gate.missingMaterials.map((missing) => {
                  const fullMat = hub.materials.find((m) => m.id === missing.id);
                  return (
                    <button
                      key={missing.id}
                      type="button"
                      onClick={() => {
                        if (fullMat) openMaterialReader(fullMat);
                        else setTab("readings");
                      }}
                      className="group w-full flex items-center justify-between gap-4 rounded-2xl bg-[var(--paper)] px-4 py-3.5 text-left ring-1 ring-[var(--rule-strong)] hover:ring-[var(--oxford)] transition-all duration-300 active:scale-[0.99]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--oxford)]">
                          {formatMaterialType(missing.materialType)}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-[var(--ink)] group-hover:text-[var(--oxford)] transition-colors">
                          {missing.title}
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--ink-soft)] group-hover:text-[var(--oxford)]">
                        Read
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </BezelCard>
          ) : (
            /* Unlocked Minimalist Composer */
            <BezelCard innerClassName="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--rule)]">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                    Message {hub.fullName}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    Reference specific findings or questions from their works for a thoughtful reply.
                  </p>
                </div>
                <a
                  href="#/messages"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--oxford)] hover:underline whitespace-nowrap"
                >
                  Open inbox
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>

              {isRoleExempt && !gate.dmUnlocked && (
                <div className="rounded-2xl bg-[var(--paper)] px-4 py-3 text-xs text-[var(--ink-soft)] ring-1 ring-[var(--rule)]">
                  Signed in as <strong className="text-[var(--ink)]">{session.role}</strong>. Faculty and administrator accounts can message colleagues directly.
                </div>
              )}

              {latestReadinessBrief && (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5"
                  style={{
                    background: "color-mix(in srgb, var(--oxford) 7%, var(--paper))",
                    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--oxford) 18%, transparent)",
                  }}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
                    <div className="text-sm text-[var(--ink)]">
                      Your practice interview readiness brief is ready to insert.
                    </div>
                  </div>
                  <PillButton
                    variant="ghost"
                    onClick={() => copyBriefToMessage(latestReadinessBrief)}
                  >
                    Insert brief
                  </PillButton>
                </div>
              )}

              {sentConversation && (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5"
                  style={{
                    background: "color-mix(in srgb, var(--moss) 10%, var(--paper))",
                    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--moss) 25%, transparent)",
                  }}
                >
                  <div className="flex items-center gap-2 text-sm text-[var(--ink)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "var(--moss)" }} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      Your message to <strong>{hub.fullName}</strong> has been sent.
                    </span>
                  </div>
                  <PillLink href={`#/messages/${sentConversation.id}`} variant="primary">
                    View thread
                  </PillLink>
                </div>
              )}

              <div className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="hub-dm-subject" className="block text-sm font-medium text-[var(--ink)]">
                    Subject
                  </label>
                  <input
                    id="hub-dm-subject"
                    value={dmSubject}
                    onChange={(e) => setDmSubject(e.target.value)}
                    placeholder={`Research inquiry for ${hub.fullName}`}
                    disabled={dmSending}
                    className="w-full rounded-xl bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="hub-dm-body" className="block text-sm font-medium text-[var(--ink)]">
                    Message
                  </label>
                  <textarea
                    id="hub-dm-body"
                    rows={7}
                    value={dmBody}
                    onChange={(e) => setDmBody(e.target.value)}
                    placeholder={`Mention a specific method, result, or question from ${hub.fullName}'s readings...`}
                    disabled={dmSending}
                    className="w-full resize-y rounded-xl bg-[var(--paper)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
                  />
                  {dmError && (
                    <p role="alert" className="text-xs font-medium" style={{ color: "var(--oxblood)" }}>
                      {dmError}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setTab("interview")}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
                  >
                    <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Rehearse in Practice interview first
                  </button>

                  <PillButton
                    variant="accent"
                    withIcon={false}
                    onClick={handleSendDirectMessage}
                    disabled={dmSending || !dmSubject.trim() || !dmBody.trim()}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {dmSending ? "Sending..." : "Send message"}
                    </span>
                  </PillButton>
                </div>
              </div>
            </BezelCard>
          )}
        </section>
      )}

      {/* ─── TAB 3: PRACTICE INTERVIEW ─── */}
      {tab === "interview" && (
        <section role="tabpanel" aria-label="Practice interview">
          <BezelCard innerClassName="p-0 overflow-hidden">
            {/* Calm Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[var(--rule)]">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-[var(--ink)] truncate">
                  {activeSession?.topicFocus
                    ? activeSession.topicFocus
                    : `Mock interview with ${hub.fullName}`}
                </h2>
                {activeSession?.status === "ACTIVE" && (
                  <p className="text-xs text-[var(--ink-faint)] tabular-nums">
                    {activeSession.turns.filter((t) => t.speaker === "CANDIDATE").length}{" "}
                    {activeSession.turns.filter((t) => t.speaker === "CANDIDATE").length === 1
                      ? "response"
                      : "responses"}{" "}
                    sent
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap"
                  style={
                    isGeminiBadge
                      ? {
                          background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                          color: "var(--oxford)",
                        }
                      : {
                          background: "var(--paper-deep)",
                          color: "var(--ink-soft)",
                        }
                  }
                >
                  {isGeminiBadge ? (
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {isGeminiBadge ? "Powered by Gemini" : "Local practice mode"}
                </span>

                {activeSession?.status === "ACTIVE" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveSession(null)}
                      className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-soft)] ring-1 ring-[var(--rule-strong)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)] transition-colors whitespace-nowrap"
                    >
                      All sessions
                    </button>
                    <PillButton
                      variant="accent"
                      withIcon={false}
                      onClick={handleFinishInterview}
                      disabled={finishing || interviewBusy}
                      className="!py-2 !px-4 !text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        {finishing ? "Scoring..." : "Finish and score"}
                      </span>
                    </PillButton>
                  </>
                )}
              </div>
            </div>

            {/* Body */}
            {!session.signedIn ? (
              <div className="px-6 py-12 text-center space-y-4">
                <h3 className="text-lg font-semibold text-[var(--ink)]">
                  Sign in to start a mock interview
                </h3>
                <p className="mx-auto max-w-[50ch] text-sm text-[var(--ink-soft)] leading-relaxed">
                  Practice answering paper-specific questions drawn from {hub.fullName}&apos;s works and receive a readiness brief for your outreach message.
                </p>
                <div className="pt-2">
                  <PillLink
                    href={`#/login?next=${encodeURIComponent(`/faculty/${facultyId}?tab=interview`)}`}
                    variant="accent"
                  >
                    Sign in to practice
                  </PillLink>
                </div>
              </div>
            ) : !activeSession ? (
              /* Start Setup + Past Sessions */
              <div className="px-6 sm:px-10 py-8 sm:py-10 space-y-8 max-w-3xl mx-auto">
                <div className="space-y-2">
                  <h3 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                    Rehearse before you reach out
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
                    Answer targeted questions grounded in {hub.fullName}&apos;s{" "}
                    {hub.materials.length} uploaded {hub.materials.length === 1 ? "work" : "works"} and active projects. Finish whenever ready for a rubric scorecard and an outreach brief.
                  </p>
                </div>

                {focusChips.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-[var(--ink-soft)]">
                      Choose a focus topic (optional)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {focusChips.map((chip) => {
                        const selected = topicFocus === chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setTopicFocus(selected ? "" : chip)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-medium text-left transition-all duration-300 active:scale-[0.98] ${
                              selected
                                ? "bg-[var(--oxford)] text-[var(--primary-foreground)]"
                                : "bg-[var(--paper)] text-[var(--ink-soft)] ring-1 ring-[var(--rule-strong)] hover:text-[var(--ink)]"
                            }`}
                          >
                            {chip.length > 52 ? `${chip.slice(0, 52)}...` : chip}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label htmlFor="interview-topic" className="block text-sm font-medium text-[var(--ink)]">
                    Custom topic focus (optional)
                  </label>
                  <input
                    id="interview-topic"
                    value={topicFocus}
                    onChange={(e) => setTopicFocus(e.target.value)}
                    placeholder="e.g. Uncertainty calibration under distribution shift"
                    className="w-full rounded-xl bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
                  />
                </div>

                <div>
                  <PillButton
                    variant="accent"
                    onClick={handleStartInterview}
                    disabled={interviewBusy}
                  >
                    {interviewBusy ? "Starting session..." : "Start practice interview"}
                  </PillButton>
                </div>

                {pastSessions.length > 0 && (
                  <div className="pt-6 border-t border-[var(--rule)] space-y-3">
                    <h4 className="text-sm font-semibold text-[var(--ink)]">
                      Past practice sessions ({pastSessions.length})
                    </h4>
                    <ul className="space-y-2.5">
                      {pastSessions.map((s) => (
                        <li
                          key={s.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--paper)] px-4 py-3.5 ring-1 ring-[var(--rule)]"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className="font-semibold"
                                style={{
                                  color: s.status === "COMPLETED" ? "var(--moss)" : "var(--oxford)",
                                }}
                              >
                                {s.status === "COMPLETED" ? "Completed" : "In progress"}
                              </span>
                              {s.overallScore != null && (
                                <span className="font-semibold tabular-nums text-[var(--ink)]">
                                  · {s.overallScore}/100
                                </span>
                              )}
                              {s.createdAt && (
                                <span className="text-[var(--ink-faint)]">
                                  · {fmtDate(s.createdAt)}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-sm font-medium text-[var(--ink)]">
                              {s.topicFocus || "General research screening"}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setActiveSession(s);
                              setShowTranscriptOnScorecard(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--ink)] ring-1 ring-[var(--rule-strong)] hover:bg-[var(--paper-deep)] transition-colors whitespace-nowrap"
                          >
                            {s.status === "ACTIVE" ? "Resume" : "View scorecard"}
                            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : activeSession.status === "ACTIVE" ? (
              /* Active Chat Conversation */
              <div className="flex flex-col">
                <div
                  ref={chatScrollRef}
                  className="max-h-[54vh] min-h-[320px] overflow-y-auto ledger-scroll bg-[var(--paper)] px-5 sm:px-8 py-6 space-y-5"
                >
                  {activeSession.turns.map((turn) => {
                    const isCandidate = turn.speaker === "CANDIDATE";
                    return (
                      <div
                        key={turn.id}
                        className={`flex flex-col ${isCandidate ? "items-end" : "items-start"}`}
                      >
                        <span className="mb-1.5 px-1 text-xs font-medium text-[var(--ink-faint)]">
                          {isCandidate ? "You" : hub.fullName}
                        </span>
                        <div
                          className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 sm:px-5 py-3.5 text-sm leading-relaxed whitespace-pre-line ${
                            isCandidate
                              ? "rounded-tr-sm bg-[var(--oxford)] text-[var(--primary-foreground)]"
                              : "rounded-tl-sm bg-[var(--paper-raised)] text-[var(--ink)] ring-1 ring-[var(--rule)]"
                          }`}
                        >
                          {turn.message}
                        </div>
                      </div>
                    );
                  })}

                  {interviewBusy && (
                    <div className="flex flex-col items-start">
                      <span className="mb-1.5 px-1 text-xs font-medium text-[var(--ink-faint)]">
                        {hub.fullName}
                      </span>
                      <div className="rounded-2xl rounded-tl-sm bg-[var(--paper-raised)] px-5 py-3.5 text-sm text-[var(--ink-soft)] ring-1 ring-[var(--rule)] animate-pulse">
                        Reviewing your response...
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Composer Bar */}
                <div className="sticky bottom-0 border-t border-[var(--rule)] bg-[var(--paper-raised)] p-4 sm:p-5 space-y-2">
                  <div className="flex items-end gap-3 rounded-2xl bg-[var(--paper)] p-2.5 pl-4 ring-1 ring-[var(--rule-strong)] focus-within:ring-2 focus-within:ring-[var(--oxford)] transition-shadow duration-300">
                    <textarea
                      rows={2}
                      value={interviewInput}
                      onChange={(e) => setInterviewInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleInterviewReply();
                        }
                      }}
                      disabled={interviewBusy || finishing}
                      aria-label="Your interview response"
                      placeholder="Write your response referencing methods or findings from the papers..."
                      className="w-full resize-none bg-transparent py-1.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleInterviewReply}
                      disabled={interviewBusy || finishing || !interviewInput.trim()}
                      aria-label="Send response"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--oxford)] text-[var(--primary-foreground)] hover:bg-[var(--oxford-soft)] disabled:opacity-40 transition-all duration-300 active:scale-[0.96]"
                    >
                      <Send className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <p className="px-1 text-xs text-[var(--ink-faint)]">
                    Tip: 2 to 4 grounded turns produce the clearest feedback. Press Enter to send, Shift+Enter for a new line.
                  </p>
                </div>
              </div>
            ) : (
              /* Calm Completed Scorecard Panel */
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                      Interview scorecard
                    </h3>
                    {activeSession.completedAt && (
                      <p className="mt-0.5 text-xs text-[var(--ink-faint)]">
                        Completed {fmtDate(activeSession.completedAt)}
                      </p>
                    )}
                  </div>

                  <PillButton
                    variant="ghost"
                    onClick={() => {
                      setActiveSession(null);
                      setShowTranscriptOnScorecard(false);
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      New practice session
                    </span>
                  </PillButton>
                </div>

                {/* Score Overview */}
                <div className="rounded-2xl bg-[var(--paper)] p-5 sm:p-6 ring-1 ring-[var(--rule)] space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-[var(--rule)]">
                    <div>
                      <div className="text-xs font-medium text-[var(--ink-soft)]">
                        Overall readiness
                      </div>
                      <div className="mt-0.5 text-sm text-[var(--ink-faint)]">
                        Evaluated against {hub.fullName}&apos;s uploaded works
                      </div>
                    </div>
                    <div
                      className="text-4xl font-bold tabular-nums tracking-tight"
                      style={{ color: scoreColor(activeSession.overallScore ?? 0) }}
                    >
                      {activeSession.overallScore ?? 0}
                      <span className="text-sm font-medium text-[var(--ink-faint)]"> / 100</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { label: "Overall readiness", value: activeSession.overallScore ?? 0 },
                      { label: "Literature mastery", value: activeSession.literatureScore ?? 0 },
                      { label: "Technical depth", value: activeSession.technicalScore ?? 0 },
                      { label: "Lab alignment", value: activeSession.alignmentScore ?? 0 },
                    ].map((metric) => (
                      <div key={metric.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--ink-soft)]">{metric.label}</span>
                          <span
                            className="font-semibold tabular-nums"
                            style={{ color: scoreColor(metric.value) }}
                          >
                            {metric.value}/100
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--paper-deep)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.max(0, Math.min(100, metric.value))}%`,
                              background: scoreColor(metric.value),
                              transitionTimingFunction: "var(--ease-fluid)",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Coaching Summary */}
                {activeSession.feedbackSummary && (
                  <div className="rounded-2xl bg-[var(--paper)] p-5 space-y-2 ring-1 ring-[var(--rule)]">
                    <h4 className="text-sm font-semibold text-[var(--ink)]">Coaching summary</h4>
                    <p className="max-w-[68ch] text-sm leading-relaxed text-[var(--ink-soft)]">
                      {activeSession.feedbackSummary}
                    </p>
                  </div>
                )}

                {/* Readiness Brief with 1-Click Flow */}
                {activeSession.readinessBrief && (
                  <div className="rounded-2xl bg-[var(--paper)] p-5 sm:p-6 ring-1 ring-[var(--rule)] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[var(--ink)]">
                        Outreach readiness brief
                      </h4>
                      <button
                        type="button"
                        onClick={() => copyBriefOnly(activeSession.readinessBrief!)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
                      >
                        <Clipboard className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Copy text
                      </button>
                    </div>

                    <blockquote className="rounded-xl bg-[var(--paper-raised)] p-4 text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line ring-1 ring-[var(--rule)]">
                      {activeSession.readinessBrief}
                    </blockquote>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <PillButton
                        variant="accent"
                        onClick={() => copyBriefToMessage(activeSession.readinessBrief!)}
                      >
                        Copy readiness brief to message
                      </PillButton>

                      <button
                        type="button"
                        onClick={() => setShowTranscriptOnScorecard((v) => !v)}
                        className="text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
                      >
                        {showTranscriptOnScorecard
                          ? "Hide transcript"
                          : `Review transcript (${activeSession.turns.length} turns)`}
                      </button>
                    </div>
                  </div>
                )}

                {showTranscriptOnScorecard && (
                  <div className="rounded-2xl bg-[var(--paper)] p-5 ring-1 ring-[var(--rule)] space-y-4">
                    {activeSession.turns.map((turn) => (
                      <div
                        key={turn.id}
                        className="space-y-1 pb-3 border-b border-[var(--rule)] last:border-b-0 last:pb-0"
                      >
                        <div className="text-xs font-semibold text-[var(--ink-soft)]">
                          {turn.speaker === "CANDIDATE" ? "You" : hub.fullName}
                        </div>
                        <p className="text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
                          {turn.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </BezelCard>
        </section>
      )}

      {/* Quiet Active Research Projects Section (below workspace so tabs stay uncluttered) */}
      {hub.projects.length > 0 && (
        <section aria-label="Active research projects" className="pt-4 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
            <FlaskConical className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Active research projects ({hub.projects.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {hub.projects.map((p) => {
              const details = [
                p.lab,
                p.field,
                p.openings != null ? `${p.openings} open` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <BezelCard key={p.id} interactive innerClassName="p-5">
                  <a
                    href={`#/research/${p.id}`}
                    className="group flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-base font-semibold text-[var(--ink)] group-hover:text-[var(--oxford)] transition-colors leading-snug">
                        {p.title}
                      </h3>
                      {details && (
                        <p className="text-xs text-[var(--ink-soft)] truncate">{details}</p>
                      )}
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-[var(--ink-faint)] group-hover:text-[var(--oxford)] transition-colors mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </a>
                </BezelCard>
              );
            })}
          </div>
        </section>
      )}

      {/* ─── DISTRACTION-FREE READING MODAL ─── */}
      {selectedMaterial && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-sm"
          onClick={() => setSelectedMaterialId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reader-modal-title"
            className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-[24px] bg-[var(--paper-raised)] shadow-2xl ring-1 ring-[var(--rule-strong)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[var(--rule)]">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-soft)]">
                    {formatMaterialType(selectedMaterial.materialType)}
                  </span>
                  {selectedMaterial.requiredForContact && (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        background: "color-mix(in srgb, var(--oxford) 11%, transparent)",
                        color: "var(--oxford)",
                      }}
                    >
                      Required for DM
                    </span>
                  )}
                  {selectedMaterial.readByMe && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        background: "color-mix(in srgb, var(--moss) 12%, transparent)",
                        color: "var(--moss)",
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Read{selectedMaterial.readAt ? ` · ${fmtDate(selectedMaterial.readAt)}` : ""}
                    </span>
                  )}
                </div>

                <h2
                  id="reader-modal-title"
                  className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] leading-snug"
                >
                  {selectedMaterial.title}
                </h2>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-soft)]">
                  <span>{hub.fullName}</span>
                  {selectedMaterial.venue && <span>· {selectedMaterial.venue}</span>}
                  {selectedMaterial.publicationYear && (
                    <span>· {selectedMaterial.publicationYear}</span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    · <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {selectedMaterial.estimatedReadMinutes} min read
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedMaterialId(null)}
                aria-label="Close reader"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--paper-deep)] text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Modal Scrollable Reading Body */}
            <div className="flex-1 overflow-y-auto ledger-scroll px-6 sm:px-10 py-7 space-y-7">
              {/* External link & file download */}
              {(selectedMaterial.externalUrl || selectedMaterial.hasUploadedFile) && (
                <div className="flex flex-wrap items-center gap-3">
                  {selectedMaterial.externalUrl && (
                    <a
                      href={normalizeExternalUrl(selectedMaterial.externalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper)] px-3.5 py-2 text-xs font-semibold text-[var(--oxford)] ring-1 ring-[var(--rule-strong)] hover:ring-[var(--oxford)] transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Open external source
                    </a>
                  )}
                  {selectedMaterial.hasUploadedFile && (
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(selectedMaterial)}
                      disabled={downloadingId === selectedMaterial.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] ring-1 ring-[var(--rule-strong)] hover:ring-[var(--oxford)] transition-colors disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {downloadingId === selectedMaterial.id
                        ? "Downloading..."
                        : `Download ${selectedMaterial.fileName ?? "attachment"}`}
                    </button>
                  )}
                </div>
              )}

              {/* Summary */}
              <div className="rounded-2xl bg-[var(--paper)] p-5 space-y-1.5 ring-1 ring-[var(--rule)]">
                <div className="text-xs font-semibold text-[var(--oxford)]">Summary</div>
                <p className="max-w-[65ch] text-sm leading-7 text-[var(--ink)]">
                  {selectedMaterial.summary}
                </p>
              </div>

              {/* Key Takeaways */}
              {selectedMaterial.keyTakeaways && (
                <div className="rounded-2xl bg-[var(--paper)] p-5 space-y-2 ring-1 ring-[var(--rule)]">
                  <div className="text-xs font-semibold text-[var(--ink)]">Key takeaways</div>
                  <div className="max-w-[65ch] text-sm leading-7 text-[var(--ink-soft)] whitespace-pre-line">
                    {selectedMaterial.keyTakeaways}
                  </div>
                </div>
              )}

              {/* Full Reading Text */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-faint)]">
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Full reading</span>
                </div>
                <div className="max-w-[65ch] space-y-4">
                  {selectedMaterial.contentText
                    .split(/\n\s*\n/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p
                        key={idx}
                        className="text-[0.98rem] leading-7 text-[var(--ink)]"
                      >
                        {para}
                      </p>
                    ))}
                </div>
              </div>

              {/* Optional Short Reflection Note */}
              {session.signedIn && (
                <div className="pt-5 border-t border-[var(--rule)] space-y-2">
                  <label
                    htmlFor="reflection-note"
                    className="block text-sm font-medium text-[var(--ink)]"
                  >
                    Reflection note (optional)
                  </label>
                  <textarea
                    id="reflection-note"
                    rows={3}
                    value={reflectionNote}
                    onChange={(e) => setReflectionNote(e.target.value)}
                    placeholder="Note a question, method detail, or idea you want to bring up with the professor..."
                    className="w-full resize-y rounded-xl bg-[var(--paper)] px-4 py-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-faint)] ring-1 ring-[var(--rule-strong)] focus:ring-2 focus:ring-[var(--oxford)] outline-none transition-shadow duration-300"
                  />
                  <p className="text-xs text-[var(--ink-faint)]">
                    Saved privately with your reading record for your own reference.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Sticky Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 sm:px-8 py-4 border-t border-[var(--rule)] bg-[var(--paper-raised)]">
              {!session.signedIn ? (
                <>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Sign in to save your reading completion and unlock direct messaging.
                  </p>
                  <PillLink
                    href={`#/login?next=${encodeURIComponent(`/faculty/${facultyId}`)}`}
                    variant="accent"
                  >
                    Sign in
                  </PillLink>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    {gate.dmUnlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMaterialId(null);
                          setTab("message");
                        }}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
                        style={{ color: "var(--moss)" }}
                      >
                        Go to Direct message
                        <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    ) : nextOtherUnread ? (
                      <button
                        type="button"
                        onClick={() => openMaterialReader(nextOtherUnread)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--oxford)] transition-colors"
                      >
                        Next required work
                        <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedMaterialId(null)}
                        className="text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors"
                      >
                        Close
                      </button>
                    )}
                  </div>

                  <PillButton
                    variant="accent"
                    withIcon={false}
                    onClick={() => handleMarkRead(selectedMaterial)}
                    disabled={markingRead}
                  >
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      {markingRead
                        ? "Saving..."
                        : selectedMaterial.readByMe
                        ? "Save reflection note"
                        : "Mark as read"}
                    </span>
                  </PillButton>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

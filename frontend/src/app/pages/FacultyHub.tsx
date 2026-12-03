import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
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
  GraduationCap,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Unlock,
} from "lucide-react";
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

function HubSkeleton() {
  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-28 pb-24 space-y-6">
      <div className="h-4 w-32 rounded" style={{ background: "var(--rule-strong)", opacity: 0.5 }} />
      <div className="h-12 w-2/3 rounded" style={{ background: "var(--rule-strong)", opacity: 0.4 }} />
      <div className="grid grid-cols-12 gap-6 pt-4">
        <div className="col-span-12 lg:col-span-8 h-96 border border-[var(--rule)]" style={{ background: "var(--paper-raised)" }} />
        <div className="col-span-12 lg:col-span-4 h-72 border border-[var(--rule)]" style={{ background: "var(--paper-raised)" }} />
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
          : `Research collaboration inquiry`;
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

  const openMaterialReader = (material: FacultyMaterialDto) => {
    setSelectedMaterialId(material.id);
    setReflectionNote(material.myReflectionNote ?? "");
    setTab("readings");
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
        toast(`Direct messaging unlocked for ${updatedGate.facultyName}!`, "ok");
      } else {
        toast(material.readByMe ? "Reading reflection saved" : "Marked as read", "ok");
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not record reading status.", "err");
    } finally {
      setMarkingRead(false);
    }
  };

  const handleDownloadAttachment = async (material: FacultyMaterialDto) => {
    if (!session.signedIn) {
      toast("Sign in to download attached files", "info");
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
      toast(`Direct message sent to ${hub.fullName}`, "ok");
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
          ? "Live Gemini faculty interview started"
          : "Grounded faculty interview started",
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
      toast("Interview scorecard ready", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to score interview.", "err");
    } finally {
      setFinishing(false);
    }
  };

  const insertBriefIntoDm = (brief: string) => {
    setDmBody(brief);
    if (hub && !dmSubject.trim()) {
      setDmSubject(`Research inquiry following ${hub.fullName}'s prerequisite readings`);
    }
    setSentConversation(null);
    setTab("message");
    toast("Readiness brief inserted into Direct Message composer", "ok");
  };

  const copyBrief = async (brief: string) => {
    try {
      await navigator.clipboard.writeText(brief);
      toast("Readiness brief copied to clipboard", "ok");
    } catch {
      toast("Could not copy automatically — select text to copy", "info");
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
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-32 pb-24 space-y-5">
        <a href="#/faculty" className="inline-flex items-center gap-2 mono" style={{ color: "var(--gold)" }}>
          <ArrowLeft className="w-3.5 h-3.5" />
          BACK TO FACULTY DIRECTORY
        </a>
        <div
          className="border border-[var(--rule-strong)] p-8 space-y-4"
          style={{ background: "var(--paper-raised)" }}
        >
          <div className="mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
            {error || "Faculty profile not found."}
          </div>
          <button onClick={loadHub} className="btn-ink btn-ghost">
            <span>Retry</span>
          </button>
        </div>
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

  const nextUnreadRequired = hub.materials.find((m) => m.requiredForContact && !m.readByMe) ?? null;

  const focusChips = [
    ...hub.materials.slice(0, 3).map((m) => m.title),
    ...hub.projects.slice(0, 2).map((p) => p.title),
  ];

  const activeProvider = activeSession?.provider ?? (hub.geminiConfigured ? "gemini" : "local-simulator");
  const isGeminiBadge = activeProvider === "gemini";

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-24 md:pt-28 pb-28 space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <a
          href="#/faculty"
          className="inline-flex items-center gap-2 mono hover:text-[var(--gold)] transition-colors"
          style={{ fontSize: 11, color: "var(--ink-soft)" }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          FACULTY DIRECTORY
        </a>
        <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
          FACULTY HUB · #{hub.userId}
        </div>
      </div>

      {/* Professor Dossier Banner */}
      <section
        className="border border-[var(--rule-strong)] p-6 md:p-8 grid grid-cols-12 gap-6 items-start"
        style={{ background: "var(--paper-raised)" }}
      >
        <div className="col-span-12 lg:col-span-8 space-y-4">
          <div className="flex items-center gap-2 flex-wrap mono" style={{ fontSize: 10, color: "var(--gold)" }}>
            <span>FACULTY RESEARCH HUB</span>
            {hub.profile?.department && <span>· {hub.profile.department}</span>}
            {hub.institution && <span>· {hub.institution}</span>}
          </div>

          <h1 className="serif" style={{ fontSize: "clamp(2rem, 4vw, 3.25rem)", lineHeight: 1.08 }}>
            {hub.fullName}
          </h1>

          {(hub.profile?.expertise || hub.labs.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {hub.profile?.expertise && (
                <span className="inline-flex items-center gap-2" style={{ color: "var(--ink)" }}>
                  <GraduationCap className="w-4 h-4 shrink-0" style={{ color: "var(--gold)" }} />
                  {hub.profile.expertise}
                </span>
              )}
              {hub.labs.length > 0 && (
                <span className="inline-flex items-center gap-2" style={{ color: "var(--ink-soft)" }}>
                  <FlaskConical className="w-4 h-4 shrink-0" style={{ color: "var(--oxford)" }} />
                  {hub.labs.join(" · ")}
                </span>
              )}
            </div>
          )}

          {hub.profile?.bio && (
            <p className="text-sm max-w-[70ch] leading-relaxed" style={{ color: "var(--ink-soft)" }}>
              {hub.profile.bio}
            </p>
          )}

          {hub.profile?.researchInterests && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {hub.profile.researchInterests
                .split(/[,;]+/)
                .map((s) => s.trim())
                .filter(Boolean)
                .map((topic) => (
                  <span
                    key={topic}
                    className="mono px-2.5 py-1 border border-[var(--rule)]"
                    style={{ fontSize: 9, background: "var(--paper)", color: "var(--ink-soft)" }}
                  >
                    {topic}
                  </span>
                ))}
            </div>
          )}

          {(hub.profile?.website || hub.profile?.linkedIn) && (
            <div className="flex flex-wrap gap-4 pt-1 mono" style={{ fontSize: 10 }}>
              {hub.profile.website && (
                <a
                  href={/^https?:\/\//i.test(hub.profile.website) ? hub.profile.website : `https://${hub.profile.website}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[var(--gold)]"
                  style={{ color: "var(--oxford)" }}
                >
                  LAB WEBSITE <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {hub.profile.linkedIn && (
                <a
                  href={/^https?:\/\//i.test(hub.profile.linkedIn) ? hub.profile.linkedIn : `https://${hub.profile.linkedIn}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[var(--gold)]"
                  style={{ color: "var(--oxford)" }}
                >
                  LINKEDIN <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Contact Gate Summary Card */}
        <div
          className="col-span-12 lg:col-span-4 border p-5 space-y-4"
          style={{
            borderColor: gate.dmUnlocked ? "var(--moss)" : "var(--gold)",
            background: "var(--paper)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 mono"
              style={{ fontSize: 10, color: gate.dmUnlocked ? "var(--moss)" : "var(--gold)" }}
            >
              {gate.dmUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {gate.dmUnlocked ? "DIRECT MESSAGING UNLOCKED" : "PREREQUISITE READING GATE"}
            </span>
            <span className="mono tabular" style={{ fontSize: 11, color: "var(--ink)" }}>
              {gate.readCount}/{gate.requiredCount}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden" style={{ background: "var(--paper-deep)" }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                background: gate.dmUnlocked ? "var(--moss)" : "var(--gold)",
              }}
            />
          </div>

          <p className="text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            {gate.requiredCount === 0
              ? "This professor has no mandatory reading gate. You can message them or rehearse with the AI interview simulator."
              : gate.dmUnlocked
              ? `You completed all ${gate.requiredCount} required prerequisite works. Direct messaging is now open.`
              : `Read ${gate.requiredCount - gate.readCount} more required work${
                  gate.requiredCount - gate.readCount === 1 ? "" : "s"
                } to unlock direct messaging with ${hub.fullName}.`}
          </p>

          <div className="flex flex-wrap gap-2">
            {!gate.dmUnlocked && nextUnreadRequired ? (
              <button
                onClick={() => openMaterialReader(nextUnreadRequired)}
                className="btn-ink btn-gold w-full justify-center"
              >
                <span>Read next required work</span>
              </button>
            ) : (
              <button
                onClick={() => setTab("message")}
                className="btn-ink btn-gold w-full justify-center"
              >
                <span>Message {hub.fullName.split(" ").slice(-1)[0]}</span>
              </button>
            )}
            <button
              onClick={() => setTab("interview")}
              className="btn-ink btn-ghost w-full justify-center"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Practice AI Interview
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Workspace Navigation Tabs */}
      <nav
        aria-label="Faculty hub sections"
        className="grid grid-cols-1 sm:grid-cols-3 gap-px border border-[var(--rule-strong)]"
        style={{ background: "var(--rule)" }}
      >
        {(
          [
            {
              k: "readings" as const,
              idx: "01",
              label: "Required Readings & Works",
              meta: `${hub.materials.length} work${hub.materials.length === 1 ? "" : "s"} · ${gate.readCount}/${gate.requiredCount} req`,
              icon: BookOpen,
            },
            {
              k: "message" as const,
              idx: "02",
              label: "Direct Message Gate",
              meta: canSendDm ? "Unlocked & ready" : `Locked (${gate.missingMaterials.length} remaining)`,
              icon: canSendDm ? MessageSquare : Lock,
            },
            {
              k: "interview" as const,
              idx: "03",
              label: "AI Faculty Interview Simulator",
              meta: isGeminiBadge ? "Gemini API" : "Grounded Simulator",
              icon: Sparkles,
            },
          ] as const
        ).map((t) => {
          const active = tab === t.k;
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setTab(t.k)}
              className="p-4 md:p-5 text-left transition-colors flex items-start gap-3"
              style={{
                background: active ? "var(--ink)" : "var(--paper-raised)",
                color: active ? "var(--paper)" : "var(--ink)",
              }}
            >
              <Icon
                className="w-4 h-4 shrink-0 mt-1"
                style={{ color: active ? "var(--paper)" : "var(--gold)" }}
              />
              <div className="min-w-0">
                <div
                  className="mono"
                  style={{
                    fontSize: 10,
                    color: active ? "color-mix(in srgb, var(--paper) 75%, transparent)" : "var(--ink-faint)",
                  }}
                >
                  {t.idx} · {t.meta}
                </div>
                <div
                  className="serif mt-1 truncate"
                  style={{
                    fontSize: "1.05rem",
                    color: active ? "var(--paper)" : "var(--ink)",
                  }}
                >
                  {t.label}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Main Grid: Active Workspace (8 cols) + Persistent Side Rail (4 cols) */}
      <div className="grid grid-cols-12 gap-6 md:gap-8 items-start">
        <div className="col-span-12 lg:col-span-8 space-y-6">
          {/* ─── PART 1: REQUIRED READINGS & UPLOADED WORKS ─── */}
          {tab === "readings" && (
            <section className="space-y-6">
              {/* Progress Bar Header */}
              <div
                className="border border-[var(--rule-strong)] p-5 space-y-3"
                style={{ background: "var(--paper-raised)" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
                      PREREQUISITE READING PROGRESS
                    </div>
                    <h2 className="serif mt-1" style={{ fontSize: "1.45rem" }}>
                      {gate.readCount} of {gate.requiredCount} required works read
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["ALL", "REQUIRED", "UNREAD"] as const).map((f) => {
                      const active = readingFilter === f;
                      return (
                        <button
                          key={f}
                          onClick={() => setReadingFilter(f)}
                          className="mono px-3 py-1.5 border"
                          style={{
                            fontSize: 10,
                            borderColor: active ? "var(--ink)" : "var(--rule-strong)",
                            background: active ? "var(--ink)" : "transparent",
                            color: active ? "var(--paper)" : "var(--ink-soft)",
                          }}
                        >
                          {f}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden" style={{ background: "var(--paper-deep)" }}>
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      background: gate.dmUnlocked ? "var(--moss)" : "var(--gold)",
                    }}
                  />
                </div>
              </div>

              {/* Inline Editorial Reader (when a work is selected) */}
              {selectedMaterial && (
                <article
                  className="border-2 p-6 md:p-8 space-y-6"
                  style={{
                    borderColor: selectedMaterial.readByMe ? "var(--moss)" : "var(--gold)",
                    background: "var(--paper-raised)",
                  }}
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap pb-4 border-b border-[var(--rule)]">
                    <button
                      onClick={() => setSelectedMaterialId(null)}
                      className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)]"
                      style={{ fontSize: 10, color: "var(--ink-soft)" }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      CLOSE READER
                    </button>
                    <div className="flex flex-wrap items-center gap-2 mono" style={{ fontSize: 10 }}>
                      <span className="px-2 py-0.5 border border-[var(--rule-strong)]">
                        {formatMaterialType(selectedMaterial.materialType)}
                      </span>
                      {selectedMaterial.requiredForContact && (
                        <span
                          className="px-2 py-0.5 border"
                          style={{ borderColor: "var(--gold)", color: "var(--gold)" }}
                        >
                          REQUIRED FOR DM
                        </span>
                      )}
                      {selectedMaterial.readByMe && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 border"
                          style={{ borderColor: "var(--moss)", color: "var(--moss)" }}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          READ {selectedMaterial.readAt ? `· ${fmtDate(selectedMaterial.readAt)}` : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <header className="space-y-2">
                    <h3 className="serif" style={{ fontSize: "clamp(1.45rem, 2.5vw, 2rem)", lineHeight: 1.18 }}>
                      {selectedMaterial.title}
                    </h3>
                    <div className="mono flex flex-wrap gap-3" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
                      <span>{hub.fullName}</span>
                      {selectedMaterial.venue && <span>· {selectedMaterial.venue}</span>}
                      {selectedMaterial.publicationYear && <span>· {selectedMaterial.publicationYear}</span>}
                      <span className="inline-flex items-center gap-1">
                        · <Clock className="w-3 h-3" /> {selectedMaterial.estimatedReadMinutes} MIN READ
                      </span>
                    </div>

                    {(selectedMaterial.externalUrl || selectedMaterial.hasUploadedFile) && (
                      <div className="flex flex-wrap gap-3 pt-2">
                        {selectedMaterial.externalUrl && (
                          <a
                            href={selectedMaterial.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 mono px-3 py-1.5 border border-[var(--rule-strong)] hover:border-[var(--gold)]"
                            style={{ fontSize: 10, color: "var(--oxford)" }}
                          >
                            EXTERNAL LINK <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {selectedMaterial.hasUploadedFile && (
                          <button
                            onClick={() => handleDownloadAttachment(selectedMaterial)}
                            disabled={downloadingId === selectedMaterial.id}
                            className="inline-flex items-center gap-1.5 mono px-3 py-1.5 border border-[var(--rule-strong)] hover:border-[var(--gold)]"
                            style={{ fontSize: 10, color: "var(--oxford)" }}
                          >
                            <Download className="w-3 h-3" />
                            {downloadingId === selectedMaterial.id
                              ? "DOWNLOADING…"
                              : `DOWNLOAD ${selectedMaterial.fileName ?? "ATTACHMENT"}`}
                          </button>
                        )}
                      </div>
                    )}
                  </header>

                  {/* Executive Summary */}
                  <div
                    className="p-4 border-l-2 space-y-1.5"
                    style={{ borderColor: "var(--gold)", background: "var(--paper)" }}
                  >
                    <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
                      SUMMARY
                    </div>
                    <p className="text-sm leading-relaxed" style={{ color: "var(--ink)" }}>
                      {selectedMaterial.summary}
                    </p>
                  </div>

                  {/* Key Takeaways */}
                  {selectedMaterial.keyTakeaways && (
                    <div className="p-4 border border-[var(--rule)] space-y-2" style={{ background: "var(--paper)" }}>
                      <div className="mono" style={{ fontSize: 10, color: "var(--oxford)" }}>
                        KEY TAKEAWAYS &amp; INTERVIEW CONCEPTS
                      </div>
                      <div className="text-sm whitespace-pre-line leading-relaxed" style={{ color: "var(--ink)" }}>
                        {selectedMaterial.keyTakeaways}
                      </div>
                    </div>
                  )}

                  {/* Full Readable Content */}
                  <div className="space-y-4 pt-2">
                    <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                      FULL READING TEXT
                    </div>
                    <div className="space-y-4 max-w-[70ch]">
                      {selectedMaterial.contentText
                        .split(/\n\s*\n/)
                        .map((p) => p.trim())
                        .filter(Boolean)
                        .map((para, idx) => (
                          <p
                            key={idx}
                            className="text-[0.98rem] leading-[1.78]"
                            style={{ color: "var(--ink)" }}
                          >
                            {para}
                          </p>
                        ))}
                    </div>
                  </div>

                  {/* Reflection Note & Mark as Read */}
                  <div
                    className="pt-6 border-t border-[var(--rule-strong)] space-y-4"
                  >
                    {!session.signedIn ? (
                      <div
                        className="p-4 border border-[var(--gold)] flex flex-wrap items-center justify-between gap-4"
                        style={{ background: "var(--paper)" }}
                      >
                        <div>
                          <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
                            SIGN IN TO RECORD COMPLETION
                          </div>
                          <p className="text-xs mt-1" style={{ color: "var(--ink-soft)" }}>
                            Sign in to mark this work as read and unlock direct messaging.
                          </p>
                        </div>
                        <a
                          href={`#/login?next=${encodeURIComponent(`/faculty/${facultyId}`)}`}
                          className="btn-ink btn-gold"
                        >
                          <span>Sign in</span>
                        </a>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2">
                          <label
                            htmlFor="reflection-note"
                            className="mono block"
                            style={{ fontSize: 10, color: "var(--ink-soft)" }}
                          >
                            OPTIONAL REFLECTION NOTE (SAVED WITH YOUR READING RECORD)
                          </label>
                          <textarea
                            id="reflection-note"
                            rows={3}
                            value={reflectionNote}
                            onChange={(e) => setReflectionNote(e.target.value)}
                            placeholder="Jot down a limitation, baseline idea, or question from this work for your message or AI interview…"
                            className="w-full border border-[var(--rule-strong)] p-3 text-sm"
                            style={{ background: "var(--paper)", color: "var(--ink)" }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            onClick={() => handleMarkRead(selectedMaterial)}
                            disabled={markingRead}
                            className="btn-ink btn-gold"
                            style={{ opacity: markingRead ? 0.65 : 1 }}
                          >
                            <span className="inline-flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4" />
                              {markingRead
                                ? "Saving…"
                                : selectedMaterial.readByMe
                                ? "Save Reflection Note"
                                : "Mark as Read"}
                            </span>
                          </button>

                          {gate.dmUnlocked ? (
                            <button
                              onClick={() => setTab("message")}
                              className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)]"
                              style={{ fontSize: 10, color: "var(--moss)" }}
                            >
                              DM UNLOCKED — COMPOSE MESSAGE <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            (() => {
                              const nextOther = hub.materials.find(
                                (m) => m.requiredForContact && !m.readByMe && m.id !== selectedMaterial.id
                              );
                              return nextOther ? (
                                <button
                                  onClick={() => openMaterialReader(nextOther)}
                                  className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)]"
                                  style={{ fontSize: 10, color: "var(--ink-soft)" }}
                                >
                                  NEXT REQUIRED WORK <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              ) : null;
                            })()
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </article>
              )}

              {/* Works List */}
              {filteredMaterials.length === 0 ? (
                <div
                  className="border border-[var(--rule)] p-10 text-center space-y-2"
                  style={{ background: "var(--paper-raised)" }}
                >
                  <div className="mono" style={{ color: "var(--ink-faint)" }}>
                    {hub.materials.length === 0
                      ? "NO UPLOADED WORKS YET"
                      : "NO WORKS MATCH THIS FILTER"}
                  </div>
                  {readingFilter !== "ALL" && (
                    <button
                      onClick={() => setReadingFilter("ALL")}
                      className="btn-ink btn-ghost mt-2"
                    >
                      <span>Show all works</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredMaterials.map((m, i) => {
                    const isOpen = selectedMaterialId === m.id;
                    return (
                      <article
                        key={m.id}
                        className="border p-5 md:p-6 transition-colors space-y-3"
                        style={{
                          borderColor: isOpen
                            ? "var(--gold)"
                            : m.readByMe
                            ? "var(--moss)"
                            : "var(--rule-strong)",
                          background: "var(--paper-raised)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 mono" style={{ fontSize: 10 }}>
                              <span style={{ color: "var(--gold)" }}>
                                {String(i + 1).padStart(2, "0")}
                              </span>
                              <span className="px-2 py-0.5 border border-[var(--rule-strong)]">
                                {formatMaterialType(m.materialType)}
                              </span>
                              {m.requiredForContact ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 border"
                                  style={{
                                    borderColor: m.readByMe ? "var(--moss)" : "var(--gold)",
                                    color: m.readByMe ? "var(--moss)" : "var(--gold)",
                                  }}
                                >
                                  {m.readByMe ? (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" /> REQUIRED · READ
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3 h-3" /> REQUIRED FOR DM
                                    </>
                                  )}
                                </span>
                              ) : (
                                <span
                                  className="px-2 py-0.5 border border-[var(--rule)]"
                                  style={{ color: "var(--ink-faint)" }}
                                >
                                  OPTIONAL{m.readByMe ? " · READ" : ""}
                                </span>
                              )}
                            </div>

                            <h3 className="serif" style={{ fontSize: "1.25rem", lineHeight: 1.25 }}>
                              {m.title}
                            </h3>

                            <div className="mono flex flex-wrap gap-2" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
                              {m.venue && <span>{m.venue}</span>}
                              {m.publicationYear && <span>· {m.publicationYear}</span>}
                              <span>· {m.estimatedReadMinutes} MIN READ</span>
                              {m.readAt && <span>· COMPLETED {fmtDate(m.readAt)}</span>}
                            </div>
                          </div>

                          <button
                            onClick={() => openMaterialReader(m)}
                            className={`btn-ink shrink-0 ${m.readByMe ? "btn-ghost" : "btn-gold"}`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5" />
                              {isOpen ? "Reading" : m.readByMe ? "Re-read" : "Open Reader"}
                            </span>
                          </button>
                        </div>

                        <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                          {m.summary}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ─── PART 2: DIRECT MESSAGE PANEL ─── */}
          {tab === "message" && (
            <section
              className="border border-[var(--rule-strong)] p-6 md:p-8 space-y-6"
              style={{ background: "var(--paper-raised)" }}
            >
              <header className="pb-4 border-b border-[var(--rule)] flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="mono" style={{ fontSize: 10, color: canSendDm ? "var(--moss)" : "var(--gold)" }}>
                    {canSendDm ? "DIRECT MESSAGE · UNLOCKED" : "DIRECT MESSAGE · READING GATE ACTIVE"}
                  </div>
                  <h2 className="serif mt-1" style={{ fontSize: "1.75rem" }}>
                    Message {hub.fullName}
                  </h2>
                </div>
                <a
                  href="#/messages"
                  className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)]"
                  style={{ fontSize: 10, color: "var(--oxford)" }}
                >
                  OPEN FULL INBOX <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </header>

              {!session.signedIn ? (
                <div className="py-6 space-y-4">
                  <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
                    Sign in to track your prerequisite readings and send direct messages to {hub.fullName}.
                  </p>
                  <a
                    href={`#/login?next=${encodeURIComponent(`/faculty/${facultyId}?tab=message`)}`}
                    className="btn-ink btn-gold"
                  >
                    <span>Sign in to continue</span>
                  </a>
                </div>
              ) : !canSendDm ? (
                /* Locked Gate UI */
                <div className="space-y-6">
                  <div
                    className="p-5 border space-y-3"
                    style={{
                      borderColor: "var(--gold)",
                      background: "color-mix(in srgb, var(--gold) 8%, var(--paper))",
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <Lock className="w-5 h-5 shrink-0" style={{ color: "var(--gold)" }} />
                      <h3 className="serif" style={{ fontSize: "1.2rem" }}>
                        Complete prerequisite readings to unlock messaging
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                      InsightNest protects faculty inboxes from cold outreach. Read and mark the remaining{" "}
                      <strong>
                        {gate.missingMaterials.length} required work
                        {gate.missingMaterials.length === 1 ? "" : "s"}
                      </strong>{" "}
                      below ({gate.readCount}/{gate.requiredCount} completed) to open the message composer.
                    </p>
                    <div className="h-2 w-full overflow-hidden" style={{ background: "var(--paper-deep)" }}>
                      <div
                        className="h-full transition-all"
                        style={{ width: `${progressPct}%`, background: "var(--gold)" }}
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                      REMAINING UNREAD PREREQUISITES
                    </div>
                    <ul className="space-y-2.5">
                      {gate.missingMaterials.map((missing) => {
                        const fullMat = hub.materials.find((m) => m.id === missing.id);
                        return (
                          <li
                            key={missing.id}
                            className="p-4 border border-[var(--rule-strong)] flex items-center justify-between gap-4 flex-wrap"
                            style={{ background: "var(--paper)" }}
                          >
                            <div className="min-w-0">
                              <div className="mono" style={{ fontSize: 9, color: "var(--gold)" }}>
                                {formatMaterialType(missing.materialType)}
                              </div>
                              <div className="serif mt-0.5" style={{ fontSize: "1.05rem" }}>
                                {missing.title}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                if (fullMat) openMaterialReader(fullMat);
                                else setTab("readings");
                              }}
                              className="btn-ink btn-gold shrink-0"
                            >
                              <span>Read now →</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              ) : (
                /* Unlocked Inline Composer */
                <div className="space-y-5">
                  {isRoleExempt && !gate.dmUnlocked && (
                    <div
                      className="p-3.5 border border-[var(--rule-strong)] text-xs"
                      style={{ background: "var(--paper)", color: "var(--ink-soft)" }}
                    >
                      Signed in as <strong>{session.role}</strong> — colleague messaging bypasses the student reading gate.
                    </div>
                  )}

                  {latestReadinessBrief && (
                    <div
                      className="p-4 border flex flex-wrap items-center justify-between gap-3"
                      style={{
                        borderColor: "var(--oxford)",
                        background: "color-mix(in srgb, var(--oxford) 8%, var(--paper))",
                      }}
                    >
                      <div className="space-y-0.5">
                        <div className="mono inline-flex items-center gap-1.5" style={{ fontSize: 10, color: "var(--oxford)" }}>
                          <Sparkles className="w-3.5 h-3.5" />
                          AI INTERVIEW READINESS BRIEF AVAILABLE
                        </div>
                        <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                          Insert your personalized outreach note generated from your practice interview.
                        </p>
                      </div>
                      <button
                        onClick={() => insertBriefIntoDm(latestReadinessBrief)}
                        className="btn-ink btn-ghost"
                      >
                        <span>Insert brief</span>
                      </button>
                    </div>
                  )}

                  {sentConversation && (
                    <div
                      className="p-4 border flex flex-wrap items-center justify-between gap-3"
                      style={{
                        borderColor: "var(--moss)",
                        background: "color-mix(in srgb, var(--moss) 10%, var(--paper))",
                      }}
                    >
                      <div className="flex items-center gap-2 text-sm">
                        <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "var(--moss)" }} />
                        <span>
                          Your message to <strong>{hub.fullName}</strong> has been delivered.
                        </span>
                      </div>
                      <a
                        href={`#/messages/${sentConversation.id}`}
                        className="btn-ink btn-gold"
                      >
                        <span>View thread in Inbox →</span>
                      </a>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className={"field-underline " + (dmSubject ? "has-value" : "")}>
                      <label>Subject</label>
                      <input
                        value={dmSubject}
                        onChange={(e) => setDmSubject(e.target.value)}
                        placeholder={`Research inquiry for ${hub.fullName}`}
                        disabled={dmSending}
                      />
                    </div>

                    <div className={"field-underline " + (dmBody ? "has-value" : "")}>
                      <label>Direct message</label>
                      <textarea
                        rows={8}
                        value={dmBody}
                        onChange={(e) => setDmBody(e.target.value)}
                        placeholder={`Reference a concrete assumption, dataset, or experiment from ${hub.fullName}'s uploaded works…`}
                        disabled={dmSending}
                        style={{ resize: "vertical" }}
                      />
                    </div>

                    {dmError && (
                      <div className="mono" style={{ fontSize: 11, color: "var(--oxblood)" }}>
                        {dmError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        onClick={() => setTab("interview")}
                        className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)]"
                        style={{ fontSize: 10, color: "var(--ink-soft)" }}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        REHEARSE WITH AI INTERVIEW FIRST
                      </button>

                      <button
                        onClick={handleSendDirectMessage}
                        disabled={dmSending || !dmSubject.trim() || !dmBody.trim()}
                        className="btn-ink btn-gold"
                        style={{ opacity: dmSending ? 0.65 : 1 }}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Send className="w-3.5 h-3.5" />
                          {dmSending ? "Sending…" : "Message Professor"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ─── PART 3: AI FACULTY INTERVIEW SIMULATOR (GEMINI) ─── */}
          {tab === "interview" && (
            <section
              className="border border-[var(--rule-strong)] p-6 md:p-8 space-y-6"
              style={{ background: "var(--paper-raised)" }}
            >
              <header className="pb-4 border-b border-[var(--rule)] flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="mono" style={{ fontSize: 10, color: "var(--oxford)" }}>
                    AI FACULTY INTERVIEW SIMULATOR
                  </div>
                  <h2 className="serif mt-1" style={{ fontSize: "1.75rem" }}>
                    Mock screening with {hub.fullName}
                  </h2>
                </div>

                {/* Live Engine Status Badge */}
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border mono shrink-0"
                  style={{
                    fontSize: 10,
                    borderColor: isGeminiBadge ? "var(--moss)" : "var(--gold)",
                    color: isGeminiBadge ? "var(--moss)" : "var(--gold)",
                    background: isGeminiBadge
                      ? "color-mix(in srgb, var(--moss) 10%, transparent)"
                      : "color-mix(in srgb, var(--gold) 10%, transparent)",
                  }}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  {isGeminiBadge ? "GEMINI API" : "LOCAL GROUNDED SIMULATOR"}
                </span>
              </header>

              {!session.signedIn ? (
                <div className="py-6 space-y-4">
                  <p className="text-sm max-w-[60ch]" style={{ color: "var(--ink-soft)" }}>
                    Sign in to launch a multi-turn simulated interview grounded in {hub.fullName}&apos;s uploaded papers, lab guides, and active research projects — complete with a 4-part rubric scorecard and outreach brief.
                  </p>
                  <a
                    href={`#/login?next=${encodeURIComponent(`/faculty/${facultyId}?tab=interview`)}`}
                    className="btn-ink btn-gold"
                  >
                    <span>Sign in to start interview</span>
                  </a>
                </div>
              ) : !activeSession ? (
                /* Start New Interview Setup */
                <div className="space-y-6">
                  <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                    The simulator adopts {hub.fullName}&apos;s scholarly persona and asks targeted questions drawn directly from their{" "}
                    <strong>
                      {hub.materials.length} uploaded work{hub.materials.length === 1 ? "" : "s"}
                    </strong>{" "}
                    and active projects. Finish whenever ready to receive a 4-dimension scorecard and copyable outreach brief.
                  </p>

                  {focusChips.length > 0 && (
                    <div className="space-y-2">
                      <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                        OPTIONAL TOPIC FOCUS (CLICK A WORK OR PROJECT, OR TYPE YOUR OWN)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {focusChips.map((chip) => {
                          const selected = topicFocus === chip;
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setTopicFocus(selected ? "" : chip)}
                              className="text-xs px-3 py-1.5 border text-left transition-colors"
                              style={{
                                borderColor: selected ? "var(--gold)" : "var(--rule-strong)",
                                background: selected ? "var(--ink)" : "var(--paper)",
                                color: selected ? "var(--paper)" : "var(--ink-soft)",
                              }}
                            >
                              {chip.length > 56 ? chip.slice(0, 56) + "…" : chip}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className={"field-underline " + (topicFocus ? "has-value" : "")}>
                    <label>Custom topic focus (optional)</label>
                    <input
                      value={topicFocus}
                      onChange={(e) => setTopicFocus(e.target.value)}
                      placeholder="e.g. Uncertainty calibration under regional shift"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={handleStartInterview}
                      disabled={interviewBusy}
                      className="btn-ink btn-gold"
                      style={{ opacity: interviewBusy ? 0.65 : 1 }}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sparkles className="w-4 h-4" />
                        {interviewBusy ? "Preparing Professor…" : "Start AI Faculty Interview"}
                      </span>
                    </button>
                  </div>

                  {/* Past Interviews */}
                  {pastSessions.length > 0 && (
                    <div className="pt-5 border-t border-[var(--rule)] space-y-3">
                      <div className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                        YOUR PAST SESSIONS WITH {hub.fullName.toUpperCase()} ({pastSessions.length})
                      </div>
                      <ul className="space-y-2.5">
                        {pastSessions.map((s) => (
                          <li
                            key={s.id}
                            className="p-4 border border-[var(--rule)] flex items-center justify-between gap-3 flex-wrap"
                            style={{ background: "var(--paper)" }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 mono" style={{ fontSize: 10 }}>
                                <span
                                  style={{
                                    color: s.status === "COMPLETED" ? "var(--moss)" : "var(--gold)",
                                  }}
                                >
                                  {s.status}
                                </span>
                                {s.overallScore != null && (
                                  <span style={{ color: "var(--ink)" }}>
                                    · SCORE {s.overallScore}/100
                                  </span>
                                )}
                                <span style={{ color: "var(--ink-faint)" }}>
                                  · {s.provider === "gemini" ? "GEMINI API" : "LOCAL SIMULATOR"}
                                </span>
                              </div>
                              <div className="text-sm mt-0.5 truncate" style={{ color: "var(--ink)" }}>
                                {s.topicFocus || "General research screening"} · {fmtDate(s.createdAt)}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                setActiveSession(s);
                                setShowTranscriptOnScorecard(false);
                              }}
                              className="mono px-3 py-1.5 border border-[var(--rule-strong)] hover:border-[var(--gold)] hover:text-[var(--gold)]"
                              style={{ fontSize: 10 }}
                            >
                              {s.status === "ACTIVE" ? "RESUME →" : "VIEW SCORECARD →"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : activeSession.status === "ACTIVE" ? (
                /* Active Multi-Turn Chat */
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="mono" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
                      {activeSession.topicFocus
                        ? `FOCUS: ${activeSession.topicFocus}`
                        : "LIVE RESEARCH SCREENING"}{" "}
                      · {activeSession.turns.filter((t) => t.speaker === "CANDIDATE").length} ANSWER
                      {activeSession.turns.filter((t) => t.speaker === "CANDIDATE").length === 1
                        ? ""
                        : "S"}{" "}
                      SUBMITTED
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setActiveSession(null)}
                        className="mono px-2.5 py-1 border border-[var(--rule-strong)] hover:border-[var(--gold)]"
                        style={{ fontSize: 10 }}
                      >
                        ALL SESSIONS
                      </button>
                      <button
                        onClick={handleFinishInterview}
                        disabled={finishing || interviewBusy}
                        className="btn-ink btn-gold"
                        style={{ padding: "8px 14px", opacity: finishing ? 0.65 : 1 }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5" />
                          {finishing ? "Scoring…" : "Finish & Get Scorecard"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Conversation Stream */}
                  <div
                    ref={chatScrollRef}
                    className="border border-[var(--rule)] p-5 space-y-6 max-h-[52vh] overflow-y-auto ledger-scroll"
                    style={{ background: "var(--paper)" }}
                  >
                    {activeSession.turns.map((turn) => {
                      const isCandidate = turn.speaker === "CANDIDATE";
                      return (
                        <div
                          key={turn.id}
                          className={isCandidate ? "ml-auto max-w-[82%]" : "max-w-[88%]"}
                        >
                          <div
                            className="mono mb-1.5"
                            style={{
                              fontSize: 10,
                              textAlign: isCandidate ? "right" : "left",
                              color: isCandidate ? "var(--gold)" : "var(--oxford)",
                            }}
                          >
                            {isCandidate
                              ? "YOU (CANDIDATE)"
                              : `${hub.fullName.toUpperCase()} · SIMULATED`}
                          </div>
                          <div
                            className="p-4 border"
                            style={{
                              background: isCandidate ? "var(--ink)" : "var(--paper-raised)",
                              color: isCandidate ? "var(--paper)" : "var(--ink)",
                              borderColor: isCandidate ? "var(--ink)" : "var(--rule-strong)",
                            }}
                          >
                            <p
                              className="text-sm leading-relaxed whitespace-pre-line"
                              style={{ color: isCandidate ? "var(--paper)" : "var(--ink)" }}
                            >
                              {turn.message}
                            </p>
                          </div>
                        </div>
                      );
                    })}

                    {interviewBusy && (
                      <div className="max-w-[75%]">
                        <div className="mono mb-1.5" style={{ fontSize: 10, color: "var(--oxford)" }}>
                          {hub.fullName.toUpperCase()}
                        </div>
                        <div
                          className="p-4 border border-[var(--rule)] mono"
                          style={{ fontSize: 11, background: "var(--paper-raised)", color: "var(--ink-soft)" }}
                        >
                          Reviewing your response against lab papers…
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Candidate Answer Composer */}
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={interviewInput}
                      onChange={(e) => setInterviewInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleInterviewReply();
                        }
                      }}
                      disabled={interviewBusy || finishing}
                      placeholder="Write your scholarly response (cite specific concepts, baselines, or failure modes from the uploaded works)… Press Enter to send, Shift+Enter for a new line."
                      className="w-full border border-[var(--rule-strong)] p-3.5 text-sm"
                      style={{ background: "var(--paper)", color: "var(--ink)" }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>
                        TIP: 2–4 GROUNDED TURNS PRODUCE THE RICHEST SCORECARD
                      </span>
                      <button
                        onClick={handleInterviewReply}
                        disabled={interviewBusy || finishing || !interviewInput.trim()}
                        className="btn-ink"
                        style={{ opacity: interviewBusy || !interviewInput.trim() ? 0.6 : 1 }}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Send className="w-3.5 h-3.5" />
                          {interviewBusy ? "Waiting…" : "Send response"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Completed Scorecard View */
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="mono" style={{ fontSize: 10, color: "var(--moss)" }}>
                      INTERVIEW COMPLETE · {fmtDate(activeSession.completedAt)}
                    </div>
                    <button
                      onClick={() => {
                        setActiveSession(null);
                        setShowTranscriptOnScorecard(false);
                      }}
                      className="inline-flex items-center gap-1.5 mono px-3 py-1.5 border border-[var(--rule-strong)] hover:border-[var(--gold)]"
                      style={{ fontSize: 10 }}
                    >
                      <RotateCcw className="w-3 h-3" />
                      START NEW PRACTICE INTERVIEW
                    </button>
                  </div>

                  {/* 4 Rubric Score Bars */}
                  <div
                    className="border border-[var(--rule-strong)] p-5 md:p-6 space-y-5"
                    style={{ background: "var(--paper)" }}
                  >
                    <div className="flex items-baseline justify-between gap-4 flex-wrap pb-4 border-b border-[var(--rule)]">
                      <div>
                        <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
                          OVERALL INTERVIEW READINESS
                        </div>
                        <div className="serif mt-1" style={{ fontSize: "1.35rem" }}>
                          Faculty Screening Rubric
                        </div>
                      </div>
                      <div
                        className="serif tabular"
                        style={{
                          fontSize: "2.75rem",
                          lineHeight: 1,
                          color: scoreColor(activeSession.overallScore ?? 0),
                        }}
                      >
                        {activeSession.overallScore ?? 0}
                        <span className="mono" style={{ fontSize: 12, color: "var(--ink-faint)" }}>
                          /100
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[
                        { label: "Overall Readiness", value: activeSession.overallScore ?? 0 },
                        { label: "Literature Mastery", value: activeSession.literatureScore ?? 0 },
                        { label: "Technical Depth", value: activeSession.technicalScore ?? 0 },
                        { label: "Lab Alignment", value: activeSession.alignmentScore ?? 0 },
                      ].map((metric) => (
                        <div key={metric.label} className="space-y-1.5">
                          <div className="flex items-center justify-between mono" style={{ fontSize: 10 }}>
                            <span style={{ color: "var(--ink-soft)" }}>{metric.label}</span>
                            <span
                              className="tabular"
                              style={{ color: scoreColor(metric.value) }}
                            >
                              {metric.value}/100
                            </span>
                          </div>
                          <div
                            className="h-2 w-full overflow-hidden"
                            style={{ background: "var(--paper-deep)" }}
                          >
                            <div
                              className="h-full transition-all duration-500"
                              style={{
                                width: `${Math.max(0, Math.min(100, metric.value))}%`,
                                background: scoreColor(metric.value),
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Coaching Summary */}
                  {activeSession.feedbackSummary && (
                    <div
                      className="p-5 border-l-2 space-y-2"
                      style={{ borderColor: "var(--gold)", background: "var(--paper)" }}
                    >
                      <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
                        COACHING SUMMARY
                      </div>
                      <p className="text-sm leading-relaxed" style={{ color: "var(--ink)" }}>
                        {activeSession.feedbackSummary}
                      </p>
                    </div>
                  )}

                  {/* Copyable Readiness Brief + 1-click DM insert */}
                  {activeSession.readinessBrief && (
                    <div
                      className="p-5 border border-[var(--rule-strong)] space-y-4"
                      style={{ background: "var(--paper)" }}
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="mono" style={{ fontSize: 10, color: "var(--oxford)" }}>
                          OUTREACH READINESS BRIEF (READY FOR DIRECT MESSAGE)
                        </div>
                        <button
                          onClick={() => copyBrief(activeSession.readinessBrief!)}
                          className="inline-flex items-center gap-1.5 mono hover:text-[var(--gold)]"
                          style={{ fontSize: 10, color: "var(--ink-soft)" }}
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                          COPY BRIEF
                        </button>
                      </div>

                      <blockquote
                        className="text-sm whitespace-pre-line leading-relaxed p-4 border border-[var(--rule)]"
                        style={{ background: "var(--paper-raised)", color: "var(--ink)" }}
                      >
                        {activeSession.readinessBrief}
                      </blockquote>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          onClick={() => insertBriefIntoDm(activeSession.readinessBrief!)}
                          className="btn-ink btn-gold"
                        >
                          <span className="inline-flex items-center gap-2">
                            <MessageSquare className="w-4 h-4" />
                            Insert Readiness Brief into Direct Message
                          </span>
                        </button>
                        <button
                          onClick={() => setShowTranscriptOnScorecard((v) => !v)}
                          className="mono hover:text-[var(--gold)]"
                          style={{ fontSize: 10, color: "var(--ink-soft)" }}
                        >
                          {showTranscriptOnScorecard
                            ? "HIDE TRANSCRIPT"
                            : `REVIEW TRANSCRIPT (${activeSession.turns.length} TURNS)`}
                        </button>
                      </div>
                    </div>
                  )}

                  {showTranscriptOnScorecard && (
                    <div
                      className="border border-[var(--rule)] p-5 space-y-4"
                      style={{ background: "var(--paper)" }}
                    >
                      {activeSession.turns.map((turn) => (
                        <div key={turn.id} className="space-y-1 pb-3 border-b border-[var(--rule)] last:border-b-0">
                          <div
                            className="mono"
                            style={{
                              fontSize: 10,
                              color: turn.speaker === "CANDIDATE" ? "var(--gold)" : "var(--oxford)",
                            }}
                          >
                            {turn.speaker === "CANDIDATE" ? "YOU" : hub.fullName.toUpperCase()}
                          </div>
                          <p className="text-sm leading-relaxed whitespace-pre-line">{turn.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>

        {/* ─── PERSISTENT SIDE RAIL: CHECKLIST & ACTIVE LAB PROJECTS ─── */}
        <aside className="col-span-12 lg:col-span-4 space-y-6 lg:sticky lg:top-24">
          {/* Reading Checklist Card */}
          <div
            className="border border-[var(--rule-strong)] p-5 space-y-4"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="flex items-center justify-between">
              <div className="mono" style={{ fontSize: 10, color: "var(--gold)" }}>
                CONTACT CHECKLIST
              </div>
              <span className="mono tabular" style={{ fontSize: 10, color: "var(--ink-soft)" }}>
                {gate.readCount}/{gate.requiredCount} REQUIRED
              </span>
            </div>

            {hub.materials.filter((m) => m.requiredForContact).length === 0 ? (
              <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                No mandatory prerequisite readings set by this faculty member.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {hub.materials
                  .filter((m) => m.requiredForContact)
                  .map((m) => (
                    <li key={m.id}>
                      <button
                        onClick={() => openMaterialReader(m)}
                        className="w-full text-left p-3 border transition-colors flex items-start gap-2.5 hover:border-[var(--gold)]"
                        style={{
                          borderColor: m.readByMe ? "var(--moss)" : "var(--rule)",
                          background: "var(--paper)",
                        }}
                      >
                        {m.readByMe ? (
                          <CheckCircle2
                            className="w-4 h-4 shrink-0 mt-0.5"
                            style={{ color: "var(--moss)" }}
                          />
                        ) : (
                          <Lock
                            className="w-4 h-4 shrink-0 mt-0.5"
                            style={{ color: "var(--gold)" }}
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold leading-snug" style={{ color: "var(--ink)" }}>
                            {m.title}
                          </span>
                          <span className="mono block mt-0.5" style={{ fontSize: 9, color: "var(--ink-faint)" }}>
                            {m.readByMe ? "COMPLETED" : `${m.estimatedReadMinutes} MIN · CLICK TO READ`}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>

          {/* Active Research Projects */}
          <div
            className="border border-[var(--rule-strong)] p-5 space-y-4"
            style={{ background: "var(--paper-raised)" }}
          >
            <div className="mono" style={{ fontSize: 10, color: "var(--oxford)" }}>
              ACTIVE RESEARCH PROJECTS ({hub.projects.length})
            </div>

            {hub.projects.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                No active research listings posted yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--rule)]">
                {hub.projects.map((p) => (
                  <li key={p.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <a
                      href={`#/research/${p.id}`}
                      className="serif block hover:text-[var(--gold)] transition-colors"
                      style={{ fontSize: "1rem", lineHeight: 1.25 }}
                    >
                      {p.title}
                    </a>
                    <div className="mono" style={{ fontSize: 9, color: "var(--ink-soft)" }}>
                      {[
                        p.lab,
                        p.field,
                        p.openings != null ? `${p.openings} OPEN` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}

function scoreColor(score: number): string {
  if (score >= 80) return "var(--moss)";
  if (score >= 60) return "var(--gold)";
  return "var(--oxblood)";
}

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Bookmark, Check, GraduationCap, Send } from "lucide-react";
import { ApiError } from "../api/client";
import {
  agentCounsellor,
  AgentCitation,
  ConversationHistoryItem,
  savedItemsCreate,
} from "../api/endpoints";
import { fmtDate } from "../api/format";
import { AcademicToolNav } from "../components/AcademicInsights";
import { BezelCard, PillButton } from "../components/DesignPrimitives";
import { PageIntro } from "../components/PageIntro";
import { useToast } from "../components/Toast";

type Msg =
  | { from: "you"; text: string }
  | { from: "nest"; text: string; cites?: AgentCitation[]; streaming?: boolean };

const FLUID_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const WELCOME: Msg = {
  from: "nest",
  text: "Welcome. Tell me what you are looking for, whether a programme, a scholarship, or a research path, and I will point you to the most relevant entries and explain why they fit.",
  cites: [],
};

const STARTER_PROMPTS = [
  "Which scholarships support international graduate research?",
  "Recommend master's programmes in climate science or AI",
  "How should I compare funded PhD opportunities?",
];

export default function Counsellor() {
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [msgs, setMsgs] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [dossier, setDossier] = useState<AgentCitation[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const buildHistory = (): ConversationHistoryItem[] => {
    const result: ConversationHistoryItem[] = [];
    for (const m of msgs) {
      if (m === WELCOME) continue;
      if (m.from === "you") result.push({ role: "user", text: m.text });
      else if (!m.streaming) result.push({ role: "assistant", text: m.text });
    }
    return result;
  };

  const ask = async (preset?: string) => {
    const q = (preset ?? input).trim();
    if (!q || pending) return;
    setInput("");
    setMsgs((m) => [...m, { from: "you", text: q }, { from: "nest", text: "", streaming: true }]);
    setPending(true);

    try {
      const res = await agentCounsellor({
        message: q,
        history: buildHistory(),
      });

      const reply = res.reply ?? "";
      if (res.citations?.length) {
        setDossier((prev) => {
          const existingIds = new Set(prev.map((c) => `${c.type}-${c.id}`));
          const newCites = res.citations.filter((c) => !existingIds.has(`${c.type}-${c.id}`));
          return [...prev, ...newCites];
        });
      }

      setMsgs((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { from: "nest", text: "", cites: res.citations, streaming: true };
        return copy;
      });

      if (!reduceMotion) {
        for (let i = 1; i <= reply.length; i += 4) {
          await new Promise((r) => setTimeout(r, 10));
          setMsgs((m) => {
            const copy = [...m];
            copy[copy.length - 1] = {
              from: "nest",
              text: reply.slice(0, i),
              cites: res.citations,
              streaming: true,
            };
            return copy;
          });
        }
      }

      setMsgs((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { from: "nest", text: reply, cites: res.citations, streaming: false };
        return copy;
      });
    } catch (e) {
      setMsgs((m) => {
        const copy = [...m];
        copy[copy.length - 1] = {
          from: "nest",
          text:
            e instanceof ApiError
              ? `Could not complete that request: ${e.message}. Please try again.`
              : "The catalogue could not be consulted right now. Please try again.",
          streaming: false,
        };
        return copy;
      });
      toast("Counsellor request failed. Please try again.", "err");
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="pb-28">
      <PageIntro
        index="Counsellor"
        kicker="Academic Advisory"
        title="A clearer path to your academic goals."
        lede="Discuss your interests and study goals to receive advice linked directly to live programmes and scholarships."
      />

      <section className="mx-auto max-w-[1280px] px-4 sm:px-6 md:px-10">
        <AcademicToolNav />

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: FLUID_EASE }}
          className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]"
        >
          {/* Left calm chat card */}
          <BezelCard innerClassName="flex flex-col p-5 sm:p-7">
            <div
              ref={scrollRef}
              className="ledger-scroll min-h-[360px] max-h-[58vh] space-y-6 overflow-y-auto pr-2"
            >
              {msgs.map((m, i) => (
                <div key={i}>
                  {m.from === "you" ? (
                    <div className="ml-auto max-w-[82%] rounded-2xl rounded-br-sm bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-4 py-3.5 text-sm leading-relaxed text-[var(--ink)]">
                      {m.text}
                    </div>
                  ) : (
                    <div className="flex items-start gap-3.5 max-w-[66ch]">
                      <span
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--paper-deep)] text-[var(--oxford)]"
                        aria-hidden="true"
                      >
                        <GraduationCap className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="text-xs font-semibold text-[var(--ink-faint)]">
                          Academic Counsellor
                        </div>
                        {m.streaming && m.text === "" && pending && (
                          <div className="space-y-2 py-1 motion-safe:animate-pulse" role="status">
                            <div className="h-3.5 w-52 rounded-full bg-[var(--paper-deep)]" />
                            <div className="h-3.5 w-36 rounded-full bg-[var(--paper-deep)]" />
                          </div>
                        )}
                        {m.text !== "" && (
                          <p className="whitespace-pre-line !text-[0.95rem] leading-relaxed text-[var(--ink)]">
                            {m.text}
                            {m.streaming && (
                              <span
                                className="ml-1 inline-block h-4 w-1.5 rounded-full bg-[var(--oxford)] align-middle motion-safe:animate-pulse"
                                aria-hidden="true"
                              />
                            )}
                          </p>
                        )}
                        {m.cites && m.cites.length > 0 && !m.streaming && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {m.cites.map((c, idx) => (
                              <a
                                key={`${c.type}-${c.id}`}
                                href={c.type === "PROGRAM" ? `#/programs/${c.id}` : `#/scholarships/${c.id}`}
                                className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-3 py-1 text-xs font-semibold text-[var(--oxford)] transition-colors hover:bg-[var(--oxford)] hover:text-[var(--primary-foreground)]"
                              >
                                <span className="tabular">[{idx + 1}]</span>
                                <span className="max-w-[200px] truncate">{c.title}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {msgs.length === 1 && !pending && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--rule)] pt-4">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => ask(prompt)}
                    className="rounded-full bg-[var(--paper-deep)] px-3.5 py-1.5 text-left text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] hover:text-[var(--oxford)]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask();
              }}
              className="mt-5 flex items-center gap-2 rounded-full border border-[var(--rule-strong)] bg-[var(--paper)] p-1.5 pl-4 transition-[border-color,box-shadow] focus-within:border-[var(--oxford)] focus-within:ring-2 focus-within:ring-[color-mix(in_srgb,var(--oxford)_20%,transparent)]"
            >
              <input
                aria-label="Ask the academic counsellor"
                placeholder={pending ? "Reviewing the catalogue..." : "Ask about programmes, funding, or study goals..."}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={pending}
                className="min-h-10 min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] outline-none disabled:opacity-60"
              />
              <PillButton
                type="submit"
                disabled={pending || !input.trim()}
                variant="primary"
                withIcon={false}
                className="!px-4 !py-2.5 !text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Send className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{pending ? "Thinking..." : "Send"}</span>
                </span>
              </PillButton>
            </form>
          </BezelCard>

          {/* Right sticky citations card */}
          <aside id="dossier" className="sticky-rail">
            <BezelCard innerClassName="p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="!text-base font-semibold text-[var(--ink)]">Cited entries</h2>
                <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-xs font-semibold tabular text-[var(--ink-soft)]">
                  {dossier.length}
                </span>
              </div>

              {dossier.length === 0 ? (
                <p className="mt-4 !text-sm text-[var(--ink-soft)]">
                  Programmes and scholarships referenced during your conversation will be collected here for quick saving.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {dossier.map((c, i) => (
                    <DossierEntry
                      key={`${c.type}-${c.id}`}
                      cite={c}
                      index={i + 1}
                      onSave={() => toast("Saved to your shortlist.", "ok")}
                    />
                  ))}
                </ul>
              )}
            </BezelCard>
          </aside>
        </motion.div>
      </section>
    </main>
  );
}

function DossierEntry({
  cite,
  index,
  onSave,
}: {
  cite: AgentCitation;
  index: number;
  onSave: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await savedItemsCreate({
        itemType: cite.type === "PROGRAM" ? "PROGRAM" : "SCHOLARSHIP",
        itemId: cite.id,
      });
      setSaved(true);
      onSave();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not save this entry.", "err");
    } finally {
      setSaving(false);
    }
  };

  const href = cite.type === "PROGRAM" ? `#/programs/${cite.id}` : `#/scholarships/${cite.id}`;

  return (
    <li className="rounded-2xl bg-[var(--paper)] p-4 ring-1 ring-[var(--rule)]">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--oxford)_10%,transparent)] px-1.5 text-[11px] font-semibold tabular text-[var(--oxford)]">
          {index}
        </span>
        <div className="min-w-0 flex-1">
          <a
            href={href}
            className="inline-flex items-start gap-1 text-sm font-semibold leading-snug text-[var(--ink)] transition-colors hover:text-[var(--oxford)]"
          >
            <span>{cite.title}</span>
            <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" strokeWidth={1.75} aria-hidden="true" />
          </a>
          {(cite.subtitle || cite.deadline) && (
            <div className="mt-1 text-xs text-[var(--ink-soft)]">
              {[cite.subtitle, cite.deadline ? `Deadline ${fmtDate(cite.deadline)}` : null]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
          {cite.type === "PROGRAM" ? "Programme" : "Scholarship"}
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || saved}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[var(--paper-raised)] px-3 text-xs font-semibold text-[var(--ink)] ring-1 ring-[var(--rule-strong)] transition-colors hover:bg-[var(--paper-deep)] disabled:opacity-65"
        >
          {saved ? (
            <Check className="h-3.5 w-3.5 text-[var(--moss)]" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Bookmark className="h-3.5 w-3.5 text-[var(--oxford)]" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{saved ? "Saved" : saving ? "Saving..." : "Save"}</span>
        </button>
      </div>
    </li>
  );
}

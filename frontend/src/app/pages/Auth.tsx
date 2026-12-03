import { useEffect, useState } from "react";
import { Seal, CornerMark } from "../components/Seal";
import { useSession, roleHome, mapRoles } from "../providers/SessionProvider";
import { useRouter } from "../router";
import { ApiError, AUTH_KEY } from "../api/client";
import { PROTOTYPE_MODE } from "../api/prototype";
import { ArrowLeft, ArrowRight, Building2, Coins, GraduationCap, Microscope, ShieldCheck } from "lucide-react";

export function Login() { return PROTOTYPE_MODE ? <PrototypeAuth /> : <AuthPanel mode="login" />; }
export function Register() { return PROTOTYPE_MODE ? <PrototypeAuth /> : <AuthPanel mode="register" />; }

const PROTOTYPE_ROLES = [
  { role: "Learner", title: "Learner", detail: "Discover opportunities, save research, and track applications.", Icon: GraduationCap },
  { role: "Faculty", title: "Faculty & researcher", detail: "Lead projects, upload required readings, and build research teams.", Icon: Microscope },
  { role: "Funder", title: "Research funder", detail: "Review disclosure-scored projects, unlock dossiers, and back milestones.", Icon: Coins },
  { role: "Rep", title: "University representative", detail: "Manage institutional opportunities, programmes, and enquiries.", Icon: Building2 },
  { role: "Admin", title: "Administrator", detail: "Monitor platform activity, users, content, and governance.", Icon: ShieldCheck },
] as const;

function PrototypeAuth() {
  const { session, setRole } = useSession();
  const [selected, setSelected] = useState<(typeof PROTOTYPE_ROLES)[number]["role"]>("Learner");

  useEffect(() => {
    if (session.signedIn) {
      window.location.hash = roleHome(session.role);
    }
  }, [session.signedIn, session.role]);

  if (session.signedIn) return null;

  const active = PROTOTYPE_ROLES.find(item => item.role === selected)!;
  return (
    <main className="min-h-screen bg-[var(--paper-deep)] px-4 pb-12 pt-28 sm:px-7 lg:pt-32">
      <div className="mx-auto max-w-[1120px]">
        <a href="#/" className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--ink-soft)]">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </a>
        <div className="mt-5 grid overflow-hidden rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] lg:grid-cols-[.78fr_1.22fr]">
          <section className="flex flex-col justify-between bg-[#101722] p-7 text-[#F2F5F8] sm:p-10">
            <div>
              <div className="text-[11px] font-medium tracking-[.16em] text-[#E3B341]">INSIGHTNEST · ROLE ACCESS</div>
              <h1 className="mt-5 !text-[clamp(2.5rem,5vw,4.25rem)] !font-normal !leading-[1.04] !text-[#F2F5F8]">
                Choose your research workspace.
              </h1>
              <p className="mt-5 max-w-[38ch] !text-sm leading-6 !text-[#B8C2CF]">
                Each role opens a focused portal with realistic dummy data and tools for that workflow.
              </p>
            </div>
            <div className="mt-12 border-t border-white/15 pt-5 text-xs leading-5 text-[#9DA7B3]">
              Demo environment · No password or personal information required.
            </div>
          </section>

          <section className="p-6 sm:p-9 lg:p-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium tracking-[.14em] text-[var(--oxford)]">SIGN IN AS</div>
                <h2 className="mt-2 !text-3xl">Select your role</h2>
              </div>
              <span className="rounded bg-[var(--paper-deep)] px-3 py-1.5 text-xs text-[var(--ink-soft)]">Demo access</span>
            </div>

            <div className="mt-7 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Choose a workspace role">
              {PROTOTYPE_ROLES.map(({ role, title, detail, Icon }) => {
                const checked = selected === role;
                return (
                  <button
                    key={role}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => setSelected(role)}
                    className="min-h-[150px] rounded border p-5 text-left transition-colors focus-visible:ring-2"
                    style={{
                      borderColor: checked ? "var(--oxford)" : "var(--rule)",
                      background: checked ? "color-mix(in srgb, var(--oxford) 7%, var(--paper-raised))" : "var(--paper-raised)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded bg-[var(--paper-deep)]"><Icon className="h-5 w-5 text-[var(--oxford)]" /></span>
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border" style={{ borderColor: checked ? "var(--oxford)" : "var(--rule-strong)" }}>
                        {checked && <span className="h-2.5 w-2.5 rounded-full bg-[var(--oxford)]" />}
                      </span>
                    </div>
                    <div className="mt-4 text-sm font-semibold">{title}</div>
                    <p className="mt-1 !text-xs !leading-5 text-[var(--ink-soft)]">{detail}</p>
                  </button>
                );
              })}
            </div>

            <button type="button" onClick={() => setRole(selected)} className="mt-6 flex min-h-12 w-full items-center justify-between rounded bg-[var(--ink)] px-5 text-sm font-medium text-[var(--paper)]">
              Continue to {active.title} portal <ArrowRight className="h-4 w-4" />
            </button>
            <p className="mt-4 text-center text-xs text-[var(--ink-faint)]">You can switch roles later from the account menu.</p>
          </section>
        </div>
      </div>
    </main>
  );
}

const PLATE = "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=2000&q=80";

type RegRole = "Learner" | "Faculty" | "Funder" | "Rep";
const ROLE_MAP: Record<RegRole, "LEARNER" | "FACULTY" | "FUNDER" | "UNIVERSITY_REP"> = {
  Learner: "LEARNER",
  Faculty: "FACULTY",
  Funder: "FUNDER",
  Rep: "UNIVERSITY_REP",
};

const ROLE_HINTS: Record<RegRole, string> = {
  Learner: "Discover universities, complete faculty readings, apply to programmes & prep with Gemini.",
  Faculty: "Publish open research, upload prerequisite readings & manage submission plans.",
  Funder: "Browse disclosure-scored research campaigns, unlock NDA dossiers & fund milestones.",
  Rep: "Maintain your institution's programmes, scholarships, webinars & admissions enquiries.",
};

function validate(isReg: boolean, values: {
  name: string;
  email: string;
  pw: string;
}): Record<string, string> {
  const errs: Record<string, string> = {};
  if (isReg && !values.name.trim()) {
    errs.fullName = "Name is required.";
  }
  if (!values.email.trim()) {
    errs.email = "Email is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errs.email = "Enter a valid email address.";
  }
  if (!values.pw) {
    errs.password = "Password is required.";
  } else if (values.pw.length < 8) {
    errs.password = "Password must be at least 8 characters.";
  }
  return errs;
}

function AuthPanel({ mode }: { mode: "login" | "register" }) {
  const isReg = mode === "register";
  const { login, register, session } = useSession();
  const { query } = useRouter();
  const nextRaw = query.get("next") ?? "";
  // Bug 9: only accept internal paths matching /^\/[a-z]/
  const next = /^\/[a-z]/.test(nextRaw) ? nextRaw : "";

  const [v, setV] = useState<{ name: string; email: string; pw: string; regRole: RegRole }>({
    name: "",
    email: "",
    pw: "",
    regRole: "Learner",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [pending, setPending] = useState(false);

  // Already signed in
  useEffect(() => {
    if (session.signedIn) {
      window.location.hash = next ? `#${next}` : roleHome(session.role);
    }
  }, [session.signedIn, session.role, next]);

  if (session.signedIn) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError("");

    // Client-side validation
    const clientErrs = validate(isReg, v);
    if (Object.keys(clientErrs).length > 0) {
      setFieldErrors(clientErrs);
      return;
    }
    setFieldErrors({});
    setPending(true);

    try {
      if (isReg) {
        await register(v.name.trim(), v.email.trim(), v.pw, ROLE_MAP[v.regRole]);
      } else {
        await login(v.email.trim(), v.pw);
      }
      // session is now set; redirect
      // We need the new role — read from context happens async,
      // so re-read the stored value directly via AUTH_KEY
      const stored = localStorage.getItem(AUTH_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { user: { roles: string[] } };
        const role = mapRoles(parsed.user?.roles ?? []);
        window.location.hash = next ? `#${next}` : roleHome(role);
      } else {
        window.location.hash = next ? `#${next}` : "#/dashboard";
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        } else {
          setGeneralError(err.message || "Something went wrong. Please try again.");
        }
      } else {
        setGeneralError("Network error. Please check your connection and try again.");
      }
    } finally {
      setPending(false);
    }
  };

  const fieldErr = (key: string) => fieldErrors[key] || fieldErrors[key.toLowerCase()];

  return (
    <main className="grid grid-cols-12 md:min-h-screen" style={{ background: "var(--paper)" }}>
      {/* LEFT — editorial plate */}
      <aside className="relative col-span-12 md:col-span-7 overflow-hidden pt-20 md:pt-0" style={{ background: "#0B111B", minHeight: 300 }}>
        <div
          className="absolute inset-0 duotone"
          style={{ backgroundImage: `url(${PLATE})`, backgroundSize: "cover", backgroundPosition: "center" }}
        />
        {/* fixed dark wash so text stays crisp in both light and dark modes */}
        <div className="absolute inset-0" style={{
          background: "linear-gradient(180deg, rgba(11, 17, 27, 0.72), rgba(11, 17, 27, 0.92))"
        }} />

        {/* corner marks */}
        <div className="absolute top-6 left-6"><CornerMark /></div>
        <div className="absolute top-6 right-6"><CornerMark rotate={90} /></div>
        <div className="absolute bottom-6 left-6"><CornerMark rotate={-90} /></div>
        <div className="absolute bottom-6 right-6"><CornerMark rotate={180} /></div>

        <div className="relative h-full p-6 md:p-12 md:pt-28 flex flex-col justify-between gap-8 md:gap-0" style={{ color: "#F4EFE6", minHeight: 300 }}>
          <div className="flex items-center justify-between mono" style={{ color: "#E3B341", fontSize: 11 }}>
            <span>EST. MMXXVI · INSIGHTNEST</span>
            <span>VOLUME II · {isReg ? "II — JOIN" : "I — RETURN"}</span>
          </div>

          <div className="grid grid-cols-12 gap-6 items-end">
            <div className="col-span-12 md:col-span-8">
              <div className="mono mb-4" style={{ color: "#E3B341" }}>
                <span style={{ display: "inline-block", width: 32, height: 1, background: "#D5AD64", verticalAlign: "middle", marginRight: 12 }} />
                A QUIET ENTRANCE
              </div>
              <h1 className="serif" style={{ color: "#F4EFE6", fontSize: "clamp(2.5rem, 5.5vw, 5rem)", fontWeight: 700, lineHeight: 0.98 }}>
                The reading<br/><em style={{ color: "#E3B341" }}>room</em> awaits.
              </h1>
              <blockquote className="serif mt-8 max-w-[42ch]" style={{ color: "rgba(244, 239, 230, 0.86)", fontSize: "clamp(1rem, 1.35vw, 1.18rem)", fontWeight: 500, lineHeight: 1.6, borderLeft: "2px solid #D5AD64", paddingLeft: 18 }}>
                "The university is, before anything else, a place to read carefully — and to be read carefully in return."
              </blockquote>
              <div className="mono mt-3 ml-[20px]" style={{ color: "#E3B341", fontSize: 10 }}>— EDITORIAL, VOL. II №1</div>
            </div>
            <div className="col-span-12 md:col-span-4 hidden md:flex justify-end">
              <Seal size={180} />
            </div>
          </div>

          <div className="mono flex items-center justify-between" style={{ color: "rgba(244, 239, 230, 0.62)", fontSize: 10 }}>
            <span>PLATE 014 · INTERIOR, BODLEIAN LIBRARY</span>
            <span>FOLIO {isReg ? "002" : "001"} / IV</span>
          </div>
        </div>
      </aside>

      {/* RIGHT — form panel */}
      <section className="col-span-12 md:col-span-5 flex items-center justify-center p-4 sm:p-6 md:p-10 pt-10 md:pt-28 pb-12">
        <div className="relative w-full max-w-md p-6 sm:p-8 md:p-10" style={{ background: "var(--paper-raised)", border: "1px solid var(--rule-strong)" }}>
          {/* SVG border that draws on mount */}
          <svg className="absolute inset-0 pointer-events-none" width="100%" height="100%" preserveAspectRatio="none">
            <rect x="0.5" y="0.5" width="100%" height="100%" fill="none" stroke="var(--gold)" strokeWidth="1"
              style={{
                strokeDasharray: 4000, strokeDashoffset: 4000,
                animation: "drawArc 1.4s cubic-bezier(0.65,0,0.35,1) 0.3s forwards",
              }} />
          </svg>

          <div className="flex items-baseline justify-between">
            <div className="mono" style={{ color: "var(--gold)" }}>{isReg ? "02 — JOIN" : "01 — RETURN"}</div>
            <div className="mono" style={{ color: "var(--ink-faint)" }}>EST. MMXXVI</div>
          </div>
          <h2 className="serif mt-3" style={{ fontSize: "clamp(2rem, 3vw, 2.5rem)", fontWeight: 300 }}>
            {isReg ? "Open an account." : "Welcome back."}
          </h2>
          <p className="mt-2" style={{ color: "var(--ink-soft)" }}>
            {isReg ? "A name, an address, a password." : "Sign in to continue your atlas."}
          </p>

          {/* General error */}
          {generalError && (
            <div className="mt-4 mono" style={{ color: "var(--oxblood)", fontSize: 11 }}>
              {generalError}
            </div>
          )}

          <form className="mt-8 space-y-6" onSubmit={handleSubmit} noValidate>
            {isReg && (
              <>
                <div>
                  <div className={"field-underline " + (v.name ? "has-value" : "")}>
                    <label>Name</label>
                    <input
                      value={v.name}
                      onChange={(e) => { setV({ ...v, name: e.target.value }); setFieldErrors(prev => { const n = { ...prev }; delete n.fullName; return n; }); }}
                      autoComplete="name"
                    />
                  </div>
                  {fieldErr("fullName") && (
                    <div className="mono mt-1" style={{ color: "var(--oxblood)", fontSize: 10 }}>{fieldErr("fullName")}</div>
                  )}
                </div>

                <div>
                  <div className="mono mb-3" style={{ color: "var(--ink-faint)", fontSize: 10 }}>I AM JOINING AS</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-px" style={{ background: "var(--rule)" }}>
                    {(["Learner", "Faculty", "Funder", "Rep"] as RegRole[]).map(r => (
                      <button type="button" key={r} onClick={() => setV({ ...v, regRole: r })}
                        aria-pressed={v.regRole === r}
                        className="py-3 px-2 mono transition-colors"
                        style={{
                          background: v.regRole === r ? "var(--ink)" : "var(--paper-raised)",
                          color: v.regRole === r ? "var(--paper)" : "var(--ink-soft)",
                          fontSize: 10,
                        }}>{r}</button>
                    ))}
                  </div>
                  <p className="mt-2 !text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                    {ROLE_HINTS[v.regRole]}
                  </p>
                </div>
              </>
            )}

            <div>
              <div className={"field-underline " + (v.email ? "has-value" : "")}>
                <label>Email</label>
                <input
                  type="email"
                  value={v.email}
                  onChange={(e) => { setV({ ...v, email: e.target.value }); setFieldErrors(prev => { const n = { ...prev }; delete n.email; return n; }); }}
                  autoComplete="email"
                />
              </div>
              {fieldErr("email") && (
                <div className="mono mt-1" style={{ color: "var(--oxblood)", fontSize: 10 }}>{fieldErr("email")}</div>
              )}
            </div>

            <div>
              <div className={"field-underline " + (v.pw ? "has-value" : "")}>
                <label>Password</label>
                <input
                  type="password"
                  value={v.pw}
                  onChange={(e) => { setV({ ...v, pw: e.target.value }); setFieldErrors(prev => { const n = { ...prev }; delete n.password; return n; }); }}
                  autoComplete={isReg ? "new-password" : "current-password"}
                />
              </div>
              {fieldErr("password") && (
                <div className="mono mt-1" style={{ color: "var(--oxblood)", fontSize: 10 }}>{fieldErr("password")}</div>
              )}
            </div>

            <button
              type="submit"
              className="btn-ink w-full justify-center"
              disabled={pending}
              style={{ opacity: pending ? 0.65 : 1 }}
            >
              <span>{pending ? (isReg ? "Creating…" : "Signing in…") : (isReg ? "Create account" : "Sign in")}</span>
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-[var(--rule)] mono flex items-center justify-between" style={{ fontSize: 11 }}>
            <span style={{ color: "var(--ink-faint)" }}>{isReg ? "Already registered?" : "New here?"}</span>
            <a href={isReg ? "#/login" : "#/register"} style={{ color: "var(--gold)" }}>
              {isReg ? "Sign in →" : "Open an account →"}
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

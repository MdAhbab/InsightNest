import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  GraduationCap,
  Microscope,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useSession, roleHome, mapRoles, type Role } from "../providers/SessionProvider";
import { DEMO_MODE, demoCredentials } from "../providers/demoMode";
import { useRouter } from "../router";
import { ApiError, AUTH_KEY } from "../api/client";
import { PROTOTYPE_MODE } from "../api/prototype";
import { BezelCard, PillButton, PillLink } from "../components/DesignPrimitives";
import { ThemeToggle } from "../components/ThemeToggle";
import researchCollabImg from "../../assets/research-collaboration.png";

export function Login() {
  return PROTOTYPE_MODE ? <PrototypeAuth /> : <AuthPanel mode="login" />;
}

export function Register() {
  return PROTOTYPE_MODE ? <PrototypeAuth /> : <AuthPanel mode="register" />;
}

const DEMO_PERSONAS: { role: Role; label: string }[] = [
  { role: "Learner", label: "Learner" },
  { role: "Faculty", label: "Faculty" },
  { role: "Funder", label: "Funder" },
  { role: "Rep", label: "Rep" },
  { role: "Admin", label: "Admin" },
];

const PROTOTYPE_ROLES = [
  {
    role: "Learner" as Role,
    title: "Learner",
    detail: "Discover universities, save research opportunities, and track applications.",
    Icon: GraduationCap,
  },
  {
    role: "Faculty" as Role,
    title: "Faculty & Researcher",
    detail: "Lead projects, share required readings, and manage research teams.",
    Icon: Microscope,
  },
  {
    role: "Funder" as Role,
    title: "Research Funder",
    detail: "Review disclosure-scored campaigns, unlock dossiers, and back milestones.",
    Icon: Coins,
  },
  {
    role: "Rep" as Role,
    title: "University Representative",
    detail: "Manage institutional programmes, scholarships, webinars, and applications.",
    Icon: Building2,
  },
  {
    role: "Admin" as Role,
    title: "Administrator",
    detail: "Oversee platform catalogue, user accounts, applications, and FAQs.",
    Icon: ShieldCheck,
  },
] as const;

function AuthTopBar() {
  return (
    <header className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4 px-5 pt-5 pb-3 sm:px-8">
      <a
        href="#/"
        className="group inline-flex items-center gap-2.5 rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] shadow-2xs transition-colors hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
      >
        <ArrowLeft
          className="h-3.5 w-3.5 text-[var(--oxford)] transition-transform duration-300 group-hover:-translate-x-0.5"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>Back to InsightNest</span>
      </a>
      <ThemeToggle />
    </header>
  );
}

function PrototypeAuth() {
  const { session, setRole } = useSession();
  const { query } = useRouter();
  const nextRaw = query.get("next") ?? "";
  const next = /^\/[A-Za-z0-9]/.test(nextRaw) ? nextRaw : "";
  const [selected, setSelected] = useState<Role>("Learner");

  useEffect(() => {
    if (session.signedIn) {
      window.location.hash = next ? `#${next}` : roleHome(session.role);
    }
  }, [session.signedIn, session.role, next]);

  if (session.signedIn) return null;

  const active = PROTOTYPE_ROLES.find((item) => item.role === selected)!;

  return (
    <main className="relative z-[1] min-h-[100dvh] pb-16 text-[var(--ink)]">
      <AuthTopBar />
      <div className="mx-auto mt-3 max-w-[1280px] px-5 sm:px-8">
        <BezelCard innerClassName="overflow-hidden p-0">
          <div className="grid lg:grid-cols-12">
            <section className="order-1 p-6 sm:p-9 lg:order-2 lg:col-span-7 lg:p-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="editorial-display text-2xl text-[var(--ink)] sm:text-3xl">
                    Select your academic workspace
                  </h1>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    Pick a persona to explore InsightNest immediately.
                  </p>
                </div>
                <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 font-mono text-xs font-medium text-[var(--ink-soft)]">
                  Prototype access
                </span>
              </div>

              <div
                className="mt-6 grid gap-3 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Choose a workspace role"
              >
                {PROTOTYPE_ROLES.map(({ role, title, detail, Icon }) => {
                  const checked = selected === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      onClick={() => setSelected(role)}
                      className="rounded-2xl border p-4 text-left transition-all"
                      style={{
                        borderColor: checked ? "var(--oxford)" : "var(--rule-strong)",
                        background: checked
                          ? "color-mix(in srgb, var(--oxford) 8%, var(--paper-raised))"
                          : "var(--paper)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--paper-deep)]">
                          <Icon className="h-4 w-4 text-[var(--oxford)]" strokeWidth={1.75} />
                        </span>
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-full border"
                          style={{ borderColor: checked ? "var(--oxford)" : "var(--rule-strong)" }}
                        >
                          {checked && <span className="h-2.5 w-2.5 rounded-full bg-[var(--oxford)]" />}
                        </span>
                      </div>
                      <div className="mt-3 text-sm font-semibold text-[var(--ink)]">{title}</div>
                      <p className="mt-1 text-xs leading-5 text-[var(--ink-soft)]">{detail}</p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6">
                <PillButton
                  type="button"
                  variant="accent"
                  onClick={() => setRole(selected)}
                  className="w-full justify-between"
                >
                  Continue to {active.title} portal
                </PillButton>
              </div>
            </section>

            <aside className="surface-academic-aura order-2 flex flex-col justify-between border-t border-[var(--rule)] p-7 sm:p-10 lg:order-1 lg:col-span-5 lg:border-t-0 lg:border-r">
              <div>
                <span className="inline-flex items-center rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 py-1 font-mono text-xs font-medium text-[var(--oxford)]">
                  Interactive Workspace Preview
                </span>
                <h2 className="editorial-display mt-5 text-2xl text-[var(--ink)] sm:text-3xl">
                  Tailored portals for every stakeholder
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[var(--ink-soft)]">
                  Each role opens dedicated workflows for admissions, laboratory supervision, milestone grantmaking, or institutional governance.
                </p>
              </div>
              <div className="mt-8 border-t border-[var(--rule)] pt-4 text-xs text-[var(--ink-faint)]">
                Switch personas anytime from your account menu.
              </div>
            </aside>
          </div>
        </BezelCard>
      </div>
    </main>
  );
}

type RegRole = "Learner" | "Faculty" | "Funder" | "Rep";

const ROLE_OPTIONS: {
  id: RegRole;
  apiRole: "LEARNER" | "FACULTY" | "FUNDER" | "UNIVERSITY_REP";
  label: string;
  hint: string;
  Icon: typeof GraduationCap;
}[] = [
  {
    id: "Learner",
    apiRole: "LEARNER",
    label: "Learner",
    hint: "Discover universities, complete faculty readings, apply to programmes, and prepare for interviews.",
    Icon: GraduationCap,
  },
  {
    id: "Faculty",
    apiRole: "FACULTY",
    label: "Faculty",
    hint: "Publish open research, upload prerequisite readings, and plan journal submissions.",
    Icon: Microscope,
  },
  {
    id: "Funder",
    apiRole: "FUNDER",
    label: "Funder",
    hint: "Browse disclosure-scored research campaigns, unlock NDA dossiers, and fund milestones.",
    Icon: Coins,
  },
  {
    id: "Rep",
    apiRole: "UNIVERSITY_REP",
    label: "Rep",
    hint: "Manage your institution's programmes, scholarships, webinars, and admissions applications.",
    Icon: Building2,
  },
];

const ROLE_MAP: Record<RegRole, "LEARNER" | "FACULTY" | "FUNDER" | "UNIVERSITY_REP"> = {
  Learner: "LEARNER",
  Faculty: "FACULTY",
  Funder: "FUNDER",
  Rep: "UNIVERSITY_REP",
};

function validate(
  isReg: boolean,
  values: { name: string; email: string; pw: string }
): Record<string, string> {
  const errs: Record<string, string> = {};
  if (isReg && !values.name.trim()) {
    errs.fullName = "Full name is required.";
  }
  if (!values.email.trim()) {
    errs.email = "Email address is required.";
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
  const { login, register, logout, session } = useSession();
  const { query } = useRouter();
  const nextRaw = query.get("next") ?? "";
  const next = /^\/[A-Za-z0-9]/.test(nextRaw) ? nextRaw : "";
  const nextSuffix = next ? `?next=${encodeURIComponent(next)}` : "";

  const [v, setV] = useState<{ name: string; email: string; pw: string; regRole: RegRole }>({
    name: "",
    email: "",
    pw: "",
    regRole: "Learner",
  });
  const [showPw, setShowPw] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [pending, setPending] = useState(false);
  const [demoSwitchingRole, setDemoSwitchingRole] = useState<Role | null>(null);

  useEffect(() => {
    if (session.signedIn && !DEMO_MODE) {
      window.location.hash = next ? `#${next}` : roleHome(session.role);
    }
  }, [session.signedIn, session.role, next]);

  if (session.signedIn && !DEMO_MODE) return null;

  const navigateAfterAuth = () => {
    try {
      const stored = localStorage.getItem(AUTH_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { user?: { roles?: string[] } };
        const role = mapRoles(parsed.user?.roles ?? []);
        window.location.hash = next ? `#${next}` : roleHome(role);
        return;
      }
    } catch {}
    window.location.hash = next ? `#${next}` : "#/dashboard";
  };

  const handleQuickDemoSignIn = async (role: Role) => {
    if (!DEMO_MODE || pending || demoSwitchingRole) return;
    setGeneralError("");
    setFieldErrors({});
    setDemoSwitchingRole(role);
    try {
      const creds = demoCredentials(role);
      await login(creds.email, creds.password);
      window.location.hash = next ? `#${next}` : roleHome(role);
    } catch (err) {
      setGeneralError(
        err instanceof ApiError
          ? err.message || `Could not sign in as ${role}.`
          : "Network error while signing in to demo persona."
      );
    } finally {
      setDemoSwitchingRole(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError("");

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
      navigateAfterAuth();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        } else {
          setGeneralError(err.message || "Authentication failed. Please check your credentials.");
        }
      } else {
        setGeneralError("Network error. Please check your connection and try again.");
      }
    } finally {
      setPending(false);
    }
  };

  const fieldErr = (key: string) => fieldErrors[key] || fieldErrors[key.toLowerCase()];
  const activeRoleOption = ROLE_OPTIONS.find((r) => r.id === v.regRole) ?? ROLE_OPTIONS[0];

  const inputClasses =
    "mt-1.5 w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-2.5 text-[16px] sm:text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] transition-colors focus:border-[var(--oxford)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--oxford)_22%,transparent)]";

  return (
    <main className="relative z-[1] min-h-[100dvh] pb-16 text-[var(--ink)]">
      <AuthTopBar />

      <div className="mx-auto mt-2 grid max-w-[1280px] grid-cols-1 items-start gap-8 px-5 sm:px-8 lg:mt-4 lg:grid-cols-12 lg:items-stretch lg:gap-10">
        {/* Form Column FIRST on <1024px mobile (above the fold!), Right Column on lg+ */}
        <section className="order-1 flex items-center justify-center lg:order-2 lg:col-span-6">
          <div className="w-full max-w-md lg:max-w-lg">
            <BezelCard innerClassName="p-5 sm:p-8">
              {/* Active session notice when visiting #/login in DEMO_MODE */}
              {session.signedIn && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--rule)] bg-[var(--paper-deep)] px-3.5 py-2.5 text-xs">
                  <span className="text-[var(--ink-soft)]">
                    Signed in as <strong className="text-[var(--ink)]">{session.name}</strong> ({session.role})
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={next ? `#${next}` : roleHome(session.role)}
                      className="font-semibold text-[var(--oxford)] hover:underline"
                    >
                      Open portal
                    </a>
                    <span className="text-[var(--ink-faint)]">·</span>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="font-medium text-[var(--ink-soft)] hover:text-[var(--oxblood)]"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              )}

              {/* Segmented Sign in / Create account toggle preserving ?next= */}
              <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--rule)] bg-[var(--paper-deep)] p-1">
                <a
                  href={`#/login${nextSuffix}`}
                  className={`rounded-full px-4 py-2 text-center text-xs font-semibold transition-all ${
                    !isReg
                      ? "bg-[var(--paper-elevated)] text-[var(--ink)] shadow-xs ring-1 ring-[var(--rule-strong)]"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                >
                  Sign in
                </a>
                <a
                  href={`#/register${nextSuffix}`}
                  className={`rounded-full px-4 py-2 text-center text-xs font-semibold transition-all ${
                    isReg
                      ? "bg-[var(--paper-elevated)] text-[var(--ink)] shadow-xs ring-1 ring-[var(--rule-strong)]"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  }`}
                >
                  Create account
                </a>
              </div>

              <div className="mt-5">
                <h1 className="editorial-display text-2xl text-[var(--ink)] sm:text-3xl">
                  {isReg ? "Create your scholar account" : "Welcome back"}
                </h1>
                <p className="mt-1 text-sm text-[var(--ink-soft)]">
                  {isReg
                    ? "Select your academic role and enter your credentials."
                    : "Sign in with your institutional or personal email address."}
                </p>
              </div>

              {/* 1-Click Quick Demo Persona Switcher when DEMO_MODE is active */}
              {DEMO_MODE && (
                <div className="mt-5 rounded-2xl border border-[color-mix(in_srgb,var(--oxford)_26%,var(--rule))] bg-[color-mix(in_srgb,var(--oxford)_7%,var(--paper))] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--oxford)]">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>1-Click Demo Persona</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--ink-faint)]">
                      Seeded accounts
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {DEMO_PERSONAS.map(({ role, label }) => {
                      const busy = demoSwitchingRole === role;
                      const current = session.signedIn && session.role === role;
                      return (
                        <button
                          key={role}
                          type="button"
                          disabled={pending || demoSwitchingRole !== null}
                          onClick={() => handleQuickDemoSignIn(role)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-60 ${
                            current
                              ? "border-[var(--oxford)] bg-[var(--oxford)] text-white"
                              : "border-[var(--rule-strong)] bg-[var(--paper-raised)] text-[var(--ink)] hover:border-[var(--oxford)] hover:text-[var(--oxford)]"
                          }`}
                        >
                          {busy ? `${label}...` : label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {generalError && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-[color-mix(in_srgb,var(--oxblood)_38%,var(--rule))] bg-[color-mix(in_srgb,var(--oxblood)_9%,var(--paper-raised))] px-4 py-3 text-xs font-medium text-[var(--oxblood)]"
                >
                  {generalError}
                </div>
              )}

              <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
                {isReg && (
                  <>
                    <div>
                      <label htmlFor="auth-fullname" className="block text-xs font-semibold text-[var(--ink)]">
                        Full name
                      </label>
                      <input
                        id="auth-fullname"
                        type="text"
                        value={v.name}
                        onChange={(e) => {
                          setV({ ...v, name: e.target.value });
                          setFieldErrors((prev) => {
                            const nextErrs = { ...prev };
                            delete nextErrs.fullName;
                            return nextErrs;
                          });
                        }}
                        autoComplete="name"
                        placeholder="Dr. Nusrat Jahan"
                        className={inputClasses}
                      />
                      {fieldErr("fullName") && (
                        <p className="mt-1.5 text-xs font-medium text-[var(--oxblood)]">
                          {fieldErr("fullName")}
                        </p>
                      )}
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[var(--ink)]">
                        Academic role
                      </span>
                      <div
                        className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
                        role="radiogroup"
                        aria-label="Account role"
                      >
                        {ROLE_OPTIONS.map((opt) => {
                          const selected = v.regRole === opt.id;
                          const Icon = opt.Icon;
                          return (
                            <button
                              type="button"
                              key={opt.id}
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setV({ ...v, regRole: opt.id })}
                              className="flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-semibold transition-all"
                              style={{
                                borderColor: selected ? "var(--oxford)" : "var(--rule-strong)",
                                background: selected
                                  ? "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))"
                                  : "var(--paper)",
                                color: selected ? "var(--oxford)" : "var(--ink-soft)",
                              }}
                            >
                              <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                        {activeRoleOption.hint}
                      </p>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-[var(--ink)]">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={v.email}
                    onChange={(e) => {
                      setV({ ...v, email: e.target.value });
                      setFieldErrors((prev) => {
                        const nextErrs = { ...prev };
                        delete nextErrs.email;
                        return nextErrs;
                      });
                    }}
                    autoComplete="email"
                    placeholder="you@university.edu"
                    className={inputClasses}
                  />
                  {fieldErr("email") && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--oxblood)]">
                      {fieldErr("email")}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-[var(--ink)]">
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="auth-password"
                      type={showPw ? "text" : "password"}
                      value={v.pw}
                      onChange={(e) => {
                        setV({ ...v, pw: e.target.value });
                        setFieldErrors((prev) => {
                          const nextErrs = { ...prev };
                          delete nextErrs.password;
                          return nextErrs;
                        });
                      }}
                      autoComplete={isReg ? "new-password" : "current-password"}
                      placeholder={isReg ? "At least 8 characters" : "Enter your password"}
                      className="w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] py-2.5 pr-11 pl-4 text-[16px] text-[var(--ink)] placeholder:text-[var(--ink-faint)] transition-colors focus:border-[var(--oxford)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--oxford)_22%,transparent)] focus:outline-none sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((prev) => !prev)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      aria-pressed={showPw}
                      className="absolute top-1/2 right-2.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--ink-faint)] transition-colors hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]"
                    >
                      {showPw ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErr("password") && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--oxblood)]">
                      {fieldErr("password")}
                    </p>
                  )}
                </div>

                <div className="pt-1">
                  <PillButton
                    type="submit"
                    variant="accent"
                    disabled={pending || demoSwitchingRole !== null}
                    className="w-full justify-between"
                  >
                    {pending
                      ? isReg
                        ? "Creating account..."
                        : "Signing in..."
                      : isReg
                      ? "Create scholar account"
                      : "Sign in"}
                  </PillButton>
                </div>
              </form>

              <div className="mt-6 flex items-center justify-between border-t border-[var(--rule)] pt-5 text-xs">
                <span className="text-[var(--ink-soft)]">
                  {isReg ? "Already have an account?" : "New to InsightNest?"}
                </span>
                <a
                  href={isReg ? `#/login${nextSuffix}` : `#/register${nextSuffix}`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--oxford)] hover:underline"
                >
                  <span>{isReg ? "Sign in" : "Create account"}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>
            </BezelCard>
          </div>
        </section>

        {/* Institutional Showcase Panel: BELOW on <1024px mobile, LEFT column with .surface-academic-aura on lg+ */}
        <aside className="order-2 lg:order-1 lg:col-span-6">
          <BezelCard
            className="h-full"
            innerClassName="surface-academic-aura flex h-full flex-col justify-between p-6 sm:p-9 lg:p-10"
          >
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--rule)] bg-[var(--paper-raised)] px-3 py-1 font-mono text-xs font-medium text-[var(--oxford)]">
                <span>InsightNest Academic Network</span>
              </div>

              <h2 className="editorial-display mt-5 max-w-[16ch] text-3xl text-[var(--ink)] sm:text-4xl">
                Where rigorous research meets its next collaborator
              </h2>

              <p className="mt-3.5 max-w-[46ch] text-sm leading-relaxed text-[var(--ink-soft)] sm:text-base">
                Connect with faculty supervisors, apply to global degree programmes, and back disclosure-verified research grants from one calm scholarly platform.
              </p>

              <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--rule)] bg-[var(--paper-deep)]">
                <img
                  src={researchCollabImg}
                  alt="Academic researchers collaborating over experimental notes"
                  className="aspect-[16/9] w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              </div>

              <ul className="mt-6 space-y-3 text-sm text-[var(--ink-soft)]">
                {[
                  "Search universities, laboratories, and principal investigators across disciplines",
                  "Read prerequisite faculty papers and rehearse structured viva interviews",
                  "Track applications, scholarships, and 0% F&A research grant milestones",
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--oxford)]"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] pt-5 text-xs text-[var(--ink-faint)]">
              <span>ORCID &amp; Institutional Ready</span>
              <PillLink href="#/explore" variant="ghost" className="!px-3.5 !py-1.5 !text-xs">
                Browse catalogue as guest
              </PillLink>
            </div>
          </BezelCard>
        </aside>
      </div>
    </main>
  );
}

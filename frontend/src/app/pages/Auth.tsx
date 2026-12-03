import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Coins,
  GraduationCap,
  Microscope,
  ShieldCheck,
} from "lucide-react";
import { useSession, roleHome, mapRoles } from "../providers/SessionProvider";
import { useRouter } from "../router";
import { ApiError, AUTH_KEY } from "../api/client";
import { PROTOTYPE_MODE } from "../api/prototype";
import { BezelCard, PillButton } from "../components/DesignPrimitives";
import researchCollabImg from "../../assets/research-collaboration.png";

export function Login() {
  return PROTOTYPE_MODE ? <PrototypeAuth /> : <AuthPanel mode="login" />;
}

export function Register() {
  return PROTOTYPE_MODE ? <PrototypeAuth /> : <AuthPanel mode="register" />;
}

const PROTOTYPE_ROLES = [
  {
    role: "Learner",
    title: "Learner",
    detail: "Discover universities, save research opportunities, and track applications.",
    Icon: GraduationCap,
  },
  {
    role: "Faculty",
    title: "Faculty & Researcher",
    detail: "Lead projects, share required readings, and manage research teams.",
    Icon: Microscope,
  },
  {
    role: "Funder",
    title: "Research Funder",
    detail: "Review disclosure-scored campaigns, unlock dossiers, and back milestones.",
    Icon: Coins,
  },
  {
    role: "Rep",
    title: "University Representative",
    detail: "Manage institutional programmes, scholarships, webinars, and applications.",
    Icon: Building2,
  },
  {
    role: "Admin",
    title: "Administrator",
    detail: "Oversee platform catalogue, user accounts, applications, and FAQs.",
    Icon: ShieldCheck,
  },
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

  const active = PROTOTYPE_ROLES.find((item) => item.role === selected)!;

  return (
    <main className="min-h-[100dvh] bg-[var(--paper)] px-4 pb-16 pt-24 sm:px-6 lg:pt-28">
      <div className="mx-auto max-w-[1160px]">
        <a
          href="#/"
          className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Back to home
        </a>

        <BezelCard className="mt-5" innerClassName="overflow-hidden p-0">
          <div className="grid lg:grid-cols-[0.82fr_1.18fr]">
            <section className="relative flex flex-col justify-between overflow-hidden bg-[#090D16] p-8 text-[#F8FAFC] sm:p-10">
              <img
                src={researchCollabImg}
                alt="Researchers collaborating on academic work"
                className="absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(9, 13, 22, 0.72) 0%, rgba(9, 13, 22, 0.94) 100%)",
                }}
              />
              <div className="relative">
                <span className="inline-flex items-center rounded-full border border-[#F8FAFC]/15 bg-[#F8FAFC]/10 px-3 py-1 text-xs font-medium text-[#93C5FD]">
                  Demo Workspace Access
                </span>
                <h1 className="mt-5 !text-[clamp(2rem,3.6vw,3rem)] !font-bold !leading-[1.08] !text-[#F8FAFC]">
                  Choose your research workspace.
                </h1>
                <p className="mt-4 max-w-[36ch] !text-sm !leading-relaxed !text-[#CBD5E1]">
                  Each role opens a dedicated portal tailored to applications, supervision, funding, or administration.
                </p>
              </div>
              <div className="relative mt-10 border-t border-[#F8FAFC]/15 pt-5 text-xs leading-5 text-[#94A3B8]">
                Interactive preview environment. Switch roles anytime from your account menu.
              </div>
            </section>

            <section className="p-6 sm:p-9 lg:p-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="!text-2xl !font-bold text-[var(--ink)]">Select your role</h2>
                  <p className="mt-1 !text-sm text-[var(--ink-soft)]">
                    Pick a workspace to explore InsightNest immediately.
                  </p>
                </div>
                <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
                  Demo access
                </span>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Choose a workspace role">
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
                      <p className="mt-1 !text-xs !leading-5 text-[var(--ink-soft)]">{detail}</p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6">
                <PillButton
                  type="button"
                  variant="primary"
                  onClick={() => setRole(selected)}
                  className="w-full justify-between"
                >
                  Continue to {active.title} portal
                </PillButton>
              </div>
            </section>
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
  const { login, register, session } = useSession();
  const { query } = useRouter();
  const nextRaw = query.get("next") ?? "";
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

  useEffect(() => {
    if (session.signedIn) {
      window.location.hash = next ? `#${next}` : roleHome(session.role);
    }
  }, [session.signedIn, session.role, next]);

  if (session.signedIn) return null;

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
  const activeRoleOption = ROLE_OPTIONS.find((r) => r.id === v.regRole) ?? ROLE_OPTIONS[0];

  const inputClasses =
    "mt-1.5 w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] transition-colors focus:border-[var(--oxford)] focus:outline-none";

  return (
    <main className="grid min-h-[100dvh] grid-cols-1 bg-[var(--paper)] lg:grid-cols-12">
      {/* Left visual column */}
      <aside className="relative overflow-hidden bg-[#090D16] px-6 pb-10 pt-24 sm:px-10 lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12 lg:pt-28">
        <img
          src={researchCollabImg}
          alt="Academic researchers collaborating at a table"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(9, 13, 22, 0.56) 0%, rgba(9, 13, 22, 0.86) 65%, rgba(9, 13, 22, 0.96) 100%)",
          }}
        />

        <div className="relative">
          <a
            href="#/"
            className="inline-flex items-center gap-2 rounded-full border border-[#F8FAFC]/15 bg-[#F8FAFC]/10 px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] backdrop-blur-sm transition-colors hover:bg-[#F8FAFC]/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            InsightNest
          </a>
        </div>

        <div className="relative mt-10 max-w-lg lg:mt-0">
          <h1 className="!text-[clamp(2.1rem,4.2vw,3.5rem)] !font-bold !leading-[1.06] !tracking-[-0.03em] !text-[#F8FAFC]">
            Where ambitious research meets its home.
          </h1>
          <p className="mt-4 max-w-[44ch] !text-sm !leading-relaxed !text-[#CBD5E1] sm:!text-base">
            Connect with supervisors, apply to global graduate programmes, and back transparent research milestones from one calm workspace.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-[#E2E8F0]">
            {[
              "Search universities, laboratories, and principal investigators",
              "Read prerequisite faculty works and rehearse interviews",
              "Track applications, scholarships, and disclosed research funding",
            ].map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mt-10 hidden border-t border-[#F8FAFC]/15 pt-5 text-xs text-[#94A3B8] lg:flex lg:items-center lg:justify-between">
          <span>InsightNest Academic Platform</span>
          <span>Secure institutional sign-in</span>
        </div>
      </aside>

      {/* Right form column */}
      <section className="flex items-center justify-center px-4 pb-16 pt-10 sm:px-6 lg:col-span-6 lg:px-12 lg:pt-24">
        <div className="w-full max-w-md">
          <BezelCard innerClassName="p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2 rounded-full bg-[var(--paper-deep)] p-1">
              <a
                href="#/login"
                className="flex-1 rounded-full px-4 py-2 text-center text-xs font-semibold transition-all"
                style={{
                  background: !isReg ? "var(--paper-raised)" : "transparent",
                  color: !isReg ? "var(--ink)" : "var(--ink-soft)",
                  boxShadow: !isReg ? "var(--bezel-shadow)" : "none",
                }}
              >
                Sign in
              </a>
              <a
                href="#/register"
                className="flex-1 rounded-full px-4 py-2 text-center text-xs font-semibold transition-all"
                style={{
                  background: isReg ? "var(--paper-raised)" : "transparent",
                  color: isReg ? "var(--ink)" : "var(--ink-soft)",
                  boxShadow: isReg ? "var(--bezel-shadow)" : "none",
                }}
              >
                Create account
              </a>
            </div>

            <div className="mt-6">
              <h2 className="!text-2xl !font-bold tracking-tight text-[var(--ink)]">
                {isReg ? "Create your account" : "Welcome back"}
              </h2>
              <p className="mt-1.5 !text-sm text-[var(--ink-soft)]">
                {isReg
                  ? "Choose your role and enter your details to get started."
                  : "Sign in with your email and password to continue."}
              </p>
            </div>

            {generalError && (
              <div
                role="alert"
                className="mt-5 rounded-xl border px-4 py-3 text-xs font-medium"
                style={{
                  borderColor: "color-mix(in srgb, var(--oxblood) 35%, transparent)",
                  background: "color-mix(in srgb, var(--oxblood) 8%, var(--paper-raised))",
                  color: "var(--oxblood)",
                }}
              >
                {generalError}
              </div>
            )}

            <form className="mt-6 space-y-5" onSubmit={handleSubmit} noValidate>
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
                      placeholder="Ada Lovelace"
                      className={inputClasses}
                    />
                    {fieldErr("fullName") && (
                      <p className="mt-1.5 !text-xs font-medium" style={{ color: "var(--oxblood)" }}>
                        {fieldErr("fullName")}
                      </p>
                    )}
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[var(--ink)]">I am joining as</span>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Account role">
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
                    <p className="mt-2 !text-xs !leading-relaxed text-[var(--ink-soft)]">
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
                  <p className="mt-1.5 !text-xs font-medium" style={{ color: "var(--oxblood)" }}>
                    {fieldErr("email")}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-[var(--ink)]">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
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
                  className={inputClasses}
                />
                {fieldErr("password") && (
                  <p className="mt-1.5 !text-xs font-medium" style={{ color: "var(--oxblood)" }}>
                    {fieldErr("password")}
                  </p>
                )}
              </div>

              <PillButton
                type="submit"
                variant="accent"
                disabled={pending}
                className="w-full justify-between"
              >
                {pending
                  ? isReg
                    ? "Creating account..."
                    : "Signing in..."
                  : isReg
                  ? "Create account"
                  : "Sign in"}
              </PillButton>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-[var(--rule)] pt-5 text-xs">
              <span className="text-[var(--ink-soft)]">
                {isReg ? "Already have an account?" : "New to InsightNest?"}
              </span>
              <a
                href={isReg ? "#/login" : "#/register"}
                className="inline-flex items-center gap-1 font-semibold text-[var(--oxford)] hover:underline"
              >
                <span>{isReg ? "Sign in" : "Create account"}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          </BezelCard>
        </div>
      </section>
    </main>
  );
}

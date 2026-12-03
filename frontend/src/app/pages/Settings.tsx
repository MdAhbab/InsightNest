import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, KeyRound, ShieldAlert } from "lucide-react";
import { useSession, type Role } from "../providers/SessionProvider";
import { useTheme } from "../providers/ThemeProvider";
import { useToast } from "../components/Toast";
import { useRouter } from "../router";
import { Confirm, DField, DGrid } from "../components/ActionDrawer";
import { ApiError } from "../api/client";
import {
  usersChangePassword,
  facultyProfileGet,
  facultyProfilePut,
  type FacultyProfileDto,
} from "../api/endpoints";
import { BezelCard, CleanEmptyState, PillButton } from "../components/DesignPrimitives";

type Cat = { k: string; label: string; group: "Shared" | "Role" | "Danger" };

const SHARED: Cat[] = [
  { k: "account", label: "Account", group: "Shared" },
  { k: "security", label: "Security", group: "Shared" },
  { k: "notifications", label: "Notifications", group: "Shared" },
  { k: "privacy", label: "Privacy", group: "Shared" },
  { k: "appearance", label: "Appearance", group: "Shared" },
  { k: "language", label: "Language & region", group: "Shared" },
  { k: "connections", label: "Connected services", group: "Shared" },
  { k: "data", label: "Data & export", group: "Shared" },
];

const ROLE_EXTRAS: Record<Role, Cat[]> = {
  Learner: [
    { k: "applications", label: "Application defaults", group: "Role" },
    { k: "sentinel", label: "Sentinel digest", group: "Role" },
    { k: "counsellor", label: "Counsellor", group: "Role" },
  ],
  Faculty: [
    { k: "lab", label: "Lab profile", group: "Role" },
    { k: "exam", label: "Examination defaults", group: "Role" },
    { k: "autodecline", label: "Auto-decline policy", group: "Role" },
    { k: "hours", label: "Office hours", group: "Role" },
    { k: "team", label: "Team & delegates", group: "Role" },
  ],
  Rep: [
    { k: "institution", label: "Institution profile", group: "Role" },
    { k: "policy", label: "Listings policy", group: "Role" },
    { k: "brand", label: "Brand assets", group: "Role" },
    { k: "team", label: "Team", group: "Role" },
  ],
  Funder: [],
  Admin: [
    { k: "editor", label: "Admin profile", group: "Role" },
    { k: "audit", label: "Audit subscriptions", group: "Role" },
    { k: "org", label: "Platform policies", group: "Role" },
  ],
};

const DANGER: Cat[] = [{ k: "danger", label: "Danger zone", group: "Danger" }];

export default function Settings() {
  const { session } = useSession();
  const { query } = useRouter();
  const [active, setActive] = useState(query.get("s") ?? "account");

  useEffect(() => {
    const fromQuery = query.get("s");
    if (fromQuery) setActive(fromQuery);
  }, [query]);

  const cats = [...SHARED, ...ROLE_EXTRAS[session.role], ...DANGER];

  return (
    <main className="mx-auto max-w-[1280px] px-5 pb-24 pt-24 sm:px-8 md:pt-28">
      <header className="pb-8">
        <span className="inline-flex items-center rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-semibold text-[var(--oxford)]">
          {session.role} Settings
        </span>
        <h1 className="mt-3 !text-[clamp(2rem,4vw,3.1rem)] !font-bold !leading-[1.08] text-[var(--ink)]">
          Account &amp; workspace settings.
        </h1>
        <p className="mt-2 max-w-[58ch] !text-sm text-[var(--ink-soft)] sm:!text-base">
          Manage security, notifications, appearance, and role preferences across InsightNest.
        </p>
      </header>

      <section className="grid grid-cols-12 gap-6 lg:gap-8">
        <aside className="sticky-rail col-span-12 space-y-5 lg:col-span-3">
          <BezelCard innerClassName="p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--paper-deep)] text-lg font-bold text-[var(--oxford)]">
                {session.initial}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--ink)]">{session.name}</div>
                <div className="truncate text-xs text-[var(--ink-faint)]">{session.email}</div>
              </div>
            </div>
            <a
              href="#/profile/me"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
            >
              View public profile
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </a>
          </BezelCard>

          {/* Mobile pills */}
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {cats.map((c) => {
              const isAct = active === c.k;
              return (
                <button
                  key={c.k}
                  type="button"
                  onClick={() => setActive(c.k)}
                  className="shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all"
                  style={{
                    background: isAct ? "var(--ink)" : "var(--paper-raised)",
                    color: isAct ? "var(--paper)" : "var(--ink-soft)",
                    boxShadow: isAct ? "none" : "inset 0 0 0 1px var(--rule-strong)",
                  }}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          {/* Desktop nav */}
          <BezelCard className="hidden lg:block" innerClassName="p-3">
            <nav aria-label="Settings sections" className="space-y-5">
              {(["Shared", "Role", "Danger"] as const).map((g) => {
                const items = cats.filter((c) => c.group === g);
                if (items.length === 0) return null;
                return (
                  <div key={g}>
                    <div className="px-3 pb-1.5 text-[11px] font-semibold text-[var(--ink-faint)]">
                      {g === "Shared" ? "General" : g === "Role" ? `${session.role} options` : "Caution"}
                    </div>
                    <ul className="space-y-0.5">
                      {items.map((c) => {
                        const isAct = active === c.k;
                        return (
                          <li key={c.k}>
                            <button
                              type="button"
                              onClick={() => setActive(c.k)}
                              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors"
                              style={{
                                background: isAct
                                  ? "color-mix(in srgb, var(--oxford) 10%, var(--paper-raised))"
                                  : "transparent",
                                color: isAct
                                  ? "var(--oxford)"
                                  : g === "Danger"
                                  ? "var(--oxblood)"
                                  : "var(--ink-soft)",
                              }}
                            >
                              <span>{c.label}</span>
                              {isAct && (
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ background: "var(--oxford)" }}
                                />
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </nav>
          </BezelCard>
        </aside>

        <div className="col-span-12 lg:col-span-9">
          <SectionRouter active={active} role={session.role} />
        </div>
      </section>
    </main>
  );
}

function SectionShell({
  title,
  sub,
  badge,
  children,
  save = true,
  saving = false,
  onSave,
}: {
  title: string;
  sub: string;
  badge?: string;
  children: ReactNode;
  save?: boolean;
  saving?: boolean;
  onSave?: () => void;
}) {
  const toast = useToast();
  return (
    <BezelCard innerClassName="p-0 overflow-hidden">
      <header className="border-b border-[var(--rule)] px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="!text-xl !font-bold text-[var(--ink)] sm:!text-2xl">{title}</h2>
          {badge && (
            <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-1.5 max-w-[60ch] !text-sm text-[var(--ink-soft)]">{sub}</p>
      </header>
      <div className="space-y-5 px-6 py-6 sm:px-8">{children}</div>
      {save && (
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--rule)] bg-[var(--paper)] px-6 py-4 sm:px-8">
          <PillButton
            variant="ghost"
            withIcon={false}
            onClick={() => toast("Reverted unsaved changes", "info")}
          >
            Revert
          </PillButton>
          <PillButton
            variant="accent"
            withIcon={false}
            disabled={saving}
            onClick={onSave ?? (() => toast("Settings saved", "ok"))}
          >
            {saving ? "Saving..." : "Save changes"}
          </PillButton>
        </footer>
      )}
    </BezelCard>
  );
}

function Row({
  label,
  hint,
  right,
}: {
  label: string;
  hint?: string;
  right?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-12 items-center gap-4 border-b border-[var(--rule)] py-4 last:border-b-0">
      <div className="col-span-12 min-w-0 md:col-span-7">
        <div className="text-sm font-semibold text-[var(--ink)]">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-[var(--ink-soft)]">{hint}</div>}
      </div>
      <div className="col-span-12 flex flex-wrap items-center justify-start gap-3 md:col-span-5 md:justify-end">
        {right}
      </div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (b: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors"
      style={{
        background: checked ? "var(--oxford)" : "var(--rule-strong)",
      }}
    >
      <span
        className="inline-block h-4 w-4 rounded-full transition-transform"
        style={{
          background: "var(--paper-raised)",
          transform: checked ? "translateX(22px)" : "translateX(4px)",
        }}
      />
    </button>
  );
}

function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-full bg-[var(--paper-deep)] p-1">
      {options.map((o) => {
        const active = value === o;
        return (
          <button
            type="button"
            key={o}
            onClick={() => onChange(o)}
            className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-all"
            style={{
              background: active ? "var(--paper-raised)" : "transparent",
              color: active ? "var(--ink)" : "var(--ink-soft)",
              boxShadow: active ? "var(--bezel-shadow)" : "none",
            }}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function SectionRouter({ active, role }: { active: string; role: Role }) {
  switch (active) {
    case "account":
      return <Account />;
    case "security":
      return <Security />;
    case "notifications":
      return <Notifications role={role} />;
    case "privacy":
      return <Privacy />;
    case "appearance":
      return <Appearance />;
    case "language":
      return <Language />;
    case "connections":
      return <Connections />;
    case "data":
      return <Data />;
    case "danger":
      return <Danger />;
    case "applications":
      return <Applications />;
    case "sentinel":
      return <Sentinel />;
    case "counsellor":
      return <CounsellorPrefs />;
    case "lab":
      return <LabProfile />;
    case "exam":
      return <ExamDefaults />;
    case "autodecline":
      return <AutoDecline />;
    case "hours":
      return <Hours />;
    case "team":
      return role === "Faculty" ? <FacultyTeam /> : <RepTeam />;
    case "institution":
      return <Institution />;
    case "policy":
      return <ListingsPolicy />;
    case "brand":
      return <Brand />;
    case "editor":
      return <EditorProfile />;
    case "audit":
      return <Audit />;
    case "org":
      return <OrgPolicies />;
    default:
      return <Account />;
  }
}

function Account() {
  const { session } = useSession();
  return (
    <SectionShell
      title="Account"
      sub="Your verified identity details displayed across applications and messages."
      badge="Managed by account"
      save={false}
    >
      <DGrid>
        <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4">
          <div className="text-xs font-semibold text-[var(--ink-faint)]">Display name</div>
          <div className="mt-1 text-sm font-semibold text-[var(--ink)]">{session.name}</div>
          <p className="mt-1.5 !text-xs text-[var(--ink-soft)]">
            Read-only in this release. Contact support to update your legal display name.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-4">
          <div className="text-xs font-semibold text-[var(--ink-faint)]">Email address</div>
          <div className="mt-1 text-sm font-semibold text-[var(--ink)]">{session.email}</div>
          <p className="mt-1.5 !text-xs text-[var(--ink-soft)]">
            Primary login and notification address for your account.
          </p>
        </div>
      </DGrid>
    </SectionShell>
  );
}

function Security() {
  const toast = useToast();
  const [twofa, setTwofa] = useState(true);
  const [pwk, setPwk] = useState(true);
  const [signOutAll, setSignOutAll] = useState(false);

  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const doChangePassword = useCallback(async () => {
    setPwErr("");
    if (!curPw) {
      setPwErr("Enter your current password.");
      return;
    }
    if (newPw.length < 8) {
      setPwErr("New password must be at least 8 characters.");
      return;
    }
    if (newPw !== newPw2) {
      setPwErr("Passwords do not match.");
      return;
    }
    setPwBusy(true);
    try {
      await usersChangePassword({ currentPassword: curPw, newPassword: newPw });
      toast("Password changed successfully.", "ok");
      setPwOpen(false);
      setCurPw("");
      setNewPw("");
      setNewPw2("");
    } catch (e) {
      setPwErr(e instanceof ApiError ? e.message : "Failed to change password.");
    } finally {
      setPwBusy(false);
    }
  }, [curPw, newPw, newPw2, toast]);

  const sessions = [
    { d: "Current browser session", w: "Active now", at: "This device" },
    { d: "Mobile web session", w: "Last seen 2 hours ago", at: "Mobile" },
    { d: "Institutional workstation", w: "Last seen 3 days ago", at: "Desktop" },
  ];

  const inputClasses =
    "mt-1.5 w-full rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-4 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--oxford)] focus:outline-none";

  return (
    <SectionShell
      title="Security"
      sub="Update your password and review authentication safeguards."
      save={false}
    >
      <Row
        label="Password"
        hint="Change your sign-in password immediately."
        right={
          <PillButton variant="ghost" withIcon={false} onClick={() => setPwOpen(true)}>
            Change password
          </PillButton>
        }
      />
      <Row
        label="Two-factor authentication"
        hint="Preview preference (local device only in this edition)."
        right={<Toggle checked={twofa} onChange={setTwofa} />}
      />
      <Row
        label="Passkey sign-in"
        hint="Preview preference (local device only in this edition)."
        right={<Toggle checked={pwk} onChange={setPwk} />}
      />
      <Row
        label="Recovery codes"
        hint="Backup codes for lost-device recovery."
        right={
          <button
            type="button"
            onClick={() => toast("Recovery code downloads are not enabled in this edition.", "info")}
            className="rounded-full border border-[var(--rule-strong)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxford)]"
          >
            Download
          </button>
        }
      />

      <div className="pt-2">
        <div className="mb-3 text-xs font-semibold text-[var(--ink-faint)]">
          Recent sessions
        </div>
        <ul className="divide-y divide-[var(--rule)] rounded-2xl border border-[var(--rule)] px-4">
          {sessions.map((s) => (
            <li key={s.d} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
              <div>
                <div className="font-semibold text-[var(--ink)]">{s.d}</div>
                <div className="text-xs text-[var(--ink-soft)]">
                  {s.at} · {s.w}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toast("Remote session revocation is not enabled in this edition.", "info")}
                className="text-xs font-semibold text-[var(--ink-soft)] hover:text-[var(--oxblood)]"
              >
                Sign out
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setSignOutAll(true)}
          className="mt-4 text-xs font-semibold hover:underline"
          style={{ color: "var(--oxblood)" }}
        >
          Sign out of all devices
        </button>
      </div>

      {pwOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pw-modal-title"
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 backdrop-blur-sm"
          style={{ background: "rgba(9, 13, 22, 0.68)" }}
          onClick={() => setPwOpen(false)}
        >
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <BezelCard innerClassName="p-6 sm:p-7">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--oxford)]">
                <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Change password
              </div>
              <h3 id="pw-modal-title" className="mt-2 !text-xl !font-bold text-[var(--ink)]">Update your password</h3>
              <div className="mt-5 space-y-4">
                <div>
                  <label htmlFor="sec-cur-pw" className="block text-xs font-semibold text-[var(--ink)]">
                    Current password
                  </label>
                  <input
                    id="sec-cur-pw"
                    type="password"
                    value={curPw}
                    onChange={(e) => setCurPw(e.target.value)}
                    autoComplete="current-password"
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="sec-new-pw" className="block text-xs font-semibold text-[var(--ink)]">
                    New password (min 8 characters)
                  </label>
                  <input
                    id="sec-new-pw"
                    type="password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    autoComplete="new-password"
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="sec-new-pw2" className="block text-xs font-semibold text-[var(--ink)]">
                    Confirm new password
                  </label>
                  <input
                    id="sec-new-pw2"
                    type="password"
                    value={newPw2}
                    onChange={(e) => setNewPw2(e.target.value)}
                    autoComplete="new-password"
                    className={inputClasses}
                  />
                </div>
                {pwErr && (
                  <p className="!text-xs font-medium" style={{ color: "var(--oxblood)" }}>
                    {pwErr}
                  </p>
                )}
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <PillButton variant="ghost" withIcon={false} onClick={() => setPwOpen(false)}>
                  Cancel
                </PillButton>
                <PillButton
                  variant="accent"
                  withIcon={false}
                  disabled={pwBusy}
                  onClick={doChangePassword}
                >
                  {pwBusy ? "Saving..." : "Update password"}
                </PillButton>
              </div>
            </BezelCard>
          </div>
        </div>
      )}

      <Confirm
        open={signOutAll}
        onClose={() => setSignOutAll(false)}
        onConfirm={() => toast("Remote sign-out is not enabled in this edition.", "info")}
        title="Sign out of all devices?"
        body="You will remain signed in on this browser."
        confirmLabel="Sign out everywhere"
        danger
      />
    </SectionShell>
  );
}

function Notifications({ role }: { role: Role }) {
  const [emailDigest, setEmailDigest] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.notif.emailDigest") ?? "true");
    } catch {
      return true;
    }
  });
  const [inApp, setInApp] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.notif.inApp") ?? "true");
    } catch {
      return true;
    }
  });
  const [silentHours, setSilentHours] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.notif.silentHours") ?? "true");
    } catch {
      return true;
    }
  });
  const [cadence, setCadence] = useState<"Daily" | "Weekly" | "Off">(
    () => (localStorage.getItem("in.notif.cadence") as "Daily" | "Weekly" | "Off") ?? "Weekly"
  );
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.notif.emailDigest", JSON.stringify(emailDigest));
    localStorage.setItem("in.notif.inApp", JSON.stringify(inApp));
    localStorage.setItem("in.notif.silentHours", JSON.stringify(silentHours));
    localStorage.setItem("in.notif.cadence", cadence);
    toast("Notification preferences saved on this device", "ok");
  };

  return (
    <SectionShell
      title="Notifications"
      sub="Choose what updates reach your inbox and when."
      badge="Saved on this device"
      onSave={save}
    >
      <Row
        label="In-app notifications"
        hint="Unread badges and dashboard notification feed."
        right={<Toggle checked={inApp} onChange={setInApp} />}
      />
      <Row
        label="Email digest"
        hint={`Receive a ${cadence.toLowerCase()} summary at your email address.`}
        right={
          <div className="flex flex-wrap items-center gap-3">
            <Seg value={cadence} options={["Daily", "Weekly", "Off"] as const} onChange={setCadence} />
            <Toggle checked={emailDigest} onChange={setEmailDigest} />
          </div>
        }
      />
      <Row
        label="Quiet hours"
        hint="Mute notifications between 22:00 and 07:00 local time."
        right={<Toggle checked={silentHours} onChange={setSilentHours} />}
      />

      <div className="pt-2">
        <div className="mb-2 text-xs font-semibold text-[var(--ink-faint)]">
          Topics
        </div>
        {(
          [
            ["Replies to direct messages", true, "Always"],
            ["New matches for your profile", true, "Daily"],
            ["Approaching deadlines", true, "Weekly"],
            ["Webinar reminders", true, "24 hours prior"],
            ["Forum replies on followed threads", false, "Off"],
            ...(role === "Faculty"
              ? [["New collaboration requests", true, "Always"] as [string, boolean, string]]
              : []),
            ...(role === "Rep"
              ? [["New candidate enquiries", true, "Always"] as [string, boolean, string]]
              : []),
            ...(role === "Admin"
              ? [["Items flagged for review", true, "Always"] as [string, boolean, string]]
              : []),
          ] as [string, boolean, string][]
        ).map(([t, on, when]) => (
          <NotifLine key={t} label={t} defaultOn={on} when={when} />
        ))}
      </div>
    </SectionShell>
  );
}

function NotifLine({
  label,
  defaultOn,
  when,
}: {
  label: string;
  defaultOn: boolean;
  when: string;
}) {
  const [on, setOn] = useState(defaultOn);
  return <Row label={label} hint={`Cadence: ${when}`} right={<Toggle checked={on} onChange={setOn} />} />;
}

function Privacy() {
  const [visibility, setVisibility] = useState<"Public" | "Members only" | "Private">(
    () =>
      (localStorage.getItem("in.priv.visibility") as "Public" | "Members only" | "Private") ??
      "Public"
  );
  const [writeMe, setWriteMe] = useState<"Anyone" | "Members" | "Mutuals">(
    () => (localStorage.getItem("in.priv.writeMe") as "Anyone" | "Members" | "Mutuals") ?? "Members"
  );
  const [searchable, setSearchable] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.priv.searchable") ?? "true");
    } catch {
      return true;
    }
  });
  const [analytics, setAnalytics] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.priv.analytics") ?? "false");
    } catch {
      return false;
    }
  });
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.priv.visibility", visibility);
    localStorage.setItem("in.priv.writeMe", writeMe);
    localStorage.setItem("in.priv.searchable", JSON.stringify(searchable));
    localStorage.setItem("in.priv.analytics", JSON.stringify(analytics));
    toast("Privacy preferences saved on this device", "ok");
  };

  return (
    <SectionShell
      title="Privacy"
      sub="Control who can view your profile and start conversations with you."
      badge="Saved on this device"
      onSave={save}
    >
      <Row
        label="Profile visibility"
        hint="Controls who sees your public profile page."
        right={
          <Seg
            value={visibility}
            options={["Public", "Members only", "Private"] as const}
            onChange={setVisibility}
          />
        }
      />
      <Row
        label="Direct messages"
        hint="Choose who can open a new message thread with you."
        right={
          <Seg
            value={writeMe}
            options={["Anyone", "Members", "Mutuals"] as const}
            onChange={setWriteMe}
          />
        }
      />
      <Row
        label="Searchable in directory"
        hint="Allow your name to appear in public directory searches."
        right={<Toggle checked={searchable} onChange={setSearchable} />}
      />
      <Row
        label="Anonymous usage analytics"
        hint="Help improve InsightNest without collecting personal identifiers."
        right={<Toggle checked={analytics} onChange={setAnalytics} />}
      />
    </SectionShell>
  );
}

function Appearance() {
  const { theme, toggle } = useTheme();
  const [pref, setPref] = useState<"System" | "Light" | "Dark">(
    theme === "dark" ? "Dark" : "Light"
  );
  const [reduced, setReduced] = useState(false);
  const [density, setDensity] = useState<"Comfortable" | "Compact">("Comfortable");

  return (
    <SectionShell
      title="Appearance"
      sub="Switch between Studio Light and Deep Obsidian Dark themes."
      save={false}
    >
      <Row
        label="Color theme"
        hint="Applied immediately across every page."
        right={
          <Seg
            value={pref}
            options={["System", "Light", "Dark"] as const}
            onChange={(v) => {
              setPref(v);
              if (v === "Light" && theme === "dark") toggle();
              if (v === "Dark" && theme === "light") toggle();
            }}
          />
        }
      />
      <Row
        label="Reduce motion"
        hint="Minimize page transitions and animated reveals."
        right={<Toggle checked={reduced} onChange={setReduced} />}
      />
      <Row
        label="Layout density"
        hint="Comfortable spacing for reading or compact spacing for dense tables."
        right={
          <Seg
            value={density}
            options={["Comfortable", "Compact"] as const}
            onChange={setDensity}
          />
        }
      />
    </SectionShell>
  );
}

function Language() {
  const [lang, setLang] = useState<"English (UK)" | "English (US)" | "Français" | "Deutsch">(
    () => (localStorage.getItem("in.lang.lang") as "English (UK)") ?? "English (UK)"
  );
  const [region, setRegion] = useState(() => localStorage.getItem("in.lang.region") ?? "United Kingdom");
  const [tz, setTz] = useState(
    () => localStorage.getItem("in.lang.tz") ?? "Europe/London (UTC+1)"
  );
  const [dateFmt, setDateFmt] = useState<"YYYY.MM.DD" | "DD MMM YYYY" | "MMM DD, YYYY">("YYYY.MM.DD");
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.lang.lang", lang);
    localStorage.setItem("in.lang.region", region);
    localStorage.setItem("in.lang.tz", tz);
    toast("Language & region saved on this device", "ok");
  };

  const selectClass =
    "rounded-xl border border-[var(--rule-strong)] bg-[var(--paper)] px-3 py-2 text-xs font-medium text-[var(--ink)] focus:border-[var(--oxford)] focus:outline-none";

  return (
    <SectionShell
      title="Language & region"
      sub="Customize date format, time zone, and display locale."
      badge="Saved on this device"
      onSave={save}
    >
      <Row
        label="Interface language"
        right={
          <Seg
            value={lang}
            options={["English (UK)", "English (US)", "Français", "Deutsch"] as const}
            onChange={setLang}
          />
        }
      />
      <Row
        label="Region"
        right={
          <select value={region} onChange={(e) => setRegion(e.target.value)} className={selectClass}>
            {[
              "United Kingdom",
              "United States",
              "Switzerland",
              "Germany",
              "France",
              "Netherlands",
              "Japan",
              "Singapore",
              "Canada",
              "Bangladesh",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        }
      />
      <Row
        label="Time zone"
        right={
          <select value={tz} onChange={(e) => setTz(e.target.value)} className={selectClass}>
            {[
              "Europe/London (UTC+1)",
              "Europe/Zurich (UTC+2)",
              "America/New_York (UTC-4)",
              "Asia/Tokyo (UTC+9)",
              "Asia/Dhaka (UTC+6)",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        }
      />
      <Row
        label="Date format"
        right={
          <Seg
            value={dateFmt}
            options={["YYYY.MM.DD", "DD MMM YYYY", "MMM DD, YYYY"] as const}
            onChange={setDateFmt}
          />
        }
      />
    </SectionShell>
  );
}

function Connections() {
  const services = [
    { n: "ORCID", sub: "Academic researcher identifier", connected: true },
    { n: "Google Scholar", sub: "Publication citations and metrics", connected: true },
    { n: "GitHub", sub: "Open-source repositories and datasets", connected: true },
    { n: "Overleaf", sub: "LaTeX manuscripts and drafts", connected: false },
    { n: "Zotero", sub: "Reference library sync", connected: false },
    { n: "Google Calendar", sub: "Webinars and office hours", connected: true },
  ];
  return (
    <SectionShell
      title="Connected services"
      sub="Academic tools linked to your workspace."
      badge="Preview only"
      save={false}
    >
      {services.map((s) => (
        <Connection key={s.n} {...s} />
      ))}
    </SectionShell>
  );
}

function Connection({ n, sub, connected }: { n: string; sub: string; connected: boolean }) {
  const [c, setC] = useState(connected);
  const toast = useToast();
  return (
    <Row
      label={n}
      hint={sub}
      right={
        <button
          type="button"
          onClick={() => {
            setC(!c);
            toast(c ? `Disconnected ${n}` : `Connected ${n} (local preview)`, c ? "info" : "ok");
          }}
          className="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
          style={{
            borderColor: c ? "var(--oxford)" : "var(--rule-strong)",
            color: c ? "var(--oxford)" : "var(--ink-soft)",
          }}
        >
          {c ? "Connected" : "Connect"}
        </button>
      }
    />
  );
}

function Data() {
  const toast = useToast();
  return (
    <SectionShell
      title="Data & export"
      sub="Download copies of your saved opportunities, applications, and message archives."
      badge="Coming soon"
      save={false}
    >
      <Row
        label="Export summary as PDF"
        hint="Printable overview of saved items, applications, and threads."
        right={
          <PillButton
            variant="ghost"
            withIcon={false}
            onClick={() => toast("PDF export is not enabled in this edition.", "info")}
          >
            Generate
          </PillButton>
        }
      />
      <Row
        label="Export deadlines as CSV"
        hint="Spreadsheet copy of saved programmes, scholarships, and deadlines."
        right={
          <PillButton
            variant="ghost"
            withIcon={false}
            onClick={() => toast("CSV export is not enabled in this edition.", "info")}
          >
            Download
          </PillButton>
        }
      />
      <Row
        label="Frequently asked questions"
        hint="Review what data is stored for your account and how it is protected."
        right={
          <a
            href="#/faq"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--oxford)] hover:underline"
          >
            Read FAQ <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </a>
        }
      />
    </SectionShell>
  );
}

function Danger() {
  const { signOut } = useSession();
  const toast = useToast();
  const [showOut, setShowOut] = useState(false);
  const [showDeact, setShowDeact] = useState(false);
  const [showDel, setShowDel] = useState(false);

  return (
    <SectionShell
      title="Danger zone"
      sub="Session sign-out and irreversible account lifecycle actions."
      badge="Caution"
      save={false}
    >
      <div
        className="flex items-start gap-3 rounded-2xl border p-4 text-xs"
        style={{
          borderColor: "color-mix(in srgb, var(--oxblood) 30%, transparent)",
          background: "color-mix(in srgb, var(--oxblood) 7%, var(--paper-raised))",
          color: "var(--oxblood)",
        }}
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>
          Account deactivation and permanent deletion are restricted to administrator requests in this release.
        </span>
      </div>

      <Row
        label="Sign out of session"
        hint="Ends your active session on this browser."
        right={
          <PillButton variant="ghost" withIcon={false} onClick={() => setShowOut(true)}>
            Sign out
          </PillButton>
        }
      />
      <Row
        label="Deactivate account"
        hint="Temporarily hide your public profile and pause active listings."
        right={
          <button
            type="button"
            onClick={() => setShowDeact(true)}
            className="rounded-full border px-4 py-2 text-xs font-semibold transition-colors"
            style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
          >
            Deactivate
          </button>
        }
      />
      <Row
        label="Delete account permanently"
        hint="Remove your profile, applications, and direct messages permanently."
        right={
          <button
            type="button"
            onClick={() => setShowDel(true)}
            className="rounded-full border px-4 py-2 text-xs font-semibold transition-colors"
            style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
          >
            Delete account
          </button>
        }
      />

      <Confirm
        open={showOut}
        onClose={() => setShowOut(false)}
        onConfirm={() => {
          signOut();
          window.location.hash = "#/";
        }}
        title="Sign out now?"
        body="You will need to sign in again to access your dashboard and private messages."
        confirmLabel="Sign out"
        danger
      />
      <Confirm
        open={showDeact}
        onClose={() => setShowDeact(false)}
        onConfirm={() => toast("Deactivation is not enabled in this edition.", "info")}
        title="Deactivate your account?"
        body="Please contact platform support to request account deactivation."
        confirmLabel="Acknowledge"
        danger
      />
      <Confirm
        open={showDel}
        onClose={() => setShowDel(false)}
        onConfirm={() => toast("Self-service deletion is not enabled in this edition.", "info")}
        title="Delete your account permanently?"
        body="Please contact platform support to submit a permanent deletion request."
        confirmLabel="Acknowledge"
        danger
      />
    </SectionShell>
  );
}

function Applications() {
  const [autoFill, setAutoFill] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.app.autoFill") ?? "true");
    } catch {
      return true;
    }
  });
  const [savedRefs, setSavedRefs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.app.savedRefs") ?? "true");
    } catch {
      return true;
    }
  });
  const [defaultStatement, setDefaultStatement] = useState(
    () =>
      localStorage.getItem("in.app.defaultStatement") ??
      "Concise, methodologically clear, grounded in prior project work."
  );
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.app.autoFill", JSON.stringify(autoFill));
    localStorage.setItem("in.app.savedRefs", JSON.stringify(savedRefs));
    localStorage.setItem("in.app.defaultStatement", defaultStatement);
    toast("Application defaults saved on this device", "ok");
  };

  return (
    <SectionShell
      title="Application defaults"
      sub="Preferences used when starting a new programme or scholarship application."
      badge="Saved on this device"
      onSave={save}
    >
      <Row
        label="Auto-fill identity & education"
        hint="Prefill your saved background into new applications."
        right={<Toggle checked={autoFill} onChange={setAutoFill} />}
      />
      <Row
        label="Reuse academic references"
        hint="Keep referee details available across applications unless overridden."
        right={<Toggle checked={savedRefs} onChange={setSavedRefs} />}
      />
      <DField
        label="Default statement style"
        value={defaultStatement}
        onChange={setDefaultStatement}
        textarea
      />
    </SectionShell>
  );
}

function Sentinel() {
  const [active, setActive] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("in.sentinel.active") ?? "true");
    } catch {
      return true;
    }
  });
  const [day, setDay] = useState<"Monday" | "Wednesday" | "Friday" | "Sunday">(
    () => (localStorage.getItem("in.sentinel.day") as "Monday") ?? "Monday"
  );
  const [horizon, setHorizon] = useState<"7 days" | "14 days" | "30 days">(
    () => (localStorage.getItem("in.sentinel.horizon") as "14 days") ?? "14 days"
  );
  const [include, setInclude] = useState({
    programmes: true,
    scholarships: true,
    research: true,
    webinars: false,
  });
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.sentinel.active", JSON.stringify(active));
    localStorage.setItem("in.sentinel.day", day);
    localStorage.setItem("in.sentinel.horizon", horizon);
    toast("Sentinel preferences saved on this device", "ok");
  };

  return (
    <SectionShell
      title="Sentinel digest"
      sub="Weekly bulletin of deadlines approaching across your saved items."
      badge="Saved on this device"
      onSave={save}
    >
      <Row
        label="Subscribe to Sentinel"
        hint="Receive a structured deadline briefing on your chosen day."
        right={<Toggle checked={active} onChange={setActive} />}
      />
      <Row
        label="Delivery day"
        right={
          <Seg
            value={day}
            options={["Monday", "Wednesday", "Friday", "Sunday"] as const}
            onChange={setDay}
          />
        }
      />
      <Row
        label="Look-ahead window"
        right={
          <Seg
            value={horizon}
            options={["7 days", "14 days", "30 days"] as const}
            onChange={setHorizon}
          />
        }
      />
      <div className="pt-2">
        <div className="mb-2 text-xs font-semibold text-[var(--ink-faint)]">
          Include in digest
        </div>
        {(["programmes", "scholarships", "research", "webinars"] as const).map((k) => (
          <Row
            key={k}
            label={k[0].toUpperCase() + k.slice(1)}
            right={
              <Toggle
                checked={include[k]}
                onChange={(b) => setInclude({ ...include, [k]: b })}
              />
            }
          />
        ))}
      </div>
    </SectionShell>
  );
}

function CounsellorPrefs() {
  const [tone, setTone] = useState<"Academic" | "Direct" | "Encouraging">(
    () => (localStorage.getItem("in.counsellor.tone") as "Academic") ?? "Academic"
  );
  const [length, setLength] = useState<"Brief" | "Standard" | "Detailed">(
    () => (localStorage.getItem("in.counsellor.length") as "Standard") ?? "Standard"
  );
  const [cite, setCite] = useState(true);
  const [memory, setMemory] = useState(true);
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.counsellor.tone", tone);
    localStorage.setItem("in.counsellor.length", length);
    toast("Counsellor preferences saved on this device", "ok");
  };

  return (
    <SectionShell
      title="Counsellor preferences"
      sub="Customize how the academic advisor formats responses and citations."
      badge="Saved on this device"
      onSave={save}
    >
      <Row
        label="Tone"
        right={
          <Seg
            value={tone}
            options={["Academic", "Direct", "Encouraging"] as const}
            onChange={setTone}
          />
        }
      />
      <Row
        label="Response length"
        right={
          <Seg
            value={length}
            options={["Brief", "Standard", "Detailed"] as const}
            onChange={setLength}
          />
        }
      />
      <Row
        label="Always cite catalogue sources"
        hint="Link recommendations directly to university, programme, and scholarship entries."
        right={<Toggle checked={cite} onChange={setCite} />}
      />
      <Row
        label="Remember session context"
        hint="Retain recent questions within your advisory conversation."
        right={<Toggle checked={memory} onChange={setMemory} />}
      />
    </SectionShell>
  );
}

function LabProfile() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [v, setV] = useState<FacultyProfileDto>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const p = await facultyProfileGet();
      setV(p);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load lab profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      const updated = await facultyProfilePut(v);
      setV(updated);
      toast("Lab profile saved", "ok");
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Failed to save lab profile.", "err");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <BezelCard>
        <div className="space-y-4 py-4">
          {[80, 60, 45].map((w) => (
            <div
              key={w}
              className="h-4 rounded-full motion-safe:animate-pulse"
              style={{ background: "var(--rule-strong)", width: `${w}%`, opacity: 0.55 }}
            />
          ))}
        </div>
      </BezelCard>
    );
  }

  if (error) {
    return (
      <CleanEmptyState
        title="Could not load lab profile"
        description={error}
        action={
          <PillButton variant="ghost" onClick={load}>
            Retry
          </PillButton>
        }
      />
    );
  }

  return (
    <SectionShell
      title="Lab profile"
      sub="Public academic details shown on your Faculty Hub and project cards."
      badge="Synced with server"
      saving={busy}
      onSave={save}
    >
      <DGrid>
        <DField
          label="Area of expertise"
          value={v.expertise ?? ""}
          onChange={(t) => setV({ ...v, expertise: t })}
        />
        <DField
          label="Department"
          value={v.department ?? ""}
          onChange={(t) => setV({ ...v, department: t })}
        />
      </DGrid>
      <DGrid>
        <DField
          label="Website"
          value={v.website ?? ""}
          onChange={(t) => setV({ ...v, website: t })}
        />
        <DField
          label="LinkedIn"
          value={v.linkedIn ?? ""}
          onChange={(t) => setV({ ...v, linkedIn: t })}
        />
      </DGrid>
      <DField
        label="Short biography"
        value={v.bio ?? ""}
        onChange={(t) => setV({ ...v, bio: t })}
        textarea
      />
      <DField
        label="Research interests (comma-separated)"
        value={v.researchInterests ?? ""}
        onChange={(t) => setV({ ...v, researchInterests: t })}
      />
      <DField
        label="Courses taught"
        value={v.taughtCourses ?? ""}
        onChange={(t) => setV({ ...v, taughtCourses: t })}
      />
    </SectionShell>
  );
}

function ExamDefaults() {
  const [length, setLength] = useState<"30 min" | "60 min" | "90 min">("60 min");
  const [grading, setGrading] = useState<"5-point" | "Pass/Fail" | "Letter">("5-point");
  const [anonymous, setAnonymous] = useState(true);
  const [carry, setCarry] = useState(true);
  return (
    <SectionShell
      title="Examination defaults"
      sub="Default screening template preferences for new lab openings."
      badge="Saved on this device"
    >
      <Row
        label="Screening length"
        right={
          <Seg value={length} options={["30 min", "60 min", "90 min"] as const} onChange={setLength} />
        }
      />
      <Row
        label="Grading scheme"
        right={
          <Seg
            value={grading}
            options={["5-point", "Pass/Fail", "Letter"] as const}
            onChange={setGrading}
          />
        }
      />
      <Row
        label="Anonymous review"
        hint="Hide applicant names during initial screening."
        right={<Toggle checked={anonymous} onChange={setAnonymous} />}
      />
      <Row
        label="Reuse template across openings"
        hint="Carry your default question set onto new research projects."
        right={<Toggle checked={carry} onChange={setCarry} />}
      />
      <div className="pt-2">
        <a
          href="#/researcher?tab=exam"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--oxford)] hover:underline"
        >
          Edit screening question set <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
        </a>
      </div>
    </SectionShell>
  );
}

function AutoDecline() {
  const [enabled, setEnabled] = useState(true);
  const [minGpa, setMinGpa] = useState("3.20");
  const [gapYears, setGapYears] = useState("3");
  const [requireRefs, setRequireRefs] = useState(true);
  const [requireAbstract, setRequireAbstract] = useState(false);

  return (
    <SectionShell
      title="Auto-decline policy"
      sub="Pre-screening preferences applied to incoming collaboration requests."
      badge="Saved on this device"
    >
      <Row
        label="Auto-decline ineligible candidates"
        hint="Send a polite status notice when baseline criteria are not met."
        right={<Toggle checked={enabled} onChange={setEnabled} />}
      />
      <DGrid>
        <DField label="Minimum GPA (or equivalent)" value={minGpa} onChange={setMinGpa} />
        <DField label="Maximum gap years since last degree" value={gapYears} onChange={setGapYears} />
      </DGrid>
      <Row
        label="Require two academic referees"
        right={<Toggle checked={requireRefs} onChange={setRequireRefs} />}
      />
      <Row
        label="Require a 300-word abstract"
        right={<Toggle checked={requireAbstract} onChange={setRequireAbstract} />}
      />
    </SectionShell>
  );
}

function Hours() {
  const [slots, setSlots] = useState([
    { d: "Monday", at: "Unavailable", open: false },
    { d: "Tuesday", at: "14:00 to 16:00 CET", open: true },
    { d: "Wednesday", at: "Unavailable", open: false },
    { d: "Thursday", at: "11:00 to 12:30 CET", open: true },
    { d: "Friday", at: "10:00 to 11:30 CET", open: true },
  ]);

  return (
    <SectionShell
      title="Office hours"
      sub="Weekly windows when prospective candidates may book an introductory conversation."
      badge="Saved on this device"
    >
      <ul className="divide-y divide-[var(--rule)]">
        {slots.map((s, idx) => (
          <li key={s.d} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
            <div>
              <div className="font-semibold text-[var(--ink)]">{s.d}</div>
              <div className="text-xs text-[var(--ink-soft)]">{s.at}</div>
            </div>
            <Toggle
              checked={s.open}
              onChange={(checked) =>
                setSlots((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, open: checked } : item))
                )
              }
            />
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function FacultyTeam() {
  const team = [
    { n: "Dr. Mariana Costa", r: "Co-PI", perms: "Edit openings, review requests" },
    { n: "Dr. Lars Holmberg", r: "Postdoctoral Fellow", perms: "Review requests" },
    { n: "Yuki Tanaka", r: "PhD Candidate", perms: "View only" },
  ];
  return (
    <SectionShell
      title="Team & delegates"
      sub="Lab members who assist with project updates and applicant screening."
      badge="Preview only"
      save={false}
    >
      <ul className="divide-y divide-[var(--rule)]">
        {team.map((t) => (
          <li key={t.n} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
            <div>
              <div className="font-semibold text-[var(--ink)]">{t.n}</div>
              <div className="text-xs text-[var(--ink-soft)]">{t.r}</div>
            </div>
            <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
              {t.perms}
            </span>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function Institution() {
  const [v, setV] = useState(() => {
    try {
      const stored = localStorage.getItem("in.rep.institution");
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return {
      name: "Trinity College, Cambridge",
      short: "Trinity",
      founded: "1546",
      contact: "admissions@trin.cam.ac.uk",
      desc: "A constituent college of the University of Cambridge.",
    };
  });
  const toast = useToast();

  const save = () => {
    localStorage.setItem("in.rep.institution", JSON.stringify(v));
    toast("Institution profile saved on this device", "ok");
  };

  return (
    <SectionShell
      title="Institution profile"
      sub="Identity details displayed alongside your institutional listings."
      badge="Saved on this device"
      onSave={save}
    >
      <DGrid>
        <DField label="Institution name" value={v.name} onChange={(t) => setV({ ...v, name: t })} />
        <DField label="Short code" value={v.short} onChange={(t) => setV({ ...v, short: t })} />
      </DGrid>
      <DGrid>
        <DField label="Founded" value={v.founded} onChange={(t) => setV({ ...v, founded: t })} />
        <DField
          label="Public contact"
          value={v.contact}
          onChange={(t) => setV({ ...v, contact: t })}
        />
      </DGrid>
      <DField
        label="Description"
        value={v.desc}
        onChange={(t) => setV({ ...v, desc: t })}
        textarea
      />
    </SectionShell>
  );
}

function ListingsPolicy() {
  const [autoPub, setAutoPub] = useState(false);
  const [reqEditor, setReqEditor] = useState(true);
  const [archive, setArchive] = useState("Archive after deadline");

  return (
    <SectionShell
      title="Listings policy"
      sub="Publishing defaults for programmes and scholarships managed by your office."
      badge="Saved on this device"
    >
      <Row
        label="Auto-publish new listings"
        hint="Publish immediately instead of starting in draft state."
        right={<Toggle checked={autoPub} onChange={setAutoPub} />}
      />
      <Row
        label="Require editorial review"
        hint="Hold new listings for review before public listing."
        right={<Toggle checked={reqEditor} onChange={setReqEditor} />}
      />
      <Row
        label="After deadline passes"
        right={
          <Seg
            value={archive}
            options={["Archive after deadline", "Keep visible", "Unpublish"] as const}
            onChange={setArchive}
          />
        }
      />
    </SectionShell>
  );
}

function Brand() {
  const toast = useToast();
  return (
    <SectionShell
      title="Brand assets"
      sub="Institutional crests and banner images shown on university listings."
      badge="Preview only"
      save={false}
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { l: "Crest (SVG)", file: "institution-crest.svg" },
          { l: "Wordmark", file: "institution-wordmark.svg" },
          { l: "Primary campus banner", file: "campus-primary.jpg" },
          { l: "Secondary banner", file: "campus-secondary.jpg" },
        ].map((b) => (
          <figure key={b.l} className="rounded-2xl border border-[var(--rule)] bg-[var(--paper)] p-3">
            <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-[var(--paper-deep)]">
              <span className="text-xl font-bold text-[var(--ink-faint)]">IN</span>
            </div>
            <div className="mt-2 truncate text-xs font-medium text-[var(--ink)]">{b.l}</div>
            <div className="truncate text-[11px] text-[var(--ink-faint)]">{b.file}</div>
            <button
              type="button"
              onClick={() => toast("Asset uploads are not enabled in this edition.", "info")}
              className="mt-2 rounded-full border border-[var(--rule-strong)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-soft)]"
            >
              Replace
            </button>
          </figure>
        ))}
      </div>
    </SectionShell>
  );
}

function RepTeam() {
  const team = [
    { n: "Dr. H. Rosenthal", r: "Director of Admissions", perms: "Owner" },
    { n: "Sarah Knight", r: "Outreach Officer", perms: "Edit listings, reply to enquiries" },
    { n: "James Bartlett", r: "Scholarships Officer", perms: "Manage scholarships" },
  ];
  return (
    <SectionShell
      title="Admissions team"
      sub="Staff members who manage programmes and candidate enquiries."
      badge="Preview only"
      save={false}
    >
      <ul className="divide-y divide-[var(--rule)]">
        {team.map((t) => (
          <li key={t.n} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
            <div>
              <div className="font-semibold text-[var(--ink)]">{t.n}</div>
              <div className="text-xs text-[var(--ink-soft)]">{t.r}</div>
            </div>
            <span className="rounded-full bg-[var(--paper-deep)] px-3 py-1 text-xs font-medium text-[var(--ink-soft)]">
              {t.perms}
            </span>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function EditorProfile() {
  const { session } = useSession();
  const [v, setV] = useState({
    name: session.name,
    title: "Platform Administrator",
    byline: session.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase(),
    signoff: "InsightNest Editorial Team",
  });
  return (
    <SectionShell
      title="Admin profile"
      sub="Display signature used on administrative notices."
      badge="Saved on this device"
    >
      <DGrid>
        <DField label="Display name" value={v.name} onChange={(t) => setV({ ...v, name: t })} />
        <DField label="Title" value={v.title} onChange={(t) => setV({ ...v, title: t })} />
      </DGrid>
      <DGrid>
        <DField
          label="Initials"
          value={v.byline}
          onChange={(t) => setV({ ...v, byline: t })}
        />
        <DField
          label="Sign-off"
          value={v.signoff}
          onChange={(t) => setV({ ...v, signoff: t })}
        />
      </DGrid>
    </SectionShell>
  );
}

function Audit() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    "New university added": true,
    "Listing edited by a representative": true,
    "Listing unpublished": true,
    "Forum thread flagged": true,
    "User account suspended": true,
    "Resource uploaded": false,
    "Settings updated": true,
  });

  return (
    <SectionShell
      title="Audit subscriptions"
      sub="Choose which platform governance events trigger alerts."
      badge="Saved on this device"
    >
      {Object.entries(prefs).map(([label, checked]) => (
        <Row
          key={label}
          label={label}
          right={
            <Toggle
              checked={checked}
              onChange={(val) => setPrefs((prev) => ({ ...prev, [label]: val }))}
            />
          }
        />
      ))}
    </SectionShell>
  );
}

function OrgPolicies() {
  const [staff2fa, setStaff2fa] = useState(true);
  const [regMode, setRegMode] = useState<"Open" | "By invitation" | "Closed">("Open");
  const [facultyVerify, setFacultyVerify] = useState<"Manual" | "Domain whitelist" | "Automatic">(
    "Manual"
  );
  const [guidelines, setGuidelines] = useState(true);
  const [retention, setRetention] = useState<"7 days" | "14 days" | "30 days">("14 days");

  return (
    <SectionShell
      title="Platform policies"
      sub="Organization-wide governance defaults."
      badge="Saved on this device"
    >
      <Row
        label="Require two-factor for staff accounts"
        right={<Toggle checked={staff2fa} onChange={setStaff2fa} />}
      />
      <Row
        label="Public registration"
        right={
          <Seg
            value={regMode}
            options={["Open", "By invitation", "Closed"] as const}
            onChange={setRegMode}
          />
        }
      />
      <Row
        label="Faculty verification"
        right={
          <Seg
            value={facultyVerify}
            options={["Manual", "Domain whitelist", "Automatic"] as const}
            onChange={setFacultyVerify}
          />
        }
      />
      <Row
        label="Editorial listing review"
        hint="Review new institutional listings before public display."
        right={<Toggle checked={guidelines} onChange={setGuidelines} />}
      />
      <Row
        label="Deleted account retention"
        hint="Grace period before archived accounts are purged."
        right={
          <Seg
            value={retention}
            options={["7 days", "14 days", "30 days"] as const}
            onChange={setRetention}
          />
        }
      />
    </SectionShell>
  );
}

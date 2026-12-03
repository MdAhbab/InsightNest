import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Compass,
  LayoutGrid,
  Menu,
  MessageSquare,
  Search,
  X,
} from "lucide-react";
import { Wordmark } from "./Wordmark";
import { ThemeToggle } from "./ThemeToggle";
import { useSession, roleHome } from "../providers/SessionProvider";
import { DEMO_ROLES } from "../providers/demoMode";
import { messagesUnreadCount, notificationsList } from "../api/endpoints";
import { PROTOTYPE_MODE, resetPrototype } from "../api/prototype";

const PRIMARY_LINKS = [
  { to: "#/explore", label: "Explore" },
  { to: "#/universities", label: "Universities" },
  { to: "#/faculty", label: "Faculty" },
  { to: "#/research", label: "Research" },
  { to: "#/funding", label: "Funding" },
] as const;

const COMMUNITY_LINKS = [
  { to: "#/blogs", label: "Academic Blogs", note: "Lab notes & researcher network" },
  { to: "#/forums", label: "Discussion Forums", note: "Peer Q&A and methodology threads" },
  { to: "#/webinars", label: "Webinars", note: "Live sessions & office hours" },
  { to: "#/resources", label: "Resource Library", note: "Papers, guides & datasets" },
  { to: "#/scholarships", label: "Scholarships", note: "Degree awards & fellowships" },
  { to: "#/programs", label: "Programs", note: "Postgraduate & degree catalogue" },
  { to: "#/pricing", label: "Plans & Pricing", note: "Scholar, Researcher Pro & Institutions" },
] as const;

const TRAILING_LINKS = [
  { to: "#/publishing", label: "Publishing" },
  { to: "#/ai", label: "AI Hub" },
] as const;

const COMMUNITY_PREFIXES = COMMUNITY_LINKS.map((l) => l.to);

export function NavBar() {
  const { session, logout, demoMode, setRole } = useSession();
  const [open, setOpen] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [account, setAccount] = useState(false);
  const [hash, setHash] = useState(window.location.hash);
  const [msgUnread, setMsgUnread] = useState(0);
  const [notifUnread, setNotifUnread] = useState(0);
  const communityRef = useRef<HTMLDivElement>(null);
  const communityButton = useRef<HTMLButtonElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const home = roleHome(session.role);
  const isActive = (to: string) =>
    to === "#/" ? hash === "" || hash === "#/" : hash === to || hash.startsWith(`${to}/`) || hash.startsWith(`${to}?`);
  const isCommunityActive = COMMUNITY_PREFIXES.some((prefix) => isActive(prefix));

  useEffect(() => {
    const onHash = () => {
      setHash(window.location.hash);
      setOpen(false);
      setAccount(false);
      setCommunityOpen(false);
    };
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!accountRef.current?.contains(target)) setAccount(false);
      if (!communityRef.current?.contains(target)) setCommunityOpen(false);
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (communityOpen) {
        setCommunityOpen(false);
        communityButton.current?.focus();
      } else if (account) {
        setAccount(false);
        accountButton.current?.focus();
      } else if (open) {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [account, open, communityOpen]);

  useEffect(() => {
    let cancelled = false;
    if (!session.signedIn) {
      setMsgUnread(0);
      setNotifUnread(0);
      return;
    }
    Promise.all([messagesUnreadCount(), notificationsList({ page: 0, size: 50 })])
      .then(([messages, notifications]) => {
        if (!cancelled) {
          setMsgUnread(messages);
          setNotifUnread(notifications.content.filter((n) => !n.readAt).length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session.signedIn, hash]);

  const portalLabel =
    session.role === "Funder"
      ? "Funding portal"
      : session.role === "Faculty"
        ? "Faculty desk"
        : session.role === "Rep"
          ? "Rep portal"
          : session.role === "Admin"
            ? "Admin"
            : "My portal";

  const accountLinks = [
    ...(session.role === "Funder"
      ? [
          { label: "Research funding & pledges", to: "#/funding" },
          { label: `Dashboard${notifUnread ? ` · ${notifUnread} unread` : ""}`, to: "#/dashboard" },
        ]
      : [{ label: `Dashboard${notifUnread ? ` · ${notifUnread} unread` : ""}`, to: home }]),
    ...(session.role === "Faculty" && session.user?.id
      ? [{ label: "My public Faculty Hub", to: `#/faculty/${session.user.id}` }]
      : []),
    { label: "Academic profile", to: "#/profile/me" },
    { label: "Messages", to: "#/messages" },
    { label: "Publishing Studio", to: "#/publishing" },
    { label: "Settings", to: "#/settings" },
  ];

  const linkClass = (active: boolean) =>
    `inline-flex min-h-11 items-center whitespace-nowrap border-b-2 text-[12.5px] xl:text-[13.5px] transition-colors focus-visible:ring-2 ${
      active
        ? "border-[var(--gold)] font-semibold text-[var(--ink)]"
        : "border-transparent font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
    }`;

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--rule)] bg-[color-mix(in_srgb,var(--paper)_94%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6 lg:gap-3 lg:px-6 xl:px-8">
        <div className="flex shrink-0 items-center gap-2">
          <Wordmark size={16} />
        </div>

        {/* Desktop primary navigation — crisp single row from lg (1024px+) with zero wrapping */}
        <nav aria-label="Main navigation" className="hidden items-center gap-2.5 lg:flex xl:gap-4 2xl:gap-5">
          {PRIMARY_LINKS.map((link) => (
            <a
              key={link.to}
              href={link.to}
              aria-current={isActive(link.to) ? "page" : undefined}
              className={linkClass(isActive(link.to))}
            >
              {link.label}
            </a>
          ))}

          {/* Community dropdown (Academic Blogs + Forums + Webinars + Library + Scholarships + Programs) */}
          <div ref={communityRef} className="relative">
            <button
              ref={communityButton}
              type="button"
              onClick={() => {
                setCommunityOpen((v) => !v);
                setAccount(false);
              }}
              aria-expanded={communityOpen}
              aria-controls="community-navigation"
              className={`${linkClass(isCommunityActive)} gap-1`}
            >
              Community
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${communityOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {communityOpen && (
              <div
                id="community-navigation"
                className="absolute left-1/2 mt-3 w-72 -translate-x-1/2 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-2 shadow-xl"
              >
                <div className="border-b border-[var(--rule)] px-3 py-2 mono text-[10px] text-[var(--gold)]">
                  COMMUNITY &amp; CATALOGUE
                </div>
                <div className="mt-1 space-y-0.5">
                  {COMMUNITY_LINKS.map((item) => (
                    <a
                      key={item.to}
                      href={item.to}
                      onClick={() => setCommunityOpen(false)}
                      className={`block rounded px-3 py-2.5 transition-colors hover:bg-[var(--paper-deep)] focus-visible:ring-2 ${
                        isActive(item.to) ? "bg-[var(--paper-deep)]" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between text-sm font-semibold text-[var(--ink)]">
                        <span>{item.label}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-soft)]" aria-hidden="true" />
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--ink-soft)]">{item.note}</div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {TRAILING_LINKS.map((link) => (
            <a
              key={link.to}
              href={link.to}
              aria-current={isActive(link.to) ? "page" : undefined}
              className={linkClass(isActive(link.to))}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Quick Explorer shortcut visible on mobile/tablet before lg */}
          <a
            href="#/explore"
            aria-label="Unified ML Explorer"
            className="inline-flex h-11 items-center gap-2 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--gold)] lg:hidden"
          >
            <Search className="h-4 w-4 text-[var(--oxford)]" aria-hidden="true" />
            <span className="hidden sm:inline">Explore</span>
          </a>

          {PROTOTYPE_MODE && (
            <a
              href="#/workspace"
              className="hidden min-h-11 items-center gap-2 rounded border border-[var(--rule-strong)] px-3 text-sm font-semibold text-[var(--ink)] xl:inline-flex"
            >
              <LayoutGrid className="h-4 w-4 text-[var(--oxford)]" aria-hidden="true" />
              Workspace
            </a>
          )}

          {session.signedIn ? (
            <>
              <a
                href={home}
                className="hidden min-h-10 items-center gap-1.5 whitespace-nowrap rounded bg-[var(--oxford)] px-3 text-xs font-semibold text-[var(--paper)] transition-opacity hover:opacity-90 lg:inline-flex xl:min-h-11 xl:px-3.5 xl:text-sm"
              >
                {portalLabel}
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 xl:h-4 xl:w-4" aria-hidden="true" />
              </a>
              <a
                href="#/messages"
                aria-label={`Messages${msgUnread ? `, ${msgUnread} unread` : ""}`}
                className="relative hidden h-11 w-11 items-center justify-center rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] text-[var(--ink)] transition-colors hover:border-[var(--gold)] sm:inline-flex focus-visible:ring-2"
              >
                <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                {msgUnread > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--moss)]" />
                )}
              </a>
              <div ref={accountRef} className="relative">
                <button
                  ref={accountButton}
                  type="button"
                  onClick={() => {
                    setAccount((v) => !v);
                    setOpen(false);
                    setCommunityOpen(false);
                  }}
                  aria-label="Open account navigation"
                  aria-expanded={account}
                  aria-controls="account-navigation"
                  className="flex min-h-11 items-center gap-1.5 rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] px-3 text-sm text-[var(--ink)] transition-colors hover:border-[var(--gold)] focus-visible:ring-2"
                >
                  <span className="serif font-bold">{session.initial}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
                {account && (
                  <div
                    id="account-navigation"
                    className="absolute right-0 mt-3 w-[min(19.5rem,88vw)] rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-2 shadow-xl"
                  >
                    <div className="border-b border-[var(--rule)] p-3">
                      <div className="mono text-[10px] text-[var(--gold)]">{session.role} workspace</div>
                      <div className="mt-1 text-sm font-semibold text-[var(--ink)]">{session.name}</div>
                      <div className="mt-0.5 break-all text-xs text-[var(--ink-soft)]">{session.email}</div>
                    </div>
                    <nav aria-label="Account navigation" className="py-1">
                      {accountLinks.map((link) => (
                        <a
                          key={link.to}
                          href={link.to}
                          onClick={() => setAccount(false)}
                          className="flex min-h-10 items-center rounded px-3 text-sm text-[var(--ink)] hover:bg-[var(--paper-deep)] focus-visible:ring-2"
                        >
                          {link.label}
                        </a>
                      ))}
                    </nav>
                    {demoMode && (
                      <div className="border-t border-[var(--rule)] p-3">
                        <div className="mb-2 text-xs text-[var(--ink-soft)]">Demo only · View as</div>
                        <div className="grid grid-cols-2 gap-2">
                          {DEMO_ROLES.map((role) => (
                            <button
                              key={role}
                              type="button"
                              onClick={() => {
                                setAccount(false);
                                setRole(role);
                              }}
                              aria-pressed={session.role === role}
                              className={`min-h-9 rounded border px-2 text-xs font-semibold ${
                                session.role === role
                                  ? "border-[var(--oxford)] bg-[var(--paper-deep)] text-[var(--ink)]"
                                  : "border-[var(--rule)] text-[var(--ink-soft)]"
                              }`}
                            >
                              {role}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await logout();
                        setAccount(false);
                        window.location.hash = "#/";
                      }}
                      className="min-h-11 w-full border-t border-[var(--rule)] px-3 text-left text-sm text-[var(--ink)] hover:bg-[var(--paper-deep)]"
                    >
                      Sign out
                    </button>
                    {PROTOTYPE_MODE && (
                      <button
                        type="button"
                        onClick={resetPrototype}
                        className="min-h-10 w-full border-t border-[var(--rule)] px-3 text-left text-xs text-[var(--ink-soft)]"
                      >
                        Reset demo data
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <a
              href="#/login"
              className="hidden min-h-11 items-center gap-1.5 whitespace-nowrap px-2 text-sm font-semibold text-[var(--ink)] hover:text-[var(--gold)] sm:inline-flex focus-visible:ring-2"
            >
              Sign in
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          )}

          <ThemeToggle />

          {!session.signedIn && (
            <a
              href="#/register"
              className="hidden min-h-10 items-center whitespace-nowrap rounded bg-[var(--ink)] px-3 text-xs font-semibold text-[var(--paper)] transition-opacity hover:opacity-90 lg:inline-flex xl:min-h-11 xl:px-4 xl:text-sm focus-visible:ring-2"
            >
              Get started
            </a>
          )}

          <button
            ref={menuButton}
            type="button"
            onClick={() => {
              setOpen((v) => !v);
              setAccount(false);
              setCommunityOpen(false);
            }}
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            className="flex h-11 w-11 items-center justify-center rounded border border-[var(--rule-strong)] bg-[var(--paper-raised)] text-[var(--ink)] lg:hidden focus-visible:ring-2"
          >
            {open ? <X className="h-5 w-5 shrink-0" aria-hidden="true" /> : <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile & tablet navigation drawer (< 1024px) */}
      {open && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-[var(--rule)] bg-[var(--paper)] px-5 pb-6 pt-4 shadow-xl lg:hidden"
        >
          <div className="mx-auto max-w-[1440px] space-y-5">
            <div>
              <div className="mb-2 flex items-center gap-2 mono text-[10px] text-[var(--gold)]">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" /> PRIMARY HUBS
              </div>
              <div className="grid gap-x-6 sm:grid-cols-2 md:grid-cols-3">
                {[...PRIMARY_LINKS, ...TRAILING_LINKS].map((link) => (
                  <a
                    key={link.to}
                    href={link.to}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(link.to) ? "page" : undefined}
                    className={`flex min-h-12 items-center justify-between border-b border-[var(--rule)] py-2 text-sm focus-visible:ring-2 ${
                      isActive(link.to) ? "font-bold text-[var(--oxford)]" : "text-[var(--ink)]"
                    }`}
                  >
                    {link.label}
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 mono text-[10px] text-[var(--gold)]">COMMUNITY &amp; CATALOGUE</div>
              <div className="grid gap-x-6 sm:grid-cols-2 md:grid-cols-3">
                {COMMUNITY_LINKS.map((link) => (
                  <a
                    key={link.to}
                    href={link.to}
                    onClick={() => setOpen(false)}
                    className="flex min-h-12 items-center justify-between border-b border-[var(--rule)] py-2 text-sm text-[var(--ink)] focus-visible:ring-2"
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              {session.signedIn ? (
                <>
                  <a
                    href={home}
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 items-center gap-2 rounded bg-[var(--oxford)] px-4 text-sm font-semibold text-[var(--paper)]"
                  >
                    {portalLabel}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="#/messages"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 items-center gap-2 rounded border border-[var(--rule-strong)] px-4 text-sm font-semibold text-[var(--ink)]"
                  >
                    Messages {msgUnread > 0 ? `(${msgUnread})` : ""}
                  </a>
                </>
              ) : (
                <>
                  <a
                    href="#/register"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 items-center gap-2 rounded bg-[var(--ink)] px-5 text-sm font-semibold text-[var(--paper)]"
                  >
                    Get started
                  </a>
                  <a
                    href="#/login"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-11 items-center gap-2 rounded border border-[var(--rule-strong)] px-5 text-sm font-semibold text-[var(--ink)]"
                  >
                    Sign in
                  </a>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, LayoutGrid, Menu, MessageSquare, X } from "lucide-react";
import { Wordmark } from "./Wordmark";
import { ThemeToggle } from "./ThemeToggle";
import { useSession, roleHome } from "../providers/SessionProvider";
import { DEMO_ROLES } from "../providers/demoMode";
import { messagesUnreadCount, notificationsList } from "../api/endpoints";
import { PROTOTYPE_MODE, resetPrototype } from "../api/prototype";

const links = [
  { to: "#/research", label: "Research" },
  { to: "#/resources", label: "Library" },
  { to: "#/forums", label: "Community" },
  { to: "#/scholarships", label: "Funding" },
  { to: "#/ai", label: "AI tools" },
];

export function NavBar() {
  const { session, logout, demoMode, setRole } = useSession();
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState(false);
  const [hash, setHash] = useState(window.location.hash);
  const [msgUnread, setMsgUnread] = useState(0);
  const [notifUnread, setNotifUnread] = useState(0);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const home = roleHome(session.role);
  const isActive = (to: string) => to === "#/" ? hash === "" || hash === "#/" : hash.startsWith(to);
  useEffect(() => {
    const onHash = () => { setHash(window.location.hash); setOpen(false); setAccount(false); };
    const onOutside = (e: MouseEvent) => { if (!accountRef.current?.contains(e.target as Node)) setAccount(false); };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (account) { setAccount(false); accountButton.current?.focus(); }
      else if (open) { setOpen(false); menuButton.current?.focus(); }
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => { window.removeEventListener("hashchange", onHash); document.removeEventListener("mousedown", onOutside); document.removeEventListener("keydown", onEscape); };
  }, [account, open]);
  useEffect(() => {
    let cancelled = false;
    if (!session.signedIn) { setMsgUnread(0); setNotifUnread(0); return; }
    Promise.all([messagesUnreadCount(), notificationsList({ page: 0, size: 50 })]).then(([messages, notifications]) => {
      if (!cancelled) { setMsgUnread(messages); setNotifUnread(notifications.content.filter(n => !n.readAt).length); }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [session.signedIn, hash]);
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--rule)] bg-[var(--paper)]">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <div className="flex shrink-0 items-center gap-3"><Wordmark size={17} /></div>
        <nav aria-label="Main navigation" className="hidden items-center gap-5 xl:flex">
          {links.map(link => <a key={link.to} href={link.to} aria-current={isActive(link.to) ? "page" : undefined} className={`inline-flex min-h-11 items-center border-b-2 text-sm focus-visible:ring-2 ${isActive(link.to) ? "border-[var(--ink)] font-medium" : "border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]"}`}>{link.label}</a>)}
        </nav>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <a href="#/workspace" className="hidden min-h-11 items-center gap-2 rounded border border-[var(--rule-strong)] px-3 text-sm font-semibold lg:inline-flex">
            <LayoutGrid className="h-4 w-4 text-[var(--oxford)]" /> Workspace
          </a>
          {session.signedIn ? <>
            <a href={home} className="hidden min-h-11 items-center gap-2 rounded bg-[var(--oxford)] px-4 text-sm font-medium text-white lg:inline-flex">My portal<ArrowUpRight className="h-4 w-4" /></a>
            <a href="#/messages" aria-label={`Messages${msgUnread ? `, ${msgUnread} unread` : ""}`} className="relative hidden h-11 w-11 items-center justify-center border border-[var(--rule)] sm:inline-flex focus-visible:ring-2"><MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />{msgUnread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--moss)]" />}</a>
            <div ref={accountRef} className="relative">
              <button ref={accountButton} onClick={() => { setAccount(!account); setOpen(false); }} aria-label="Open account navigation" aria-expanded={account} aria-controls="account-navigation" className="flex min-h-11 items-center gap-2 border border-[var(--rule-strong)] px-3 text-sm focus-visible:ring-2"><span className="serif">{session.initial}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></button>
              {account && <div id="account-navigation" className="absolute right-0 mt-3 w-[min(19rem,85vw)] border border-[var(--rule-strong)] bg-[var(--paper-raised)] p-2 shadow-lg">
                <div className="border-b border-[var(--rule)] p-3"><div className="text-xs text-[var(--ink-soft)]">{session.role} workspace</div><div className="mt-1 text-sm font-medium">{session.name}</div><div className="mt-1 break-all text-xs text-[var(--ink-soft)]">{session.email}</div></div>
                <nav aria-label="Account navigation">
                  {[
                    { label: `Dashboard${notifUnread ? ` · ${notifUnread} unread notifications` : ""}`, to: home },
                    { label: "Academic profile", to: "#/profile/me" },
                    { label: "Messages", to: "#/messages" },
                    { label: "Settings", to: "#/settings" },
                  ].map(link => <a key={link.to} href={link.to} onClick={() => setAccount(false)} className="flex min-h-11 items-center px-3 text-sm hover:bg-[var(--paper-deep)] focus-visible:ring-2">{link.label}</a>)}
                </nav>
                {demoMode && <div className="border-t border-[var(--rule)] p-3"><div className="mb-2 text-xs text-[var(--ink-soft)]">Demo only · View as</div><div className="grid grid-cols-2 gap-2">{DEMO_ROLES.map(role => <button key={role} onClick={() => { setAccount(false); setRole(role); }} aria-pressed={session.role === role} className="min-h-11 border border-[var(--rule)] px-2 text-sm">{role}</button>)}</div></div>}
                <button onClick={async () => { await logout(); setAccount(false); window.location.hash = "#/"; }} className="min-h-11 w-full border-t border-[var(--rule)] px-3 text-left text-sm">Sign out</button>
                {PROTOTYPE_MODE && <button onClick={resetPrototype} className="min-h-11 w-full border-t border-[var(--rule)] px-3 text-left text-xs text-[var(--ink-soft)]">Reset demo data</button>}
              </div>}
            </div>
          </> : <a href="#/login" className="hidden min-h-11 items-center gap-2 text-sm sm:inline-flex focus-visible:ring-2">Sign in<ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>}
          <ThemeToggle />
          {!session.signedIn && <a href="#/register" className="hidden min-h-11 items-center bg-[var(--ink)] px-4 text-sm text-[var(--paper)] lg:inline-flex focus-visible:ring-2">Get started</a>}
          <button ref={menuButton} onClick={() => { setOpen(!open); setAccount(false); }} aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} aria-controls="mobile-navigation" className="flex h-11 w-11 items-center justify-center border border-[var(--rule-strong)] xl:hidden focus-visible:ring-2">{open ? <X className="h-5 w-5 shrink-0" aria-hidden="true" /> : <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />}</button>
        </div>
      </div>
      {open && <nav id="mobile-navigation" aria-label="Mobile navigation" className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-[var(--rule)] bg-[var(--paper)] px-5 pb-5 xl:hidden">
        <div className="grid gap-x-5 sm:grid-cols-2">{[{ to: "#/workspace", label: "Shared workspace" }, ...links, { to: "#/forums", label: "Academic community" }, { to: "#/webinars", label: "Webinars" }, { to: session.signedIn ? home : "#/login", label: session.signedIn ? "My role portal" : "Sign in" }, { to: session.signedIn ? "#/messages" : "#/register", label: session.signedIn ? "Messages" : "Get started" }].map(link => <a key={`${link.to}-${link.label}`} href={link.to} onClick={() => setOpen(false)} className="flex min-h-12 items-center justify-between border-b border-[var(--rule)] py-2 text-sm focus-visible:ring-2">{link.label}<ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" /></a>)}</div>
      </nav>}
    </header>
  );
}

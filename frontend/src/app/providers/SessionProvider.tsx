import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  authLogin,
  authLogout,
  authRegister,
  AuthResponse,
} from "../api/endpoints";
import {
  clearAuth,
  getStoredAuth,
  SESSION_EXPIRED_EVENT,
  StoredAuth,
  AUTH_KEY,
} from "../api/client";
import { DEMO_MODE, demoCredentials } from "./demoMode";
import { PROTOTYPE_MODE, prototypeAuth } from "../api/prototype";

function persistAuth(data: AuthResponse) {
  const stored: StoredAuth = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    user: {
      id: data.user.id,
      fullName: data.user.fullName,
      email: data.user.email,
      roles: data.user.roles,
    },
  };
  try { localStorage.setItem(AUTH_KEY, JSON.stringify(stored)); } catch {}
}

// FE display role
export type Role = "Learner" | "Faculty" | "Rep" | "Funder" | "Admin";

/** Map backend role strings to FE Role label.
 * Picks highest-privilege if multiple: Admin > Rep > Faculty > Funder > Learner
 */
export function mapRoles(roles: string[]): Role {
  if (roles.includes("ADMIN")) return "Admin";
  if (roles.includes("UNIVERSITY_REP")) return "Rep";
  if (roles.includes("FACULTY")) return "Faculty";
  if (roles.includes("FUNDER")) return "Funder";
  return "Learner";
}

export function roleHome(role: Role): string {
  switch (role) {
    case "Admin":   return "#/admin";
    case "Rep":     return "#/rep";
    case "Faculty": return "#/researcher";
    case "Funder":  return "#/funding";
    default:        return "#/dashboard";
  }
}

// ─── Session shape ────────────────────────────────────────────────────────────

type Session = {
  signedIn: boolean;
  role: Role;
  name: string;
  email: string;
  initial: string;
  /** @deprecated kept for compatibility; affiliation always empty in live mode */
  affiliation?: string;
  /** Internal: full user data */
  user?: {
    id: number;
    fullName: string;
    email: string;
    roles: string[];
  };
};

const DEFAULT_SESSION: Session = {
  signedIn: false,
  role: "Learner",
  name: "",
  email: "",
  initial: "—",
};

function sessionFromAuth(stored: StoredAuth): Session {
  const role = mapRoles(stored.user.roles);
  const initial = stored.user.fullName.trim().charAt(0).toUpperCase() || "?";
  return {
    signedIn: true,
    role,
    name: stored.user.fullName,
    email: stored.user.email,
    initial,
    affiliation: "",
    user: stored.user,
  };
}

// ─── Context ──────────────────────────────────────────────────────────────────

type SessionCtx = {
  session: Session;
  /** True while demo mode is signing in automatically; guards show a placeholder meanwhile. */
  authPending: boolean;
  /** True when the local demo mode (no sign-in screen) is active. */
  demoMode: boolean;
  /** Sign in with email + password. Throws ApiError on failure. */
  login: (email: string, password: string) => Promise<void>;
  /** Register + auto sign in. Throws ApiError on failure. */
  register: (
    fullName: string,
    email: string,
    password: string,
    role: "LEARNER" | "FACULTY" | "UNIVERSITY_REP" | "FUNDER"
  ) => Promise<void>;
  /** Sign out — calls POST /auth/logout, clears storage */
  logout: () => Promise<void>;
  /** Demo mode only: sign in as the seeded account for `role` and open its portal. No-op otherwise. */
  setRole: (role: Role) => void;
  /** Legacy alias kept for pages that call signIn(role). @deprecated */
  signIn: (role: Role) => void;
  /** Legacy alias kept for pages that call signOut(). @deprecated */
  signOut: () => void;
};

const Ctx = createContext<SessionCtx>({
  session: DEFAULT_SESSION,
  authPending: false,
  demoMode: false,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  setRole: () => {},
  signIn: () => {},
  signOut: () => {},
});

// ─── Provider ─────────────────────────────────────────────────────────────────

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session>(() => {
    // Drop legacy key (bug 10)
    if (!PROTOTYPE_MODE) localStorage.removeItem("insightnest.session");
    const stored = getStoredAuth();
    if (stored) return sessionFromAuth(stored);
    return DEFAULT_SESSION;
  });

  // The API client could not renew the session: reset to signed-out (demo mode then signs in again).
  useEffect(() => {
    const onExpired = () => setSession(DEFAULT_SESSION);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // Keep localStorage in sync when session changes
  useEffect(() => {
    if (!session.signedIn) {
      clearAuth();
    }
  }, [session.signedIn]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await authLogin({ email, password });
    persistAuth(data);
    setSession(sessionFromAuth({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    }));
  }, []);

  const register = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
      role: "LEARNER" | "FACULTY" | "UNIVERSITY_REP" | "FUNDER"
    ) => {
      const data = await authRegister({ fullName, email, password, role });
      persistAuth(data);
      setSession(sessionFromAuth({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      }));
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      const stored = getStoredAuth();
      if (stored?.refreshToken) {
        await authLogout({ refreshToken: stored.refreshToken });
      }
    } catch {
      // Best-effort; always clear locally
    } finally {
      clearAuth();
      setSession(DEFAULT_SESSION);
    }
  }, []);

  // Demo mode: whenever nobody is signed in, sign in as the demo learner.
  const [authPending, setAuthPending] = useState(DEMO_MODE && !session.signedIn);
  const demoAttempted = useRef(false);
  useEffect(() => {
    if (PROTOTYPE_MODE || !DEMO_MODE || session.signedIn || demoAttempted.current) return;
    demoAttempted.current = true;
    const { email, password } = demoCredentials("Learner");
    setAuthPending(true);
    login(email, password)
      .catch((e) => console.warn("Demo sign-in failed; falling back to the sign-in screen.", e))
      .finally(() => {
        demoAttempted.current = false;
        setAuthPending(false);
      });
  }, [session.signedIn, login]);

  const setRole = useCallback(async (role: Role) => {
    if (PROTOTYPE_MODE) {
      const backendRole = {
        Learner: "LEARNER",
        Faculty: "FACULTY",
        Rep: "UNIVERSITY_REP",
        Funder: "FUNDER",
        Admin: "ADMIN",
      }[role];
      const data = prototypeAuth(backendRole) as AuthResponse;
      persistAuth(data);
      setSession(sessionFromAuth(data));
      window.location.hash = roleHome(role);
      return;
    }
    if (!DEMO_MODE) return;
    const { email, password } = demoCredentials(role);
    demoAttempted.current = true; // keep the auto sign-in effect out of the way
    setAuthPending(true);
    try {
      await login(email, password);
      window.location.hash = roleHome(role);
    } finally {
      demoAttempted.current = false;
      setAuthPending(false);
    }
  }, [login]);

  // @deprecated — no-op (kept for compile compat)
  const signIn = useCallback((_role: Role) => {
    // no-op
  }, []);

  const signOut = useCallback(async () => {
    await logout();
  }, [logout]);

  return (
    <Ctx.Provider value={{ session, authPending, demoMode: PROTOTYPE_MODE || DEMO_MODE, login, register, logout, setRole, signIn, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSession() {
  return useContext(Ctx);
}

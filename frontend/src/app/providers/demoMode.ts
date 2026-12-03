import type { Role } from "./SessionProvider";

/**
 * Local demo mode: skips the sign-in screen by signing in with a seeded account.
 *
 * Enabled only when `VITE_DEMO_MODE=true` and `VITE_DEMO_PASSWORD` are set (in the
 * gitignored `frontend/.env`). Production builds leave both unset, so no credentials end up
 * in the bundle and the normal sign-in flow applies. The backend is unchanged: demo sessions
 * use real JWTs and the same role checks as any other user.
 */
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD ?? "";

export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true" && DEMO_PASSWORD !== "";

/** Seeded account used for each role (see extras/seed/insightnest_seed.sql). */
const DEMO_ACCOUNTS: Record<Role, string> = {
  Learner: "nusrat.jahan@insightnest.com",
  Faculty: "farhan.rahman@insightnest.com",
  Rep: "rep.demo@insightnest.com",
  Funder: "funder.demo@insightnest.com",
  Admin: "admin@insightnest.com",
};

export const DEMO_ROLES = Object.keys(DEMO_ACCOUNTS) as Role[];

export function demoCredentials(role: Role): { email: string; password: string } {
  return { email: DEMO_ACCOUNTS[role], password: DEMO_PASSWORD };
}

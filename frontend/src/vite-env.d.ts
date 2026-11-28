/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** "true" to skip sign-in locally with a seeded demo account. */
  readonly VITE_DEMO_MODE?: string;
  /** Password of the seeded demo accounts; required for demo mode. */
  readonly VITE_DEMO_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** "true" to skip sign-in locally with a seeded demo account. */
  readonly VITE_DEMO_MODE?: string;
  /** Password of the seeded demo accounts; required for demo mode. */
  readonly VITE_DEMO_PASSWORD?: string;
  /** "true" to force static browser-only mode; "false" to force live backend mode. */
  readonly VITE_STATIC_MODE?: string;
  /** "true" to opt into the legacy browser-only prototype adapter. */
  readonly VITE_PROTOTYPE_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

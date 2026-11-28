import type { ReactNode } from "react";

/**
 * One catalogue entry in a ledger list. The whole row navigates to `href` (or calls `onClick`).
 * The bookmark appears only when the caller wires `onToggleSave`, so it never pretends to save.
 */
export function LedgerRow({
  index,
  title,
  subtitle,
  meta,
  badges,
  href,
  onClick,
  saved = false,
  onToggleSave,
}: {
  index: string;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  badges?: ReactNode;
  href?: string;
  onClick?: () => void;
  saved?: boolean;
  onToggleSave?: () => void;
}) {
  const interactive = Boolean(href || onClick);
  const interact = () => {
    if (href) window.location.hash = href;
    else onClick?.();
  };

  return (
    <div
      className="ledger-row grid-cols-[64px_minmax(0,1fr)_auto_auto_28px] md:grid-cols-[88px_minmax(0,1fr)_220px_auto_28px]"
      onClick={interactive ? interact : undefined}
      role={interactive ? "link" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={interactive ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); interact(); } } : undefined}
    >
      <span className="row-index mono tabular" style={{ fontSize: 11 }}>{index}</span>
      <div className="min-w-0">
        <div className="row-title serif truncate" style={{ fontSize: "clamp(1.05rem, 1.5vw, 1.35rem)", fontWeight: 400, letterSpacing: "-0.012em" }}>{title}</div>
        {subtitle && <div className="row-meta mono mt-1 truncate" style={{ fontSize: 11 }}>{subtitle}</div>}
      </div>
      <div className="row-meta hidden md:block mono text-right" style={{ fontSize: 11 }}>{meta}</div>
      <div className="flex items-center gap-3">
        {badges}
        {onToggleSave && (
          <button
            type="button"
            aria-label={saved ? "Remove from saved" : "Save"}
            aria-pressed={saved}
            data-saved={saved}
            onClick={(e) => { e.stopPropagation(); onToggleSave(); }}
            onKeyDown={(e) => e.stopPropagation()}
            className="row-save w-11 h-11 -m-2 inline-flex items-center justify-center"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1" aria-hidden>
              <path d="M3 1.5h8v11l-4-3-4 3v-11z"/>
            </svg>
          </button>
        )}
      </div>
      <span className="row-chevron mono" aria-hidden>›</span>
    </div>
  );
}

/** A pill used as a row badge — inherits hover-inversion via .row-badge token vars. */
export function RowBadge({ children }: { children: ReactNode }) {
  return <span className="row-badge">{children}</span>;
}

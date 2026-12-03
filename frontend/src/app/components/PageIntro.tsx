import type { ReactNode } from "react";

/** Consistent page-intro grammar: gold rule + serif h1 + mono kicker. */
export function PageIntro({
  index,
  kicker,
  title,
  lede,
  meta,
}: {
  index: string;
  kicker: string;
  title: ReactNode;
  lede?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-24 md:pt-28 pb-6">
      <span className="intro-rule" style={{ width: 64 }} />
      <div className="mt-4 flex items-baseline gap-4">
        <span className="section-index">{index}</span>
        <span className="text-xs tracking-widest" style={{ color: "var(--ink-soft)" }}>{kicker}</span>
        {meta && <span className="text-xs ml-auto hidden md:inline" style={{ color: "var(--ink-soft)" }}>{meta}</span>}
      </div>
      <h1 className="serif mt-3 max-w-[28ch] text-balance" style={{ fontWeight: 500, fontSize: "clamp(1.85rem, 3.6vw, 3rem)", lineHeight: 1.12 }}>
        {title}
      </h1>
      {lede && (
        <p className="mt-2 max-w-[58ch] text-sm" style={{ color: "var(--ink-soft)" }}>
          {lede}
        </p>
      )}
    </section>
  );
}

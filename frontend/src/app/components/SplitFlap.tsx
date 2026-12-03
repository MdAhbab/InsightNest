import { useEffect, useState } from "react";
import { useInView } from "../hooks/useScrollProgress";

/**
 * Precision tabular odometer KPI counter.
 * Uses pure CSS transitions (`translateY(-d * 10%)` across a 10-digit column) without a 60fps
 * requestAnimationFrame integer loop so digits never collide with CSS transitions or clip mid-roll.
 */
export function SplitFlap({
  value,
  pad = 0,
  className = "",
}: {
  value: number;
  pad?: number;
  className?: string;
}) {
  const { ref, inView } = useInView<HTMLSpanElement>(0.35);
  const safeTarget = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(safeTarget);
      return;
    }
    const id = requestAnimationFrame(() => setShown(safeTarget));
    return () => cancelAnimationFrame(id);
  }, [inView, safeTarget]);

  const widthDigits = Math.max(pad, String(safeTarget).length, 1);
  const digits = String(shown).padStart(widthDigits, "0");

  return (
    <span
      ref={ref}
      className={`inline-flex items-baseline font-mono tabular-nums ${className}`}
      aria-label={String(safeTarget)}
    >
      {digits.split("").map((ch, i) => {
        const d = Number(ch);
        if (Number.isNaN(d)) {
          return (
            <span key={i} aria-hidden="true" className="inline-block">
              {ch}
            </span>
          );
        }
        return (
          <span
            key={i}
            aria-hidden="true"
            className="flap"
            style={{
              height: "1.16em",
              lineHeight: 1.16,
              minWidth: "1ch",
            }}
          >
            <span
              className="flap-track"
              style={{
                transform: `translateY(-${d * 10}%)`,
              }}
            >
              {Array.from({ length: 10 }).map((_, j) => (
                <span
                  key={j}
                  className="flap-digit"
                  style={{
                    height: "1.16em",
                    lineHeight: 1.16,
                    minWidth: "1ch",
                  }}
                >
                  {j}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

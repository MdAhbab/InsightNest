import { useEffect, useRef, useState } from "react";
import { useInView } from "../hooks/useScrollProgress";

const DURATION_MS = 1400;

/**
 * Odometer-style number. It starts rolling once it scrolls into view, and rolls again from the
 * shown number whenever `value` changes, e.g. when data arrives after the first render.
 */
export function SplitFlap({ value, pad = 0, className = "" }: { value: number; pad?: number; className?: string }) {
  const { ref, inView } = useInView<HTMLSpanElement>(0.4);
  const [n, setN] = useState(0);
  const shownRef = useRef(0);

  useEffect(() => {
    if (!inView) return;
    const from = shownRef.current;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shownRef.current = value;
      setN(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / DURATION_MS);
      const eased = 1 - Math.pow(1 - k, 4);
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setN(next);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [inView, value]);

  const s = String(n).padStart(pad, "0");
  return (
    <span ref={ref} className={"tabular " + className} aria-label={String(value)}>
      {s.split("").map((d, i) => (
        <span key={i} className="flap" style={{ width: "0.62em" }} aria-hidden>
          <span className="flap-track" style={{ transform: `translateY(-${Number(d) * 1}em)` }}>
            {Array.from({ length: 10 }).map((_, j) => <span key={j} className="flap-digit">{j}</span>)}
          </span>
        </span>
      ))}
    </span>
  );
}

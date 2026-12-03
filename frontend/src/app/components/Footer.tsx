import { useScrollProgress } from "../hooks/useScrollProgress";

export function Footer() {
  const { ref, p } = useScrollProgress<HTMLElement>();
  const ty = (1 - p) * 80; // parallax slide

  return (
    <footer ref={ref} className="relative mt-24 overflow-hidden" style={{ borderTop: "1px solid var(--rule)" }}>
      {/* outlined wordmark — parallax */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-0 right-0 -bottom-6 md:-bottom-12 select-none whitespace-nowrap"
        style={{
          transform: `translateY(${ty}px)`,
          fontFamily: "var(--font-serif)",
          fontWeight: 700,
          fontSize: "clamp(7rem, 22vw, 22rem)",
          lineHeight: 0.9,
          letterSpacing: "-0.04em",
          color: "transparent",
          WebkitTextStroke: "1px var(--rule-strong)",
          opacity: 0.55,
        }}
      >
        InsightNest
      </div>

      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10 pt-14 md:pt-20 pb-28 md:pb-40">
        <div className="grid grid-cols-12 gap-8">
          <div className="col-span-12 lg:col-span-5">
            <div className="section-index">EST. MMXXVI — PLATFORM v2</div>
            <p className="serif mt-4" style={{ fontSize: "clamp(1.5rem, 2.5vw, 2.15rem)", lineHeight: 1.15 }}>
              Insight for your higher studies &amp; research.
            </p>
            <p className="mt-5 max-w-md text-sm" style={{ color: "var(--ink-soft)" }}>
              A connected academic ecosystem uniting local ML discovery, faculty reading gates and
              interview prep, disclosure-driven research funding, academic blogs, and venue publishing.
            </p>
          </div>

          <div className="col-span-6 sm:col-span-4 lg:col-span-2">
            <div className="mono" style={{ color: "var(--gold)" }}>Discover</div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href="#/explore" className="hover:text-[var(--gold)]">Unified Explorer</a></li>
              <li><a href="#/universities" className="hover:text-[var(--gold)]">Universities</a></li>
              <li><a href="#/programs" className="hover:text-[var(--gold)]">Programs</a></li>
              <li><a href="#/faculty" className="hover:text-[var(--gold)]">Faculty &amp; Interviews</a></li>
              <li><a href="#/research" className="hover:text-[var(--gold)]">Research Projects</a></li>
            </ul>
          </div>

          <div className="col-span-6 sm:col-span-4 lg:col-span-2">
            <div className="mono" style={{ color: "var(--gold)" }}>Fund &amp; Publish</div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href="#/funding" className="hover:text-[var(--gold)]">Research Funding</a></li>
              <li><a href="#/scholarships" className="hover:text-[var(--gold)]">Scholarships</a></li>
              <li><a href="#/publishing" className="hover:text-[var(--gold)]">Publishing Studio</a></li>
              <li><a href="#/ai" className="hover:text-[var(--gold)]">AI Advisory Hub</a></li>
              <li><a href="#/resources" className="hover:text-[var(--gold)]">Resource Library</a></li>
            </ul>
          </div>

          <div className="col-span-12 sm:col-span-4 lg:col-span-3">
            <div className="mono" style={{ color: "var(--gold)" }}>Community &amp; Correspondence</div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href="#/blogs" className="hover:text-[var(--gold)]">Academic Blogs &amp; Network</a></li>
              <li><a href="#/forums" className="hover:text-[var(--gold)]">Discussion Forums</a></li>
              <li><a href="#/webinars" className="hover:text-[var(--gold)]">Webinars</a></li>
              <li><a href="#/digest">Deadline Sentinel · <span style={{ color: "var(--gold)" }}>subscribe</span></a></li>
              <li><a href="#/pricing" className="hover:text-[var(--gold)]">Plans &amp; Pricing</a></li>
              <li className="flex gap-4">
                <a href="#/contact" className="hover:text-[var(--gold)]">Contact</a>
                <span style={{ color: "var(--rule-strong)" }}>·</span>
                <a href="#/faq" className="hover:text-[var(--gold)]">FAQ</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-16 pt-6 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4 mono" style={{ color: "var(--ink-faint)" }}>
          <span>© MMXXVI · InsightNest Press, Volume II</span>
          <span>Set in Plus Jakarta Sans &amp; IBM Plex Mono</span>
          <span>Open Academic Network</span>
        </div>
      </div>
    </footer>
  );
}

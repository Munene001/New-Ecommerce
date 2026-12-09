"use client";

// Light, constant snowfall for the Christmas theme. Pure CSS (transform/opacity only, run by the
// GPU), no images, libraries or JavaScript per frame. Slow (10–15 s per fall); about 15 flakes on
// a phone and 30 on larger screens. Taps pass through it. Browsers pause it in background tabs,
// and it never starts for visitors whose device asks for reduced motion. Rendered after mount
// only, so the server HTML is unchanged.
import { useSyncExternalStore } from "react";

const FLAKES = 30;
const PHONE_FLAKES = 15; // the rest show from the sm breakpoint up

// Fixed pseudo-random layout (same every time)
const flakes = Array.from({ length: FLAKES }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 9301 + n * 49297) + 1) / 2);
  const fall = 10 + r(4) * 5;
  return {
    left: r(1) * 100,
    size: 3 + r(2) * 5,
    fall,
    delay: -r(3) * fall, // negative: already spread down the screen on load
    drift: (r(5) - 0.5) * 80,
    opacity: 0.5 + r(6) * 0.4,
  };
});

const noSubscribe = () => () => {};
// false on the server and for reduced motion; true in the browser otherwise
const canAnimate = () => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function Snowfall() {
  const allowed = useSyncExternalStore(noSubscribe, canAnimate, () => false);
  if (!allowed) return null;

  return (
    <div aria-hidden="true" className="fixed inset-0 overflow-hidden pointer-events-none z-40">
      <style>{`
        @keyframes pazia-snow {
          0%   { transform: translate3d(0, -5vh, 0); opacity: 0; }
          8%   { opacity: var(--o); }
          90%  { opacity: var(--o); }
          100% { transform: translate3d(var(--d), 105vh, 0); opacity: 0; }
        }
      `}</style>
      {flakes.map((f, i) => (
        <span
          key={i}
          className={`absolute top-0 rounded-full bg-white will-change-transform ${i >= PHONE_FLAKES ? "hidden sm:block" : ""}`}
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            boxShadow: "0 0 2px rgba(0,0,0,0.15)",
            animation: `pazia-snow ${f.fall}s linear ${f.delay}s infinite`,
            ["--d" as string]: `${f.drift}px`,
            ["--o" as string]: f.opacity,
          }}
        />
      ))}
    </div>
  );
}

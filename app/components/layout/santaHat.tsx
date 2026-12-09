// A small Santa hat that sits on the first letter of the shop name while a Christmas promotion is live.
// Our own SVG (no image request); decorative only. Red = the Christmas palette's accent.
import { CHRISTMAS } from "@/lib/promotions";

export default function SantaHat({ size = 26 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="absolute pointer-events-none"
      style={{ left: -size * 0.35, top: -size * 0.55, transform: "rotate(-22deg)" }}
    >
      {/* hat */}
      <path d="M10 46 C14 26 26 10 44 8 C52 7 58 14 56 22 C50 18 44 20 42 28 L50 46 Z" fill={CHRISTMAS.accent} />
      {/* fur band */}
      <rect x="6" y="42" width="48" height="12" rx="6" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />
      {/* pom-pom */}
      <circle cx="56" cy="24" r="6" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />
    </svg>
  );
}

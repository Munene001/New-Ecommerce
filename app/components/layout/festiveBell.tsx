// A small gold bell that swings gently (CSS only, see .animate-bell-swing in globals.css).
// Decorative; used by the Christmas theme in the header message and the promotion strip.
export default function FestiveBell({ delay = 0, className = "" }: { delay?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`animate-bell-swing ${className}`} style={{ animationDelay: `${delay}s` }}>
      🔔
    </span>
  );
}

"use client";

import FestiveBell from "./festiveBell";

interface HeaderMessageProps {
  message: string;
  secondaryColor: string;
  icon?: string;
  /** Festive theme accent (Christmas: red): a thin ribbon under the strip */
  accentColor?: string | null;
  /** Christmas: a swinging bell on each side of the message */
  bells?: boolean;
}

export default function HeaderMessage({ message, secondaryColor, icon = "✨", accentColor, bells = false }: HeaderMessageProps) {
  return (
    <div className="relative">
      <div
        className="text-center text-[15px] h-[50px] font-bold font-[Inter] text-white flex items-center justify-center gap-2 rounded-b-sm"
        style={{ backgroundColor: secondaryColor }}
      >
        {bells && <FestiveBell />}
        <span>{icon}</span>
        <span>{message || "Get Deals Upto 50% Off"}</span>
        {bells && <FestiveBell delay={1.5} />}
      </div>
      {accentColor && (
        <div
          aria-hidden="true"
          className="h-1"
          style={{ background: `repeating-linear-gradient(90deg, ${accentColor} 0 12px, #FFFFFF 12px 24px)` }}
        />
      )}
    </div>
  );
}

import React from "react";

/**
 * Animated multi-ring Rangoli / Kolam lotus mandala in South-Indian heritage colors.
 */
export function RangoliMandala({
  className = "h-24 w-24",
  reverse = false,
}: {
  className?: string;
  reverse?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`${className} ${reverse ? "animate-rangoli-reverse" : "animate-rangoli-slow"}`}
    >
      {/* Outer dotted kolam ring */}
      <circle
        cx="60"
        cy="60"
        r="54"
        stroke="#C2872B"
        strokeWidth="1"
        strokeDasharray="2 4.5"
        opacity="0.7"
      />
      {/* 8-petal outer lotus ring */}
      {Array.from({ length: 8 }).map((_, i) => (
        <g key={`outer-${i}`} transform={`rotate(${i * 45} 60 60)`}>
          <path
            d="M60 10C65 20 66 28 60 35C54 28 55 20 60 10Z"
            fill="#5C151B"
            fillOpacity="0.14"
            stroke="#5C151B"
            strokeWidth="1"
          />
          <circle cx="60" cy="6" r="2" fill="#C2872B" />
        </g>
      ))}
      {/* 8-petal inner botanical/peacock ring */}
      {Array.from({ length: 8 }).map((_, i) => (
        <g key={`inner-${i}`} transform={`rotate(${i * 45 + 22.5} 60 60)`}>
          <path
            d="M60 24C63.5 32 63.5 38 60 44C56.5 38 56.5 32 60 24Z"
            fill="#1E3F2D"
            fillOpacity="0.16"
            stroke="#1E3F2D"
            strokeWidth="1"
          />
          <circle cx="60" cy="20" r="1.6" fill="#1B4D66" />
        </g>
      ))}
      {/* Sacred central diamond & bindu */}
      <circle cx="60" cy="60" r="14" stroke="#C2872B" strokeWidth="1.2" fill="#FBF6EA" />
      <path
        d="M60 48L70 60L60 72L50 60L60 48Z"
        fill="#5C151B"
        fillOpacity="0.18"
        stroke="#5C151B"
        strokeWidth="1.2"
      />
      <circle cx="60" cy="60" r="3.5" fill="#C2872B" />
    </svg>
  );
}

/**
 * Repeating Mughal / Kalamkari scalloped jharokha border strip.
 */
export function JharokhaBorder({ className = "w-full h-4" }: { className?: string }) {
  return (
    <div className={`overflow-hidden ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 600 20"
        preserveAspectRatio="none"
        fill="none"
        className="h-full w-full"
      >
        <pattern id="jharokha-arch" x="0" y="0" width="30" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M0 19C5 19 7 12 10 8C12.5 4.8 14 2.5 15 1.5C16 2.5 17.5 4.8 20 8C23 12 25 19 30 19"
            stroke="#C2872B"
            strokeWidth="1.3"
            fill="#5C151B"
            fillOpacity="0.08"
          />
          <circle cx="15" cy="11" r="1.5" fill="#5C151B" />
          <circle cx="0" cy="15" r="1.1" fill="#1E3F2D" />
          <circle cx="30" cy="15" r="1.1" fill="#1E3F2D" />
        </pattern>
        <rect width="600" height="20" fill="url(#jharokha-arch)" />
      </svg>
    </div>
  );
}

/**
 * Ornate floral rangoli divider between major sections.
 */
export function FloralRangoliDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#C2872B]/50 to-[#5C151B]/35" />
      <svg viewBox="0 0 88 24" fill="none" className="h-5 w-20 shrink-0">
        <path
          d="M8 12H26M62 12H80"
          stroke="#C2872B"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle cx="5" cy="12" r="2" fill="#1E3F2D" />
        <circle cx="83" cy="12" r="2" fill="#1E3F2D" />
        {/* Center lotus */}
        <path
          d="M44 3C47 7.5 47.5 10.5 44 13C40.5 10.5 41 7.5 44 3Z"
          fill="#5C151B"
          fillOpacity="0.85"
        />
        <path
          d="M36 9C40 9.5 42 11 43 13C40 13.5 37.5 12 36 9Z"
          fill="#C2872B"
        />
        <path
          d="M52 9C48 9.5 46 11 45 13C48 13.5 50.5 12 52 9Z"
          fill="#C2872B"
        />
        <path
          d="M33 15C38 14 41 14 44 15.5C47 14 50 14 55 15C51 18.5 47 20 44 20C41 20 37 18.5 33 15Z"
          fill="#1E3F2D"
          fillOpacity="0.85"
        />
        <circle cx="44" cy="14" r="2" fill="#FBF6EA" stroke="#C2872B" strokeWidth="1" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#C2872B]/50 to-[#5C151B]/35" />
    </div>
  );
}

/**
 * Tactile postage-stamp / heritage badge sticker with subtle motion hover.
 */
export function HeritageSticker({
  label,
  sublabel,
  tone = "maroon",
  rotate = "-2deg",
  className = "",
  icon,
}: {
  label: string;
  sublabel?: string;
  tone?: "maroon" | "forest" | "gold" | "peacock";
  rotate?: string;
  className?: string;
  icon?: React.ReactNode;
}) {
  const toneStyles = {
    maroon: "bg-[#5C151B] text-[#FBF6EA] border-[#C2872B]/60",
    forest: "bg-[#1E3F2D] text-[#FBF6EA] border-[#C2872B]/60",
    gold: "bg-[#DFA944] text-[#211613] border-[#5C151B]/40",
    peacock: "bg-[#1B4D66] text-[#FBF6EA] border-[#C2872B]/60",
  }[tone];

  return (
    <span
      style={{ "--sticker-rot": rotate } as React.CSSProperties}
      className={`heritage-stamp animate-sticker-float inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold tracking-wide ${toneStyles} ${className}`}
    >
      {icon}
      <span>{label}</span>
      {sublabel && <span className="opacity-75">· {sublabel}</span>}
    </span>
  );
}

/**
 * Animated brass temple bell / steam ornament for kitchen & service headers.
 */
export function SteamingKaapiBadge({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="17" fill="#EADBC0" stroke="#C2872B" strokeWidth="1.2" />
      <path
        d="M14 11C14 9 16 8 15 6.5"
        stroke="#5C151B"
        strokeWidth="1.3"
        strokeLinecap="round"
        className="animate-steam"
      />
      <path
        d="M18.5 10.5C18.5 8.5 20.5 7.5 19.5 6"
        stroke="#C2872B"
        strokeWidth="1.3"
        strokeLinecap="round"
        className="animate-steam"
      />
      <path
        d="M22.5 11.5C22.5 9.5 24 8.5 23 7"
        stroke="#1E3F2D"
        strokeWidth="1.3"
        strokeLinecap="round"
        className="animate-steam"
      />
      {/* Brass Davara Tumbler */}
      <path
        d="M12 14H24L22.5 22.5H13.5L12 14Z"
        fill="#C2872B"
        stroke="#5C151B"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 23C10.5 25.5 13.5 27.5 18 27.5C22.5 27.5 25.5 25.5 25.5 23H10.5Z"
        fill="#5C151B"
        stroke="#C2872B"
        strokeWidth="1.1"
      />
    </svg>
  );
}

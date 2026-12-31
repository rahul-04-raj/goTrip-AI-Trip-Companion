import { cn } from "@/lib/utils";

export function BrandMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 select-none",
        inverted ? "text-white" : "text-ink",
        className
      )}
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 30 30"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer vermilion stamp seal */}
        <rect x="1" y="1" width="28" height="28" rx="8" fill="#C83E2B" />
        {/* Inner passport-stamp hairline border */}
        <rect
          x="3.5"
          y="3.5"
          width="23"
          height="23"
          rx="5.5"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        {/* Cardinal ticks */}
        <line x1="15" y1="5.5" x2="15" y2="7.2" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="15" y1="22.8" x2="15" y2="24.5" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="5.5" y1="15" x2="7.2" y2="15" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="22.8" y1="15" x2="24.5" y2="15" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" strokeLinecap="round" />
        {/* Dual-tone rotating compass needle */}
        <g className="brand-needle">
          <path d="M15 7.4L18.2 15H11.8L15 7.4Z" fill="#FFFFFF" />
          <path d="M15 22.6L11.8 15H18.2L15 22.6Z" fill="#FFFFFF" fillOpacity="0.45" />
          <circle cx="15" cy="15" r="1.45" fill="#C83E2B" />
        </g>
      </svg>
      <span className="font-display text-[21px] leading-none tracking-[-0.03em]">
        <span className={cn("font-medium", inverted ? "text-white/85" : "text-ink-secondary")}>
          go
        </span>
        <span className="font-semibold">Trip</span>
      </span>
    </span>
  );
}

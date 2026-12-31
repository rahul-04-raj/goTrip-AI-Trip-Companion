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
        "inline-flex items-center gap-2 tracking-tight",
        inverted ? "text-white" : "text-ink",
        className
      )}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="2" y="2" width="20" height="20" rx="5" fill="#C83E2B" />
        <path
          d="M12 6.2L15.4 16L12 13.8L8.6 16L12 6.2Z"
          fill="#FFFFFF"
          className="brand-needle"
        />
      </svg>
      <span className="font-display text-[20px] font-semibold leading-none tracking-[-0.025em]">
        goTrip
      </span>
    </span>
  );
}

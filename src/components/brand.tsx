import { useId } from "react";
import { cn } from "@/lib/utils";

/** Original PDFCreature mark: a folded document sheet with a friendly eye. */
export function BrandMark({ className }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="PDFCreature"
      className={cn("size-8", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--brand)" />
          <stop offset="100%" stopColor="var(--brand-soft)" />
        </linearGradient>
      </defs>
      <path
        d="M11 6.5h17.5L38 16v25.5H11z"
        fill={`url(#${gradientId})`}
        stroke="none"
        rx="3"
      />
      <path d="M28 6.5V16h10" fill="currentColor" opacity="0.28" />
      <circle cx="20" cy="26" r="5.4" fill="var(--background)" opacity="0.92" />
      <circle cx="21.4" cy="26.4" r="2.4" fill="var(--foreground)" />
      <path
        d="M26.5 33.5c2.6 2.4 6 2.5 8.6.4"
        stroke="var(--background)"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        opacity="0.85"
      />
    </svg>
  );
}

export function BrandLockup({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-semibold tracking-tight">
            PDFCreature
          </span>
          <span className="text-[0.68rem] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Docs
          </span>
        </span>
      )}
    </span>
  );
}

import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface OfficialBadgeProps {
  official: boolean;
  label?: string;
  className?: string;
}

export function OfficialBadge({
  official,
  label = "Resmi",
  className,
}: OfficialBadgeProps) {
  if (!official) {
    return null;
  }

  return (
    <span
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800 whitespace-nowrap dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
        className
      )}
    >
      <BadgeCheck className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

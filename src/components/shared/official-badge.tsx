import { BadgeCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
    <Badge
      variant="outline"
      aria-label={label}
      className={cn(
        "gap-1 rounded-full border-sky-200 bg-sky-50 px-2.5 py-0.5 text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
        className
      )}
    >
      <BadgeCheck className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}

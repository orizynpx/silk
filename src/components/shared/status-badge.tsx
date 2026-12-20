import type {
  ApplicationStatus,
  VacancyStatus,
  VerificationStatus,
} from "@prisma/client";
import { cn } from "@/lib/utils";

type KnownStatus = ApplicationStatus | VerificationStatus | VacancyStatus;

interface StatusBadgeProps {
  status: KnownStatus;
  kind?: "application" | "verification" | "vacancy";
  className?: string;
}

interface BadgeStyle {
  label: string;
  classes: string;
}

const APPLICATION_STATUS_MAP: Record<ApplicationStatus, BadgeStyle> = {
  pending: {
    label: "Menunggu",
    classes: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
  },
  interviewing: {
    label: "Wawancara",
    classes: "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300",
  },
  accepted: {
    label: "Diterima",
    classes: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  rejected: {
    label: "Ditolak",
    classes: "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
  },
};

const VERIFICATION_STATUS_MAP: Record<VerificationStatus, BadgeStyle> = {
  pending: {
    label: "Menunggu",
    classes: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
  },
  verified: {
    label: "Terverifikasi",
    classes: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  rejected: {
    label: "Ditolak",
    classes: "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
  },
};

const VACANCY_STATUS_MAP: Record<VacancyStatus, BadgeStyle> = {
  OPEN: {
    label: "Dibuka",
    classes: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  CLOSED: {
    label: "Ditutup",
    classes: "border-border bg-muted text-muted-foreground",
  },
};

function resolveBadgeStyle(
  status: KnownStatus,
  kind?: "application" | "verification" | "vacancy"
): BadgeStyle {
  if (kind === "vacancy" || status === "OPEN" || status === "CLOSED") {
    return VACANCY_STATUS_MAP[status as VacancyStatus];
  }
  if (kind === "verification" || status === "verified") {
    return VERIFICATION_STATUS_MAP[status as VerificationStatus];
  }
  return APPLICATION_STATUS_MAP[status as ApplicationStatus];
}

export function StatusBadge({ status, kind, className }: StatusBadgeProps) {
  const style = resolveBadgeStyle(status, kind);

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        style.classes,
        className
      )}
    >
      {style.label}
    </span>
  );
}

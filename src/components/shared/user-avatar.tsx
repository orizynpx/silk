import { cn } from "@/lib/utils";

interface UserAvatarProps {
  userId: string;
  name: string;
  hasAvatar: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-16 text-lg",
};

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  userId,
  name,
  hasAvatar,
  size = "md",
  className,
}: UserAvatarProps) {
  const initials = getInitials(name);

  if (hasAvatar) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted font-semibold text-muted-foreground",
          SIZE_CLASSES[size],
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/files/avatars/${userId}`}
          alt={`Foto profil ${name}`}
          className="size-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      aria-label={`Inisial ${name}`}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-secondary font-semibold text-secondary-foreground",
        SIZE_CLASSES[size],
        className
      )}
    >
      {initials}
    </span>
  );
}

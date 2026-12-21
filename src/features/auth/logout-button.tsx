"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";

interface LogoutButtonProps {
  variant?: "outline" | "ghost" | "destructive";
  size?: "sm" | "default";
  className?: string;
}

export function LogoutButton({
  variant = "outline",
  size = "sm",
  className,
}: LogoutButtonProps) {
  const [isPending, startTransition] = useTransition();

  function handleLogout() {
    startTransition(async () => {
      // On success the action redirects to /login itself and never returns.
      const result = await logout();
      if (!result.success) {
        toast.error(result.error);
      }
    });
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleLogout}
      disabled={isPending}
      className={className}
    >
      <LogOut />
      <span>{isPending ? "Keluar..." : "Keluar"}</span>
    </Button>
  );
}

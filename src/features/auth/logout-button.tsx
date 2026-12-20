"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";

interface LogoutButtonProps {
  variant?: "outline" | "ghost" | "destructive";
  size?: "sm" | "default";
}

export function LogoutButton({
  variant = "outline",
  size = "sm",
}: LogoutButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleLogout() {
    startTransition(async () => {
      const result = await logout();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      router.replace(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleLogout}
      disabled={isPending}
    >
      {isPending ? "Keluar..." : "Keluar"}
    </Button>
  );
}

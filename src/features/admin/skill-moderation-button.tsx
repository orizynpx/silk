"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  blacklistSkillTag,
  unblacklistSkillTag,
} from "@/features/skills/actions";

interface SkillModerationButtonProps {
  skillId: string;
  skillName: string;
  blacklisted: boolean;
}

export function SkillModerationButton({
  skillId,
  skillName,
  blacklisted,
}: SkillModerationButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleAction() {
    startTransition(async () => {
      const res = blacklisted
        ? await unblacklistSkillTag({ skillId })
        : await blacklistSkillTag({ skillId });

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      setConfirming(false);
      toast.success(
        blacklisted
          ? `Blokir skill "${skillName}" dibuka.`
          : `Skill "${skillName}" diblokir dan dilepas dari semua profil & lowongan.`
      );
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        size="xs"
        variant={blacklisted ? "outline" : "destructive"}
        onClick={() => setConfirming(true)}
      >
        {blacklisted ? "Buka Blokir" : "Blokir"}
      </Button>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
      <Button
        type="button"
        size="xs"
        variant={blacklisted ? "default" : "destructive"}
        disabled={isPending}
        onClick={handleAction}
      >
        {isPending
          ? "Memproses..."
          : blacklisted
            ? "Ya, Buka Blokir"
            : "Ya, Blokir"}
      </Button>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={isPending}
        onClick={() => setConfirming(false)}
      >
        Batal
      </Button>
    </div>
  );
}

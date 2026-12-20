"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  deleteEventAsAdmin,
  deleteVacancyAsAdmin,
} from "@/features/admin/actions";

interface AdminDeleteButtonProps {
  kind: "event" | "vacancy";
  id: string;
  label: string;
}

export function AdminDeleteButton({ kind, id, label }: AdminDeleteButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const res =
        kind === "event"
          ? await deleteEventAsAdmin({ id, confirmation: true })
          : await deleteVacancyAsAdmin({ id, confirmation: true });

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      setConfirming(false);
      toast.success(
        kind === "event"
          ? `Kegiatan "${label}" dihapus.`
          : `Lowongan "${label}" dihapus.`
      );
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        size="xs"
        variant="destructive"
        onClick={() => setConfirming(true)}
      >
        Hapus
      </Button>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
      <Button
        type="button"
        size="xs"
        variant="destructive"
        disabled={isPending}
        onClick={handleDelete}
      >
        {isPending ? "Menghapus..." : "Ya, Hapus"}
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

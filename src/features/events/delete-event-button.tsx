"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteEvent } from "@/features/events/actions";

interface DeleteEventButtonProps {
  eventId: string;
  eventName: string;
}

export function DeleteEventButton({
  eventId,
  eventName,
}: DeleteEventButtonProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleConfirmDelete() {
    startTransition(async () => {
      const res = await deleteEvent({ eventId, confirmation: true });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Kegiatan berhasil dihapus.");
      router.replace(res.data.redirectTo);
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="destructive"
        size="sm"
        onClick={() => setConfirming(true)}
      >
        Hapus Kegiatan
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      <span>
        Hapus permanen &ldquo;{eventName}&rdquo; beserta semua lowongan &amp;
        lamarannya?
      </span>
      <Button
        type="button"
        variant="destructive"
        size="xs"
        disabled={isPending}
        onClick={handleConfirmDelete}
      >
        {isPending ? "Menghapus..." : "Ya, Hapus"}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={isPending}
        onClick={() => setConfirming(false)}
      >
        Batal
      </Button>
    </div>
  );
}

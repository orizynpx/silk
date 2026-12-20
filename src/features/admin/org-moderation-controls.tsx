"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { VerificationStatus } from "@prisma/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  approveOrganization,
  rejectOrganization,
  setOrganizationOfficial,
} from "@/features/admin/actions";

interface OrgModerationControlsProps {
  organizationId: string;
  verificationStatus: VerificationStatus;
  official: boolean;
  showOfficialToggle?: boolean;
}

export function OrgModerationControls({
  organizationId,
  verificationStatus,
  official,
  showOfficialToggle = false,
}: OrgModerationControlsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleApprove() {
    startTransition(async () => {
      const res = await approveOrganization({ organizationId });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Organisasi berhasil disetujui.");
      router.refresh();
    });
  }

  function handleReject() {
    startTransition(async () => {
      const res = await rejectOrganization({ organizationId });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Organisasi ditolak (akun tetap dipertahankan).");
      router.refresh();
    });
  }

  function handleToggleOfficial() {
    startTransition(async () => {
      const res = await setOrganizationOfficial({
        organizationId,
        official: !official,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success(
        !official
          ? "Status resmi organisasi diberikan."
          : "Status resmi organisasi dicabut."
      );
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {verificationStatus === VerificationStatus.pending ? (
        <>
          <Button
            type="button"
            size="xs"
            disabled={isPending}
            onClick={handleApprove}
          >
            Setujui
          </Button>
          <Button
            type="button"
            size="xs"
            variant="destructive"
            disabled={isPending}
            onClick={handleReject}
          >
            Tolak
          </Button>
        </>
      ) : null}

      {verificationStatus === VerificationStatus.verified ? (
        <>
          {showOfficialToggle ? (
            <Button
              type="button"
              size="xs"
              variant={official ? "outline" : "secondary"}
              disabled={isPending}
              onClick={handleToggleOfficial}
            >
              {official ? "Cabut Resmi" : "Jadikan Resmi"}
            </Button>
          ) : null}
          <Button
            type="button"
            size="xs"
            variant="destructive"
            disabled={isPending}
            onClick={handleReject}
          >
            Tolak
          </Button>
        </>
      ) : null}
    </div>
  );
}

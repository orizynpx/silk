import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { getJakartaTodayDateString } from "@/lib/datetime";
import { EventForm } from "@/features/events/event-form";
import { ResetOnHide } from "@/components/shared/reset-on-hide";

async function NewEventContent() {
  await requireVerifiedOrganizerOrStudent();
  const minDate = getJakartaTodayDateString();

  return (
          <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Buat Kegiatan Baru
            </h1>
            <p className="text-sm text-muted-foreground">
              Tanggal kegiatan harus hari ini atau setelahnya (WIB).
            </p>
          </div>
          <Link
            href="/organizer/events"
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Kembali
          </Link>
        </div>

        <ResetOnHide>
          <EventForm mode="create" minDate={minDate} />
        </ResetOnHide>
      </div>
  );
}

export default function NewEventPage() {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <NewEventContent />
    </Suspense>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/shared/app-shell";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { getJakartaTodayDateString } from "@/lib/datetime";
import { EventForm } from "@/features/events/event-form";

async function NewEventContent() {
  const user = await requireVerifiedOrganizerOrStudent();
  const minDate = getJakartaTodayDateString();

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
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

        <EventForm mode="create" minDate={minDate} />
      </div>
    </AppShell>
  );
}

export default function NewEventPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat formulir kegiatan...
        </div>
      }
    >
      <NewEventContent />
    </Suspense>
  );
}

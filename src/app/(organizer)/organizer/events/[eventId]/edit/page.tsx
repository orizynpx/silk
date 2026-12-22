import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { EventOrganizerRole } from "@prisma/client";
import { forbidden, notFound } from "next/navigation";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { getJakartaTodayDateString } from "@/lib/datetime";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { EventForm } from "@/features/events/event-form";
import { ResetOnHide } from "@/components/shared/reset-on-hide";
import { formatDateToInputValue } from "@/features/events/schemas";

interface EditEventPageProps {
  params: Promise<{ eventId: string }>;
}

async function EditEventContent({ params }: EditEventPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const { eventId } = await params;

  if (!uuidSchema.safeParse(eventId).success) {
    notFound();
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      name: true,
      description: true,
      eventDate: true,
      organizers: {
        where: { userId: user.id },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!event) {
    notFound();
  }

  const myRole = event.organizers[0]?.role;
  if (
    myRole !== EventOrganizerRole.creator &&
    myRole !== EventOrganizerRole.owner
  ) {
    forbidden();
  }

  const minDate = getJakartaTodayDateString();
  const initialValues = {
    name: event.name,
    description: event.description,
    eventDate: formatDateToInputValue(event.eventDate),
  };

  return (
          <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Ubah Kegiatan
            </h1>
            <p className="text-sm text-muted-foreground">{event.name}</p>
          </div>
          <Link
            href={`/organizer/events/${event.id}`}
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Kembali ke Kegiatan
          </Link>
        </div>

        <ResetOnHide>
          {/* Keyed by the saved values so the form remounts with fresh data
              when the record was changed elsewhere (useForm reads its
              defaults only once). */}
          <EventForm
            key={JSON.stringify(initialValues)}
            mode="edit"
            eventId={event.id}
            minDate={minDate}
            initialValues={initialValues}
          />
        </ResetOnHide>
      </div>
  );
}

export default function EditEventPage(props: EditEventPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <EditEventContent {...props} />
    </Suspense>
  );
}

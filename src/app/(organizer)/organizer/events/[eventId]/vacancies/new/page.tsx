import Link from "next/link";
import { Suspense } from "react";
import { forbidden, notFound } from "next/navigation";
import { AppShell } from "@/components/shared/app-shell";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { VacancyForm } from "@/features/vacancies/vacancy-form";

interface NewVacancyPageProps {
  params: Promise<{ eventId: string }>;
}

async function NewVacancyContent({ params }: NewVacancyPageProps) {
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
      organizers: {
        where: { userId: user.id },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!event) {
    notFound();
  }

  if (event.organizers.length === 0) {
    forbidden();
  }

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
              Tambah Lowongan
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

        <VacancyForm mode="create" eventId={event.id} />
      </div>
    </AppShell>
  );
}

export default function NewVacancyPage(props: NewVacancyPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat formulir lowongan...
        </div>
      }
    >
      <NewVacancyContent {...props} />
    </Suspense>
  );
}

import { PageLoading } from "@/components/shared/page-loading";
import Link from "next/link";
import { Suspense } from "react";
import { forbidden, notFound } from "next/navigation";
import { requireVerifiedOrganizerOrStudent } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { uuidSchema } from "@/lib/validation";
import { VacancyForm } from "@/features/vacancies/vacancy-form";
import { ResetOnHide } from "@/components/shared/reset-on-hide";

interface EditVacancyPageProps {
  params: Promise<{ vacancyId: string }>;
}

async function EditVacancyContent({ params }: EditVacancyPageProps) {
  const user = await requireVerifiedOrganizerOrStudent();
  const { vacancyId } = await params;

  if (!uuidSchema.safeParse(vacancyId).success) {
    notFound();
  }

  const vacancy = await prisma.vacancy.findUnique({
    where: { id: vacancyId },
    select: {
      id: true,
      eventId: true,
      division: true,
      description: true,
      status: true,
      event: {
        select: {
          name: true,
          organizers: {
            where: { userId: user.id },
            select: { id: true },
            take: 1,
          },
        },
      },
      vacancySkills: {
        where: { skill: { blacklisted: false } },
        select: {
          skill: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!vacancy) {
    notFound();
  }

  if (vacancy.event.organizers.length === 0) {
    forbidden();
  }

  const initialValues = {
    division: vacancy.division,
    description: vacancy.description,
    status: vacancy.status,
    skillTags: vacancy.vacancySkills.map((vs) => vs.skill.name),
  };

  return (
          <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Ubah Lowongan
            </h1>
            <p className="text-sm text-muted-foreground">
              {vacancy.event.name} &mdash; {vacancy.division}
            </p>
          </div>
          <Link
            href={`/organizer/events/${vacancy.eventId}`}
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Kembali ke Kegiatan
          </Link>
        </div>

        <ResetOnHide>
          {/* Keyed by the saved values so the form remounts with fresh data
              when the record was changed elsewhere (useForm and the tags
              state read their initial values only once). */}
          <VacancyForm
            key={JSON.stringify(initialValues)}
            mode="edit"
            eventId={vacancy.eventId}
            vacancyId={vacancy.id}
            initialValues={initialValues}
          />
        </ResetOnHide>
      </div>
  );
}

export default function EditVacancyPage(props: EditVacancyPageProps) {
  return (
    <Suspense
      fallback={<PageLoading />}
    >
      <EditVacancyContent {...props} />
    </Suspense>
  );
}

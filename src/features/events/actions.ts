"use server";

import { EventOrganizerRole, Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import {
  getActionUser,
  requireActionVerifiedOrganizerOrStudent,
} from "@/lib/auth/dal";
import { isDateOnOrAfterJakartaToday } from "@/lib/datetime";
import { prisma } from "@/lib/prisma";
import { deleteEventWithCascade } from "@/features/events/delete";
import {
  createEventSchema,
  deleteEventSchema,
  parseCalendarDateToUtc,
  updateEventSchema,
  type CreateEventFormValues,
  type DeleteEventInput,
  type UpdateEventFormValues,
} from "@/features/events/schemas";

export async function createEvent(
  input: CreateEventFormValues
): Promise<ActionResult<{ eventId: string; redirectTo: string }>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = createEventSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data kegiatan tidak valid."
    );
  }

  if (!isDateOnOrAfterJakartaToday(parsed.data.eventDate)) {
    return fail("Tanggal kegiatan tidak boleh sebelum hari ini (WIB).");
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: {
          name: parsed.data.name,
          description: parsed.data.description,
          eventDate: parseCalendarDateToUtc(parsed.data.eventDate),
          createdById: auth.user.id,
        },
        select: { id: true },
      });

      await tx.eventOrganizer.create({
        data: {
          eventId: event.id,
          userId: auth.user.id,
          role: EventOrganizerRole.creator,
        },
      });

      return event;
    });

    revalidatePath("/organizer");
    revalidatePath("/organizer/events");

    return ok({
      eventId: created.id,
      redirectTo: `/organizer/events/${created.id}`,
    });
  } catch (error) {
    return fail(mapActionError(error, "Gagal membuat kegiatan."));
  }
}

export async function updateEvent(
  input: UpdateEventFormValues
): Promise<ActionResult<null>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = updateEventSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data kegiatan tidak valid."
    );
  }

  if (!isDateOnOrAfterJakartaToday(parsed.data.eventDate)) {
    return fail("Tanggal kegiatan tidak boleh sebelum hari ini (WIB).");
  }

  try {
    const membership = await prisma.eventOrganizer.findUnique({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: auth.user.id,
        },
      },
      select: { role: true },
    });

    if (
      !membership ||
      (membership.role !== EventOrganizerRole.creator &&
        membership.role !== EventOrganizerRole.owner)
    ) {
      return fail(
        "Hanya pembuat atau pemilik kegiatan yang dapat mengubah detail kegiatan."
      );
    }

    await prisma.event.update({
      where: { id: parsed.data.eventId },
      data: {
        name: parsed.data.name,
        description: parsed.data.description,
        eventDate: parseCalendarDateToUtc(parsed.data.eventDate),
      },
    });

    revalidatePath("/organizer");
    revalidatePath("/organizer/events");
    revalidatePath(`/organizer/events/${parsed.data.eventId}`);

    return ok(null);
  } catch (error) {
    return fail(mapActionError(error, "Gagal memperbarui kegiatan."));
  }
}

export async function deleteEvent(
  input: DeleteEventInput
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = deleteEventSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Konfirmasi penghapusan tidak valid."
    );
  }

  const auth = await getActionUser();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const isAdmin = auth.user.role === Role.admin;

  if (!isAdmin) {
    const orgCheck = await requireActionVerifiedOrganizerOrStudent();
    if (!orgCheck.ok) {
      return fail(orgCheck.error);
    }

    const membership = await prisma.eventOrganizer.findUnique({
      where: {
        eventId_userId: {
          eventId: parsed.data.eventId,
          userId: auth.user.id,
        },
      },
      select: { id: true },
    });

    if (!membership) {
      return fail("Akses ditolak. Kamu bukan penyelenggara kegiatan ini.");
    }
  }

  try {
    await deleteEventWithCascade({
      eventId: parsed.data.eventId,
      actor: { id: auth.user.id, name: auth.user.name },
    });

    revalidatePath("/organizer");
    revalidatePath("/organizer/events");
    revalidatePath("/admin/events");

    return ok({
      redirectTo: isAdmin ? "/admin/events" : "/organizer/events",
    });
  } catch (error) {
    return fail(mapActionError(error, "Gagal menghapus kegiatan."));
  }
}

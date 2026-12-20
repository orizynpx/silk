"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { fail, type ActionResult } from "@/lib/action-result";
import {
  requireActionRole,
  requireActionVerifiedOrganizerOrStudent,
} from "@/lib/auth/dal";
import {
  submitApplicationService,
  updateApplicationEvaluationService,
} from "@/features/applications/service";
import type {
  SubmitApplicationInput,
  UpdateApplicationEvaluationFormValues,
} from "@/features/applications/schemas";

export async function submitApplication(
  input: SubmitApplicationInput
): Promise<ActionResult<{ applicationId: string }>> {
  const auth = await requireActionRole([Role.student]);
  if (!auth.ok) {
    return fail(auth.error);
  }

  const result = await submitApplicationService({
    applicantId: auth.user.id,
    input,
  });

  if (result.success) {
    revalidatePath(`/student/vacancies/${input.vacancyId}`);
    revalidatePath("/student/applications");
    revalidatePath("/student/dashboard");
    revalidatePath("/organizer");
    revalidatePath("/organizer/applications");
  }

  return result;
}

export async function updateApplicationEvaluation(
  input: UpdateApplicationEvaluationFormValues
): Promise<ActionResult<null>> {
  const auth = await requireActionVerifiedOrganizerOrStudent();
  if (!auth.ok) {
    return fail(auth.error);
  }

  const result = await updateApplicationEvaluationService({
    actor: {
      id: auth.user.id,
      name: auth.user.name,
    },
    input,
  });

  if (result.success) {
    revalidatePath("/organizer");
    revalidatePath("/organizer/applications");
    revalidatePath(`/organizer/applications/${input.applicationId}`);
    revalidatePath("/student/dashboard");
    revalidatePath("/student/applications");
  }

  return result;
}

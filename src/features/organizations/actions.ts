"use server";

import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { requireActionRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  STORAGE_BUCKETS,
  downloadStorageObject,
  removeStorageObjectsBestEffort,
  validateImageBytes,
} from "@/lib/storage";
import {
  updateOrganizationProfileSchema,
  type UpdateOrganizationProfileFormValues,
} from "@/features/organizations/schemas";
import { computeProfileEditVerificationState } from "@/features/organizations/verification";

/**
 * Updates an organization's own profile (name, level, description, optional avatar).
 * - Username and email are strictly read-only.
 * - Rejected organizations automatically re-apply (status -> pending, verifiedAt -> null, official -> false).
 * - Verified organizations keep verified status and official flag intact.
 */
export async function updateOrganizationProfile(
  input: UpdateOrganizationProfileFormValues
): Promise<ActionResult<null>> {
  const auth = await requireActionRole([Role.organization]);
  if (!auth.ok) {
    return fail(auth.error);
  }

  const parsed = updateOrganizationProfileSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data profil organisasi tidak valid."
    );
  }

  const { name, username, email, level, description, avatarStorageKey } =
    parsed.data;
  let validatedAvatarKey: string | undefined;

  if (avatarStorageKey) {
    const expectedPrefix = `${STORAGE_BUCKETS.AVATARS}/${auth.user.id}/`;
    if (!avatarStorageKey.startsWith(expectedPrefix)) {
      return fail("Kunci gambar profil tidak valid.");
    }

    const bytes = await downloadStorageObject(
      STORAGE_BUCKETS.AVATARS,
      avatarStorageKey
    );
    if (!bytes) {
      return fail("Gambar profil tidak ditemukan. Silakan unggah ulang.");
    }

    const validation = validateImageBytes(bytes);
    if (!validation.valid) {
      await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
        avatarStorageKey,
      ]);
      return fail(validation.error);
    }

    validatedAvatarKey = avatarStorageKey;
  }

  try {
    const existingProfile = await prisma.organizationProfile.findUnique({
      where: { userId: auth.user.id },
      select: {
        id: true,
        verificationStatus: true,
        verifiedAt: true,
        official: true,
      },
    });

    if (!existingProfile) {
      if (validatedAvatarKey) {
        await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
          validatedAvatarKey,
        ]);
      }
      return fail("Profil organisasi tidak ditemukan.");
    }

    const [existingUsername, existingEmail] = await Promise.all([
      prisma.user.findUnique({
        where: { username },
        select: { id: true },
      }),
      prisma.user.findFirst({
        where: {
          OR: [{ email }, { authEmail: email }],
        },
        select: { id: true },
      }),
    ]);

    if (existingUsername && existingUsername.id !== auth.user.id) {
      if (validatedAvatarKey) {
        await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
          validatedAvatarKey,
        ]);
      }
      return fail("Username sudah digunakan. Silakan pilih username lain.");
    }

    if (existingEmail && existingEmail.id !== auth.user.id) {
      if (validatedAvatarKey) {
        await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
          validatedAvatarKey,
        ]);
      }
      return fail("Email sudah terdaftar. Silakan gunakan email lain.");
    }

    const nextVerification =
      computeProfileEditVerificationState(existingProfile);
    const oldAvatarKey = auth.user.avatarStorageKey;
    const authEmailChanged = email !== auth.user.authEmail;
    const supabaseAdmin = authEmailChanged ? createSupabaseAdminClient() : null;

    if (authEmailChanged && supabaseAdmin) {
      const { error: authUpdateError } =
        await supabaseAdmin.auth.admin.updateUserById(auth.user.authUserId, {
          email,
          email_confirm: true,
        });

      if (authUpdateError) {
        if (validatedAvatarKey) {
          await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
            validatedAvatarKey,
          ]);
        }
        return fail("Gagal memperbarui email autentikasi. Silakan coba lagi.");
      }
    }

    try {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: auth.user.id },
          data: {
            name,
            username,
            email,
            authEmail: email,
            ...(validatedAvatarKey
              ? { avatarStorageKey: validatedAvatarKey }
              : {}),
          },
        });

        await tx.organizationProfile.update({
          where: { id: existingProfile.id },
          data: {
            level,
            description: description?.trim() || null,
            verificationStatus: nextVerification.verificationStatus,
            verifiedAt: nextVerification.verifiedAt,
            official: nextVerification.official,
          },
        });
      });
    } catch (dbError) {
      if (authEmailChanged && supabaseAdmin) {
        await supabaseAdmin.auth.admin
          .updateUserById(auth.user.authUserId, {
            email: auth.user.authEmail,
            email_confirm: true,
          })
          .catch(() => {});
      }
      throw dbError;
    }

    if (validatedAvatarKey && oldAvatarKey && oldAvatarKey !== validatedAvatarKey) {
      await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
        oldAvatarKey,
      ]);
    }

    revalidatePath("/profile");
    revalidatePath("/organizer");
    revalidatePath("/admin/organizations");
    revalidatePath("/admin/users");
    return ok(null);
  } catch (error) {
    if (validatedAvatarKey) {
      await removeStorageObjectsBestEffort(STORAGE_BUCKETS.AVATARS, [
        validatedAvatarKey,
      ]);
    }
    return fail(
      mapActionError(error, "Gagal memperbarui profil organisasi.")
    );
  }
}

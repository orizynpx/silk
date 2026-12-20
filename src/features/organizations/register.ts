import { Role, VerificationStatus, type PrismaClient } from "@prisma/client";
import {
  fail,
  mapActionError,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  registerOrganizationSchema,
  type RegisterOrganizationFormValues,
} from "@/features/organizations/schemas";

export interface RegisterOrgAuthAdmin {
  createUser(params: {
    email: string;
    password: string;
    email_confirm: boolean;
    user_metadata?: Record<string, unknown>;
  }): Promise<{
    data: { user: { id: string } | null };
    error: { message: string } | null;
  }>;
  deleteUser(id: string): Promise<{ error: { message: string } | null }>;
}

export interface RegisterOrgSessionClient {
  signInWithPassword(credentials: {
    email: string;
    password: string;
  }): Promise<{ error: { message: string } | null }>;
}

export interface RegisterOrganizationDeps {
  prismaClient?: PrismaClient;
  authAdmin?: RegisterOrgAuthAdmin;
  sessionClient?: RegisterOrgSessionClient;
}

export async function registerOrganizationService(
  input: RegisterOrganizationFormValues,
  deps?: RegisterOrganizationDeps
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = registerOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Data pendaftaran organisasi tidak valid."
    );
  }

  const { name, username, email, password, level, description } = parsed.data;
  const db = deps?.prismaClient ?? defaultPrisma;

  try {
    const [existingUsername, existingEmail] = await Promise.all([
      db.user.findUnique({
        where: { username },
        select: { id: true },
      }),
      db.user.findFirst({
        where: {
          OR: [{ email }, { authEmail: email }],
        },
        select: { id: true },
      }),
    ]);

    if (existingUsername) {
      return fail("Username sudah digunakan. Silakan pilih username lain.");
    }

    if (existingEmail) {
      return fail("Email sudah terdaftar. Silakan gunakan email lain.");
    }

    const authAdmin =
      deps?.authAdmin ?? createSupabaseAdminClient().auth.admin;

    const { data: createdAuth, error: authError } = await authAdmin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: Role.organization,
        username,
      },
    });

    if (authError || !createdAuth.user) {
      return fail("Gagal membuat akun organisasi. Silakan coba lagi.");
    }

    const authUserId = createdAuth.user.id;

    try {
      await db.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            authUserId,
            name,
            username,
            email,
            authEmail: email,
            role: Role.organization,
          },
          select: { id: true },
        });

        await tx.organizationProfile.create({
          data: {
            userId: createdUser.id,
            level,
            description: description?.trim() || null,
            verificationStatus: VerificationStatus.pending,
            verifiedAt: null,
            official: false,
          },
        });
      });
    } catch (dbError) {
      await authAdmin.deleteUser(authUserId).catch(() => {});
      return fail(
        mapActionError(
          dbError,
          "Gagal menyimpan profil organisasi. Silakan coba lagi."
        )
      );
    }

    const sessionClient =
      deps?.sessionClient ?? (await createSupabaseServerClient()).auth;

    const { error: signInError } = await sessionClient.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      return ok({ redirectTo: "/login" });
    }

    return ok({ redirectTo: "/organizer" });
  } catch (error) {
    return fail(mapActionError(error));
  }
}

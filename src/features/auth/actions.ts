"use server";

import { Role } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  formatBlockedMessage,
  getActionUser,
  getRoleDashboardPath,
  isValidRole,
  requireActionRole,
} from "@/lib/auth/dal";
import {
  checkLoginThrottle,
  clearLoginAttempts,
  extractClientIp,
  recordFailedLoginAttempt,
} from "@/lib/auth/throttle";
import { consumePasswordResetToken } from "@/lib/domain/password-reset";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  changePasswordSchema,
  loginSchema,
  setPasswordFromTokenSchema,
  updateAdminProfileSchema,
  type ChangePasswordInput,
  type LoginInput,
  type SetPasswordFromTokenInput,
  type UpdateAdminProfileInput,
} from "@/features/auth/schemas";
import { registerOrganizationService } from "@/features/organizations/register";
import type { RegisterOrganizationFormValues } from "@/features/organizations/schemas";

export type AuthActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function login(
  input: LoginInput
): Promise<AuthActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data masuk tidak valid.",
    };
  }

  const normalizedIdentifier = parsed.data.identifier.trim().toLowerCase();

  try {
    const hdrs = await headers();
    const clientIp = extractClientIp(hdrs);

    const throttle = await checkLoginThrottle(normalizedIdentifier, clientIp);
    if (throttle.locked) {
      return { success: false, error: throttle.message };
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: normalizedIdentifier },
          { email: normalizedIdentifier },
        ],
      },
      select: {
        id: true,
        authEmail: true,
        role: true,
        blockedAt: true,
        blockReason: true,
      },
    });

    if (!user) {
      await recordFailedLoginAttempt(normalizedIdentifier, clientIp);
      return {
        success: false,
        error: "Username/email atau kata sandi salah.",
      };
    }

    if (user.blockedAt !== null) {
      return {
        success: false,
        error: formatBlockedMessage(user.blockReason),
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user.authEmail,
      password: parsed.data.password,
    });

    if (signInError) {
      await recordFailedLoginAttempt(normalizedIdentifier, clientIp);
      return {
        success: false,
        error:
          user.role === Role.student
            ? "Username/email atau kata sandi salah. Jika kamu belum mengatur kata sandi, gunakan tautan dari admin."
            : "Username/email atau kata sandi salah.",
      };
    }

    if (!isValidRole(user.role)) {
      await supabase.auth.signOut().catch(() => {});
      return {
        success: false,
        error: "Akses ditolak.",
      };
    }

    await clearLoginAttempts(normalizedIdentifier, clientIp);

    return {
      success: true,
      data: {
        redirectTo: getRoleDashboardPath(user.role),
      },
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan. Silakan coba lagi.",
    };
  }
}

export async function setPasswordFromToken(
  input: SetPasswordFromTokenInput
): Promise<AuthActionResult<{ redirectTo: string }>> {
  const parsed = setPasswordFromTokenSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data kata sandi tidak valid.",
    };
  }

  try {
    const consumed = await consumePasswordResetToken(parsed.data.token);
    if (!consumed.consumed) {
      return { success: false, error: consumed.error };
    }

    const supabaseAdmin = createSupabaseAdminClient();
    const { error: updateError } =
      await supabaseAdmin.auth.admin.updateUserById(consumed.user.authUserId, {
        password: parsed.data.password,
      });

    if (updateError) {
      return {
        success: false,
        error:
          "Gagal memperbarui kata sandi. Silakan minta tautan baru kepada admin.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: consumed.user.authEmail,
      password: parsed.data.password,
    });

    if (signInError) {
      return {
        success: true,
        data: { redirectTo: "/login?pesan=kata-sandi-diperbarui" },
      };
    }

    return {
      success: true,
      data: {
        redirectTo: getRoleDashboardPath(consumed.user.role),
      },
    };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan. Silakan coba lagi.",
    };
  }
}

export async function changePassword(
  input: ChangePasswordInput
): Promise<AuthActionResult<null>> {
  const auth = await getActionUser();
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data kata sandi tidak valid.",
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    return {
      success: false,
      error: "Konfigurasi autentikasi tidak tersedia.",
    };
  }

  try {
    // Verify current password using a throwaway non-persisting client
    const verifierClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { error: verifyError } =
      await verifierClient.auth.signInWithPassword({
        email: auth.user.authEmail,
        password: parsed.data.currentPassword,
      });

    if (verifyError) {
      return {
        success: false,
        error: "Kata sandi saat ini tidak sesuai.",
      };
    }

    const supabaseAdmin = createSupabaseAdminClient();
    const { error: updateError } =
      await supabaseAdmin.auth.admin.updateUserById(auth.user.authUserId, {
        password: parsed.data.newPassword,
      });

    if (updateError) {
      return {
        success: false,
        error: "Gagal mengubah kata sandi. Silakan coba lagi.",
      };
    }

    return { success: true, data: null };
  } catch {
    return {
      success: false,
      error: "Terjadi kesalahan. Silakan coba lagi.",
    };
  }
}

export async function logout(): Promise<AuthActionResult<never>> {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    return {
      success: false,
      error: "Gagal keluar dari akun. Silakan coba lagi.",
    };
  }
  // signOut() deletes the auth cookies, which makes Next.js re-render the
  // current (protected) route inside this action's response. Redirecting here
  // makes the response navigate straight to /login instead of re-rendering a
  // page whose guards now have no session. Must stay outside try/catch because
  // redirect() throws a control-flow exception.
  redirect("/login");
}

export async function updateAdminProfile(
  input: UpdateAdminProfileInput
): Promise<AuthActionResult<null>> {
  const auth = await requireActionRole([Role.admin]);
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  const parsed = updateAdminProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data profil tidak valid.",
    };
  }

  const { name, username, email } = parsed.data;

  try {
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
      return {
        success: false,
        error: "Username sudah digunakan. Silakan pilih username lain.",
      };
    }

    if (existingEmail && existingEmail.id !== auth.user.id) {
      return {
        success: false,
        error: "Email sudah terdaftar. Silakan gunakan email lain.",
      };
    }

    const authEmailChanged = email !== auth.user.authEmail;
    const supabaseAdmin = authEmailChanged ? createSupabaseAdminClient() : null;

    if (authEmailChanged && supabaseAdmin) {
      const { error: authUpdateError } =
        await supabaseAdmin.auth.admin.updateUserById(auth.user.authUserId, {
          email,
          email_confirm: true,
        });

      if (authUpdateError) {
        return {
          success: false,
          error: "Gagal memperbarui email autentikasi. Silakan coba lagi.",
        };
      }
    }

    try {
      await prisma.user.update({
        where: { id: auth.user.id },
        data: {
          name,
          username,
          email,
          authEmail: email,
        },
      });
    } catch {
      if (authEmailChanged && supabaseAdmin) {
        await supabaseAdmin.auth.admin
          .updateUserById(auth.user.authUserId, {
            email: auth.user.authEmail,
            email_confirm: true,
          })
          .catch(() => {});
      }
      return {
        success: false,
        error: "Gagal memperbarui profil admin.",
      };
    }

    revalidatePath("/profile");
    revalidatePath("/admin");
    revalidatePath("/admin/users");
    return { success: true, data: null };
  } catch {
    return {
      success: false,
      error: "Gagal memperbarui profil admin.",
    };
  }
}

export async function registerOrganization(
  input: RegisterOrganizationFormValues
): Promise<AuthActionResult<{ redirectTo: string }>> {
  return registerOrganizationService(input);
}

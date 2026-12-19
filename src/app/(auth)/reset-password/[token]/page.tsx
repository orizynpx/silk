import Link from "next/link";
import { Suspense } from "react";
import { validatePasswordResetToken } from "@/lib/domain/password-reset";
import { ResetPasswordForm } from "@/features/auth/reset-password-form";

interface ResetPasswordPageProps {
  params: Promise<{ token: string }>;
}

async function ResetPasswordContent({ params }: ResetPasswordPageProps) {
  const { token } = await params;
  const validation = await validatePasswordResetToken(token);

  if (!validation.valid) {
    return (
      <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8">
        <h1 className="text-xl font-semibold text-card-foreground">
          Tautan Tidak Valid
        </h1>
        <p className="text-sm text-muted-foreground">{validation.message}</p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>
      </div>
    );
  }

  return <ResetPasswordForm token={token} />;
}

export default function ResetPasswordPage(props: ResetPasswordPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">
            Memverifikasi tautan kata sandi...
          </div>
        }
      >
        <ResetPasswordContent {...props} />
      </Suspense>
    </main>
  );
}

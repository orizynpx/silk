import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
      <Card className="w-full max-w-md p-6 text-center sm:p-8 gap-4">
        <h1 className="text-xl font-semibold text-card-foreground">
          Tautan Tidak Valid
        </h1>
        <p className="text-sm text-muted-foreground">{validation.message}</p>
        <div className="pt-2">
          <Button render={<Link
            href="/login" />}>
            Kembali ke Halaman Masuk
          </Button>
        </div>
      </Card>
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

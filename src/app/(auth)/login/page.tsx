import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getRoleDashboardPath } from "@/lib/auth/dal";
import { LoginForm } from "@/features/auth/login-form";

interface LoginPageProps {
  searchParams: Promise<{ alasan?: string; pesan?: string }>;
}

const SAFE_NOTICES: Record<string, string> = {
  "kata-sandi-diperbarui":
    "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru kamu.",
  "akses-ditolak": "Akses ditolak. Silakan masuk kembali.",
};

async function LoginContent({ searchParams }: LoginPageProps) {
  const user = await getCurrentUser();
  if (user) {
    redirect(getRoleDashboardPath(user.role));
  }

  const params = await searchParams;
  const blockedReason = params.alasan?.trim() || undefined;
  const notice = params.pesan ? SAFE_NOTICES[params.pesan] : undefined;

  return <LoginForm blockedReason={blockedReason} notice={notice} />;
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">Memuat halaman masuk...</div>
        }
      >
        <LoginContent {...props} />
      </Suspense>
    </main>
  );
}

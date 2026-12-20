import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireRole } from "@/lib/auth/dal";

async function AdminDashboardContent() {
  const user = await requireRole([Role.admin]);

  return (
    <AppShell user={{ name: user.name, role: user.role }}>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Dashboard Admin
          </h1>
          <p className="text-sm text-muted-foreground">
            Selamat datang, {user.name}. Kelola sinkronisasi mahasiswa,
            verifikasi organisasi, dan moderasi platform dari sini.
          </p>
        </div>

        <div>
          <Link
            href="/admin/student-sync"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Buka Sinkronisasi Mahasiswa
          </Link>
        </div>
      </div>
    </AppShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat dashboard admin...
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}

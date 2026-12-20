import { Suspense } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { requireRole } from "@/lib/auth/dal";

async function StudentDashboardContent() {
  const user = await requireRole([Role.student]);

  return (
    <AppShell
      user={{
        name: user.name,
        role: user.role,
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Dashboard Mahasiswa
        </h1>
        <p className="text-sm text-muted-foreground">
          Selamat datang, {user.name}. Ringkasan lamaran, rekomendasi lowongan,
          dan jadwal wawancara akan tampil di sini.
        </p>
      </div>
    </AppShell>
  );
}

export default function StudentDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memuat dashboard mahasiswa...
        </div>
      }
    >
      <StudentDashboardContent />
    </Suspense>
  );
}

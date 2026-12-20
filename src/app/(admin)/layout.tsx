import { Suspense, type ReactNode } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { PageLoading } from "@/components/shared/page-loading";
import { requireRole } from "@/lib/auth/dal";

async function AdminShell({ children }: { children: ReactNode }) {
  const user = await requireRole([Role.admin]);
  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        role: user.role,
        hasAvatar: Boolean(user.avatarStorageKey),
        organizesAnyEvent: user.organizesAnyEvent,
      }}
    >
      {children}
    </AppShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/shared/app-shell";
import { PageLoading } from "@/components/shared/page-loading";
import { requireUser } from "@/lib/auth/dal";

async function StudentShell({ children }: { children: ReactNode }) {
  // Uses requireUser (not requireRole) so shared portfolio routes remain
  // viewable by any signed-in role.
  const user = await requireUser();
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

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentShell>{children}</StudentShell>
    </Suspense>
  );
}

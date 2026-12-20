import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/shared/app-shell";
import { PageLoading } from "@/components/shared/page-loading";
import { requireUser } from "@/lib/auth/dal";

async function CommonShell({ children }: { children: ReactNode }) {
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

export default function CommonLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <CommonShell>{children}</CommonShell>
    </Suspense>
  );
}

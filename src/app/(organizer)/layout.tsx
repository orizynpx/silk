import { Suspense, type ReactNode } from "react";
import { Role } from "@prisma/client";
import { AppShell } from "@/components/shared/app-shell";
import { PageLoading } from "@/components/shared/page-loading";
import { requireRole } from "@/lib/auth/dal";

async function OrganizerShell({ children }: { children: ReactNode }) {
  // Ensures only organizations and students enter the organizer route group.
  // Pending/rejected organizations can view /organizer for status guidance,
  // while sub-routes (/organizer/events/**, /organizer/vacancies/**, etc.)
  // additionally enforce requireVerifiedOrganizerOrStudent().
  const user = await requireRole([Role.organization, Role.student]);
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

export default function OrganizerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <OrganizerShell>{children}</OrganizerShell>
    </Suspense>
  );
}

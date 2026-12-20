import { Suspense, type ReactNode } from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/dal";

async function OrganizerGate({ children }: { children: ReactNode }) {
  // Ensures only organizations and students enter the organizer route group.
  // Pending/rejected organizations can view /organizer for status guidance,
  // while sub-routes (/organizer/events/**, /organizer/vacancies/**, etc.)
  // additionally enforce requireVerifiedOrganizerOrStudent().
  await requireRole([Role.organization, Role.student]);
  return <>{children}</>;
}

export default function OrganizerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Memeriksa akses penyelenggara...
        </div>
      }
    >
      <OrganizerGate>{children}</OrganizerGate>
    </Suspense>
  );
}

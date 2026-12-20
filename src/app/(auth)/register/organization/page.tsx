import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getRoleDashboardPath } from "@/lib/auth/dal";
import { RegisterOrganizationForm } from "@/features/organizations/register-form";

async function RegisterOrganizationContent() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getRoleDashboardPath(user.role));
  }

  return <RegisterOrganizationForm />;
}

export default function RegisterOrganizationPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm text-muted-foreground">
            Memuat formulir pendaftaran organisasi...
          </div>
        }
      >
        <RegisterOrganizationContent />
      </Suspense>
    </main>
  );
}

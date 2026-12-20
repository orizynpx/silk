import { PageLoading } from "@/components/shared/page-loading";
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
        fallback={<PageLoading />}
      >
        <RegisterOrganizationContent />
      </Suspense>
    </main>
  );
}

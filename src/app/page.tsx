import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getRoleDashboardPath } from "@/lib/auth/dal";

async function RootRedirect(): Promise<null> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  redirect(getRoleDashboardPath(user.role));
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  );
}

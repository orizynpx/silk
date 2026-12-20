import Link from "next/link";
import type { ReactNode } from "react";
import { Role } from "@prisma/client";
import { AppShellNav, type NavItem } from "@/components/shared/app-shell-nav";
import { LogoutButton } from "@/features/auth/logout-button";
import { getRoleDashboardPath } from "@/lib/auth/dal";

export interface AppShellUser {
  name: string;
  role: Role;
  organizesAnyEvent?: boolean;
}

interface AppShellProps {
  user: AppShellUser;
  logoutSlot?: ReactNode;
  children: ReactNode;
}

const ROLE_LABELS: Record<Role, string> = {
  student: "Mahasiswa",
  organization: "Organisasi",
  admin: "Admin",
};

export function getNavigationItems(
  role: Role,
  organizesAnyEvent = false
): NavItem[] {
  switch (role) {
    case Role.student: {
      const items: NavItem[] = [
        { href: "/student/dashboard", label: "Dashboard", exact: true },
        { href: "/student/explore", label: "Eksplorasi" },
        { href: "/student/applications", label: "Lamaran Saya" },
      ];
      if (organizesAnyEvent) {
        items.push({ href: "/organizer/events", label: "Kegiatan" });
      }
      items.push({ href: "/profile", label: "Profil" });
      return items;
    }
    case Role.organization:
      return [
        { href: "/organizer", label: "Dashboard", exact: true },
        { href: "/organizer/events", label: "Kegiatan" },
        { href: "/organizer/applications", label: "Lamaran" },
        { href: "/profile", label: "Profil" },
      ];
    case Role.admin:
      return [
        { href: "/admin", label: "Dashboard", exact: true },
        { href: "/admin/organizations", label: "Organisasi" },
        { href: "/admin/verifications", label: "Verifikasi" },
        { href: "/admin/student-sync", label: "Sinkronisasi Mahasiswa" },
        { href: "/admin/users", label: "Pengguna" },
        { href: "/admin/skills", label: "Skill" },
        { href: "/admin/events", label: "Kegiatan" },
        { href: "/admin/vacancies", label: "Lowongan" },
        { href: "/admin/audit-log", label: "Log Audit" },
        { href: "/profile", label: "Profil" },
      ];
  }
}

export function AppShell({ user, logoutSlot, children }: AppShellProps) {
  const navItems = getNavigationItems(user.role, user.organizesAnyEvent);
  const homeHref = getRoleDashboardPath(user.role);
  const resolvedLogout = logoutSlot ?? <LogoutButton />;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-4">
            <Link
              href={homeHref}
              className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground"
            >
              <span>SILK ULM</span>
              <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                {ROLE_LABELS[user.role]}
              </span>
            </Link>
            <div className="flex items-center gap-2 lg:hidden">
              <span className="max-w-36 truncate text-sm text-muted-foreground">
                {user.name}
              </span>
              {resolvedLogout}
            </div>
          </div>

          <div className="flex flex-1 items-center justify-between gap-4 lg:justify-end">
            <AppShellNav items={navItems} />
            <div className="hidden items-center gap-3 border-l border-border pl-4 lg:flex">
              <span className="max-w-44 truncate text-sm font-medium text-foreground">
                {user.name}
              </span>
              {resolvedLogout}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}

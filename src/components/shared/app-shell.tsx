import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Role } from "@prisma/client";
import { AppShellNav } from "@/components/shared/app-shell-nav";
import { UserAvatar } from "@/components/shared/user-avatar";
import { LogoutButton } from "@/features/auth/logout-button";
import { getRoleDashboardPath } from "@/lib/auth/dal";
import {
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";

export interface AppShellUser {
  id: string;
  name: string;
  role: Role;
  hasAvatar: boolean;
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
): Array<{ href: string; label: string }> {
  switch (role) {
    case Role.student: {
      const items = [
        { href: "/student/dashboard", label: "Dashboard" },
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
        { href: "/organizer", label: "Dashboard" },
        { href: "/organizer/events", label: "Kegiatan" },
        { href: "/organizer/applications", label: "Lamaran" },
        { href: "/profile", label: "Profil" },
      ];
    case Role.admin:
      return [
        { href: "/admin", label: "Dashboard" },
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
  const homeHref = getRoleDashboardPath(user.role);
  const resolvedLogout = logoutSlot ?? (
    <LogoutButton
      variant="ghost"
      size="sm"
      className="h-8 w-full justify-start gap-2 px-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
    />
  );

  return (
    <SidebarProvider defaultOpen>
      <Sidebar collapsible="icon" variant="sidebar">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<Link href={homeHref} />}
                tooltip="SILK ULM"
              >
                <Image
                  src="/ulm-logo.png"
                  alt="Logo Universitas Lambung Mangkurat"
                  width={32}
                  height={32}
                  className="size-8 shrink-0 object-contain"
                />
                <span className="flex min-w-0 flex-col gap-0.5 leading-none">
                  <span className="truncate font-semibold">SILK ULM</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {ROLE_LABELS[user.role]}
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <AppShellNav
          role={user.role}
          organizesAnyEvent={user.organizesAnyEvent}
        />

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<Link href="/profile" />}
                tooltip={user.name}
              >
                <UserAvatar
                  userId={user.id}
                  name={user.name}
                  hasAvatar={user.hasAvatar}
                  size="sm"
                />
                <span className="flex min-w-0 flex-col gap-0.5 leading-none">
                  <span className="truncate text-sm font-medium">
                    {user.name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {ROLE_LABELS[user.role]}
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>{resolvedLogout}</SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur md:px-6">
          <SidebarTrigger className="-ml-1" />
          <span className="text-sm font-medium text-muted-foreground">
            Ruang kerja {ROLE_LABELS[user.role]}
          </span>
        </header>
        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

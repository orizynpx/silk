"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarDays,
  Compass,
  FileText,
  GraduationCap,
  LayoutDashboard,
  ScrollText,
  Tags,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Role } from "@prisma/client";
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: readonly NavItem[];
}

export function getNavigationGroups(
  role: Role,
  organizesAnyEvent = false
): NavGroup[] {
  switch (role) {
    case Role.student: {
      const activityItems: NavItem[] = [
        {
          href: "/student/dashboard",
          label: "Dashboard",
          icon: LayoutDashboard,
          exact: true,
        },
        { href: "/student/explore", label: "Eksplorasi", icon: Compass },
        {
          href: "/student/applications",
          label: "Lamaran Saya",
          icon: FileText,
        },
      ];
      const groups: NavGroup[] = [{ label: "Utama", items: activityItems }];
      if (organizesAnyEvent) {
        groups.push({
          label: "Kegiatan",
          items: [
            {
              href: "/organizer/events",
              label: "Kegiatan",
              icon: CalendarDays,
            },
          ],
        });
      }
      groups.push({
        label: "Akun",
        items: [{ href: "/profile", label: "Profil", icon: UserRound }],
      });
      return groups;
    }
    case Role.organization:
      return [
        {
          label: "Utama",
          items: [
            {
              href: "/organizer",
              label: "Dashboard",
              icon: LayoutDashboard,
              exact: true,
            },
          ],
        },
        {
          label: "Rekrutmen",
          items: [
            {
              href: "/organizer/events",
              label: "Kegiatan",
              icon: CalendarDays,
            },
            {
              href: "/organizer/applications",
              label: "Lamaran",
              icon: FileText,
            },
          ],
        },
        {
          label: "Akun",
          items: [{ href: "/profile", label: "Profil", icon: UserRound }],
        },
      ];
    case Role.admin:
      return [
        {
          label: "Ringkasan",
          items: [
            {
              href: "/admin",
              label: "Dashboard",
              icon: LayoutDashboard,
              exact: true,
            },
          ],
        },
        {
          label: "Verifikasi & Organisasi",
          items: [
            {
              href: "/admin/organizations",
              label: "Organisasi",
              icon: Building2,
            },
            {
              href: "/admin/verifications",
              label: "Verifikasi",
              icon: BadgeCheck,
            },
          ],
        },
        {
          label: "Pengguna & Data",
          items: [
            { href: "/admin/users", label: "Pengguna", icon: Users },
            {
              href: "/admin/student-sync",
              label: "Sinkronisasi Mahasiswa",
              icon: GraduationCap,
            },
            { href: "/admin/skills", label: "Skill", icon: Tags },
          ],
        },
        {
          label: "Rekrutmen",
          items: [
            {
              href: "/admin/events",
              label: "Kegiatan",
              icon: CalendarDays,
            },
            {
              href: "/admin/vacancies",
              label: "Lowongan",
              icon: Briefcase,
            },
          ],
        },
        {
          label: "Sistem",
          items: [
            {
              href: "/admin/audit-log",
              label: "Log Audit",
              icon: ScrollText,
            },
          ],
        },
        {
          label: "Akun",
          items: [{ href: "/profile", label: "Profil", icon: UserRound }],
        },
      ];
  }
}

interface AppShellNavProps {
  role: Role;
  organizesAnyEvent?: boolean;
}

export function AppShellNav({ role, organizesAnyEvent }: AppShellNavProps) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const groups = getNavigationGroups(role, organizesAnyEvent);

  return (
    <SidebarContent>
      {groups.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={isActive}
                      tooltip={item.label}
                      onClick={() => {
                        if (isMobile) setOpenMobile(false);
                      }}
                    >
                      <Icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </SidebarContent>
  );
}

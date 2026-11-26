'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  BookKey,
  ChevronRight,
  LayoutDashboard,
  ScrollText,
  Settings2,
  SquareTerminal,
  UserKey,
  Users,
} from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';
import { useAuth } from './auth-provider';
import { NavUser } from './nav-user';

export function AppSidebar() {
  const { can } = useAuth();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  const adminItems = [
    { title: 'Users', url: '/users', icon: Users, action: 'view', subject: 'User' },
    { title: 'Roles', url: '/roles', icon: UserKey, action: 'view', subject: 'Role' },
    {
      title: 'Permissions',
      url: '/permissions',
      icon: BookKey,
      action: 'view',
      subject: 'Permission',
    },
    {
      title: 'Audit logs',
      url: '/audit-logs',
      icon: ScrollText,
      action: 'read',
      subject: 'all',
    },
  ].filter((item) => can(item.action, item.subject));

  const isAdminRoute = ['/users', '/roles', '/permissions', '/audit-logs'].some(
    (url) => pathname === url || pathname.startsWith(`${url}/`),
  );
  const [adminOpen, setAdminOpen] = useState(isAdminRoute);

  useEffect(() => {
    if (isAdminRoute) setAdminOpen(true);
  }, [isAdminRoute]);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/dashboard" onClick={() => setOpenMobile(false)}>
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <SquareTerminal className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Nest + Next</span>
                  <span className="truncate text-xs text-muted-foreground">
                    Admin console
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={pathname === '/dashboard'}>
                  <Link href="/dashboard" onClick={() => setOpenMobile(false)}>
                    <LayoutDashboard />
                    <span>Dashboard</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {adminItems.length > 0 ? (
                <Collapsible
                  asChild
                  open={adminOpen}
                  onOpenChange={setAdminOpen}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton tooltip="Administrator">
                        <Settings2 />
                        <span>Administrator</span>
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="group-data-[collapsible=icon]:hidden">
                      <SidebarMenuSub>
                        {adminItems.map((item) => (
                          <SidebarMenuSubItem key={item.url}>
                            <SidebarMenuSubButton
                              asChild
                              isActive={
                                pathname === item.url ||
                                pathname.startsWith(`${item.url}/`)
                              }
                            >
                              <Link
                                href={item.url}
                                onClick={() => setOpenMobile(false)}
                              >
                                <item.icon />
                                <span>{item.title}</span>
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

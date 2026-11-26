'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { AppSidebar } from './app-sidebar';

function useBreadcrumbs() {
  const pathname = usePathname();

  if (pathname.startsWith('/users')) {
    return [
      { title: 'Administrator', href: '#' },
      { title: 'Users' },
    ];
  }
  if (pathname.startsWith('/roles')) {
    return [
      { title: 'Administrator', href: '#' },
      { title: 'Roles' },
    ];
  }
  if (pathname.startsWith('/permissions')) {
    return [
      { title: 'Administrator', href: '#' },
      { title: 'Permissions' },
    ];
  }
  if (pathname.startsWith('/audit-logs')) {
    return [
      { title: 'Administrator', href: '#' },
      { title: 'Audit logs' },
    ];
  }
  if (pathname.startsWith('/change-password')) {
    return [{ title: 'Thay đổi mật khẩu' }];
  }
  return [{ title: 'Dashboard' }];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const breadcrumbs = useBreadcrumbs();

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-12 shrink-0 items-center gap-2 border-b">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                {breadcrumbs.map((item, index) => (
                  <Fragment key={`${item.title}-${index}`}>
                    <BreadcrumbItem>
                      {index === breadcrumbs.length - 1 ? (
                        <BreadcrumbPage>{item.title}</BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink asChild>
                          <Link href={item.href ?? '#'}>{item.title}</Link>
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                    {index < breadcrumbs.length - 1 ? (
                      <BreadcrumbSeparator className="hidden md:block" />
                    ) : null}
                  </Fragment>
                ))}
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        <main className="flex flex-1 flex-col overflow-hidden bg-muted/30">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

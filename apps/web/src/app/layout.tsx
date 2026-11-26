import type { Metadata } from 'next';
import { connection } from 'next/server';
import './globals.css';
import { AuthProvider } from '@/components/auth-provider';
import { Toaster } from '@/components/ui/sonner';

export const metadata: Metadata = {
  title: 'Quản trị hệ thống',
  description: 'Hệ thống quản trị người dùng, vai trò và quyền',
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Nonce-based CSP requires every page to be rendered per request so Next can
  // attach the current nonce to framework/page scripts.
  await connection();

  return (
    <html lang="vi">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <AuthProvider>
          {children}
          <Toaster position="top-center" />
        </AuthProvider>
      </body>
    </html>
  );
}

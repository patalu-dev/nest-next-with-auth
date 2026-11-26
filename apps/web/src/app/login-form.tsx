'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/components/auth-provider';
import { ForceChangePasswordDialog } from '@/components/force-change-password-dialog';

function isSafeRedirect(target: string): boolean {
  return (
    target.startsWith('/') &&
    !target.startsWith('//') &&
    !target.startsWith('/\\') &&
    !target.includes(':') &&
    !target.includes('\\')
  );
}

export function LoginForm() {
  const router = useRouter();
  const { login, user, hydrated } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingPassword, setPendingPassword] = useState('');

  useEffect(() => {
    if (!hydrated) return;
    if (user && !user.mustChangePassword) {
      router.replace('/dashboard');
    }
  }, [hydrated, user, router]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!username || !password) {
      toast.error('Vui lòng nhập đầy đủ username và mật khẩu');
      return;
    }

    setLoading(true);
    try {
      const result = await login(username, password);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      if (result.user.mustChangePassword) {
        setPendingPassword(password);
        setPassword('');
        return;
      }

      const params = new URLSearchParams(window.location.search);
      let target = params.get('redirect') || '/dashboard';
      if (!isSafeRedirect(target)) target = '/dashboard';
      if (target === '/' || target === '/login' || target.startsWith('/?')) {
        target = '/dashboard';
      }
      router.replace(target);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Chào mừng trở lại</CardTitle>
          <CardDescription>Đăng nhập bằng tài khoản của bạn</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-6">
            <div className="grid gap-2">
              <Label htmlFor="username">Tài khoản</Label>
              <Input
                id="username"
                type="text"
                placeholder="Nhập tài khoản"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={loading}
                required
                autoComplete="username"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <Input
                id="password"
                type="password"
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={loading}
                required
                autoComplete="current-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ForceChangePasswordDialog
        open={!!user?.mustChangePassword}
        initialPassword={pendingPassword}
      />
    </>
  );
}

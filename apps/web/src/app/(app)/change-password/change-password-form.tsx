'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock } from 'lucide-react';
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
import { changePassword } from '@/lib/auth-actions';

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

export function ChangePasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại');
      return;
    }
    if (!PASSWORD_RULE.test(newPassword)) {
      toast.error(
        'Mật khẩu mới phải có ít nhất 8 ký tự gồm cả chữ, số và ký tự đặc biệt',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu nhập lại không khớp');
      return;
    }

    setLoading(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      toast.success(result.message || 'Mật khẩu đã được thay đổi thành công');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      router.push('/dashboard');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <h1 className="text-xl font-semibold">Thay đổi mật khẩu</h1>
      </div>

      <div className="mt-6 flex items-start justify-center">
        <Card className="w-full max-w-lg">
          <form onSubmit={submit}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5" />
                Đổi mật khẩu
              </CardTitle>
              <CardDescription>
                Nhập mật khẩu hiện tại và mật khẩu mới của bạn
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mt-6 grid gap-4">
                <PasswordInput
                  id="currentPassword"
                  label="Mật khẩu hiện tại"
                  placeholder="Nhập mật khẩu hiện tại"
                  value={currentPassword}
                  onChange={setCurrentPassword}
                  visible={showCurrent}
                  toggle={() => setShowCurrent((value) => !value)}
                />
                <PasswordInput
                  id="newPassword"
                  label="Mật khẩu mới"
                  placeholder="Nhập mật khẩu mới"
                  value={newPassword}
                  onChange={setNewPassword}
                  visible={showNew}
                  toggle={() => setShowNew((value) => !value)}
                />
                <PasswordInput
                  id="confirmPassword"
                  label="Xác nhận mật khẩu mới"
                  placeholder="Nhập lại mật khẩu mới"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  visible={showConfirm}
                  toggle={() => setShowConfirm((value) => !value)}
                />
              </div>
            </CardContent>
            <div className="mt-6 flex items-center justify-end gap-3 px-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push('/dashboard')}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Đang xử lý...' : 'Lưu mật khẩu'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

function PasswordInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  visible,
  toggle,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  toggle: () => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          onClick={toggle}
          tabIndex={-1}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

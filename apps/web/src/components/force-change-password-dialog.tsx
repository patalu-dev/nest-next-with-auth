'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from './auth-provider';
import { changePassword } from '@/lib/auth-actions';

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

export function ForceChangePasswordDialog({
  open,
  initialPassword = '',
}: {
  open: boolean;
  initialPassword?: string;
}) {
  const router = useRouter();
  const { logout: logoutFromContext } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setCurrentPassword(initialPassword);
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setError('');
  }, [open, initialPassword]);

  const validate = () => {
    if (!currentPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại');
      return false;
    }
    if (!PASSWORD_RULE.test(newPassword)) {
      setError('Mật khẩu mới tối thiểu 8 ký tự, gồm chữ, số và ký tự đặc biệt');
      return false;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp');
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!validate()) return;

    setLoading(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success('Đổi mật khẩu thành công, đang vào hệ thống...');
      router.replace('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await logoutFromContext();
      router.replace('/');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="sm:max-w-[440px]"
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Đổi mật khẩu lần đầu
          </DialogTitle>
          <DialogDescription>
            Tài khoản của bạn đang dùng mật khẩu mặc định hoặc vừa được quản trị
            viên đặt lại. Vui lòng đổi mật khẩu mới trước khi tiếp tục sử dụng hệ
            thống.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <PasswordField
            id="force-current-password"
            label="Mật khẩu hiện tại"
            placeholder="Nhập mật khẩu hiện tại"
            value={currentPassword}
            onChange={setCurrentPassword}
            visible={showCurrent}
            toggle={() => setShowCurrent((value) => !value)}
            disabled={loading}
          />
          <PasswordField
            id="force-new-password"
            label="Mật khẩu mới"
            placeholder="Tối thiểu 8 ký tự, gồm chữ, số, ký tự đặc biệt"
            value={newPassword}
            onChange={setNewPassword}
            visible={showNew}
            toggle={() => setShowNew((value) => !value)}
            disabled={loading}
          />
          <PasswordField
            id="force-confirm-password"
            label="Xác nhận mật khẩu mới"
            placeholder="Nhập lại mật khẩu mới"
            value={confirmPassword}
            onChange={setConfirmPassword}
            visible={showConfirm}
            toggle={() => setShowConfirm((value) => !value)}
            disabled={loading}
          />

          {error ? <p className="text-sm text-red-500">{error}</p> : null}

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={handleLogout}
            >
              Đăng xuất
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Đang xử lý...' : 'Đổi mật khẩu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PasswordField({
  id,
  label,
  placeholder,
  value,
  onChange,
  visible,
  toggle,
  disabled,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  toggle: () => void;
  disabled: boolean;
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
          disabled={disabled}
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

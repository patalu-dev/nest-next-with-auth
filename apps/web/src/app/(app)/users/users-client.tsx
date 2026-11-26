'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  FileSpreadsheet,
  Inbox,
  KeyRound,
  Loader2,
  Pencil,
  Power,
  RotateCcw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/page-header';
import { PaginationBar } from '@/components/pagination-bar';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { RoleMultiSelect } from '@/components/role-multi-select';
import { useAuth } from '@/components/auth-provider';
import { readError, request } from '@/lib/api';
import type { Paginated, Role } from '@/lib/types';

type UserRow = {
  id: number;
  name: string;
  username: string;
  email?: string | null;
  isActive: boolean;
  roles?: Role[];
  deletedAt?: string | null;
};

type Filters = {
  name: string;
  username: string;
  email: string;
  role: string[];
  status: string;
};

const EMPTY_FILTERS: Filters = {
  name: '',
  username: '',
  email: '',
  role: [],
  status: '',
};

function buildUserQuery(filters: Filters, showDeleted: boolean) {
  const params = new URLSearchParams();
  if (filters.name) params.set('name', filters.name);
  if (filters.username) params.set('username', filters.username);
  if (filters.email) params.set('email', filters.email);
  if (filters.role.length > 0) params.set('role', filters.role.join(','));
  if (filters.status) params.set('status', filters.status);
  if (showDeleted) params.set('showDeleted', 'true');
  return params;
}

export function UsersClient() {
  const { can } = useAuth();
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [data, setData] = useState<Paginated<UserRow>>({
    items: [],
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
  });
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'delete' | 'restore' | 'permanent' | 'status' | 'reset';
    user: UserRow;
  } | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildUserQuery(filters, showDeleted);
      params.set('page', String(page));
      params.set('limit', String(limit));
      const response = await request(`/users?${params.toString()}`);
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as Paginated<UserRow>;
      setData(result);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, showDeleted, page, limit]);

  const fetchRoles = useCallback(async () => {
    try {
      const response = await request('/roles?limit=100');
      if (!response.ok) return;
      const result = await response.json();
      setRoles(result.items || []);
    } catch {
      // role filter is optional
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    void fetchRoles();
  }, [fetchRoles]);

  const handleSearch = () => {
    setFilters({ ...draft, role: [...draft.role] });
    setPage(1);
  };

  const handleClear = () => {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const toggleRoleFilter = (roleName: string, checked: boolean) => {
    setDraft((current) => ({
      ...current,
      role: checked
        ? [...new Set([...current.role, roleName])]
        : current.role.filter((name) => name !== roleName),
    }));
  };

  const handleExport = async () => {
    const toastId = toast.loading('Đang chuẩn bị dữ liệu xuất...');
    try {
      const params = buildUserQuery(filters, showDeleted);
      const response = await request(`/users/export?${params.toString()}`);
      if (!response.ok) throw new Error('Không thể lấy dữ liệu xuất');
      const result = await response.json();
      const rows: UserRow[] = result.items || [];
      if (rows.length === 0) {
        toast.error('Không có dữ liệu để xuất', { id: toastId });
        return;
      }

      const csvCell = (value: unknown) => {
        let text = String(value ?? '');
        if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
      };

      const csvRows = [
        ['STT', 'Họ tên', 'Tài khoản', 'Email', 'Vai trò', 'Trạng thái'].join(','),
        ...rows.map((item, index) => {
          const roleNames = item.roles?.map((role) => role.name).join(', ') || '---';
          const status = showDeleted
            ? 'Đã xóa'
            : item.isActive
              ? 'Hoạt động'
              : 'Không hoạt động';
          return [
            index + 1,
            csvCell(item.name),
            csvCell(item.username),
            csvCell(item.email),
            csvCell(roleNames),
            csvCell(status),
          ].join(',');
        }),
      ];

      const blob = new Blob(['\ufeff' + csvRows.join('\n')], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Danh-sach-nguoi-dung-${new Date().toISOString().split('T')[0]}.csv`;
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Xuất file thành công', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Lỗi khi xuất file, vui lòng thử lại', {
        id: toastId,
      });
    }
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    const { type, user } = confirmAction;
    try {
      let response: Response;
      if (type === 'delete') {
        response = await request(`/users/${user.id}`, { method: 'DELETE' });
      } else if (type === 'permanent') {
        response = await request(`/users/${user.id}/permanent`, { method: 'DELETE' });
      } else if (type === 'restore') {
        response = await request(`/users/${user.id}/restore`, { method: 'POST' });
      } else if (type === 'status') {
        response = await request(`/users/${user.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !user.isActive }),
        });
      } else {
        response = await request(`/users/${user.id}/reset-password`, {
          method: 'POST',
        });
      }

      if (!response.ok) throw new Error(await readError(response));
      const payload = await response.json().catch(() => null);

      if (type === 'reset') {
        toast.success(payload?.message || 'Đã đặt lại mật khẩu');
      } else {
        toast.success('Thao tác thành công');
      }
      setConfirmAction(null);
      await fetchUsers();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const confirmCopy = useMemo(() => {
    if (!confirmAction) return null;
    const { type, user } = confirmAction;
    if (type === 'delete') {
      return {
        title: 'Xóa người dùng',
        description: `Bạn có chắc muốn xóa mềm tài khoản "${user.username}"? Tài khoản có thể được khôi phục sau.`,
        confirmText: 'Xóa',
        destructive: true,
      };
    }
    if (type === 'permanent') {
      return {
        title: 'Xóa vĩnh viễn',
        description: `Xóa vĩnh viễn tài khoản "${user.username}"? Hành động này không thể hoàn tác.`,
        confirmText: 'Xóa vĩnh viễn',
        destructive: true,
      };
    }
    if (type === 'restore') {
      return {
        title: 'Khôi phục người dùng',
        description: `Khôi phục tài khoản "${user.username}"?`,
        confirmText: 'Khôi phục',
        destructive: false,
      };
    }
    if (type === 'status') {
      return {
        title: user.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản',
        description: user.isActive
          ? `Khóa tài khoản "${user.username}"? Người dùng sẽ bị đăng xuất.`
          : `Mở khóa tài khoản "${user.username}"?`,
        confirmText: user.isActive ? 'Khóa' : 'Mở khóa',
        destructive: user.isActive,
      };
    }
    return {
      title: 'Đặt lại mật khẩu',
      description: `Đặt lại mật khẩu của "${user.username}" về mặc định (123456)? Người dùng phải đổi khi đăng nhập.`,
      confirmText: 'Đặt lại',
      destructive: false,
    };
  }, [confirmAction]);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-3">
      <PageHeader
        icon={<User className="h-4 w-4" />}
        title="Quản lý tài khoản"
        description="Danh sách người dùng hiện tại"
        actions={
          <>
            <div className="mr-2 flex rounded-lg border border-gray-200 bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setShowDeleted(false);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1 text-sm font-medium transition-all ${
                  !showDeleted
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Người dùng
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeleted(true);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1 text-sm font-medium transition-all ${
                  showDeleted
                    ? 'bg-white text-red-600 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Đã xóa
              </button>
            </div>
            {can('create', 'User') ? (
              <Button onClick={() => setCreateOpen(true)}>Thêm mới</Button>
            ) : null}
          </>
        }
      />

      <Card className="rounded-lg">
        <CardContent>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-name">Họ tên</Label>
              <Input
                id="filter-name"
                value={draft.name}
                placeholder="Họ tên"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, name: event.target.value }))
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-username">Tài khoản</Label>
              <Input
                id="filter-username"
                value={draft.username}
                placeholder="Nhập tài khoản"
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    username: event.target.value,
                  }))
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-email">Email</Label>
              <Input
                id="filter-email"
                value={draft.email}
                placeholder="Nhập email"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, email: event.target.value }))
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Vai trò</Label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="h-auto min-h-9 w-full justify-between py-1 font-normal"
                  >
                    {draft.role.length === 0 ? (
                      <span className="text-muted-foreground">Chọn vai trò</span>
                    ) : (
                      <div className="flex flex-wrap gap-1 text-left">
                        {draft.role.map((roleName) => (
                          <Badge
                            key={roleName}
                            variant="secondary"
                            className="font-normal"
                          >
                            {roleName}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="start">
                  <DropdownMenuLabel>Vai trò</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {roles.length === 0 ? (
                    <DropdownMenuItem disabled>Chưa có vai trò</DropdownMenuItem>
                  ) : (
                    roles.map((role) => (
                      <DropdownMenuCheckboxItem
                        key={role.id}
                        className="pl-2 pr-8 [&>span:first-child]:left-auto [&>span:first-child]:right-2"
                        checked={draft.role.includes(role.name)}
                        onSelect={(event) => event.preventDefault()}
                        onCheckedChange={(checked) =>
                          toggleRoleFilter(role.name, checked === true)
                        }
                      >
                        {role.name}
                      </DropdownMenuCheckboxItem>
                    ))
                  )}
                  {roles.length > 0 ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        disabled={draft.role.length === 0}
                        onSelect={(event) => {
                          event.preventDefault();
                          setDraft((current) => ({ ...current, role: [] }));
                        }}
                      >
                        Bỏ chọn tất cả
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="flex flex-col gap-2">
              <Label>Trạng thái</Label>
              <Select
                value={draft.status || 'all'}
                onValueChange={(value) =>
                  setDraft((current) => ({
                    ...current,
                    status: value === 'all' ? '' : value,
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Chọn trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  <SelectItem value="active">Hoạt động</SelectItem>
                  <SelectItem value="inactive">Không hoạt động</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={handleSearch} disabled={loading}>
              Tìm kiếm
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={handleClear}
              disabled={loading}
              aria-label="Xóa bộ lọc"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-center">STT</TableHead>
              <TableHead>Họ tên</TableHead>
              <TableHead>Tài khoản</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Quyền hạn</TableHead>
              {!showDeleted ? <TableHead>Trạng thái</TableHead> : null}
              <TableHead>Hành động</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={showDeleted ? 6 : 7} className="py-10 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                    <span className="text-sm text-gray-400">Đang tải dữ liệu...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={showDeleted ? 6 : 7} className="py-12 text-center">
                  <div className="flex flex-col items-center">
                    <Inbox className="mb-4 h-12 w-12 text-gray-300" />
                    <p className="text-base text-gray-400">
                      Không có dữ liệu để hiển thị
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((user, index) => (
                <TableRow key={user.id} className="hover:bg-gray-50">
                  <TableCell className="text-center">
                    {(data.page - 1) * data.limit + index + 1}
                  </TableCell>
                  <TableCell>{user.name}</TableCell>
                  <TableCell>{user.username}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    {user.roles && user.roles.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {user.roles.map((role) => (
                          <Badge key={role.id} variant="secondary">
                            {role.name}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <span>Chưa gán</span>
                    )}
                  </TableCell>
                  {!showDeleted ? (
                    <TableCell>
                      <span className={user.isActive ? 'text-green-600' : 'text-red-600'}>
                        {user.isActive ? 'Hoạt động' : 'Khóa'}
                      </span>
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <div className="flex gap-1">
                      {!showDeleted ? (
                        <>
                          {can('update', 'User') ? (
                            <>
                              <Button
                                variant="outline"
                                size="icon-sm"
                                title="Khóa/Mở khóa"
                                onClick={() =>
                                  setConfirmAction({ type: 'status', user })
                                }
                              >
                                <Power className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="icon-sm"
                                title="Đặt lại mật khẩu"
                                onClick={() =>
                                  setConfirmAction({ type: 'reset', user })
                                }
                              >
                                <KeyRound className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="icon-sm"
                                title="Cập nhật"
                                onClick={() => setEditTarget(user)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </>
                          ) : null}
                          {can('delete', 'User') ? (
                            <Button
                              variant="outline"
                              size="icon-sm"
                              title="Xóa"
                              onClick={() => setConfirmAction({ type: 'delete', user })}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          ) : null}
                        </>
                      ) : (
                        <>
                          {can('update', 'User') ? (
                            <Button
                              variant="outline"
                              size="icon-sm"
                              title="Khôi phục"
                              onClick={() => setConfirmAction({ type: 'restore', user })}
                            >
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          ) : null}
                          {can('delete', 'User') ? (
                            <Button
                              variant="outline"
                              size="icon-sm"
                              title="Xóa vĩnh viễn"
                              onClick={() =>
                                setConfirmAction({ type: 'permanent', user })
                              }
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          ) : null}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <PaginationBar
        page={data.page}
        limit={data.limit}
        total={data.total}
        totalPages={data.totalPages}
        loading={loading}
        onPageChange={setPage}
        extra={
          <Button variant="outline" size="icon-sm" disabled={loading} onClick={handleExport}>
            <FileSpreadsheet className="h-4 w-4 text-green-600" />
          </Button>
        }
      />

      <CreateUserDialog
        open={createOpen}
        roles={roles}
        onOpenChange={setCreateOpen}
        onSuccess={fetchUsers}
      />
      <EditUserDialog
        user={editTarget}
        roles={roles}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        onSuccess={fetchUsers}
      />
      {confirmCopy ? (
        <ConfirmDialog
          open={!!confirmAction}
          onOpenChange={(open) => {
            if (!open) setConfirmAction(null);
          }}
          title={confirmCopy.title}
          description={confirmCopy.description}
          confirmText={confirmCopy.confirmText}
          destructive={confirmCopy.destructive}
          onConfirm={handleConfirm}
        />
      ) : null}
    </div>
  );
}

function CreateUserDialog({
  open,
  roles,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  roles: Role[];
  onOpenChange: (open: boolean) => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [roleIds, setRoleIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const rolesRef = useRef(roles);

  useEffect(() => {
    rolesRef.current = roles;
  }, [roles]);

  useEffect(() => {
    if (!open) return;
    setName('');
    setUsername('');
    setEmail('');
    const defaultRole = rolesRef.current.find((role) => role.name === 'user');
    setRoleIds(defaultRole ? [defaultRole.id] : []);
  }, [open]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name || !username) {
      toast.error('Vui lòng nhập họ tên và username');
      return;
    }
    if (roleIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất một vai trò');
      return;
    }

    setLoading(true);
    try {
      const response = await request('/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          username,
          email: email || null,
          isActive: true,
          roleIds,
        }),
      });
      if (!response.ok) throw new Error(await readError(response));
      toast.success('Thêm mới thành công');
      onOpenChange(false);
      await onSuccess();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm người dùng</DialogTitle>
          <DialogDescription>
            Nhập thông tin chi tiết cho người dùng mới. Mật khẩu mặc định là
            123456 và phải đổi ở lần đăng nhập đầu.
          </DialogDescription>
        </DialogHeader>
        <form className="mt-3 grid gap-4" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="create-name">
              Họ tên <span className="text-red-500">*</span>
            </Label>
            <Input
              id="create-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nhập họ tên"
              disabled={loading}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="create-username">
              Username <span className="text-red-500">*</span>
            </Label>
            <Input
              id="create-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Nhập username"
              disabled={loading}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="create-email">Email</Label>
            <Input
              id="create-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Nhập email"
              disabled={loading}
            />
          </div>
          <div className="grid gap-2">
            <Label>
              Quyền hạn <span className="text-red-500">*</span>
            </Label>
            <RoleMultiSelect
              roles={roles}
              value={roleIds}
              onChange={setRoleIds}
              disabled={loading}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading}>
              {loading ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({
  user,
  roles,
  onOpenChange,
  onSuccess,
}: {
  user: UserRow | null;
  roles: Role[];
  onOpenChange: (open: boolean) => void;
  onSuccess: () => Promise<void> | void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleIds, setRoleIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email || '');
    setRoleIds(user.roles?.map((role) => role.id) || []);
  }, [user]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (!name) {
      toast.error('Họ tên không được để trống');
      return;
    }
    if (roleIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất một vai trò');
      return;
    }

    setLoading(true);
    try {
      const response = await request(`/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: email || null, roleIds }),
      });
      if (!response.ok) throw new Error(await readError(response));
      toast.success('Cập nhật thành công');
      onOpenChange(false);
      await onSuccess();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={!!user} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cập nhật người dùng</DialogTitle>
          <DialogDescription>Cập nhật thông tin người dùng.</DialogDescription>
        </DialogHeader>
        <form className="mt-3 grid gap-4" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="edit-name">
              Họ tên <span className="text-red-500">*</span>
            </Label>
            <Input
              id="edit-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nhập họ tên"
              disabled={loading}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-email">Email</Label>
            <Input
              id="edit-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Nhập email"
              disabled={loading}
            />
          </div>
          <div className="grid gap-2">
            <Label>
              Quyền hạn <span className="text-red-500">*</span>
            </Label>
            <RoleMultiSelect
              roles={roles}
              value={roleIds}
              onChange={setRoleIds}
              disabled={loading}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading}>
              {loading ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Inbox,
  Loader2,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserKey,
} from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/page-header';
import { PaginationBar } from '@/components/pagination-bar';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useAuth } from '@/components/auth-provider';
import { readError, request } from '@/lib/api';
import type { Paginated, Permission, Role } from '@/lib/types';

export function RolesClient() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [data, setData] = useState<Paginated<Role>>({
    items: [],
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Role | null>(null);
  const [syncTarget, setSyncTarget] = useState<Role | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const fetchRoles = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('name', debouncedSearch);
      params.set('page', String(page));
      params.set('limit', String(limit));
      const response = await request(`/roles?${params.toString()}`);
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as Paginated<Role>;
      setData(result);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page, limit]);

  useEffect(() => {
    void fetchRoles();
  }, [fetchRoles, reloadKey]);

  const refresh = () => setReloadKey((value) => value + 1);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const response = await request(`/roles/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(await readError(response));
      toast.success('Xóa vai trò thành công');
      setDeleteTarget(null);
      refresh();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-3">
      <PageHeader
        icon={<UserKey className="h-4 w-4" />}
        title="Quản lý Roles"
        description="Danh sách roles hiện tại"
        actions={
          <>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm kiếm theo tên..."
                className="h-9 bg-white pl-8 shadow-none"
              />
            </div>
            {can('create', 'Role') ? (
              <Button onClick={() => setCreateOpen(true)}>Thêm mới</Button>
            ) : null}
          </>
        }
      />

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-center">STT</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead>Hành động</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                    <span className="text-sm text-gray-400">Đang tải dữ liệu...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center">
                  <div className="flex flex-col items-center">
                    <Inbox className="mb-4 h-12 w-12 text-gray-300" />
                    <p className="text-base text-gray-400">
                      Không có dữ liệu để hiển thị
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((role, index) => (
                <TableRow key={role.id} className="hover:bg-gray-50">
                  <TableCell className="text-center">
                    {(data.page - 1) * data.limit + index + 1}
                  </TableCell>
                  <TableCell className="font-medium">{role.name}</TableCell>
                  <TableCell>{role.description}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {role.permissions?.length ?? 0} quyền
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {can('update', 'Role') ? (
                        <>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            title="Gán quyền"
                            onClick={() => setSyncTarget(role)}
                          >
                            <ShieldCheck className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            title="Cập nhật"
                            onClick={() => setEditTarget(role)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </>
                      ) : null}
                      {can('delete', 'Role') ? (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          title="Xóa"
                          onClick={() => setDeleteTarget(role)}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      ) : null}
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
      />

      <RoleFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={refresh}
      />
      <RoleFormDialog
        role={editTarget}
        open={!!editTarget}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        onSuccess={refresh}
      />
      <SyncPermissionsDialog
        role={syncTarget}
        onOpenChange={(open) => {
          if (!open) setSyncTarget(null);
        }}
        onSuccess={refresh}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Xóa vai trò"
        description={`Bạn có chắc muốn xóa vai trò "${deleteTarget?.name ?? ''}"? Hành động này không thể hoàn tác.`}
        confirmText="Xóa"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}

function RoleFormDialog({
  role,
  open,
  onOpenChange,
  onSuccess,
}: {
  role?: Role | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const isEdit = !!role;

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? '');
    setDescription(role?.description ?? '');
  }, [open, role]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Tên role không được để trống');
      return;
    }

    setLoading(true);
    try {
      const response = await request(isEdit ? `/roles/${role!.id}` : '/roles', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
        }),
      });
      if (!response.ok) throw new Error(await readError(response));
      toast.success(isEdit ? 'Cập nhật role thành công' : 'Thêm role thành công');
      onOpenChange(false);
      onSuccess();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Cập nhật Role' : 'Thêm Role mới'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Cập nhật tên và mô tả của role.'
              : 'Nhập thông tin cho role mới của bạn tại đây. Nhấn lưu khi hoàn tất.'}
          </DialogDescription>
        </DialogHeader>
        <form className="mt-3 grid gap-4" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="role-name">
              Tên Role <span className="text-red-500">*</span>
            </Label>
            <Input
              id="role-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ví dụ: admin, editor..."
              disabled={loading}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="role-description">Mô tả</Label>
            <Input
              id="role-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Nhập mô tả ngắn gọn"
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

function SyncPermissionsDialog({
  role,
  onOpenChange,
  onSuccess,
}: {
  role: Role | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);

  useEffect(() => {
    if (!role) return;
    setSelected(role.permissions?.map((permission) => permission.id!).filter(Boolean) ?? []);
    setFetching(true);
    void (async () => {
      try {
        const response = await request('/permissions?limit=100');
        if (!response.ok) return;
        const result = await response.json();
        setPermissions(result.items || []);
      } finally {
        setFetching(false);
      }
    })();
  }, [role]);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, Permission[]>();
    for (const permission of permissions) {
      const key = permission.subject || 'Khác';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(permission);
    }

    const preferredOrder = ['all', 'User', 'Role', 'Permission'];
    return Array.from(groups.entries()).sort(([left], [right]) => {
      const leftIndex = preferredOrder.indexOf(left);
      const rightIndex = preferredOrder.indexOf(right);
      if (leftIndex !== -1 || rightIndex !== -1) {
        if (leftIndex === -1) return 1;
        if (rightIndex === -1) return -1;
        return leftIndex - rightIndex;
      }
      return left.localeCompare(right);
    });
  }, [permissions]);

  const toggle = (id: number, checked: boolean) => {
    setSelected((current) =>
      checked ? [...new Set([...current, id])] : current.filter((item) => item !== id),
    );
  };

  const submit = async () => {
    if (!role) return;
    setLoading(true);
    try {
      const response = await request(`/roles/${role.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissionIds: selected }),
      });
      if (!response.ok) throw new Error(await readError(response));
      toast.success('Cập nhật quyền thành công');
      onOpenChange(false);
      onSuccess();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={!!role} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[900px]">
        <DialogHeader>
          <DialogTitle>Gán quyền cho role</DialogTitle>
          <DialogDescription>
            Chọn các permission cho role <strong>{role?.name}</strong>.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto pr-1">
          {fetching ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {groupedPermissions.map(([subject, grouped]) => (
                <div key={subject} className="overflow-hidden rounded-lg border">
                  <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-2">
                    <span className="text-sm font-semibold">{subject}</span>
                    <Badge variant="outline">{grouped.length}</Badge>
                  </div>
                  <div className="grid gap-x-4 gap-y-4 p-3 sm:grid-cols-2">
                    {grouped.map((permission) => (
                      <div key={permission.id} className="flex min-w-0 items-start gap-4">
                        <Checkbox
                          id={`perm-${permission.id}`}
                          checked={selected.includes(permission.id!)}
                          onCheckedChange={(checked) =>
                            toggle(permission.id!, checked === true)
                          }
                        />
                        <Label
                          htmlFor={`perm-${permission.id}`}
                          className="min-w-0 flex-1 cursor-pointer font-normal"
                        >
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">
                              {permission.name ||
                                `${permission.action}:${permission.subject}`}
                            </span>
                            {permission.inverted ? (
                              <Badge variant="destructive">Cấm</Badge>
                            ) : null}
                          </span>
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Hủy
          </Button>
          <Button onClick={submit} disabled={loading || fetching}>
            {loading ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

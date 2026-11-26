'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookKey, Inbox, Loader2, Pencil, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Switch } from '@/components/ui/switch';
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
import type { Paginated, Permission } from '@/lib/types';

const ACTION_OPTIONS = ['manage', 'create', 'read', 'update', 'delete', 'view'];
const SUBJECT_OPTIONS = ['all', 'User', 'Role', 'Permission'];

export function PermissionsClient() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [data, setData] = useState<Paginated<Permission>>({
    items: [],
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Permission | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Permission | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const fetchPermissions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      params.set('page', String(page));
      params.set('limit', String(limit));
      const response = await request(`/permissions?${params.toString()}`);
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as Paginated<Permission>;
      setData(result);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page, limit]);

  useEffect(() => {
    void fetchPermissions();
  }, [fetchPermissions, reloadKey]);

  const refresh = () => setReloadKey((value) => value + 1);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const response = await request(`/permissions/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(await readError(response));
      toast.success('Xóa permission thành công');
      setDeleteTarget(null);
      refresh();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-3">
      <PageHeader
        icon={<BookKey className="h-4 w-4" />}
        title="Quản lý Permissions"
        description="Danh sách permissions hiện tại"
        actions={
          <>
            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm kiếm tên, subject..."
                className="h-9 bg-white pl-8 shadow-none"
              />
            </div>
            {can('create', 'Permission') ? (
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
              <TableHead>Tên hiển thị</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-center">Loại</TableHead>
              <TableHead className="text-center">Conditions</TableHead>
              <TableHead>Hành động</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                    <span className="text-sm text-gray-400">Đang tải dữ liệu...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-12 text-center">
                  <div className="flex flex-col items-center">
                    <Inbox className="mb-4 h-12 w-12 text-gray-300" />
                    <p className="text-base text-gray-400">
                      Không có dữ liệu để hiển thị
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((permission, index) => (
                <TableRow key={permission.id} className="hover:bg-gray-50">
                  <TableCell className="text-center">
                    {(data.page - 1) * data.limit + index + 1}
                  </TableCell>
                  <TableCell>{permission.name || '-'}</TableCell>
                  <TableCell>
                    <code className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700">
                      {permission.action}
                    </code>
                  </TableCell>
                  <TableCell>
                    <code className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700">
                      {permission.subject}
                    </code>
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate" title={permission.description ?? ''}>
                    {permission.description || '-'}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant={permission.inverted ? 'destructive' : 'outline'}>
                      {permission.inverted ? 'Không được phép' : 'Được phép'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    {permission.conditions ? (
                      <span className="inline-flex rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-700/10">
                        JSON
                      </span>
                    ) : (
                      <span className="font-mono text-gray-300">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {can('update', 'Permission') ? (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          title="Cập nhật"
                          onClick={() => setEditTarget(permission)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      ) : null}
                      {can('delete', 'Permission') ? (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          title="Xóa"
                          onClick={() => setDeleteTarget(permission)}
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

      <PermissionFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={refresh}
      />
      <PermissionFormDialog
        permission={editTarget}
        open={!!editTarget}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        onSuccess={refresh}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Xóa permission"
        description={`Bạn có chắc muốn xóa permission "${deleteTarget?.name ?? deleteTarget?.action}"?`}
        confirmText="Xóa"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}

function PermissionFormDialog({
  permission,
  open,
  onOpenChange,
  onSuccess,
}: {
  permission?: Permission | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState('');
  const [action, setAction] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [inverted, setInverted] = useState(false);
  const [actionOptions, setActionOptions] = useState(ACTION_OPTIONS);
  const [subjectOptions, setSubjectOptions] = useState(SUBJECT_OPTIONS);
  const [loading, setLoading] = useState(false);
  const isEdit = !!permission;

  useEffect(() => {
    if (!open) return;
    setName(permission?.name ?? '');
    setAction(permission?.action ?? '');
    setSubject(permission?.subject ?? '');
    setDescription(permission?.description ?? '');
    setInverted(permission?.inverted ?? false);

    void (async () => {
      try {
        const [actionsRes, subjectsRes] = await Promise.all([
          request('/permissions/actions'),
          request('/permissions/subjects'),
        ]);
        if (actionsRes.ok) {
          const actions = await actionsRes.json();
          if (Array.isArray(actions)) {
            setActionOptions(Array.from(new Set([...ACTION_OPTIONS, ...actions])));
          }
        }
        if (subjectsRes.ok) {
          const subjects = await subjectsRes.json();
          if (Array.isArray(subjects)) {
            setSubjectOptions(Array.from(new Set([...SUBJECT_OPTIONS, ...subjects])));
          }
        }
      } catch {
        // keep defaults
      }
    })();
  }, [open, permission]);

  const selectedActions = action
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const toggleAction = (option: string, checked: boolean) => {
    const next = checked
      ? [...new Set([...selectedActions, option])]
      : selectedActions.filter((item) => item !== option);
    setAction(next.join(','));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Tên permission không được để trống');
      return;
    }
    if (!action) {
      toast.error('Action không được để trống');
      return;
    }
    if (!subject.trim()) {
      toast.error('Subject không được để trống');
      return;
    }

    setLoading(true);
    try {
      const response = await request(
        isEdit ? `/permissions/${permission!.id}` : '/permissions',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            action,
            subject: subject.trim(),
            description: description.trim() || null,
            inverted,
          }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      toast.success(
        isEdit ? 'Cập nhật permission thành công' : 'Thêm permission thành công',
      );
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
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? 'Cập nhật Permission' : 'Thêm Permission'}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Cập nhật thông tin permission.'
              : 'Tạo permission mới để gán vào role.'}
          </DialogDescription>
        </DialogHeader>
        <form className="mt-3 max-h-[70vh] space-y-4 overflow-y-auto px-1" onSubmit={submit}>
          <div className="grid gap-2">
            <Label>
              Tên hiển thị <span className="text-red-500">*</span>
            </Label>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="VD: Tạo người dùng"
              disabled={loading}
            />
          </div>

          <div className="grid gap-2">
            <Label>Mô tả</Label>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="VD: Tạo người dùng mới"
              disabled={loading}
            />
          </div>

          <div className="grid gap-2">
            <Label>
              Subject <span className="text-red-500">*</span>
            </Label>
            <Select value={subject} onValueChange={setSubject} disabled={loading}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Chọn subject" />
              </SelectTrigger>
              <SelectContent>
                {subjectOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2 rounded-md border bg-gray-50/30 p-3">
            <Label className="mb-1 font-medium">
              Hành động (Actions) <span className="text-red-500">*</span>
            </Label>
            <div className="grid grid-cols-2 gap-3">
              {actionOptions.map((option) => (
                <div key={option} className="flex items-center gap-2">
                  <Checkbox
                    id={`action-${option}`}
                    checked={selectedActions.includes(option)}
                    disabled={loading}
                    onCheckedChange={(checked) =>
                      toggleAction(option, checked === true)
                    }
                  />
                  <Label
                    htmlFor={`action-${option}`}
                    className="cursor-pointer text-sm font-normal"
                  >
                    {option}
                  </Label>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/30 p-3">
            <div className="flex-1 space-y-0.5">
              <Label htmlFor="inverted-mode" className="cursor-pointer font-bold text-amber-900">
                Chế độ cấm (Inverted)
              </Label>
              <p className="text-[13px] text-amber-700">
                Bật để tạo quyền &quot;KHÔNG ĐƯỢC PHÉP&quot;. Trạng thái:{' '}
                <span className="font-bold underline">
                  {inverted ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                </span>
              </p>
            </div>
            <Switch
              id="inverted-mode"
              checked={inverted}
              onCheckedChange={setInverted}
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

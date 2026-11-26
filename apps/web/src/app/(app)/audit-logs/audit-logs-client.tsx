'use client';

import { useCallback, useEffect, useState } from 'react';
import { Eye, Inbox, Loader2, ScrollText, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { PageHeader } from '@/components/page-header';
import { PaginationBar } from '@/components/pagination-bar';
import { AuditDetailView } from '@/components/audit-detail-view';
import { readError, request } from '@/lib/api';
import { formatDateTime } from '@/lib/date-format';
import type { AuditLog, Paginated } from '@/lib/types';

type AuditFilters = {
  action: string;
  subject: string;
  actor: string;
  details: string;
};

const EMPTY_FILTERS: AuditFilters = {
  action: '',
  subject: '',
  actor: '',
  details: '',
};

const SUBJECT_OPTIONS = ['Auth', 'User', 'Role', 'Permission'];

const DETAIL_HINTS: Record<string, string> = {
  Auth: 'Tìm theo lý do...',
  User: 'Tìm theo username...',
  Role: 'Tìm theo tên vai trò...',
  Permission: 'Tìm theo tên/action/subject...',
};

function formatDate(value: string) {
  return formatDateTime(value) ?? value;
}

function summarizeDetails(details: unknown) {
  if (details === null || details === undefined) return '-';
  try {
    const text = JSON.stringify(details);
    return text.length > 60 ? `${text.slice(0, 60)}...` : text;
  } catch {
    return String(details);
  }
}

export function AuditLogsClient() {
  const [draft, setDraft] = useState<AuditFilters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<AuditFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [data, setData] = useState<Paginated<AuditLog>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [detailTarget, setDetailTarget] = useState<AuditLog | null>(null);
  const [detailView, setDetailView] = useState<'formatted' | 'json'>('formatted');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.action) params.set('action', filters.action);
      if (filters.subject) params.set('subject', filters.subject);
      if (filters.actor) params.set('actor', filters.actor);
      if (filters.details) params.set('details', filters.details);
      params.set('page', String(page));
      params.set('limit', String(limit));

      const response = await request(`/audit-logs?${params.toString()}`);
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as Paginated<AuditLog>;
      setData(result);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, page, limit]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    setDetailView('formatted');
  }, [detailTarget]);

  const handleSearch = () => {
    if (draft.details.trim() && !draft.subject) {
      toast.error('Vui lòng chọn đối tượng trước khi tìm theo chi tiết');
      return;
    }
    setFilters({ ...draft });
    setPage(1);
  };

  const handleClear = () => {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-3">
      <PageHeader
        icon={<ScrollText className="h-4 w-4" />}
        title="Audit logs"
        description="Lịch sử hành động trên hệ thống"
      />

      <Card className="rounded-lg">
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="audit-actor">Người thực hiện</Label>
              <Input
                id="audit-actor"
                value={draft.actor}
                placeholder="Username"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, actor: event.target.value }))
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="audit-action">Hành động</Label>
              <Input
                id="audit-action"
                value={draft.action}
                placeholder="login, create, update..."
                onChange={(event) =>
                  setDraft((current) => ({ ...current, action: event.target.value }))
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Đối tượng</Label>
              <Select
                value={draft.subject || 'all'}
                onValueChange={(value) =>
                  setDraft((current) => ({
                    ...current,
                    subject: value === 'all' ? '' : value,
                    details: value === 'all' ? '' : current.details,
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Chọn đối tượng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {SUBJECT_OPTIONS.map((subject) => (
                    <SelectItem key={subject} value={subject}>
                      {subject}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="audit-details">Chi tiết</Label>
              <Input
                id="audit-details"
                value={draft.details}
                placeholder={
                  draft.subject
                    ? DETAIL_HINTS[draft.subject] ?? 'Tìm trong chi tiết...'
                    : 'Chọn đối tượng trước'
                }
                disabled={!draft.subject}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    details: event.target.value,
                  }))
                }
              />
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

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-center">STT</TableHead>
              <TableHead>Thời gian</TableHead>
              <TableHead>Người thực hiện</TableHead>
              <TableHead>Hành động</TableHead>
              <TableHead>Đối tượng</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Kết quả</TableHead>
              <TableHead>IP</TableHead>
              <TableHead>Chi tiết</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} className="py-10 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                    <span className="text-sm text-gray-400">Đang tải dữ liệu...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-12 text-center">
                  <div className="flex flex-col items-center">
                    <Inbox className="mb-4 h-12 w-12 text-gray-300" />
                    <p className="text-base text-gray-400">
                      Không có dữ liệu để hiển thị
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((log, index) => (
                <TableRow key={log.id} className="hover:bg-gray-50">
                  <TableCell className="text-center">
                    {(data.page - 1) * data.limit + index + 1}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(log.createdAt)}
                  </TableCell>
                  <TableCell>{log.actorUsername || '-'}</TableCell>
                  <TableCell>
                    <code className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700">
                      {log.action}
                    </code>
                  </TableCell>
                  <TableCell>{log.subject}</TableCell>
                  <TableCell className="max-w-[140px] truncate" title={log.targetId ?? ''}>
                    {log.targetId || '-'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={log.success ? 'outline' : 'destructive'}>
                      {log.success ? 'Thành công' : 'Thất bại'}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{log.ip || '-'}</TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      title={summarizeDetails(log.details)}
                      disabled={log.details === null || log.details === undefined}
                      onClick={() => setDetailTarget(log)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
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

      <Dialog
        open={!!detailTarget}
        onOpenChange={(open) => {
          if (!open) setDetailTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>Chi tiết audit log #{detailTarget?.id}</DialogTitle>
            <DialogDescription>
              {detailTarget?.action} trên {detailTarget?.subject}
            </DialogDescription>
          </DialogHeader>

          <div className="flex w-fit rounded-lg border border-gray-200 bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setDetailView('formatted')}
              className={`rounded-md px-3 py-1 text-sm font-medium transition-all ${
                detailView === 'formatted'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Chi tiết
            </button>
            <button
              type="button"
              onClick={() => setDetailView('json')}
              className={`rounded-md px-3 py-1 text-sm font-medium transition-all ${
                detailView === 'json'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              JSON gốc
            </button>
          </div>

          <div className="max-h-[60vh] overflow-auto">
            {detailView === 'formatted' ? (
              <AuditDetailView details={detailTarget?.details} />
            ) : (
              <pre className="overflow-auto rounded-md bg-muted p-3 text-xs break-all whitespace-pre-wrap">
                {JSON.stringify(detailTarget?.details, null, 2)}
              </pre>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

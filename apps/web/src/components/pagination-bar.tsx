import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

function getDisplayedPages(totalPages: number, current: number) {
  const pages: (number | string)[] = [];
  if (totalPages <= 6) {
    for (let i = 1; i <= totalPages; i += 1) pages.push(i);
    return pages;
  }
  if (current <= 3) {
    pages.push(1, 2, 3, 4, '...', totalPages);
  } else if (current >= totalPages - 2) {
    pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
  } else {
    pages.push(1, '...', current - 1, current, current + 1, '...', totalPages);
  }
  return pages;
}

export function PaginationBar({
  page,
  limit,
  total,
  totalPages,
  loading,
  onPageChange,
  extra,
}: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  extra?: ReactNode;
}) {
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = total === 0 ? 0 : Math.min(page * limit, total);

  return (
    <div className="flex flex-col items-center justify-between gap-3 px-2 md:flex-row">
      <div className="text-sm text-gray-500">
        Hiển thị từ {from}-{to} / {total} kết quả
      </div>
      <div className="flex items-center gap-2">
        {extra}
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="mr-1 h-4 w-4" /> Trước
        </Button>
        <div className="flex items-center gap-1">
          {getDisplayedPages(totalPages, page).map((item, index) =>
            typeof item === 'number' ? (
              <Button
                key={`${item}-${index}`}
                size="icon-sm"
                variant={item === page ? 'outline' : 'ghost'}
                disabled={loading}
                onClick={() => onPageChange(item)}
              >
                {item}
              </Button>
            ) : (
              <span key={`dots-${index}`} className="px-2 text-gray-400">
                ...
              </span>
            ),
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages || loading}
          onClick={() => onPageChange(page + 1)}
        >
          Sau <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

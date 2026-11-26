import { Badge } from '@/components/ui/badge';
import {
  formatAuditLabel,
  formatAuditValue,
  isPlainObject,
  sortAuditEntries,
} from '@/lib/audit-details';

function AuditValue({
  fieldKey,
  value,
}: {
  fieldKey?: string;
  value: unknown;
}) {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground">—</span>;
  }

  if (typeof value === 'boolean') {
    return (
      <Badge variant={value ? 'default' : 'secondary'}>
        {value ? 'Có' : 'Không'}
      </Badge>
    );
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-muted-foreground">Không có</span>;
    }

    if (fieldKey === 'roles') {
      const roleNames = value
        .map((item) =>
          isPlainObject(item)
            ? String(item.name ?? item.id ?? '')
            : String(item),
        )
        .filter(Boolean);

      return (
        <span>
          {roleNames.map((roleName, index) => (
            <Badge
              key={roleName}
              variant="outline"
              className={index > 0 ? 'ml-1' : undefined}
            >
              {roleName}
            </Badge>
          ))}
        </span>
      );
    }

    const hasComplexItems = value.some(
      (item) => isPlainObject(item) || Array.isArray(item),
    );

    if (hasComplexItems) {
      return (
        <div className="grid gap-1">
          {value.map((item, index) => (
            <div key={index}>
              <AuditValue value={item} />
            </div>
          ))}
        </div>
      );
    }

    return (
      <span>
        {value.map((item, index) => (
          <Badge
            key={index}
            variant="outline"
            className={index > 0 ? 'ml-1' : undefined}
          >
            {formatAuditValue(fieldKey ?? '', item) ?? String(item)}
          </Badge>
        ))}
      </span>
    );
  }

  if (isPlainObject(value)) {
    return <AuditObject value={value} />;
  }

  const text = formatAuditValue(fieldKey ?? '', value);
  return <span className="break-all">{text ?? String(value)}</span>;
}

function AuditObject({ value }: { value: Record<string, unknown> }) {
  const entries = sortAuditEntries(Object.entries(value));
  if (entries.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div className="grid gap-2 rounded-md border bg-muted/20 p-3">
      {entries.map(([key, nestedValue]) => (
        <div
          key={key}
          className="grid gap-1 sm:grid-cols-[160px_1fr] sm:items-start"
        >
          <span
            title={formatAuditLabel(key)}
            className="break-all font-mono text-xs font-medium text-muted-foreground"
          >
            {key}
          </span>
          <div className="min-w-0 text-sm">
            <AuditValue fieldKey={key} value={nestedValue} />
          </div>
        </div>
      ))}
    </div>
  );
}

function AuditChanges({ changes }: { changes: Record<string, unknown> }) {
  const entries = Object.entries(changes);
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Không có thay đổi.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Trường</th>
            <th className="px-3 py-2 font-medium">Trước</th>
            <th className="px-3 py-2 font-medium">Sau</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, rawChange]) => {
            const change = isPlainObject(rawChange) ? rawChange : {};
            return (
              <tr key={key} className="border-t align-top">
                <td
                  className="px-3 py-2 font-mono text-xs text-muted-foreground"
                  title={formatAuditLabel(key)}
                >
                  {key}
                </td>
                <td className="px-3 py-2">
                  <AuditValue fieldKey={key} value={change.from} />
                </td>
                <td className="px-3 py-2">
                  <AuditValue fieldKey={key} value={change.to} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AuditDetailView({ details }: { details: unknown }) {
  if (details === null || details === undefined) {
    return <p className="text-sm text-muted-foreground">Không có chi tiết.</p>;
  }

  if (isPlainObject(details) && isPlainObject(details.changes)) {
    return <AuditChanges changes={details.changes} />;
  }

  if (isPlainObject(details) && isPlainObject(details.snapshot)) {
    return (
      <div className="grid gap-2">
        <h4 className="text-sm font-semibold">Dữ liệu</h4>
        <AuditObject value={details.snapshot} />
      </div>
    );
  }

  if (isPlainObject(details)) {
    return <AuditObject value={details} />;
  }

  return (
    <div className="text-sm">
      <AuditValue value={details} />
    </div>
  );
}

type AnyRecord = Record<string, any>;

/**
 * Fields that can be searched from the detail column, per audit subject.
 * Keep this list small: it is denormalized into AuditLog.detailsSearch.
 */
export const AUDIT_SEARCH_FIELDS: Record<string, string[]> = {
  User: ['username'],
  Role: ['name'],
  Permission: ['name', 'action', 'subject'],
  Auth: ['reason'],
};

function normalizeSubject(subject: string): string {
  return (
    Object.keys(AUDIT_SEARCH_FIELDS).find(
      (known) => known.toLowerCase() === subject.toLowerCase(),
    ) ?? subject
  );
}

function collectStrings(value: unknown, output: string[]): void {
  if (value === null || value === undefined) return;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) output.push(trimmed);
    return;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    output.push(String(value));
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, output);
  }
}

function collectField(details: AnyRecord, field: string, output: string[]): void {
  collectStrings(details[field], output);

  const snapshot = details.snapshot;
  if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)) {
    collectStrings((snapshot as AnyRecord)[field], output);
  }

  const changes = details.changes;
  if (changes && typeof changes === 'object' && !Array.isArray(changes)) {
    const change = (changes as AnyRecord)[field];
    if (change && typeof change === 'object' && !Array.isArray(change)) {
      collectStrings((change as AnyRecord).from, output);
      collectStrings((change as AnyRecord).to, output);
    } else {
      collectStrings(change, output);
    }
  }
}

/**
 * Build the lowercase, denormalized text used for detail search.
 * Never include password/token fields: only AUDIT_SEARCH_FIELDS are read.
 */
export function buildAuditSearchText(
  subject: string,
  details: unknown,
): string | null {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    return null;
  }

  const fields = AUDIT_SEARCH_FIELDS[normalizeSubject(subject)];
  if (!fields || fields.length === 0) return null;

  const record = details as AnyRecord;
  const values: string[] = [];

  for (const field of fields) {
    collectField(record, field, values);
  }

  const unique = [...new Set(values.map((value) => value.toLowerCase()))];
  return unique.length > 0 ? unique.join(' ') : null;
}

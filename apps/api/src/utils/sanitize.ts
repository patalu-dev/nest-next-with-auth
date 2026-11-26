import sanitizeHtml from 'sanitize-html';

export function sanitizeInput(input: unknown): string {
  if (typeof input !== 'string') return input as any;
  if (!input) return '';

  try {
    return sanitizeHtml(input, {
      allowedTags: [],
      allowedAttributes: {},
      textFilter(text) {
        return text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
      },
    });
  } catch {
    return input;
  }
}

/**
 * Escape LIKE/ILIKE metacharacters for PostgreSQL (default escape char is `\`).
 * Prisma wraps the value with `%...%`, so user input can never inject wildcards.
 */
export function escapeLike(input: string): string {
  if (typeof input !== 'string') return input;
  return input.replace(/[\\%_]/g, (m) => `\\${m}`);
}

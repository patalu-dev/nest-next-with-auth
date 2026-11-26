/**
 * Jest runs in CommonJS; sanitize-html pulls in an ESM-only htmlparser2 build.
 * Tests do not exercise HTML sanitisation, so map it to a pass-through.
 */
export default function sanitizeHtml(input: string): string {
  return input;
}

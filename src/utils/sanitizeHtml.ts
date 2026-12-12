import DOMPurify from 'dompurify';

/**
 * Sanitizes untrusted or template-rendered HTML before inserting into DOM sinks
 * (`dangerouslySetInnerHTML`, `innerHTML`) to prevent stored/reflected XSS.
 */
export function sanitizeHtml(dirtyHtml: string | undefined | null): string {
  if (!dirtyHtml) return '';
  return DOMPurify.sanitize(String(dirtyHtml), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'meta', 'base'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'formaction'],
  });
}

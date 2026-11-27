import { marked } from 'marked';
import sanitize from 'sanitize-html';

export function renderMarkdown(md: string) {
  return sanitize(marked.parse(md ?? '', { async: false }) as string, {
    allowedTags: sanitize.defaults.allowedTags.concat(['img', 'h1', 'h2']),
    allowedAttributes: { a: ['href', 'title', 'rel'], img: ['src', 'alt', 'loading'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false, // //site.com/x também é endereço externo
    // Links para fora abrem com rel seguro (o texto vem de quem edita o painel).
    transformTags: { a: (tag, attribs) => ({ tagName: tag, attribs: /^https?:/i.test(attribs.href ?? '') ? { ...attribs, rel: 'noopener noreferrer nofollow' } : attribs }) },
  });
}
export const plainText = (md: string) =>
  sanitize(marked.parse(md ?? '', { async: false }) as string, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();

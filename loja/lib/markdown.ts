import { marked } from 'marked';
import sanitize from 'sanitize-html';
import { countryName, flagUrl, isCountry, normCode } from './countries';

/** {bandeira:JP} no texto vira a bandeirinha do país. */
const withFlags = (md: string) => md.replace(/\{\s*bandeira\s*:\s*([A-Za-z]{2})\s*\}/g, (m, code) => (isCountry(code) ? `<img class="flag" src="${flagUrl(normCode(code))}" alt="Bandeira: ${countryName(normCode(code))}" height="18">` : m));

export function renderMarkdown(md: string) {
  return sanitize(marked.parse(withFlags(md ?? ''), { async: false }) as string, {
    allowedTags: sanitize.defaults.allowedTags.concat(['img', 'h1', 'h2']),
    allowedAttributes: { a: ['href', 'title', 'rel'], img: ['src', 'alt', 'loading', 'height', 'class'] },
    allowedClasses: { img: ['flag'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false, // //site.com/x também é endereço externo
    // Links para fora abrem com rel seguro (o texto vem de quem edita o painel).
    transformTags: { a: (tag, attribs) => ({ tagName: tag, attribs: /^https?:/i.test(attribs.href ?? '') ? { ...attribs, rel: 'noopener noreferrer nofollow' } : attribs }) },
  });
}
export const plainText = (md: string) =>
  sanitize(marked.parse(md ?? '', { async: false }) as string, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();

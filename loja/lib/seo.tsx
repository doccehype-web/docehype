export const absolute = (path: string) => new URL(path, process.env.SITE_URL || 'http://localhost:3000').toString();

export function JsonLd({ data }: { data: object }) {
  // "<" escapado impede que um texto do banco feche a tag <script>.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

// Feed do Google Merchant Center + diagnóstico de problemas por produto.
import { db } from './db';
import { plainText } from './markdown';
import { absolute } from './seo';

export const validGtin = (g: string) => {
  if (!/^(\d{8}|\d{12,14})$/.test(g)) return false;
  const d = g.split('').map(Number), check = d.pop()!;
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
};

export async function feedItems() {
  const products = await db.product.findMany({
    where: { active: true }, orderBy: { name: 'asc' },
    include: { images: { orderBy: { position: 'asc' } }, variants: { where: { active: true } }, categories: true },
  });
  return products.flatMap((p) => p.variants.map((v) => {
    const description = plainText(p.description).slice(0, 4900);
    const errors: string[] = [], warnings: string[] = [];
    if (!p.images.length) errors.push('sem imagem');
    if (!v.price) errors.push('sem preço');
    if (!description) errors.push('sem descrição');
    if (!p.brand) warnings.push('sem marca');
    if (!v.gtin) warnings.push('sem GTIN/EAN');
    else if (!validGtin(v.gtin)) warnings.push('GTIN inválido');
    if (!p.googleCategory) warnings.push('sem categoria Google');
    if (p.categories.some((c) => c.slug === 'energeticos')) warnings.push('energético: revisar política de alimentos');
    return {
      productId: p.id, id: `DH-${v.id}`, groupId: p.variants.length > 1 ? `DHP-${p.id}` : '',
      title: (v.name === 'Único' ? p.name : `${p.name} - ${v.name}`).slice(0, 150), description,
      link: absolute(`/produtos/${p.slug}`), image: p.images[0] ? absolute(p.images[0].url) : '',
      extraImages: p.images.slice(1, 10).map((i) => absolute(i.url)),
      price: `${(v.price / 100).toFixed(2)} BRL`, availability: v.stock > 0 ? 'in_stock' : 'out_of_stock',
      brand: p.brand, gtin: validGtin(v.gtin) ? v.gtin : '', mpn: v.sku, category: p.googleCategory,
      type: p.categories.map((c) => c.name).join(' > '), weight: `${p.weightGrams} g`, errors, warnings,
    };
  }));
}

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function feedXml() {
  const items = (await feedItems()).filter((i) => !i.errors.length);
  const tag = (k: string, v: string) => (v ? `<g:${k}>${xml(v)}</g:${k}>` : '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>Doce Hype</title><link>${xml(absolute('/'))}</link><description>Doces importados</description>
${items.map((i) => `<item>${tag('id', i.id)}${tag('item_group_id', i.groupId)}${tag('title', i.title)}${tag('description', i.description)}${tag('link', i.link)}${tag('image_link', i.image)}${i.extraImages.map((u) => tag('additional_image_link', u)).join('')}${tag('price', i.price)}${tag('availability', i.availability)}${tag('condition', 'new')}${tag('brand', i.brand)}${tag('gtin', i.gtin)}${tag('mpn', i.mpn)}${i.gtin || (i.brand && i.mpn) ? '' : tag('identifier_exists', 'no')}${tag('google_product_category', i.category)}${tag('product_type', i.type)}${tag('shipping_weight', i.weight)}</item>`).join('\n')}
</channel></rss>`;
}

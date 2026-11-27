import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { PdvForm } from './pdv-form';

export const metadata = { title: 'PDV' };

export default async function Page() {
  await requireAdmin();
  const [variants, s] = await Promise.all([
    // Inclui produtos ocultos na loja: na venda direta eles também podem ser vendidos.
    db.variant.findMany({ where: { active: true }, include: { product: { include: { images: { orderBy: { position: 'asc' }, take: 1 } } } }, orderBy: { product: { name: 'asc' } } }),
    getSettings(),
  ]);
  return (
    <>
      <h1>PDV · lançar venda</h1>
      <PdvForm
        catalog={variants.map((v) => ({ id: v.id, name: v.name === 'Único' ? v.product.name : `${v.product.name} - ${v.name}`, brand: v.product.brand, sku: v.sku, gtin: v.gtin, price: v.price, stock: v.stock, image: v.product.images[0]?.url ?? '' }))}
        rules={{ pixPercent: Number(s.pixPercent), pixMin: Number(s.pixMin), installmentsMax: Number(s.installmentsMax) }}
      />
    </>
  );
}

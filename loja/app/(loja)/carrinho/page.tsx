import type { Metadata } from 'next';
import { CartView } from './cart-view';

export const metadata: Metadata = { title: 'Carrinho', robots: { index: false } };

export default function Page() {
  return (<><div className="wrap" style={{ paddingTop: 28 }}><h1 className="title">Seu carrinho</h1></div><CartView /></>);
}

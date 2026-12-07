import { BookOpen, ChartColumn, ShoppingCart, Boxes, Calculator, Gift, Tags, History, KeyRound, Camera, Candy, Clapperboard, Sparkles, Image as ImageIcon, LayoutDashboard, LogOut, Lightbulb, MessageSquare, Newspaper, Package, Plug, ReceiptText, Settings, ShieldCheck, ShoppingBag, Store, Ticket, Truck, Users, Wallet, type LucideIcon } from 'lucide-react';
import { Suspense } from 'react';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { adminLogout } from '@/app/actions/admin';
import { AdminSidebar, Flash } from '@/components/admin/nav';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  const [toShip, nfe, msgs, reviews, ideas] = await Promise.all([
    db.order.count({ where: { status: { in: ['pago', 'separando'] } } }),
    db.order.count({ where: { paymentStatus: 'aprovado', nfeStatus: { not: 'emitida' }, status: { not: 'cancelado' } } }),
    db.contactMessage.count({ where: { resolved: false } }),
    db.review.count({ where: { approved: false } }),
    db.suggestion.count({ where: { read: false } }),
  ]);
  const admin = me.role === 'admin';
  const link = (href: string, label: string, Icon: LucideIcon, badge = 0) => ({ href, label, badge, icon: <Icon className="ic" aria-hidden /> });
  const groups = [
    { title: 'Ajuda', items: [link('/admin/ajuda', 'Manual com prints (FAQ)', BookOpen)] },
    { title: 'Vendas', items: [link('/admin', 'Visão geral', LayoutDashboard), link('/admin/analytics', 'Analytics', ChartColumn), link('/admin/carrinhos', 'Carrinhos abandonados', ShoppingCart), link('/admin/pdv', 'PDV (nova venda)', Calculator), link('/admin/pedidos', 'Pedidos', Package, toShip), link('/admin/clientes', 'Clientes', Users), ...(admin ? [link('/admin/financeiro', 'Financeiro', Wallet)] : []), link('/admin/fiscal', 'Fiscal', ReceiptText, nfe)] },
    { title: 'Catálogo', items: [link('/admin/produtos', 'Produtos', Candy), link('/admin/categorias', 'Categorias', Tags), link('/admin/estoque', 'Estoque', Boxes), link('/admin/hype-box', 'Hype Box', Gift), ...(admin ? [link('/admin/cupons', 'Cupons', Ticket), link('/admin/frete', 'Frete', Truck)] : []), link('/admin/feed', 'Feed Google', ShoppingBag)] },
    { title: 'Marketing', items: [link('/admin/conteudo', 'Conteúdo', ImageIcon), link('/admin/instagram', 'Instagram', Camera), link('/admin/blog', 'Blog', Newspaper), link('/admin/cinema', 'Cinema', Clapperboard), link('/admin/quiz', 'Quiz', Sparkles), link('/admin/atendimento', 'Atendimento', MessageSquare, msgs + reviews), link('/admin/sugestoes', 'Sugestões', Lightbulb, ideas)] },
    ...(admin ? [{ title: 'Sistema', items: [link('/admin/usuarios', 'Usuários', ShieldCheck), link('/admin/configuracoes', 'Configurações', Settings), link('/admin/integracoes', 'Integrações', Plug), link('/admin/auditoria', 'Auditoria', History)] }] : []),
    { title: 'Minha conta', items: [link('/admin/seguranca', 'Segurança (2FA)', KeyRound)] },
  ];
  return (
    <div className="adm">
      <AdminSidebar logo={<Link href="/admin" className="adm-logo"><img src="/brand/logo.png" alt="Doce Hype" /></Link>} groups={groups}>
        <div className="who">
          <p><strong>{me.name}</strong><br /><span>{admin ? 'Administrador' : 'Operacional'}</span></p>
          <div className="who-actions">
            <a href="/" target="_blank"><Store className="ic" aria-hidden /> Ver a loja</a>
            <form action={adminLogout}><button><LogOut className="ic" aria-hidden /> Sair</button></form>
          </div>
        </div>
      </AdminSidebar>
      <main className="adm-main">
        <Suspense><Flash /></Suspense>
        {children}
      </main>
    </div>
  );
}

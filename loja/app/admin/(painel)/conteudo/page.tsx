import { Pencil } from 'lucide-react';
import Link from 'next/link';
import type { Banner } from '@prisma/client';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { deleteBanner, saveAnnouncement, saveBanner } from '@/app/actions/admin';
import { getSettings } from '@/lib/settings';
import { ConfirmButton } from '@/components/admin/nav';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Conteúdo' };

function BannerForm({ b, next }: { b?: Banner; next: number }) {
  const form = `b${b?.id ?? 0}`;
  return (
    <form id={form} action={saveBanner} key={b ? `${b.image}${b.slotImage}${b.slotX}${b.slotY}${b.slotSize}${b.slotH}` : 'novo'}>
      <input type="hidden" name="id" value={b?.id ?? 0} />
      <div className="grid-2">
        <Input form={form} name="title" label="Nome interno" defaultValue={b?.title} required />
        <Input form={form} name="link" label="Link ao clicar" defaultValue={b?.link ?? '/produtos'} />
        <Input form={form} name="alt" label="Texto alternativo (descreva a arte)" defaultValue={b?.alt} />
        <Input form={form} name="position" label="Ordem" type="number" min={0} defaultValue={b?.position ?? next} />
        <Input form={form} name="image" label={b ? 'Trocar arte (1884×835)' : 'Arte (1884×835)'} type="file" accept="image/*" />
        <Input form={form} name="slotFile" label="Foto de produto no espaço vazio (opcional)" type="file" accept="image/*" />
      </div>
      <Check name="cutSlot" label="Remover o fundo branco da foto enviada (o produto fica na frente da arte)" defaultChecked />
      <div className="grid-2">
        <Input form={form} name="slotX" label="Posição horizontal (%)" inputMode="decimal" defaultValue={b?.slotX ?? 78} />
        <Input form={form} name="slotY" label="Posição vertical (%)" inputMode="decimal" defaultValue={b?.slotY ?? 55} />
        <Input form={form} name="slotSize" label="Largura máxima do produto (%)" inputMode="decimal" defaultValue={b?.slotSize ?? 16} />
        <Input form={form} name="slotH" label="Altura máxima do produto (%)" inputMode="decimal" defaultValue={b?.slotH ?? 32} />
      </div>
      {b?.slotImage && <Check name="removeSlot" label="Remover a foto de produto" />}
      <Check name="active" label="Exibir na home" defaultChecked={b?.active ?? true} />
      <button className="btn btn-sm">Salvar banner</button>
    </form>
  );
}

export default async function Page() {
  await requireAdmin();
  const s = await getSettings();
  const [banners, pages] = await Promise.all([db.banner.findMany({ orderBy: { position: 'asc' } }), db.page.findMany({ orderBy: { title: 'asc' } })]);
  return (
    <>
      <h1>Conteúdo do site</h1>
      <form action={saveAnnouncement} className="card pad" key={`${s.announcement}${s.announcementOn}`}>
        <h2>Barra de avisos do topo (letreiro que passa)</h2>
        <div className="field">
          <label htmlFor="announcement">Um aviso por linha (até 8)</label>
          <textarea id="announcement" name="announcement" rows={4} defaultValue={s.announcement} />
        </div>
        <Check name="announcementOn" label="Mostrar a barra no site" defaultChecked={s.announcementOn === '1'} />
        <button className="btn btn-sm">Salvar avisos</button>
      </form>
      <div className="card pad">
        <h2>Páginas e políticas</h2>
        <div className="row">{pages.map((p) => <Link key={p.slug} className="btn btn-sm btn-cream" href={`/admin/conteudo/${p.slug}`}><Pencil className="ic" aria-hidden /> {p.title}</Link>)}</div>
      </div>
      <h2 className="adm-block">Banners da home</h2>
      <div className="card pad"><details className="edit"><summary>+ Novo banner</summary><BannerForm next={banners.length} /></details></div>
      {banners.map((b) => (
        <div className="card pad" key={b.id}>
          <div className="banner-preview">
            <img src={b.image} alt={b.alt} />
            {b.slotImage && <img className="slot" src={b.slotImage} alt="" style={{ left: `${b.slotX}%`, top: `${b.slotY}%`, width: `${b.slotSize}%`, height: `${b.slotH}%` }} />}
          </div>
          <details className="edit" style={{ marginTop: 12 }}>
            <summary>{b.position + 1}. {b.title} {!b.active && <span className="pill pill-pendente">oculto</span>}</summary>
            <BannerForm b={b} next={0} />
            <form action={deleteBanner} style={{ marginTop: 10 }}><input type="hidden" name="id" value={b.id} /><ConfirmButton message="Excluir este banner?">Excluir banner</ConfirmButton></form>
          </details>
        </div>
      ))}
    </>
  );
}

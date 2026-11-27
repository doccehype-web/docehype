import { requireAdmin } from '@/lib/auth';
import { getSettings, type Settings } from '@/lib/settings';
import { centsInput } from '@/lib/format';
import { saveSettings } from '@/app/actions/admin';
import { Check, Input } from '@/components/admin/ui';

export const metadata = { title: 'Configurações' };

export default async function Page() {
  await requireAdmin(true);
  const s = await getSettings();
  const f = (name: keyof Settings, label: string, hint?: string) => <Input name={name} label={label} hint={hint} defaultValue={s[name]} />;
  const integrations: [string, boolean][] = [
    ['Mercado Pago (MP_ACCESS_TOKEN)', !!process.env.MP_ACCESS_TOKEN], ['Segredo do webhook (MP_WEBHOOK_SECRET)', !!process.env.MP_WEBHOOK_SECRET],
    ['Bling (BLING_CLIENT_ID / SECRET)', !!process.env.BLING_CLIENT_ID && !!process.env.BLING_CLIENT_SECRET],
    ['Frete: Melhor Envio/Frenet', !!process.env.SHIPPING_API_TOKEN], ['E-mail transacional', !!process.env.EMAIL_API_KEY],
    ['Instagram automático (INSTAGRAM_ACCESS_TOKEN)', !!process.env.INSTAGRAM_ACCESS_TOKEN],
  ];
  return (
    <>
      <h1>Configurações</h1>
      <form action={saveSettings}>
        <div className="card pad">
          <h2>Empresa e atendimento</h2>
          <div className="grid-2">{f('storeName', 'Nome da loja')}{f('legalName', 'Razão social')}{f('cnpj', 'CNPJ')}{f('address', 'Endereço')}{f('originCep', 'CEP de origem')}{f('email', 'E-mail de atendimento')}{f('phone', 'Telefone exibido')}{f('whatsapp', 'WhatsApp (55 + DDD + número)')}{f('hours', 'Horário de atendimento', 'Exigido pelo Google. Ex.: Seg a sex, 9h às 18h')}{f('instagram', 'Instagram (sem @)')}</div>
          <p className="muted">A barra de avisos do topo é editada em <a href="/admin/conteudo">Conteúdo</a>.</p>
        </div>
        <div className="card pad adm-block">
          <h2>Pagamento</h2>
          <div className="grid-3">
            {f('pixPercent', 'Desconto no Pix (%)')}
            <Input name="pixMin" label="Pix: compra mínima (R$)" defaultValue={centsInput(Number(s.pixMin))} />
            <div />
            {f('installmentsFree', 'Parcelas sem juros')}{f('installmentsMax', 'Máximo de parcelas')}
            <Input name="installmentMin" label="Parcela mínima (R$)" defaultValue={centsInput(Number(s.installmentMin))} />
          </div>
          <Check name="boletoEnabled" label="Oferecer boleto" defaultChecked={s.boletoEnabled === '1'} />
          <p className="muted">Os banners têm essas condições desenhadas na arte: se mudar os valores, troque a arte também.</p>
        </div>
        <div className="card pad adm-block">
          <h2>Rastreamento (Meta e Google)</h2>
          <div className="grid-2">{f('metaPixelId', 'Meta Pixel ID')}{f('gaId', 'Google Analytics 4 (G-...)')}{f('gtmId', 'Google Tag Manager (GTM-...)')}{f('googleAdsId', 'Google Ads (AW-...)')}{f('googleAdsPurchaseLabel', 'Rótulo da conversão de compra')}</div>
          <p className="muted">Só carregam depois que o visitante aceita os cookies. Eventos: ver produto, carrinho, início do checkout e compra.</p>
        </div>
        <button className="btn btn-red adm-block">Salvar configurações</button>
      </form>
      <div className="card pad adm-block">
        <h2>Chaves de API e integrações</h2>
        <p style={{ marginBottom: 10 }}>Por segurança, as chaves ficam em variáveis de ambiente (arquivo <code>.env</code> local; “secrets” no Coolify), nunca no banco ou no código. A conexão de cada serviço é a próxima fase do projeto.</p>
        {integrations.map(([name, ok]) => <p key={name}><span className={`pill ${ok ? 'pill-ok' : 'pill-pendente'}`}>{ok ? 'chave presente' : 'não configurado'}</span> {name}</p>)}
      </div>
    </>
  );
}

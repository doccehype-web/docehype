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
  return (
    <>
      <h1>Configurações</h1>
      <form action={saveSettings}>
        <div className="card pad">
          <h2>Empresa e atendimento</h2>
          <div className="grid-2">{f('storeName', 'Nome da loja')}{f('legalName', 'Razão social')}{f('cnpj', 'CNPJ')}{f('address', 'Endereço')}{f('originCep', 'CEP de origem')}{f('email', 'E-mail de atendimento')}{f('phone', 'Telefone exibido')}{f('whatsapp', 'WhatsApp (55 + DDD + número)')}{f('hours', 'Horário de atendimento', 'Exigido pelo Google. Ex.: Seg a sex, 9h às 18h')}{f('instagram', 'Instagram (sem @)')}{f('clubGroupUrl', 'Link do grupo do WhatsApp (Hype Club)', 'Quem se cadastra no clube é levado para este grupo. Deixe em branco para desligar.')}</div>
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
          <p className="muted" style={{ marginBottom: 8 }}>A loja aceita somente <strong>Pix e Mercado Pago (cartão e outras formas)</strong>.</p>
          <p className="muted">Os banners têm essas condições desenhadas na arte: se mudar os valores, troque a arte também.</p>
        </div>
        <div className="card pad adm-block">
          <h2>Selos de confiança no rodapé</h2>
          <div className="grid-2">
            {f('reclameAquiUrl', 'Link do Reclame Aqui', 'Endereço da página da empresa. Ex.: https://www.reclameaqui.com.br/empresa/doce-hype/')}
            {f('googleReviewsUrl', 'Link das avaliações no Google', 'Link para pedir/ver avaliações da empresa no Google. Ex.: https://g.page/r/...')}
          </div>
          <p className="muted">Cada link só aparece no rodapé da loja (com o logo) quando está preenchido. Deixe em branco para esconder.</p>
        </div>
        <div className="card pad adm-block">
          <h2>Pop-up de saída (WhatsApp)</h2>
          <Check name="popupOn" label="Mostrar o pop-up quando a pessoa estiver saindo da página" defaultChecked={s.popupOn === '1'} />
          <div className="grid-2">
            {f('popupTitle', 'Título')}
            {f('popupButton', 'Texto do botão')}
          </div>
          <div className="field"><label htmlFor="popupText">Mensagem do pop-up</label><textarea id="popupText" name="popupText" defaultValue={s.popupText} maxLength={400} /></div>
          <div className="field"><label htmlFor="popupWaMessage">Mensagem que já vai escrita no WhatsApp do cliente</label><textarea id="popupWaMessage" name="popupWaMessage" defaultValue={s.popupWaMessage} maxLength={300} /></div>
          <div className="grid-2">
            {f('popupCoupon', 'Cupom no pop-up (opcional)', 'Use o código de um cupom criado em Cupons. Deixe em branco para não mostrar cupom.')}
            {f('popupCouponText', 'Frase acima do cupom')}
          </div>
          <p className="muted">Só aparece quando a pessoa vai embora (computador: mouse saindo pelo topo; celular: rolagem rápida para o topo). No máximo uma vez a cada 7 dias por pessoa, e nunca no carrinho, checkout, pedido e conta. Usa o WhatsApp da empresa acima.</p>
        </div>
        <div className="card pad adm-block">
          <h2>Rastreamento (Meta, Google e Clarity)</h2>
          <div className="grid-2">{f('metaPixelId', 'Meta Pixel ID')}{f('gaId', 'Google Analytics 4 (G-...)')}{f('gtmId', 'Google Tag Manager (GTM-...)')}{f('googleAdsId', 'Google Ads (AW-...)')}{f('googleAdsPurchaseLabel', 'Rótulo da conversão de compra')}{f('clarityId', 'Microsoft Clarity (ID do projeto)', 'Em clarity.microsoft.com → projeto → Configurações → ID do projeto.')}</div>
          <p className="muted">Só carregam depois que o visitante aceita os cookies. Eventos: ver produto, carrinho, início do checkout e compra.</p>
        </div>
        <div className="card pad adm-block">
          <h2>Aviso de venda</h2>
          {f('notifyEmail', 'E-mail que recebe o aviso de cada venda paga no site', `Vazio = ${s.email}. Precisa da chave do Resend e do remetente em Integrações.`)}
        </div>
        <button className="btn btn-red adm-block">Salvar configurações</button>
      </form>
      <div className="card pad adm-block">
        <h2>Chaves de API e integrações</h2>
        <p>Mercado Pago, Resend (e-mail), Bling, frete e Instagram são configurados em <a href="/admin/integracoes">Integrações</a>.</p>
      </div>
    </>
  );
}

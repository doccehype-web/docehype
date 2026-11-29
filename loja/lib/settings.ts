import { cache } from 'react';
import { db } from './db';

export const DEFAULT_SETTINGS = {
  storeName: 'Doce Hype',
  legalName: '48.414.140 ANDREW DENYEL CARDOSO MARQUES',
  cnpj: '48.414.140/0001-32',
  address: 'Itapira - SP',
  originCep: '',
  email: 'doccehype@gmail.com',
  phone: '(19) 99320-6164',
  whatsapp: '5519993206164',
  hours: '',
  instagram: 'docehype',
  clubGroupUrl: 'https://chat.whatsapp.com/DnXWYz5am1O7q84IrKSOwJ', // grupo do Hype Club: quem se cadastra é enviado para cá
  announcement: 'DOCES IMPORTADOS DE VERDADE\n5% OFF NO PIX ACIMA DE R$ 150\n3X SEM JUROS OU ATÉ 10X NO CARTÃO',
  announcementOn: '1',
  instagramOn: '1',
  instagramTitle: 'Segue a Hype no Instagram',
  pixPercent: '5',
  pixMin: '15000',
  installmentsFree: '3',
  installmentsMax: '10',
  installmentMin: '500',
  boletoEnabled: '0',
  metaPixelId: '',
  gaId: '',
  gtmId: '',
  googleAdsId: '',
  googleAdsPurchaseLabel: '',
  emailFrom: '',
  reclameAquiUrl: '', // página da empresa no Reclame Aqui (aparece no rodapé quando preenchida)
  googleReviewsUrl: '', // link das avaliações no Google (aparece no rodapé quando preenchida)
  popupOn: '1', // pop-up ao sair da tela
  popupTitle: 'Ficou com alguma dúvida? 🍬',
  popupText: 'Chama a gente no WhatsApp: ajudamos a escolher o doce, calcular o frete e tirar qualquer dúvida.',
  popupButton: 'Falar no WhatsApp',
  popupWaMessage: 'Oi! Estava na loja da Doce Hype e fiquei com uma dúvida.',
  popupCoupon: '', // código de cupom mostrado no pop-up (opcional)
  popupCouponText: 'Use o cupom na hora de fechar o pedido:',
  blingAuto: '0', // 1 = todo pedido pago vai sozinho para o Bling
  blingOrigem: '', // origem fiscal (0 a 8) usada ao cadastrar produtos no Bling; vazio = ainda não decidida
};
export type Settings = typeof DEFAULT_SETTINGS;

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.setting.findMany();
  const out: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out as Settings;
});

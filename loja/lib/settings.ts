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
  // Hype no Cinema (aba com filmes e os doces que aparecem neles) e Quiz (descubra sua casa): textos editáveis no painel.
  cinemaOn: '1',
  cinemaMenu: '🎬 Cinema',
  cinemaTitle: 'Hype no Cinema',
  cinemaBanner: '/brand/promo-cinema.webp', // imagem do banner da página inicial (trocável no painel; vazio = banner desenhado)
  cinemaBannerOverlay: '1', // 1 = escreve o título/frase/botão por cima da imagem (desligar se a arte já tem texto)
  cinemaBannerTitle: 'Hype no Cinema',
  cinemaBannerText: 'Os doces e bebidas que aparecem nos seus filmes e séries favoritos.',
  cinemaIntro: 'Aquele doce que o personagem comeu na cena? A gente tem. Escolha o filme ou a série, veja as cenas e leve o mesmo sabor pra casa.',
  quizOn: '1',
  quizMenu: '✨ Descubra sua casa',
  quizTitle: 'Descubra a sua casa na Hype',
  quizIntro: 'Responda algumas perguntas rápidas e descubra a qual casa você pertence. No final, mostramos os doces que combinam com o seu perfil.',
  quizBanner: '/brand/promo-quiz.webp',
  quizBannerOverlay: '1',
  quizBannerTitle: 'Descubra a sua casa',
  quizBannerText: 'Faça o quiz e veja quais doces combinam com o seu perfil.',
  quizButton: 'Começar o quiz',
};
export type Settings = typeof DEFAULT_SETTINGS;

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.setting.findMany();
  const out: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out as Settings;
});

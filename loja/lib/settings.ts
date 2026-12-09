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
  clarityId: '', // Microsoft Clarity (mapa de calor e gravação de sessões)
  notifyEmail: '', // quem recebe o aviso de venda paga; vazio = e-mail de atendimento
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
  pickupOn: '1', // retirada no local (grátis) para quem mora na faixa de CEP abaixo
  pickupName: 'Retirada no local (Itapira-SP)',
  pickupInfo: '', // endereço e horário da retirada (aparece para o cliente)
  pickupCepFrom: '13970000', // faixa de CEP de Itapira-SP
  pickupCepTo: '13974999',
  // Fretes especiais por faixa de CEP (JSON, editado em Admin → Frete). Ex.: entrega expressa só na cidade da loja.
  specialShipping: '[{"id": 1, "name": "Frete Expresso – Itapira", "price": 800, "cepFrom": "13970000", "cepTo": "13974999", "note": "Horário de entrega a combinar pelo WhatsApp", "freeAbove": null, "active": true}]',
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
  quizMenu: '⚡️ Descubra seu hype',
  quizTitle: 'Todo mundo tem um Hype. Qual é o seu?',
  quizKicker: 'qual o seu hype?', // frase pequena acima do título da página do quiz
  quizIntro: 'Faça o quiz, descubra seu HYPE ID e conheça o universo de sabores que mais combina com você.',
  quizWeights: '{}', // pontos de cada resposta para cada casa (JSON, editado na tela de perguntas do painel)
  quizBanner: '/brand/promo-quiz.webp',
  quizBannerOverlay: '1',
  quizBannerTitle: 'Descubra o seu Hype',
  quizBannerText: 'Faça o quiz, descubra seu HYPE ID e veja os doces que combinam com você.',
  quizButton: 'Descobrir meu Hype →',
  // Recuperação de carrinho (Admin → Carrinhos abandonados). O envio automático começa desligado.
  cartAuto: '0',
  cartHours: '3', // horas parado antes do lembrete automático
  cartSubject: 'Seus doces ficaram no carrinho 🍬',
  cartText: 'Você separou umas delícias e não finalizou. Elas continuam esperando por você!',
  cartCoupon: '', // cupom opcional mostrado no lembrete
};
export type Settings = typeof DEFAULT_SETTINGS;

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.setting.findMany();
  const out: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out as Settings;
});

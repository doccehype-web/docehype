# Pendências antes de vender

## Confirmar ou preencher (painel)

- [ ] **Frete:** a tabela instalada tem valores de **exemplo** (Admin → Frete).
- [ ] **CEP de origem** e **horário de atendimento** (Configurações). O Google exige o horário.
- [ ] **E-mail:** o site antigo publica `doccehype@gmail.com` (com dois "c"). Confirmar se está certo.
- [ ] **Telefone:** o site antigo mostra (19) 99320-6164 no contato e (19) 99957-7065 nos Termos. Definir um.
- [ ] **Cupom TANOHYPE:** cadastrado **inativo** com 5% só como marcador. Definir o percentual e ativar.
- [ ] **Pix e parcelamento:** usamos o que está no banner (5% acima de R$150; 3x sem juros, até 10x). O site antigo mostrava 10% no Pix.
- [ ] **Parcela mínima:** definida em R$ 5,00.

## Catálogo

- [ ] 117 produtos importados; 2 estão ocultos por não terem foto: `hype-box` e `cone-ovomaltine-cacao-crunchy`.
- [ ] **EAN/GTIN** faltando na maioria (Admin → Produtos → Sem EAN).
- [ ] **NCM, CEST e origem** vazios em todos (necessário para NF-e).
- [ ] **Revisar as descrições novas** e a ficha do produto (origem e volume vieram da descrição antiga). O peso usado no frete é o da planilha, que nem sempre é o da embalagem (o Chicken Bite tem 50 g líquidos e 250 g cadastrados): conferir com o produto embalado.
- [ ] Corrigidos na importação: marcas trocadas (ex.: Fanta Morango estava como "Ovomaltine", Gupperz Fruit como "Monster"), "Bluebarry" → "Blueberry", e a Coca-Cola Plus de 500 ml ganhou o tamanho no nome.
- [ ] Preços e estoque são os da planilha exportada. **Exportar de novo no dia da virada.**
- [ ] No site antigo, as descrições de Kinder Bueno Mini, Kinder Country e Reese's Barra Gigante começam com resposta de chatbot ("Com certeza..."). Apagar lá também.
- [ ] As fotos têm marca d'água da mascote e bandeira do país. O Google Shopping **reprova imagem com marca d'água ou texto sobreposto**: será preciso ter fotos limpas como imagem principal.

## PDV

- [ ] O PDV **não cobra** o cliente: o Pix, a maquininha ou o link são feitos por fora, e você marca o recebimento.
- [ ] **NF-e e etiqueta oficial** das vendas do PDV usam as mesmas integrações pendentes (Bling e frete). Hoje: fila fiscal com registro manual do número e link da nota, e ticket interno de envio.
- [ ] **Usuário "Operacional"** pode usar o PDV, alterar preço e dar desconto (tudo fica registrado no pedido). Se quiser limitar, definir a regra.
- [ ] Ao cancelar venda paga, o **estorno** do dinheiro é feito por fora. Se a NF-e já tiver sido emitida, o pedido avisa que ela precisa ser cancelada no Bling.
- [ ] Cupons não se aplicam no PDV: usar o campo de desconto.

## Instagram e blog

- [ ] **Instagram:** cadastramos 8 reels que apareciam no perfil público @docehype (da loja e em colaboração com criadores). Revisar em Admin → Instagram e remover o que não deve aparecer.
- [ ] Opcional: enviar uma **imagem de capa** para cada reel. Sem capa, quem não aceitou todos os cookies vê um cartão com botão de play.
- [ ] **Busca automática** do Instagram: precisa de conta profissional e da chave `INSTAGRAM_ACCESS_TOKEN` (fase de integrações; a chave expira e precisa ser renovada). O código está pronto, mas **não foi testado com uma chave real**.
- [ ] **Blog:** revisar os 10 posts antes de publicar o site (estão como publicados no ambiente local, com a data da importação).
- [ ] Vídeos enviados pelo editor ficam no servidor (máx. 80 MB). Para vídeos longos, preferir YouTube. No Coolify/Cloudflare, conferir o limite de tamanho de envio.

## Políticas (Google Merchant Center)

- [ ] Textos de privacidade, trocas e termos vieram do site antigo: revisar a formatação no painel.
- [ ] A política de devolução precisa dizer **quem paga o frete da devolução** e o prazo do reembolso.
- [ ] O FAQ é um rascunho novo: revisar.
- [ ] Os dados estruturados informam 7 dias de devolução. Conferir se continua valendo.

## Fases seguintes (integrações, deixadas para o fim)

1. **Mercado Pago:** criar a ordem, webhook com validação `x-signature` e consulta à API; chamar `markPaid` (já é idempotente). Preencher taxas e estornos.
2. **Frete:** Melhor Envio ou Frenet no lugar de `lib/shipping.ts`; etiqueta oficial e rastreio automático. Hoje há um ticket interno imprimível e rastreio manual.
3. **Bling:** conexão OAuth 2.0, envio do pedido pago (botão ou modo automático), geração da NF-e como rascunho, envio à SEFAZ por clique e retorno de NF-e e código de rastreio já existem (`lib/bling.ts`, `lib/bling-sync.ts`). Falta: testar com pedido real, cadastrar os produtos no Bling com o mesmo SKU (NCM/CEST/origem lá), criar o agendamento `/api/cron/bling` no Coolify e, se quiser resposta imediata, webhooks do Bling. Página pública `/rastreio` pronta.
4. **E-mail:** processar a fila `email`. Com ele, adicionar **confirmação de e-mail no cadastro** e **recuperação de senha** (não existem ainda; fazer antes de abrir ao público).
5. **Expiração de pedidos não pagos:** feita (`lib/expiry.ts`): pedidos do site sem pagamento são cancelados após 72 h (`UNPAID_ORDER_HOURS`) e o estoque volta. Roda de carona no carrinho/checkout, sem cron. Com o Mercado Pago, reduzir o prazo (ex.: 2 h para Pix).
6. **Infra:** GitHub (privado) → Coolify no KVM1, PostgreSQL gerenciado, migrações do Prisma no lugar de `db push`, Redis, backups, staging, Cloudflare. Definir `SITE_URL=https://docehype.com.br`.
7. **Virada:** os endereços de produto foram mantidos e os principais endereços antigos redirecionam. Testar antes de apontar o domínio.
8. **Merchant Center:** abrir a conta já e cadastrar `/feed/google.xml` após publicar.


## Cinema e Quiz (adicionados em 29/11/2026)

Pedidos do cliente: (1) aba com filmes e as cenas em que o personagem come/bebe o produto; (2) quiz de perfil ("casas"), com o resultado guardado no painel.

- **Cinema** (`/cinema`, painel Marketing → Cinema): filme/série com capa, sinopse, crédito, cenas (foto e/ou link do YouTube/Vimeo, personagem, produto da cena) e produtos do filme. A aba só aparece no menu com pelo menos 1 filme ativo. Só YouTube e Vimeo viram player (sem cookies); outros links são recusados.
- **Quiz** (`/quiz`, painel Marketing → Quiz): casas, perguntas (cada resposta soma 1 ponto para uma casa; empate = menor "ordem"), produtos por casa, respostas recebidas (lista + CSV em `/admin/exportar/quiz`). Quem deixa e-mail com consentimento entra nos Leads (origem "quiz"). O resultado é calculado no servidor. Botão "Criar casas e perguntas" gera um modelo com nomes originais.
- **Textos editáveis** (liga/desliga, nome no menu, título, apresentação) no fim de cada página do painel.
- **Atenção, direitos autorais:** capas e cenas de filmes têm dono. Preferir vídeos oficiais do YouTube e imagens liberadas. Não usar nomes de casas/marcas de terceiros (por isso o modelo não usa os nomes de Harry Potter).
- **Depois do deploy, rodar `npx prisma db push` no terminal do container** (7 tabelas novas: Movie, MovieScene, QuizProfile, QuizQuestion, QuizAnswer, QuizResult e a relação entre produtos). Até lá o menu só não mostra as abas; a loja não cai.

- **Banners na página inicial** (depois de "Mais vendidos", antes de "Bebidas importadas"): dois banners lado a lado (Cinema e Quiz), 1200 x 600 px, editáveis em Cinema/Quiz > Textos > "Banner na página inicial". Sem imagem, a loja mostra um banner desenhado. Cada um só aparece se a função estiver no ar.

### Prompts para gerar as imagens dos banners (em inglês, 1200x600, 2:1)

Estilo da marca: desenho animado, contornos grossos marrom-escuro, cores chapadas e vibrantes, raios de sol ao fundo, mascote = barra de chocolate com óculos escuros e tênis. Gere sem texto e adicione o texto no Canva (IA costuma errar letras), ou use as versões com texto.

**Cinema (sem texto):** Wide horizontal web banner, 2:1 ratio, flat vector cartoon style with thick dark brown outlines and vibrant solid colors. A cute chocolate bar mascot wearing sunglasses and sneakers sits in a red cinema seat holding a bucket of popcorn and a colorful imported candy, looking at a big movie screen glowing with a sunburst ray pattern. Floating around: film clapperboard, film strip, candy wrappers, soda can, stars. Deep navy blue and warm yellow palette, playful and energetic, clean empty space on the left third for text, no real brands, no real movie characters, no logos.

**Cinema (com texto):** same as above, with the headline text "HYPE NO CINEMA" in a bold chunky yellow cartoon font with dark outline, and the subtitle "Os doces dos seus filmes favoritos".

**Quiz (sem texto):** Wide horizontal web banner, 2:1 ratio, flat vector cartoon style with thick dark brown outlines and vibrant solid colors. A cute chocolate bar mascot wearing sunglasses and sneakers holding a glowing magic wand, surrounded by four colorful shield-shaped house crests (one chocolate brown, one neon pink, one crunchy yellow, one icy blue), sparkles, stars, candies and a soda can floating in the air. Purple and magenta palette with a sunburst ray background, magical and fun mood, clean empty space on the left third for text, no real brands, no copyrighted characters, no logos.

**Quiz (com texto):** same as above, with the headline text "DESCUBRA A SUA CASA" in a bold chunky yellow cartoon font with dark outline, and the subtitle "Faça o quiz e veja seus doces".

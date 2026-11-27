# Escopo — E-commerce Doce Hype Self-Hosted (Coolify/KVM1)

Nov 23, 2026 · @Matheus

## 1. Visão geral e objetivo

O objetivo é migrar a Doce Hype da Nuvemshop para um e-commerce 100% próprio e personalizado, hospedado no VPS KVM1 da Hostinger, com deploy e orquestração via Coolify. A loja atual (docehype.com.br) será reconstruída do zero, sem as limitações de plataforma SaaS: controle total do código, do banco de dados, dos custos recorrentes (sem taxa por plataforma) e da estética cartoon retrô já definida para a marca.

Três ganhos concretos motivam a troca: (1) eliminar a mensalidade e as taxas por transação da Nuvemshop; (2) ter liberdade total de layout e funcionalidades (hoje limitadas pelos temas da plataforma); (3) abrir caminho para vender também no Google Shopping, o que exige controle fino sobre feed de produtos, dados estruturados e políticas de conformidade — mais difícil de garantir dentro de um SaaS fechado.

Escopo fechado desta fase: loja (frontend), painel administrativo, pagamento via Mercado Pago, cálculo e emissão de frete com geração de tickets/etiquetas, e emissão fiscal (NF-e) via integração com o Bling. Carrinho, estoque, cupons e cadastro de cliente entram no MVP; recursos avançados (assinatura, marketplace, app mobile) ficam fora desta rodada.

## 2. Arquitetura e infraestrutura

**Servidor:** VPS KVM1 da Hostinger (2 vCPU / 8 GB RAM / 100 GB NVMe nos planos atuais) rodando Ubuntu 22.04/24.04 com Docker, orquestrado pelo Coolify (PaaS self-hosted que automatiza build, deploy, SSL/Let's Encrypt, backups e proxy reverso via Traefik).

**Stack recomendada** (equilíbrio entre robustez e facilidade de manutenção por uma equipe pequena):

- **Frontend da loja:** Next.js (React), renderização híbrida (SSR/SSG) — essencial para SEO e para o Google indexar corretamente páginas de produto (requisito também do Google Shopping, seção 8).
- **Backend/API:** Node.js (NestJS) ou Laravel — expõe a API usada pelo frontend e pelo painel admin, e centraliza as integrações (Mercado Pago, Bling, frete).
- **Banco de dados:** PostgreSQL (container gerenciado pelo Coolify, com backup automático diário para o Object Storage da Hostinger ou S3).
- **Cache/fila:** Redis — sessões, cache de catálogo e fila de jobs assíncronos (emissão de NF-e, envio de e-mail, webhooks).
- **Armazenamento de imagens:** bucket S3-compatível (Hostinger Object Storage ou Cloudflare R2) + CDN na frente (Cloudflare) para servir imagens de produto rapidamente — impacta Core Web Vitals, que o Google usa como fator de ranqueamento e de qualidade de loja.
- **E-mail transacional:** serviço dedicado (Resend, SES ou o próprio Hostinger Mail) para confirmação de pedido, rastreio e notas fiscais.

**Deploy:** cada serviço (frontend, API, banco, Redis) como um recurso separado no Coolify, com pipelines de deploy via Git (push na branch `main` dispara build automatico). Ambiente de staging (subdomínio `staging.docehype.com.br`) espelhando produção para testar antes de publicar.

**Segurança:** HTTPS obrigatório (SSL automatico do Coolify), WAF/proteção básica via Cloudflare na frente do servidor, backups diários do banco com retenção de 30 dias, e variáveis sensíveis (chaves do Mercado Pago, Bling, etc.) geridas como secrets no Coolify — nunca em código versionado.

## 3. Mapa de páginas do site (frontend)

| Página | Função | Pontos de atenção |
| --- | --- | --- |
| Home | Banners (estética cartoon retrô), destaques, categorias, mais vendidos | Core Web Vitals — imagens otimizadas/lazy-load |
| Listagem de categoria | Grid de produtos, filtros (sabor, tipo, preço), ordenação, paginação | URLs amigáveis e indexação para SEO |
| Busca | Busca de produtos com sugestões | — |
| Página de produto | Fotos, descrição, preço, variações (sabor/tamanho), estoque, avaliações, produtos relacionados, botão comprar | Dados estruturados `schema.org/Product` obrigatórios para Google Shopping (seção 8) |
| Carrinho | Itens, quantidade, cupom de desconto, cálculo de frete em tempo real | Integração com cálculo de frete (seção 7) |
| Checkout | Dados do cliente, endereço (CEP automático), método de envio, pagamento (Mercado Pago) | Página segura (HTTPS), mínimo de cliques possível |
| Confirmação de pedido | Resumo, status do pagamento, nota fiscal (quando emitida) | Disparo de e-mail transacional |
| Minha conta / login | Cadastro, login, dados pessoais, endereços salvos | LGPD — consentimento e política de privacidade |
| Meus pedidos | Histórico, status, rastreio, 2ª via de NF-e | Consumo da API do Bling para status fiscal |
| Institucional — Sobre | História da marca, mascote, Carlos Lehmann como referência visual | — |
| Blog | Listagem de posts e página de post individual, leitura pública — conteúdo educativo/institucional para atrair e converter leads | Editado pelo painel admin (aba Blog); URLs amigáveis e dados estruturados Article ajudam SEO e captação de leads |
| Políticas | Trocas e devoluções, privacidade, termos de uso, perguntas frequentes | Obrigatório para aprovação no Google Merchant Center (seção 8) |
| Contato / Suporte | Formulário, WhatsApp, e-mail, telefone visível | Exigido pelas políticas de atendimento do Google |
| Páginas de erro (404/500) | Redirecionamento amigável | Evita quebra de SEO |

## 4. Painel administrativo

| Aba | Função |
| --- | --- |
| Dashboard | Vendas do dia/mês, ticket médio, pedidos pendentes, produtos com estoque baixo |
| Pedidos | Lista com filtro por status (pago, separando, enviado, entregue, cancelado); detalhe do pedido; emissão manual/reemissão de NF-e; geração de etiqueta/ticket de envio |
| Produtos | CRUD de produtos, variações (sabor/tamanho), fotos, preço, estoque, categorias, SEO (title/description/slug), atributos exigidos pelo Google Shopping (GTIN/EAN, marca, categoria Google) |
| Estoque | Controle de quantidade, alertas de estoque mínimo, histórico de movimentações |
| Clientes | Lista de clientes, histórico de compras, dados de contato |
| Cupons/Promoções | Criar cupons (%, valor fixo, frete grátis), período de validade, limite de uso |
| Frete | Configuração de transportadoras, tabelas de preço/região, integração com cálculo de frete (seção 7) |
| Financeiro | Status de pagamentos (Mercado Pago), conciliação, taxas, extrato |
| Fiscal | Status da emissão de NF-e (sincronizado com Bling), log de erros de emissão, reenvio |
| Feed Google Shopping | Visualização/exportação do feed de produtos, status de aprovação no Merchant Center, alertas de produtos reprovados |
| Conteúdo (CMS) | Banners da home, páginas institucionais, políticas |
| Blog | Editor de posts (título, texto rico, imagem de capa, categorias/tags, SEO), agendamento de publicação, rascunhos, e CTA de captura de lead no fim de cada post — alimenta diretamente a página pública do Blog |
| Usuários/Permissões | Login da equipe com níveis de acesso (admin, operacional) |
| Configurações | Dados da empresa (CNPJ, endereço), chaves de API (Mercado Pago, Bling), e-mail transacional, Meta Pixel (ID do pixel Facebook/Instagram Ads) e Google Tag (Google Ads/Analytics/GTM) — disparados nas páginas de produto, carrinho, checkout e confirmação de pedido, para rastrear visualização, carrinho, início de checkout e compra |

## 5. Pagamentos — integração Mercado Pago

**Modelo de integração:** Checkout Pro ou Checkout Bricks (API Orders) do Mercado Pago, mantendo as condições já praticadas pela Doce Hype — 3x sem juros no cartão (parcelamento em até 10x) e 5% de desconto no Pix para compras acima de R$150. O backend cria a preferãncia/ordem de pagamento com os itens do carrinho e o desconto do Pix aplicado condicionalmente antes de enviar ao Mercado Pago.

**Métodos aceitos:** cartão de crédito (parcelado), Pix e, opcionalmente, boleto.

**Fluxo técnico:**

1. Cliente finaliza o pedido → API cria a ordem no Mercado Pago e redireciona (ou renderiza o Brick) para pagamento.
2. Mercado Pago processa e envia uma notificação **webhook** (`topic: orders`) para um endpoint HTTPS próprio, configurado em "Suas integrações → Webhooks" no painel de desenvolvedores.
3. O endpoint valida a autenticidade da notificação via assinatura HMAC (header `x-signature`), comparando com a chave secreta da aplicação — passo obrigatório para evitar notificações falsas.
4. Pedido aprovado → dispara automaticamente a emissão da NF-e (seção 6) e a geração do ticket de envio (seção 7), via fila (Redis) para não travar a resposta ao usuário.
5. Status do pedido atualizado em tempo real no painel admin e na área "Meus pedidos" do cliente.

**Boas práticas:** usar URLs de teste separadas da produção durante o desenvolvimento (credenciais sandbox), responder ao webhook em até 22 segundos (limite do Mercado Pago), e sempre confirmar o status consultando a API (`GET /v1/orders/{id}`) em caso de dúvida, nunca confiar só no payload do webhook.

## 6. Fiscal — integração com Bling para emissão de NF-e

O Bling funciona como ERP fiscal: concentra cadastro de produtos/clientes, emite NF-e, NFC-e e NFS-e junto à SEFAZ, e contém o certificado digital da Storm Mídia/Doce Hype usado para assinar as notas. A loja própria não emite nota fiscal diretamente — ela envia o pedido ao Bling, que emite e retorna o status.

**Autenticação:** a API v3 do Bling usa OAuth 2.0 — é necessário registrar um aplicativo no portal de desenvolvedores do Bling (vinculado à conta da Doce Hype) para obter `client_id`/`client_secret` e gerar o token de acesso (com refresh token) usado pela API do e-commerce.

**Fluxo de integração:**

1. Pedido aprovado no Mercado Pago (seção 5) → job assíncrono envia os dados do pedido (cliente, itens, valores, frete) para a API do Bling, criando o pedido de venda lá.
2. Configura-se no Bling a regra para faturamento/emissão automática de NF-e a partir desse pedido (modelo usado por integrações equivalentes de e-commerce com Bling).
3. Bling emite a NF-e junto à SEFAZ e retorna (via webhook do Bling ou consulta periódica da API) o XML/DANFE e o status da nota.
4. API do e-commerce grava o status, disponibiliza o DANFE/XML na área "Meus pedidos" do cliente e no painel admin (aba Fiscal).
5. Falha na emissão (ex.: dado cadastral incorreto) → alerta no painel admin para correção manual e reenvio.

**Sincronização de produtos/estoque:** opção A — o catálogo é mantido na própria loja e replicado ao Bling via API apenas para fins fiscais/estoque; opção B — o Bling é a fonte de verdade de estoque e a loja consulta/atualiza via API em tempo real. Recomenda-se a opção A para manter a loja rápida e independente, sincronizando estoque a cada pedido e por rotina periódica de conciliação.

**Pontos de atenção:** cadastro fiscal completo de cada produto (NCM, CEST, origem) antes do primeiro disparo; ambiente de homologação do Bling para testar emissões sem gerar notas válidas; monitorar limites de requisição da API (rate limit) e tratar códigos de erro de forma robusta, já que falha na emissão fiscal nunca pode travar a confirmação do pedido ao cliente.

## 7. Frete e emissão de tickets de envio

**Cálculo de frete no carrinho:** integração com uma API de cálculo de frete (Correios diretamente, ou um agregador como Melhor Envio/Frenet, que já cobre Correios e transportadoras privadas com uma única integração) — o cliente informa o CEP e vê opções de prazo/valor antes de pagar.

**Emissão de ticket/etiqueta:** após o pagamento aprovado, o pedido entra na fila de "a enviar"; no painel admin, a equipe gera a etiqueta de postagem (ticket) com um clique — a API do agregador de frete retorna o PDF da etiqueta e o código de rastreio, que é salvo no pedido e enviado por e-mail ao cliente.

**Rastreio:** o código de rastreio alimenta a área "Meus pedidos", com atualizações de status (postado, em trânsito, entregue) via webhook do agregador ou consulta periódica.

**Relevante para o Google Shopping:** o Google exige que a política de frete (custo e prazo) esteja visível e configurada no Merchant Center, podendo ser restrita por produto via atributo de feed; manter o cálculo do site e o informado ao Google sempre consistentes evita reprovação de produtos (seção 8).

## 8. Conformidade com políticas do Google e Google Shopping

**Atenção: a aprovação no Google Merchant Center é pré-requisito obrigatório deste projeto, não um item opcional.** Nenhuma fase do plano de ação (seção 9) é considerada concluída sem o feed de produtos, a formatação/marcação estruturada e os requisitos de loja abaixo validados e aceitos pelo Google — isso inclui corrigir qualquer reprovação antes de seguir para o lançamento dos anúncios.

Por ser uma loja 100% própria (fora de um marketplace/SaaS que já resolve isso), o site precisa ser construído desde o início cumprindo os requisitos do Google Merchant Center, para poder anunciar no Google Shopping sem reprovações:

**Requisitos do site (Merchant Center — "online store requirements"):**

- Página de política de devolução clara, com custo e prazo de devolução e link para a política completa (obrigatório).
- Informações de suporte ao cliente visíveis (contato, e-mail/telefone, horário de atendimento).
- Checkout seguro (HTTPS em todo o fluxo de compra).
- Métodos de pagamento e preços claros, sem custos ocultos no checkout.
- Política de privacidade e termos de uso publicados.

**Dados do produto (feed/schema):**

- Marcação estruturada `schema.org/Product` em cada página de produto (nome, preço, disponibilidade, GTIN/EAN, marca) — o Google usa isso para validar o feed automaticamente contra o que está no site.
- Feed de produtos enviado ao Merchant Center (via Content API ou arquivo XML/CSV agendado) com atributos obrigatórios: id, título, descrição, link, imagem, preço, disponibilidade, categoria do Google, marca e GTIN.
- Atualização de preço e disponibilidade no máximo a cada 30 dias (recomendado diário para itens com estoque variável) — o painel admin deve gerar esse feed automaticamente a partir do catálogo (seção 4).
- Conteúdo proibido em anuncios do Shopping (ex.: alegações de saúde não comprovadas) não pode aparecer nas descrições de produto, já que doces importados podem atrair revisão mais atenta de categoria alimentar.

**Conduta geral:**

- Site deve carregar bem em mobile e ter boa performance (Core Web Vitals), já coberto pela arquitetura Next.js + CDN (seção 2).
- Em 2026 o Google consolidou as políticas de anúncios do Shopping e listagens gratuitas em um conjunto único de políticas do Shopping — vale revisar o Merchant Center logo antes do lançamento, já que os critérios de aprovação são atualizados com frequência.

Recomenda-se cadastrar a conta do Merchant Center em paralelo ao desenvolvimento (não só ao final), para identificar cedo qualquer exigência adicional específica da categoria de alimentos importados.

## 9. Plano de ação e fases

Estimativa de \~11 semanas de uma rodada de desenvolvimento até o go-live, com integrações e conformidade Google correndo em paralelo ao desenvolvimento, não depois dele — por isso a conta no Merchant Center deve ser aberta já na fase 1.

## 10. Riscos e pontos de atenção

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Migração de dados da Nuvemshop (produtos, clientes, histórico de pedidos) | Perda de histórico ou erro de cadastro fiscal | Exportar catálogo e clientes da Nuvemshop, validar manualmente antes da migração; manter a loja antiga no ar até confirmar o novo site estável |
| Reprovação no Google Merchant Center | Atraso no lançamento dos anúncios no Shopping | Abrir a conta e validar requisitos (seção 8) em paralelo ao desenvolvimento, não só ao final |
| Responsabilidade de manutenção do servidor próprio (sem suporte de plataforma SaaS) | Downtime em caso de falha de infraestrutura | Backups diários automatizados, monitoramento (uptime/alertas), ambiente de staging para testar antes de publicar |
| Erros de emissão fiscal (NF-e) por dados cadastrais incompletos | Pedido pago sem nota emitida, risco fiscal | Validação de cadastro fiscal (NCM/CEST) antes do go-live, fila com retenção/alerta para falhas de emissão |
| Webhook do Mercado Pago não confirmado ou duplicado | Pedido não atualizado ou processado duas vezes | Validação de assinatura HMAC, idempotência por `order_id`, consulta ativa à API em caso de dúvida |

**Próximo passo sugerido:** validar este escopo, depois detalhar o catálogo de produtos (atributos fiscais e de feed) e abrir a conta no Google Merchant Center e o aplicativo OAuth no Bling, já na fase 1.

&#91;embedded content: arquitetura · Coolify + integrações externas\]

&#91;embedded content: roteiro · 6 fases, 11 semanas\]

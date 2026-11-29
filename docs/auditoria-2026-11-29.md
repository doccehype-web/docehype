# Auditoria do projeto Doce Hype — 29/11/2026

Escopo: código da loja (`loja/`), site de teste `teste.docehype.com.br`, configuração do Coolify (aplicação, banco, volume, variáveis). Commit de referência: `4336aa9`.

**Como foi feito:** leitura de código, varreduras automáticas (autenticação de todas as ações e rotas, segredos, HTML injetado, SQL cru, dependências), chamadas reais ao site de teste (cabeçalhos, rotas protegidas, cache, compressão, tempo de resposta) e inspeção do painel do Coolify.
**O que NÃO foi feito:** teste de invasão, teste de carga, Lighthouse/Web Vitals reais, leitor de tela, celular físico, firewall/SSH do servidor, 2FA das contas externas (Coolify, GitHub, Hostinger, Registro.br), pagamentos reais e NF-e real.

---

## 1. Resumo

| Área | Situação |
|---|---|
| Segurança da aplicação | **Boa.** Sem falha grave encontrada. |
| Dados e continuidade | **Crítico:** não há backup do banco nem das fotos. |
| Dependências | 6 avisos (1 moderado, 5 altos), de baixo risco prático, mas pedem atualização planejada. |
| Operação | Sem monitoramento, sem alertas, sem testes automáticos. |
| Desempenho | **Bom hoje** (resposta de 0,1 a 0,3 s). Não escala sem cache. |
| SEO / acessibilidade | Boa base, com 3 pontos a melhorar. |
| LGPD | Parcial: faltam exportar/excluir dados do cliente. |
| Comercial | "3x sem juros" divulgado sem estar ligado no Mercado Pago. |

**Antes de abrir ao público (bloqueadores):** itens 1, 2, 3 e 4 abaixo.

---

## 2. Achados por prioridade

### CRÍTICO

**C1. Nenhum backup agendado (banco e fotos).**
Evidência: Coolify → banco → Backups: "0 schedules, 0 executions". As fotos (47 MB, 236 produtos) estão só no volume `…-uploads`, também sem cópia.
Risco: perder disco, volume ou fazer um erro de deploy = perder pedidos, clientes e fotos.
**Atualização 29/11:** agendamento diário do banco criado no Coolify (03:00 UTC, retenção de 14 cópias), com teste manual aprovado, mas ainda só no servidor. Faltam o destino externo na Hostinger, as fotos e o teste de restauração.
Correção: agendar backup diário do PostgreSQL no Coolify para um destino externo (Hostinger Object Storage, Cloudflare R2 ou Backblaze B2), reter 14 a 30 dias, **testar uma restauração**, e copiar o volume de fotos (por exemplo `restic`/`rclone` semanal). O código-fonte já está no GitHub.

### ALTO

**A1. "3x sem juros" anunciado sem ativação.** O checkout do Mercado Pago cobra juros do cliente a partir de 2x (print do pedido DH71APW2A7B). Custo para o vendedor, segundo a tela do Mercado Pago: 2,99% + 6,61% ≈ 9,6% por venda em 3x. Anunciar o que não é cumprido é risco de reclamação e de publicidade enganosa (CDC).
Correção: ativar "Parcelado vendedor" na conta real **ou** tirar a promessa dos textos e dos banners (a arte tem "3x sem juros" desenhada).

**A2. Administrador sem 2FA obrigatório.** O 2FA existe e funciona, mas é opcional por usuário. Quem tem acesso ao painel vê dados pessoais e as integrações.
Correção: tornar obrigatório para o perfil administrador e ativar 2FA também no Coolify, GitHub, Hostinger, Registro.br, Mercado Pago, Bling e Melhor Envio.

**A3. Segredos como variáveis de build no Coolify.** `ADMIN_PASSWORD` e `DATABASE_URL` estão marcadas como disponíveis no build; isso as grava no histórico da imagem e nos logs de build. `ADMIN_PASSWORD` só serve para criar o primeiro admin. `DEMO_MODE` também está definido.
Correção: marcar "não disponível no build" (como foi feito com `CRON_SECRET` e `SECRETS_KEY`), **remover `ADMIN_PASSWORD`** do Coolify depois de confirmar que o admin existe e trocar a senha dele, e **remover `DEMO_MODE`** na produção.

**A4. Sem monitoramento nem alerta.** O site tem `/api/health`, mas nada o consulta. Erros só vão para o log do container.
Correção: monitor externo gratuito de disponibilidade em `/api/health` (UptimeRobot ou similar) com aviso por e-mail/WhatsApp, e um serviço de erros (Sentry) quando houver tráfego.

**A5. Sem testes automáticos nem CI.** O único portão é o build do Coolify. Durante o trabalho, cada função crítica foi testada com scripts descartáveis (pagamento, estoque, frete, Bling), mas nenhum ficou no repositório.
Correção: guardar esses testes em `loja/scripts/tests/` e rodar antes de cada publicação (GitHub Actions ou na mão).

**A6. Dependências com 6 avisos (`npm audit`).** `next` (via `postcss`), `prisma` (via `@prisma/config`, `effect`, `deepmerge-ts`).
Avaliação: o `postcss` só roda no build e processa o nosso CSS, não CSS de visitante; o Prisma CLI só roda em manutenção e não recebe entrada externa. **Risco prático baixo.** A correção exige Next 16 e Prisma 7 (mudanças grandes).
Correção: atualizar em uma ramificação, com os testes do item A5, depois da virada.

**A7. LGPD incompleta.** Existem consentimento de cookies, política de privacidade e consentimento no cadastro. Faltam: o cliente exportar ou excluir os próprios dados, regra de retenção de pedidos e clientes (só o log de auditoria apaga sozinho, após 180 dias), e canal do encarregado de dados na política.
Correção: tela "Meus dados" (exportar e pedir exclusão) e anonimização de cadastros antigos.

### MÉDIO

**M1. CSP sem `script-src`.** Hoje: `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`. O XSS é contido pela sanitização de HTML, mas não há segunda barreira.
Correção: CSP em modo "report-only" com nonce, considerando GTM/Pixel/Instagram.

**M2. Nenhuma página usa cache.** Tudo é renderizado a cada visita. Hoje a resposta leva 0,1 a 0,3 s, mas as listagens carregam o **catálogo inteiro** (118 produtos com fotos, variações, avaliações e categorias) e filtram na memória.
Correção: `revalidate` curto (30 a 60 s) na home, categorias e produtos; paginação no banco quando passar de uns 500 produtos.

**M3. Estoque preso por pedido não pago.** O estoque baixa na criação do pedido e só volta após 72 h. Um Pix não pago segura estoque por 3 dias.
Correção: `UNPAID_ORDER_HOURS` menor (por exemplo 2 a 24 h).

**M4. Frete cai em silêncio na tabela fixa** quando o Melhor Envio falha ou falta o CEP de origem. O cliente vê valores fixos e a equipe não é avisada.
Correção: aviso no painel (faixa vermelha) quando o frete real falhar; tornar obrigatório o CEP de origem.

**M5. Limpeza de dados antigos ausente.** Sessões expiradas, linhas de limite de tentativas e jobs concluídos nunca são apagados. Fotos de avaliações e produtos excluídos ficam órfãs no disco.
Correção: rotina na tarefa agendada `/api/cron/bling` (ou nova) e remoção do arquivo junto com o registro.

**M6. Cloudflare à frente exige `TRUST_CLOUDFLARE=1`.** Sem isso, os limites de tentativa passam a agrupar todos os visitantes pelo IP da Cloudflare. Hoje (Traefik direto) o IP está correto.

**M7. E-mails: SPF, DKIM e DMARC.** Não verifiquei o DNS do domínio. Sem isso os e-mails do Resend caem no spam.
Correção: seguir a verificação de domínio do Resend e publicar o DMARC no Registro.br.

**M8. Dados pessoais em texto no banco** (CPF, telefone, endereço). Prática comum, mas dependente do disco e dos backups. O Postgres está com SSL desativado (rede interna do Docker, aceitável).
Correção: disco do VPS criptografado ou backups criptografados.

**M9. Acessibilidade.** O pop-up de saída fecha com Esc e tem foco inicial, mas **não prende o foco** (o Tab sai dele). A ordem das setas dos carrosséis é correta, mas não foi testada em leitor de tela.

### BAIXO

- **SEO:** faltam os dados estruturados `Organization` e `WebSite` na home (produto e blog já têm). Sitemap com 162 endereços e robots corretos (o site de teste fica oculto; na virada o robots abre sozinho quando `SITE_URL` for `https://docehype.com.br`).
- **Cadastro** revela se o e-mail já existe (mensagem diferente). Há limite de tentativas; aceitável.
- **ViaCEP** é consultado direto do navegador (terceiro recebe o CEP).
- **Painel no celular:** a lista de 249 bandeiras no cadastro de produto tem botões pequenos.
- **Código:** sem ESLint; `admin.ts` com 420 linhas e um único `globals.css` de 560 linhas. Funciona, mas pede organização quando crescer.

---

## 3. O que está bem (verificado)

- **Sessão:** cookie `httpOnly`, `sameSite=lax`, `secure` em HTTPS; token guardado só como hash; expiração.
- **Senhas:** scrypt com sal aleatório e comparação em tempo constante; admin com mínimo de 10 caracteres.
- **Autenticação:** das 13 ações públicas, todas têm limite de tentativas; todas as demais ações e as páginas do painel exigem login. Teste real: `/admin/exportar/leads` sem login responde 401, o webhook do Mercado Pago sem assinatura 401, a rota agendada sem segredo 401, `/media/../../package.json` 404.
- **Limite de tentativas** atômico (uma instrução SQL), por IP e por e-mail.
- **Pagamento:** valor sempre calculado no servidor; webhook confere assinatura e consulta o pagamento no Mercado Pago; valor diferente do pedido fica retido; `markPaid` é idempotente.
- **Estoque e cupom:** baixa atômica com condição (não fica negativo em compras simultâneas).
- **HTML:** Markdown passa por `sanitize-html`; JSON-LD escapa `<`; sem SQL cru além de `SELECT 1` e do limite de tentativas.
- **Uploads:** imagens reprocessadas por `sharp` (descarta o que não é imagem); vídeo confere assinatura do arquivo; painel confere a origem.
- **Cabeçalhos:** HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; HTTP redireciona para HTTPS.
- **Infraestrutura:** container sem root com healthcheck; banco **sem acesso público**; fotos em volume persistente; `SECRETS_KEY` definida (chaves de integração criptografadas).
- **Desempenho:** JS compartilhado 103 kB; páginas comprimidas (gzip); imagens sob demanda em vários tamanhos com cache de 1 ano; fontes servidas pelo próprio site.
- **Rastreabilidade:** log de auditoria das ações do painel, com IP.

---

## 4. Plano sugerido

**Antes da virada (1 a 2 dias):** C1, A1, A2, A3, M7, M3, `SITE_URL` de produção, ativar o Parcelado vendedor ou mudar os textos, preencher CEP de origem, recolar as chaves e fazer um pedido completo (Pix e cartão) com baixa de estoque, NF-e em rascunho e rastreio.
**Primeira semana depois:** A4, A5, M2, M4, M5, M9.
**Primeiro mês:** A6 (Next 16 e Prisma 7), A7, M1, M8, SEO do item "Baixo".

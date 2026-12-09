# Deploy na KVM da Hostinger com Coolify

## 1. Criar o servidor (tela do hPanel)

Na tela "Escolha um sistema operacional ou aplicativo":

1. Não use AlmaLinux. A aba **Aplicação** não tem o Coolify: use **Ubuntu 24.04** (ou a opção "com Coolify", se a lista de Sistema Operacional mostrar uma).
2. Se for Ubuntu simples, entre por SSH e instale o Coolify:
   `curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash`
3. Defina a senha de root (ou chave SSH) e finalize. Anote o **IP** do servidor.

Depois de criado:

- Confira os recursos do plano. Com **4 GB de RAM**, crie swap antes do primeiro build:
  ```bash
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  ```
- Firewall da Hostinger: liberar **22, 80, 443** e **8000** (painel do Coolify; feche a 8000 depois de dar domínio ao painel).

## 2. DNS

No provedor do domínio, crie registros **A** apontando para o IP do servidor:

| Nome | Valor |
| --- | --- |
| `@` (docehype.com.br) | IP |
| `www` | IP |
| `coolify` (opcional, para o painel) | IP |

Se usar Cloudflare, deixe a nuvem **cinza (DNS only)** até o certificado ser emitido; depois pode ativar o proxy com SSL "Full (strict)".

## 3. Primeiro acesso ao Coolify

1. Abra `http://IP:8000` e **crie a conta de administrador na hora** (o primeiro cadastro vira dono do servidor).
2. Settings → defina a URL do painel (`https://coolify.docehype.com.br`) para ter HTTPS.
3. Servers → localhost → confirme que está "Reachable".

## 4. Código no GitHub (privado)

A pasta não tem `.git`. No computador:

```powershell
cd "C:\Users\Nicopel Embalagens\Documents\doce-hype-main\doce-hype-main"
git init
git add .
git commit -m "Loja Doce Hype"
```

Crie um repositório **privado** no GitHub e faça `git remote add origin ...` + `git push -u origin main`.
O `CREDENCIAIS-DEMO.md` já está no `.gitignore`: continua no seu computador, mas não vai para o GitHub (a senha ficaria no histórico). Na produção o seed usa `ADMIN_PASSWORD`.

No Coolify: Sources → GitHub App (ou Deploy Key) para ele ler o repositório privado.

## 5. Banco de dados

Project → New Resource → Database → **PostgreSQL 17**. Deixe "Public" desligado.
Copie a **Postgres URL (internal)**, no formato `postgres://usuario:senha@host:5432/banco`.
Se o Prisma reclamar do formato, troque o início para `postgresql://`.

**Atenção ao volume:** o Coolify propõe `/var/lib/postgresql` (caminho do Postgres 18). Com a imagem `postgres:17-alpine`
o volume precisa ficar em **`/var/lib/postgresql/data`**, senão os dados vão para um volume anônimo e somem quando o
container é recriado. Ajuste em Persistent Storage **antes** do primeiro Start. O Coolify não deixa editar o volume
depois: é preciso apagá-lo e adicionar outro.

**Domínios:** o painel do Coolify e a loja usam endereços diferentes (ex.: `coolify.docehype.com.br` e `teste.docehype.com.br`).
O campo *Instance's Domain* em Settings é só do painel.

## 6. A aplicação

New Resource → Private Repository → escolha o repositório.

| Campo | Valor |
| --- | --- |
| Build Pack | **Dockerfile** |
| Base Directory | `/` |
| Dockerfile Location | `/Dockerfile` |
| Ports Exposes | `3000` |
| Domains | `https://docehype.com.br,https://www.docehype.com.br` |

**Environment Variables:**

| Nome | Valor |
| --- | --- |
| `DATABASE_URL` | URL interna do passo 5 |
| `SITE_URL` | `https://docehype.com.br` |
| `ADMIN_EMAIL` | e-mail do dono |
| `ADMIN_PASSWORD` | senha forte (mín. 10 caracteres) |

Opcionais:

| Nome | Para quê |
| --- | --- |
| `TRUST_CLOUDFLARE=1` | Só se o domínio passa pelo proxy do Cloudflare (nuvem laranja). Sem isso, o limite de tentativas usa o IP que o Traefik do Coolify registra. |
| `SECRETS_KEY` | **Recomendado.** Texto longo e aleatório (32+ caracteres) que protege as chaves de API coladas em Admin → Integrações. Defina uma vez e não troque (trocar obriga a colar as chaves de novo). |
| `UNPAID_ORDER_HOURS` | Horas até cancelar pedido do site sem pagamento e devolver o estoque (padrão 72; `0` desliga). |

Não defina `DEMO_MODE` na produção. Não defina `MP_ACCESS_TOKEN` até integrar o Mercado Pago.
**Não defina `NODE_ENV`** no Coolify: com ele ativo no build, o `npm ci` pula TypeScript e Prisma e o build falha
(o Dockerfile já define `NODE_ENV=production` para a execução).

**Persistent Storage** (obrigatório, senão fotos enviadas pelo painel somem a cada deploy):
Volume Mount, destino `/repo/loja/public/uploads`.

Clique em **Deploy**. O primeiro build demora alguns minutos.

## 7. Criar tabelas e carregar o catálogo (uma vez)

Application → **Terminal** (ou `docker exec -it <container> sh` no servidor):

```bash
npx prisma db push
node scripts/seed.mjs
```

O seed é seguro para repetir (não apaga pedidos nem edições). Ele cria o administrador com `ADMIN_EMAIL`/`ADMIN_PASSWORD`.

Teste: `https://docehype.com.br/admin`, `/robots.txt`, `/feed/google.xml`.

## 8. Antes de testar com clientes: primeiro como staging

Recomendado subir antes com o domínio temporário que o Coolify gera (`*.sslip.io`) e `DEMO_MODE=1`.
Assim o botão "Simular pagamento aprovado" funciona e o `robots.txt` bloqueia o Google.
Quando estiver tudo certo: `SITE_URL=https://docehype.com.br`, remova `DEMO_MODE` e redeploy.

**Atenção:** com `SITE_URL` de produção e sem Mercado Pago, o pedido fica "aguardando pagamento" e a página manda o cliente
combinar o pagamento no WhatsApp. Pagamento automático só depois da integração (ver `docs/pendencias.md`).

## 9. Backups e manutenção

- Coolify → banco → **Backups**: agende dump diário (ideal com destino S3/R2).
- O volume `uploads` também precisa de backup (as fotos enviadas pelo painel só existem nele).
- Atualizar o site: `git push` → Coolify faz o deploy (ative o webhook do GitHub / Auto Deploy).
- Mudou o `schema.prisma`? Rode `npx prisma db push` no terminal após o deploy.

## 10. Depois de atualizar o código (campos novos no banco)

Quando uma atualização traz colunas novas (ex.: país/bandeira do produto, índices), rode no terminal do container:

```bash
npx prisma db push --skip-generate
```

Para preencher a bandeira dos produtos já cadastrados a partir da linha "Origem" da descrição (só preenche quando é seguro; os demais você escolhe no painel):

```bash
node scripts/backfill-country.mjs          # simulação, mostra o que faria
node scripts/backfill-country.mjs --apply  # grava
```

## 11. Integrações, Hype Club e e-mail

- **Admin → Integrações:** cole as chaves do Mercado Pago, Resend, Bling, frete e Instagram (ficam criptografadas). Cada uma tem o botão "Testar conexão".
- **Bling (OAuth):** no aplicativo criado no portal do Bling, o *Link de redirecionamento* deve ser exatamente `https://SEU-SITE/api/bling/callback` (no teste: `https://teste.docehype.com.br/api/bling/callback`; na virada, cadastrar também o de `docehype.com.br`). Depois cole o Client ID e o Client Secret em Admin → Integrações → Bling, salve e clique em **Conectar ao Bling**. A renovação do acesso é automática.
- **Bling: pedidos, NF-e e rastreio.** Na tela de cada pedido pago (Admin → Pedidos) aparecem os botões: *Enviar pedido ao Bling*, *Gerar NF-e no Bling (rascunho)*, *Enviar NF-e à SEFAZ* (só administrador, com confirmação) e *Sincronizar*. Nada é emitido sozinho. O pedido vai ao Bling com o número da loja (`DH...`), então enviar duas vezes não duplica. Os produtos precisam existir no Bling com o **mesmo SKU** da loja (se não existirem, o item vai avulso e o histórico avisa). O **código de rastreio** volta do Bling quando a etiqueta é gerada lá: o pedido vira "enviado" e o cliente recebe o e-mail. Em Admin → Integrações → Bling, o campo *Enviar pedidos pagos ao Bling sozinho* (0/1) liga o envio automático (padrão 0).
- **Sincronização agendada:** a loja atualiza NF-e e rastreio a cada 5 minutos aproveitando as visitas. Para garantir mesmo sem visitas, a tarefa já está criada em Coolify → aplicação → *Scheduled Tasks* ("Sincronizar Bling", a cada 15 min). A imagem não tem `curl`, então o comando usa o Node: `node -e "fetch('http://127.0.0.1:3000/api/cron/bling',{headers:{authorization:'Bearer '+process.env.CRON_SECRET}}).then(r=>r.text()).then(console.log)"`. Ela depende da variável `CRON_SECRET` (texto aleatório, mínimo 16 caracteres, só em runtime). Depois de criar a variável é preciso reimplantar.
- **Cadastrar produtos no Bling:** Admin → Fiscal → *Cadastrar produtos no Bling* (só administrador). Antes, defina a **origem fiscal** em Integrações → Bling. Só envia produto ativo que já tem NCM; usa o SKU da variante (ou `DH<id>` se não tiver SKU); nunca altera produto que já existe no Bling. Hype Box não é enviada (cadastre à mão). NCM, CEST e origem devem ser confirmados com o contador.
- **Link de rastreio:** usa o Melhor Rastreio (`melhorrastreio.com.br/rastreio/CÓDIGO`), que reconhece a transportadora pelo código.
- **Pop-up de saída:** Admin → Configurações → "Pop-up de saída (WhatsApp)": liga/desliga, título, mensagem, texto do botão, mensagem que já vai escrita no WhatsApp do cliente e cupom opcional (crie o cupom antes em Cupons). Só aparece quando a pessoa está saindo da página, no máximo a cada 7 dias, e nunca no carrinho, checkout, pedido e conta.
- **Caixinha de sugestões:** formulário no rodapé da loja; as mensagens chegam em Admin → Sugestões.
- **Avaliações:** o cliente dá nota de 1 a 5 estrelas, comenta e envia até 3 fotos (reprocessadas em WebP). Nada aparece antes da aprovação em Admin → Atendimento. Cliente logado que comprou o produto ganha o selo "Compra verificada". A nota média aparece no produto e nos cartões.
- **Cadastro completo:** produto tem NCM (8 dígitos), CEST, origem fiscal, unidade, fornecedor, observações; a variação tem SKU único, EAN validado, validade do lote e local. Admin → Produtos → "Fiscal incompleto" lista o que falta para a NF-e, e o Estoque avisa validades dos próximos 30 dias. Cliente pode ser pessoa física ou jurídica (razão social, CNPJ, inscrição estadual) e é editável; o Bling recebe o contato já com esses dados.
- **Colunas novas no banco** (avaliações, sugestões, cadastro): depois do deploy, rode `npx prisma db push` no terminal do container.
- **Selos no rodapé:** Admin → Configurações → "Selos de confiança no rodapé": cole o link do Reclame Aqui e o do Google (https://...). Cada um aparece com logo quando preenchido. Os logos ficam em `loja/public/brand/reclame-aqui.svg` e `google.svg` (o do Reclame Aqui é uma versão simplificada: para usar o oficial, troque o arquivo mantendo o nome).
- **Pagamento:** o site aceita só Pix e Mercado Pago (cartão e outras formas, chave interna `cartao`).
- **Filtros da loja:** ordenar (inclui "mais bem avaliados" e "maior desconto"), categoria, país de origem, marca, preço, avaliação mínima, só disponíveis, em promoção e virais. As listas mostram a quantidade de produtos de cada opção.
- **Menu e vitrines:** no computador têm setas para os lados (somem quando não há mais para rolar); no celular o dedo rola. No celular as vitrines de produto (e o carrossel do Instagram) mostram **um item por tela**, com setas nos lados e contador ("2 de 12"). A barra de rolagem das vitrines tem trilho claro e barra escura.
- **Mercado Pago (pagamento real):** o cliente fecha o pedido e vai pagar na página do Mercado Pago (Checkout Pro): no Pix só aparece Pix, no "Mercado Pago" aparece cartão. O valor cobrado vem sempre do pedido no banco. No painel do Mercado Pago (aplicativo → Webhooks), use a URL `https://teste.docehype.com.br/api/mercadopago/webhook` (na virada, `https://docehype.com.br/api/mercadopago/webhook`) e marque o evento **Pagamentos**. O aviso só vale depois de conferido: o site confere a assinatura (a "assinatura secreta" salva em Integrações) e consulta o pagamento no Mercado Pago antes de marcar o pedido como pago; pagamento com valor diferente do pedido fica retido com um aviso no histórico. Se o cliente fechar a página, o pedido tem o botão **Pagar agora**.
- **Rastrear pedido:** página pública `/rastreio` (número do pedido + e-mail ou CPF da compra). Depois de atualizar o código com colunas novas (`blingOrderId`, `blingNfeId`), rode `npx prisma db push` no terminal do container novo.
- **Frete (Melhor Envio):** com o token salvo, o frete do carrinho, do checkout e do PDV vem da calculadora real (Correios, Jadlog etc.), usando o peso e as medidas de cada produto. Falta só preencher o **CEP de origem** em Admin → Configurações. "Testar conexão" faz um cálculo de verdade e mostra o resultado. A tabela de Admin → Frete só vale para "frete grátis acima de X" e como reserva se o Melhor Envio estiver fora do ar.
- **Imagens leves:** as fotos são gravadas em WebP e entregues em vários tamanhos sob demanda (`/media/...?w=480`), guardados em `public/uploads/.cache` (dentro do volume, pode apagar a pasta quando quiser). Não precisa de S3/R2.
- **Resend:** além da chave, preencha o *Remetente* (ex.: `Doce Hype <pedidos@docehype.com.br>`) com um domínio verificado no Resend.
- **Hype Club:** quem se cadastra recebe o e-mail de boas-vindas (se o Resend estiver configurado) e é levado ao grupo do WhatsApp. O link do grupo fica em Admin → Configurações.
- As chaves coladas no painel só valem para o que o código já usa: boas-vindas do clube, teste de conexão, Instagram e a trava do pagamento simulado. Webhook de pagamento, fila de e-mails de pedido, NF-e e etiquetas ainda são a fase de integração (ver `pendencias.md`).

## 12. Hype Box (caixa-surpresa)

Depois do deploy com esta versão: rode `npx prisma db push --skip-generate` (cria as tabelas da Hype Box) e entre em **Admin → Hype Box**.

1. Se estiver vazio, clique em **Criar tamanhos e perguntas**: nascem 3 tamanhos (R$ 150, R$ 250 e R$ 400) e 11 perguntas. Tudo é editável.
2. Os tamanhos começam com **estoque 0 (esgotados)**: defina em cada um quantas boxes dá para montar para liberar a venda.
3. A página pública é `/hype-box` (também `/categoria/hype-box`, que redireciona).
4. Cada box vendida leva as respostas do cliente para dentro do pedido (Admin → Pedidos → o pedido), e a aba mostra o resumo do que o público mais curte. **Baixar respostas (CSV)** exporta tudo.


## 13. Segurança e e-mails (versão com 2FA, auditoria e recuperação de senha)

Depois do deploy: `npx prisma db push --skip-generate` (cria as tabelas novas).

- **Ative o 2FA** de cada pessoa do painel em **Admin → Minha conta → Segurança (2FA)**. Perdeu o celular? Um administrador desativa em Usuários.
- **Auditoria:** Admin → Sistema → Auditoria mostra quem entrou, quem errou a senha/código e o que foi alterado. Guarda 180 dias.
- **E-mails da loja** (pedido recebido, pago, enviado, entregue, cancelado e "esqueci minha senha") saem pelo Resend assim que a chave e o remetente estiverem em Admin → Integrações. Antes disso ficam numa fila e são enviados sozinhos depois (até 3 dias).
- **Health check:** o container responde em `/api/health` e o Dockerfile já tem `HEALTHCHECK`. No Coolify, o status passa a mostrar *healthy*.
- **O Resend precisa de domínio verificado** (DNS: SPF/DKIM) para os e-mails não caírem no spam.

## 14. Imagens da Hype Box

- As artes ficam em `IMG HYPE BOX/` (originais, fundo preto). `node loja/scripts/prepare-box-images.mjs` tira o fundo preto e gera os WebP em `loja/public/brand/` (já gerados e versionados).
- Depois do deploy: `npx prisma db push --skip-generate` (coluna nova `image`) e `node scripts/set-box-images.mjs --apply` para colocar azul/rosa/roxa nos tamanhos de R$150/250/400 que já existem. Quem já tem imagem não é alterado.
- Para trocar a imagem de uma box: **Admin → Hype Box → Tamanhos → abrir o tamanho → Imagem da box**. Se a imagem tiver fundo preto, marque "deixar o fundo transparente". "Remover a imagem" volta ao desenho padrão.

## 15. Hype Box por modo, questionário por box, Hype ID (dez/2026)

- Depois do deploy: `npx prisma db push --skip-generate` (colunas novas: `QuizQuestion.kind`, `BoxTier.mode`, `BoxQuestion.tierId`, `BoxResponse.picks`; todas com valor padrão, nada se perde).
- `node scripts/set-box-modes.mjs --apply` coloca os tamanhos de R$150/250/400 no novo modelo (Classic, Plus, Ultra) e define o que o cliente escolhe em cada um. Rode sem `--apply` para só ver. Nomes que já foram personalizados no painel são mantidos (só o modo é ajustado).
- Capas do blog (Monster Mega 710 ml, Jelly Belly, Chicken Bite): as fotos ficam no volume `uploads`, e a loja as entrega com cache de 1 ano. Por isso `node scripts/refazer-capas-blog.mjs --apply` gera arquivos novos (`-v2`) e aponta os posts para eles. Quem trocou a capa pelo painel não é afetado.
- Escolha de produtos nas boxes Plus e Ultra: usa as categorias **Energéticos** (`energeticos`) e **Refrigerantes** (`refrigerantes`) para separar energético e refrigerante; o resto conta como produto. Produto sem categoria dessas duas é tratado como produto comum.

## Backup do banco (configurado em 29/11/2026)

- Coolify → banco `postgresql-database-4lrwbu6i3sil4ne16qktcmxt` → Backups: agendamento **diário às 03:00 UTC** (banco `postgres`), retenção local de **14 cópias / 14 dias / 2 GB**. Teste manual ("Back Up Now") deu certo: 135 KB.
- **Limitação:** a cópia fica no mesmo servidor ("Local only"). Protege de erro de deploy ou de exclusão, **não** de perda do disco da VPS.
- **Falta:** destino externo na Hostinger (Coolify → Storages → New Storage; aceita S3, SFTP, FTPS, WebDAV) e depois marcar o destino no agendamento (retenção S3: 14 cópias / 30 dias).
- **Falta:** copiar o volume de fotos `…-uploads` (47 MB) e testar uma restauração do banco.

## 16. Analytics e carrinhos abandonados (dez/2026)

1. Depois do deploy, no terminal do container: `npx prisma db push --skip-generate` (cria as tabelas `Visit` e `SavedCart`). Até lá a loja funciona normal, só não mede.
2. Confira a variável `SITE_URL` (com https://): os links do lembrete usam esse endereço.
3. E-mail: chave do Resend e remetente em Admin → Integrações. O envio automático fica em Admin → Carrinhos abandonados e começa desligado.
4. A localização usa o pacote `geoip-lite` (base GeoLite2 da MaxMind embutida, cerca de 115 MB na imagem).

## 17. Pedidos de 08/12/2026 (cadastro obrigatório, edição rápida, Hype ID)

- **Logo depois do deploy**, no terminal do container: `npx prisma db push --skip-generate` (colunas novas: `BoxQuestion.tierIds`, `BoxResponse.name/phone`, `QuizResult.phone`, `SavedCart.stage`; todas com valor padrão). Até lá a Hype Box e o Hype ID dão erro.
- Clarity: colar o ID do projeto em Admin → Configurações.
- Aviso de venda: precisa do Resend em Admin → Integrações; destinatário em Admin → Configurações.

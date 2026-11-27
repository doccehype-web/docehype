# Deploy na KVM da Hostinger com Coolify

## 1. Criar o servidor (tela do hPanel)

Na tela "Escolha um sistema operacional ou aplicativo":

1. Clique na aba **Aplicação** (não use AlmaLinux).
2. Procure **Coolify** e continue. A Hostinger instala o Docker e o Coolify sozinha.
   - Alternativa: aba Sistema Operacional → **Ubuntu 24.04** e instale o Coolify à mão
     (`curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash`).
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
| `UNPAID_ORDER_HOURS` | Horas até cancelar pedido do site sem pagamento e devolver o estoque (padrão 72; `0` desliga). |

Não defina `DEMO_MODE`. Não defina `MP_ACCESS_TOKEN` até integrar o Mercado Pago.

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

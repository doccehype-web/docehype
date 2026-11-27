# Demonstração online na Vercel

A Vercel serve para **mostrar a loja**. A hospedagem definitiva prevista é o Coolify (KVM1).

## 1. Banco de dados

No projeto da Vercel: **Storage → Create Database → Neon (Postgres)**. Escolha a região de
Washington, D.C. (`iad1`, a mesma das funções da Vercel por padrão) e conecte ao projeto.
Isso cria a variável `DATABASE_URL`.

## 2. Variáveis de ambiente (Settings → Environment Variables)

| Nome | Valor |
| --- | --- |
| `SITE_URL` | o endereço do site, ex.: `https://loja-liart-seven.vercel.app` |
| `DEMO_MODE` | `1` (libera o botão de pagamento simulado) |

Confira também em Settings → Build and Deployment se o **Root Directory** é `loja`
(quando o projeto é importado do GitHub).

## 3. Carregar o catálogo no banco (uma vez, no seu PC)

Crie `loja/.env.demo` com a conexão copiada do Neon (de preferência a *unpooled*):

```
DATABASE_URL="postgresql://..."
```

Depois, dentro de `loja`:

```powershell
node scripts/publicar-demo.mjs
```

## 4. Publicar

Um `git push` gera um novo deploy. Se as variáveis foram criadas depois, use **Redeploy**.

## Limites da demonstração online

- Envio de fotos e vídeos pelo painel não funciona (disco somente leitura). Edite na loja local.
- A loja online e a local têm **bancos separados**: o que muda em uma não aparece na outra.
- O site é público: quem tiver o link pode navegar e fazer pedidos de teste.
  O painel usa a senha da demonstração: troque-a ou apague o projeto depois da apresentação.
- O Google não indexa este endereço (robots bloqueia tudo fora do domínio oficial).
- Antes de publicar a loja de verdade: nova senha, sem `DEMO_MODE`.

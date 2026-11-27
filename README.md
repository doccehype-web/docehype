# Doce Hype: e-commerce próprio

Loja + painel administrativo, estética cartoon retrô, rodando localmente.

## Como ligar

Dê dois cliques em `INICIAR-LOJA.bat`, ou no terminal:

```powershell
cd loja
npm install
npm run setup
npm run dev
```

`npm install` e `npm run setup` só são necessários na primeira vez (rodar o setup de novo não apaga pedidos nem edições).

- Loja: http://localhost:3000
- Painel: http://localhost:3000/admin (acesso da demonstração em [CREDENCIAIS-DEMO.md](CREDENCIAIS-DEMO.md))

Requisito: Node.js 20 ou mais novo. **Não precisa de Docker nem de PostgreSQL instalado**: o banco roda embutido (porta 5433, dados em `loja/.postgres-data`).

Para testar uma compra: coloque um produto no carrinho, feche o pedido e use o botão **Simular pagamento aprovado** (só existe no modo local).

Versão otimizada (mais rápida): `npm run build` e depois `npm run start`.
Teste automático, com a loja ligada: `node scripts/teste-loja.mjs` (cria um pedido de teste e apaga no final).

## PDV: vendas pelo WhatsApp e outros canais

Painel → **PDV (nova venda)**:

1. Busque o produto (nome, SKU ou código de barras). Preço e quantidade podem ser ajustados.
2. Escolha um cliente cadastrado ou preencha um novo. Só o nome é obrigatório; o CPF é necessário para a nota.
3. Retirada em mãos ou envio, com frete da tabela ou valor combinado.
4. Informe canal, forma de pagamento, desconto e se o dinheiro já entrou.

A venda baixa o estoque e entra em Pedidos, Financeiro e Fiscal, com registro de quem lançou, preços alterados e descontos.
Depois dela: botão para enviar o resumo no WhatsApp, ticket de envio (quando há envio) e registro da NF-e.
Cancelar o pedido devolve o estoque e tira a nota da fila.

## Onde editar no painel

| O que | Onde |
| --- | --- |
| Letreiro do topo (avisos) | Conteúdo → Barra de avisos |
| Banners e produto encaixado no banner | Conteúdo → Banners |
| Carrossel do Instagram | Instagram |
| Posts (YouTube, Instagram, imagem e vídeo) | Blog |

No editor do blog, um link do YouTube ou do Instagram sozinho em uma linha vira player.
Os textos originais dos 10 primeiros posts estão em `dados/blog/`. Depois de importados, a edição é pelo painel.

## Pastas

| Pasta | O que tem |
| --- | --- |
| `assets/branding` | logo, favicon e mascote |
| `assets/banners` | artes dos banners da home |
| `assets/produtos` | fotos baixadas do site antigo |
| `dados` | planilha da Nuvemshop, dados do site, descrições novas e textos institucionais |
| `docs` | escopo, análise do site antigo e pendências |
| `loja` | código da loja e do painel |

## Tecnologia

Next.js 15 (loja, painel e API no mesmo projeto), TypeScript, Prisma e PostgreSQL.

O escopo sugeria um backend separado (NestJS ou Laravel). Optamos por um único projeto: é um serviço a menos para manter no KVM1. As regras de negócio ficam isoladas em `loja/lib`, então dá para separar depois. A fila de tarefas usa uma tabela do banco no lugar do Redis; o Redis entra quando as integrações forem ligadas.

Estrutura de `loja/`: `app/(loja)` páginas públicas · `app/admin` painel · `app/api` rotas · `lib` preços, frete, pedidos, estoque, login e feed · `prisma/schema.prisma` banco.

## Segurança já aplicada

Preços recalculados no servidor · estoque nunca fica negativo · senhas com scrypt · sessões guardadas em hash, em cookie httpOnly · limite de tentativas em login, checkout e formulários · todas as telas e ações do painel exigem login · níveis admin e operacional · textos do painel sanitizados · uploads reprocessados como imagem · pixels só carregam com consentimento · site local e staging bloqueados para o Google · servidor local só acessível no próprio computador.

## O que não vai para o Git

`.env`, `ADMIN-LOCAL.txt`, banco local, `node_modules` e `public/uploads`.

**Este repositório precisa ser privado:** ele contém a senha da demonstração e a planilha de produtos em `dados/`, que inclui o **custo** de parte deles.
Fotos enviadas pelo painel ficam só no computador ou servidor (precisam de backup ou S3/R2).

Pendências e próximas fases: [docs/pendencias.md](docs/pendencias.md).

# Análise do site atual (docehype.com.br — Nuvemshop, tema Toluca)

Levantado em 25/11/2026.

## Estrutura
- Header: faixa de avisos ("Produtos importados", cupom TANOHYPE, parcelamento até 6x), busca, conta, carrinho.
- Menu: Virais da Internet, Chocolate, Doces, Biscoitos, Snack, Bebidas (Refrigerantes, Monster), Monster (Zero Açúcar), Orientais, Marcas (Kinder, Nutella, Jelly Belly, Pringles, Monster, Milka, Nerds, Reese's, Coca-Cola, Fanta), Promo Hype.
- Home: Lançamentos, Importados, Produtos Virais, Nossas Marcas (Cosmic Dust), Nossa História, Depoimentos, Newsletter, rodapé.
- Páginas: /quemsomos, /blog, /trocas-e-devolucoes, /politica-de-privacidade, /produtos, /search.
- 115 produtos ativos no catálogo (117 linhas na planilha exportada).

## Regras comerciais visíveis
- Pix: 10% de desconto no site hoje (o escopo fala em 5% acima de R$150 — **confirmar qual vale**).
- Cartão: 3x sem juros por produto; faixa fala em até 6x (escopo diz até 10x) — **confirmar**.
- Cupom primeira compra: TANOHYPE. Selo "ESGOTADO" em itens sem estoque.

## Problemas para resolver no redesign
- Tema SaaS genérico, sem identidade; marca (cartoon retrô) não aparece.
- Sliders duplicados na home (mesmos produtos repetidos), faixa de avisos duplicada.
- Descrições curtas/padrão ("Compre online X por R$..."): reescrever com copy melhor + SEO.
- Poucas fotos por produto (1–3).
- Muitos produtos sem EAN (só 38 de 117 na planilha) — necessário para Google Shopping.
- Dois produtos Coca-Cola Plus com nomes iguais; mistura de nomes (ex.: slug "fanta-morango" com título "Fanta Pêssego") — limpar no catálogo novo.

## Identidade visual (logo enviada pelo usuário)
- Mascote: barra de chocolate com óculos escuros (raio), tênis, estilo cartoon retrô anos 30/40 (rubber hose).
- Logotipo "DOCE HYPE": fonte gorda arredondada, creme (#F5E3B3 aprox.) com contorno e sombra marrom-escuro/preto.
- Paleta inicial: creme, marrom chocolate, caramelo/laranja, azul-marinho (tênis), preto.

## Arquivos
- `assets/produtos/` — fotos baixadas (1024px, webp), nomeadas `<slug>-<n>.webp`
- `dados/produtos-site-atual.json` — nome, preço, marca, SKU, disponibilidade e fotos de cada produto (scrape do site)
- `dados/produtos-nuvemshop.json` e `.csv` — exportação oficial (peso, dimensões, estoque, EAN, categorias, descrição)
- `assets/branding/` — logo, favicon e mascote · `assets/banners/` — artes dos banners

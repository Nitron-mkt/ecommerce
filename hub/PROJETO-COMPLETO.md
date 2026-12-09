# Mundo D · Commerce Hub — Projeto Completo (dossiê de handoff)

> Documento único e autossuficiente para outra pessoa (ou outro Claude) assumir o projeto do zero, com toda a inteligência. Leia-o inteiro antes de mexer. Última atualização: dezembro/2026.

---

## 1. O que é

**Mundo D Commerce Hub** é uma **cabine (cockpit) React própria** para operar todos os marketplaces das duas lojas da casa — **Nitron** e **Mundo UD** — em Mercado Livre, Shopee, TikTok Shop e Shopify, tendo o **Anymarket como centralizador**.

A decisão fundadora (01/12/2026): em vez de reconstruir backend ou adotar uma ferramenta de terceiros, construiu-se **um front próprio sobre o backend que já existe** (Supabase com ~376 edge functions + conectores + um "squad" de agentes de IA). O que faltava era a **cabine** — e é ela este projeto. Uma lição que guiou tudo: um painel antigo envelheceu porque era HTML cravado numa função; este é uma app com build próprio que lê dados ao vivo.

**Regra de ouro:** **NÃO reconstruir o backend.** As edge functions, os conectores (ML/Shopee/TikTok/Anymarket), o espelho de dados e o squad já existem e funcionam. A cabine só **lê** e, com aprovação humana, dispara ações pontuais.

---

## 2. Como rodar (desenvolvimento)

```
cd C:\dev\mundod-commerce-hub
npm install
npm run dev        # Vite → http://localhost:5173
npm run build      # tsc -b && vite build → dist/
```

Stack: **React 18 + Vite + TypeScript + Tailwind v3 + Recharts + lucide-react**. Só 5 dependências de runtime (clsx, lucide-react, react, react-dom, recharts). O repositório vive **fora do OneDrive** (em `C:\dev\...`) de propósito, para o build não brigar com a sincronização.

**Login:** a app abre numa tela de "Chave de acesso". A chave é a senha compartilhada da equipa, guardada no backend em `hub_config` (id=1, coluna `hub_key`). O valor atual fica em `hub_config.hub_key` (não versionar aqui). Ela fica no `localStorage` do navegador depois do primeiro login. Para revogar o acesso de alguém: `UPDATE hub_config SET hub_key='nova-chave' WHERE id=1;` (todos terão de logar de novo).

---

## 3. Arquitetura

```
┌─────────────────────────────┐        x-hub-key: <chave>        ┌───────────────────────────────┐
│  FRONT (este repo)          │  ───────────────────────────▶   │  BACKEND (Supabase, já existe) │
│  React/Vite  localhost:5173 │   HTTPS GET/POST às funções      │  projeto bwbeieumxcuomtrvlqxs  │
│  só tem a hub_key           │  ◀───────────────────────────   │  14 edge functions "hub-*"     │
└─────────────────────────────┘        JSON                      │  + engines + conectores        │
                                                                 │  + Postgres (espelho+dados)    │
                                                                 └───────────────────────────────┘
```

- **Projeto Supabase:** `bwbeieumxcuomtrvlqxs` (URL base `https://bwbeieumxcuomtrvlqxs.supabase.co`). O novo dono precisa ser **adicionado a este projeto** para ver DB, logs e fazer deploy de funções.
- **BFF (Backend-for-Frontend):** cada módulo da cabine fala com **uma edge function `hub-*`** (verify_jwt=false). A autenticação é por header **`x-hub-key`**, validado dentro de cada função contra `hub_config`. **Os segredos reais (service_role, tokens de marketplace, gumgaToken do Anymarket) nunca saem do servidor** — o front só carrega a hub_key.
- **Padrão das funções:** Deno + `postgres` driver lendo `SUPABASE_DB_URL`; CORS liberado; replacer de BigInt; `float8` volta como **string** (a UI coage com `Number()`).
- **Crons:** rotinas agendadas no `pg_cron` do mesmo projeto mantêm o espelho e os tokens frescos. ⚠️ **`pg_net` tem um só trabalhador** — timeouts longos congelam a nuvem toda; manter crons curtos.

---

## 4. Segurança, credenciais e o que o novo dono precisa

**Para operar a cabine (só usar):** a `hub_key`. Nada mais.

**Para desenvolver/manter:** acesso ao **projeto Supabase** `bwbeieumxcuomtrvlqxs` (DB, Edge Functions, Logs). Pelo MCP do Supabase ou pelo painel.

**Onde vivem os segredos (NÃO estão neste doc — ficam no servidor):**
| Segredo | Onde |
|---|---|
| Chave de serviço Supabase | secret de projeto / hardcoded nas funções (ver nota ⚠️ abaixo) |
| Token Anymarket (gumgaToken) | tabela `anymarket_config` (token, base_url) |
| Tokens ML (2 lojas + app) | `ml_conta_token`, `ml_oauth_token` (renovados por cron) |
| Tokens Shopee (2 lojas) | `shopee_conta_token` |
| Token TikTok | `tiktok_oauth_token` |
| Secret do motor do squad | secret do `squad-motor` (usado por `hub-ia` → `squad-motor`) |

⚠️ **Nota histórica importante:** um upgrade do plano Supabase trocou as chaves e quebrou o PostgREST (erro PGRST303 "JWT issued at future"). A solução aplicada foi **fixar a chave `service_role` legada** nas funções. Se algo voltar a dar 401/PGRST303 em massa, a causa é essa família de chaves.

**Regras de privacidade que o novo operador herda:** nunca enviar dados do usuário (tokens, e-mail) a serviços externos; nunca inserir credenciais em formulários; ações que mexem em dinheiro/mensagem (preço, pausar/publicar anúncio, Ads, convites) só com clique + confirmação do humano, nunca automáticas.

---

## 5. Front — estrutura e padrão

```
src/
  main.tsx                 # bootstrap
  App.tsx                  # roteamento por aba (estado `tab`) + guarda de login
  index.css                # Tailwind + classes utilitárias (card, btn-*)
  components/
    Shell.tsx              # layout: sidebar (abas LIVE/SOON), header, badge de pendentes
    ui.tsx                 # kit: Card, Badge, Kpi, Spinner, SectionTitle
  lib/
    api.ts                 # TODAS as chamadas ao backend (um método por rota), injeta x-hub-key
    format.ts              # brl, brlCents, num, timeAgo, etc.
  pages/
    Login.tsx  Dashboard.tsx  Produtos.tsx  Precificacao.tsx  Logistica.tsx
    Afiliados.tsx  Sac.tsx  Inteligencia.tsx  Financeiro.tsx  Conteudo.tsx
    IA.tsx  Aprovacoes.tsx  Ads.tsx  Integracoes.tsx
```

**Para adicionar um módulo novo** (receita testada): (1) nova edge function `hub-X`; (2) método em `api.ts`; (3) página `src/pages/X.tsx`; (4) adicionar o `id` ao tipo `Tab` e à lista `LIVE` em `Shell.tsx`; (5) rota em `App.tsx` (`{tab==='x' && <X/>}`).

**Convenções:** respostas `float8` chegam como string → sempre `Number(v)||0`. Formatação em `format.ts`. Tudo em português, tom direto, honesto sobre cobertura de dados (mostrar "parado/estimado" quando é o caso).

---

## 6. Backend — as 14 funções `hub-*` (o cérebro da cabine)

Todas no projeto `bwbeieumxcuomtrvlqxs`, `verify_jwt=false`, auth `x-hub-key`. URL: `…/functions/v1/<nome>?r=<rota>`.

| Função | Módulo | Rotas principais | O que faz |
|---|---|---|---|
| **hub-api** | Dashboard/Aprovações/Ads/Produtos (ML) | `dashboard`, `aprovacoes`, `decidir`, `relatorio`, `ads`, `ads_check`, `ads_acao`, `produtos`, `produtos_acao`, `produto_medida`, `produto_descricao` | BFF original. Dashboard ao vivo; fila de aprovações (`squad_acao`); **escritas no ML** (pausar/ativar/preço/estoque via `produtos_acao`); gera imagem de medida e reescreve descrição. |
| **hub-cat** | Produtos & Anúncios (grade) | `produtos`, `produto`, `facets` | **Catálogo multicanal** lido do espelho `anymarket_anuncio`+`anymarket_sku`: grade por referência com chip de estado por canal, filtros ricos, KPIs (ex.: anúncios em erro de transmissão). |
| **hub-am** | Produtos → ficha | `ficha&ref=`, `products`, `product`, `sku_mkt`, `raw` | **Ponte de LEITURA para a API REAL do Anymarket** (gumgaToken server-side, só GET). `ficha` resolve ref→product_id e monta a ficha completa (geral, dimensões, características, imagens, SKUs, marketplaces por SKU). |
| **hub-precos** | Precificação | `precificacao` | **Motor de margem real por canal** (taxas reais ML/Shopee/TikTok, imposto por regime, break-even, alvo 20%). Não confiar em `vw_precificacao.margem_final` (bug de frete). |
| **hub-log** | Full & Logística | `logistica` | Cobertura de estoque em dias por SKU; ruptura/baixo/ok/excesso; capital parado = estoque×custo. |
| **hub-afi** | Afiliados & Criadores | `afiliados`, `afiliado_marcar`, `descobrir`, `pedidos`, `convite` | CRM dos creators TikTok (`tiktok_creator`); ligado ao motor real `tiktok-creators` (descobrir/afiliados/convidar — convite GATED, dry-run). |
| **hub-sac** | Pedidos & SAC | `sac`, `sac_responder` | Perguntas não respondidas e reclamações do ML; responder = mensagem real ao comprador (GATED). |
| **hub-intel** | Inteligência | `panorama`, `inteligencia` | Painel-comando: crescimento WoW, vendas/dia por canal, squad ao vivo, ABC, reputação, **concorrência** (Buy Box) e **previsão de demanda**. `inteligencia` (lento) = reclamações 60d por causa. |
| **hub-cmd** | Inteligência (camadas) | `radar`, `buscaref`, `sku`, `meta`, `meta_set` | Radar "o que exige ação"; ruptura previsão×estoque; **Raio-X por SKU**; metas & ritmo (MTD, projeção). |
| **hub-conco** | Inteligência (concorrência) | `ptw`, `status`, `scrape` | Sinal **Buy Box** grátis (price_to_win com token da própria loja). `scrape` = coletor pago Apify ARMADO mas DESLIGADO. |
| **hub-fin** | Financeiro | `fin&mes=` | P&L / **margem de contribuição real** por canal e loja (receita − taxa − custo − imposto) de `anymarket_pedido`+`item`. |
| **hub-conteudo** | Conteúdo | `conteudo`, `fotos&ref=` | Auditoria de imagens: cobertura de fotos (`foto_ecom_scan`), lacunas priorizadas por venda, imagens geradas (`anuncio_imagem_nova`). IA generativa que altere o produto é PROIBIDA. |
| **hub-status** | Integrações | `status` | Saúde dos conectores (tokens auto-renovam), frescor das sincronizações, crons, scraper. |
| **hub-ia** | IA & Automações | `ia`, `ia_rodar` | **Roster dos 11 agentes do squad** (papel + estado; 3 ligados ao motor), rotinas da cabine (só-leitura), e "Rodar o squad agora" (`squad-motor?acao=rodar&secret=<secret>`). |

**Engines que a cabine aciona (não são `hub-*`, já existiam):** `squad-motor` (gera propostas + relatório), `comando-img-medida` (desenha cotas sobre a foto real com resvg-wasm, SEM IA), `comando-imagem`/`comando-img-real`, `tiktok-creators`, `tiktok-reprec`, e os crons `ml-token-refresh`, `shopee-refresh`, `anymarket-*`, `hub-conco-ptw-diario`, `squad-motor-diario`.

---

## 7. Modelo de dados (tabelas/views que a cabine lê)

**Login/config:** `hub_config` (hub_key), `hub_config_kv` (k, value — meta_fat_mes, conco_scrape_actor).

**Espelho do Anymarket (fresco todo dia — o coração da aba Produtos):**
- `anymarket_anuncio` — exposição por canal: referencia × marketplace × conta, `publication_status` (ACTIVE/UNPUBLISHED/WITHOUT_STOCK/PAUSED/CLOSED), `transmission_status` (OK/ERROR/…), `is_catalog`, `preco`, `discount_price`, `id_no_marketplace` (MLB), `permalink`.
- `anymarket_sku` — ean, preco, estoque, product_title, sku_id, product_id, referencia.
- `anymarket_marketplace` — canais. `anymarket_config` — token+base da API real.
- `anymarket_pedido` / `anymarket_pedido_item` — pedidos (empresa=loja, total, freight, payment_date; item: amount, total, marketplace_fee).

**Anúncios ML + sinais:** `anuncio_proprio` (espelho ML, `margem_real`, `ptw_*` Buy Box).

**Preço:** `precificacao_produto` (custo_final, estoque_cd), `vw_precificacao`, `precificacao_config` (regime/imposto por loja), `taxa_shopee`, `taxa_ml`, `v_taxa_real_ml`.

**Vendas/ABC:** `v_vendas_ref` (qtd, receita, classe_abc por referência).

**Conteúdo/fotos:** `foto_ecom_scan` (n fotos por ref), `produto_foto_ecom` (urls), `anuncio_imagem_nova` (geradas).

**Squad/IA:** `squad_acao` (propostas: agente, tipo, status, impacto_rs, auto_exec), `squad_relatorio` (relatório diário).

**Conectores:** `ml_conta_token`, `ml_oauth_token`, `shopee_conta_token`, `tiktok_oauth_token`. **TikTok afiliados:** `tiktok_creator`, `tiktok_produto`.

**Rotinas:** `cron.job`, `cron.job_run_details` (pg_cron).

⚠️ `automacao` (agendador/prospeccao_fria/reativacao_180) é da **Nina/CRM — OUTRO projeto**, NÃO é desta cabine.

---

## 8. Módulos da cabine (um a um)

- **Dashboard** — receita/pedidos/ABC/canais/reputação ML ao vivo + top produtos.
- **Produtos & Anúncios** — grade multicanal estilo Anymarket (chips de estado por canal, filtros, KPIs, 717 em erro de transmissão). Clique abre a **ficha ao vivo do Anymarket** com abas Geral/Dimensões/Características/Imagens/SKUs/Marketplaces. Escrita hoje = pausar/ativar no ML (lote e por anúncio); preço por canal e retransmissão via Anymarket = pendente.
- **Precificação** — margem real por canal (taxas reais), prejuízo/fina/saudável, write-back de preço (só ML).
- **Full & Logística** — cobertura em dias, ruptura/excesso, capital parado.
- **Afiliados & Criadores** — CRM de 887 creators TikTok; descobrir/convidar (gated).
- **Pedidos & SAC** — perguntas não respondidas (enriquecidas com medidas) + reclamações; responder gated.
- **Inteligência** — painel-comando: crescimento, squad ao vivo, radar de ação, ruptura, Raio-X por SKU, metas, concorrência (Buy Box), previsão, reclamações.
- **Financeiro** — P&L / margem de contribuição real por canal e loja; cascata, piores SKUs.
- **Conteúdo** — auditoria de imagens (1.501 sem foto, 99 classe A/B com ≤2 fotos); modal com fotos reais + geradas. IA generativa proibida.
- **IA & Automações** — os 11 agentes do squad + rotinas da cabine + "Rodar o squad".
- **Aprovações** — a fila (`squad_acao`): aprovar→`aprovada`, recusar→`dispensada`.
- **Publicidade** — leitura de ML Ads ok; escrita bloqueada (401 permissão do anunciante).
- **Integrações** — saúde dos conectores, sincronizações, crons, scraper.

---

## 9. O squad de IA (11 agentes) e as rotinas

**Squad de Marketplace** = 1 gestor + 9 de negócio + 1 técnico (instalados como *skills* no repositório de contexto `.claude/skills`):
`squad-gestor` (orquestra, consolida relatório, enfileira) · `agente-desempenho` · `agente-preco` · `agente-estoque` · `agente-promocoes` · `agente-anuncios` · `agente-criativo` · `agente-ads` · `agente-sac` · `agente-tiktok` · `agente-tecnico-plataformas`.

Hoje **só 3 escrevem na fila** (`squad_acao`): **tecnico** (retransmissão de preço/estoque), **anuncios** (investigar/corrigir), **criativo** (corrigir foto). Os outros 8 fazem análise sob demanda pela skill e ainda **não estão ligados ao motor** (`squad-motor`) — é a evolução natural seguinte.

**Fluxo:** `squad-motor` roda 08:00 (cron `squad-motor-diario`, jobid 269) e no botão "Rodar agora" → varre, gera propostas em `squad_acao`, monta relatório → caem na aba **Aprovações** → humano aprova/dispensa. **Nada executa sem aprovação.**

**Rotinas da nuvem (infra da cabine, só-leitura na aba IA):** Motor do squad (269) · Sinal Buy Box (`hub-conco-ptw-diario` 279) · Espelho Anymarket (`anymarket-produtos-sync` 206, `anymarket-anuncios-*` 180-209, `anymarket-estoque-cd` 185) · Tokens (`ml-token-refresh` 179, `shopee-refresh` 167) · Coleta de vendas/devoluções (`mkt-coleta-shopee` 264, `mkt-coleta-tiktok` 265, `mkt-devolucoes-*` 266/281).

> Existem mais dois squads no mesmo backend, mas **não são desta operação**: **Teca** (exportação de teca Brasil→EUA, 6 agentes `teca-*`) e **Nina** (IA comercial no WhatsApp, skills `nina-*`, sobre o CRM GoHighLevel). Não misturar.

---

## 10. Regras permanentes (guardrails)

1. **NÃO reconstruir o backend.** Só ler e, com aprovação, disparar ações pontuais.
2. **Nada que mexa em dinheiro/mensagem é automático.** Preço, pausar/publicar anúncio, Ads, responder comprador, convite de afiliado, rodar scraper pago → só com clique + confirmação do humano.
3. **IA generativa que altere o produto é PROIBIDA** nas imagens. Só foto real + cotas/medidas/selos por cima. Kit = embalagem fiel, nunca pote inventado.
4. **Fechar anúncio no ML é irreversível** → pausar antes. Anúncio de catálogo trava a imagem do vendedor.
5. **Honestidade de dados:** mostrar cobertura/estimativa quando é o caso; nunca inventar número.
6. **Privacidade:** não vazar tokens nem o e-mail do dono a serviços externos.
7. **pg_net tem um trabalhador só** — crons curtos.

---

## 11. Estado atual × pendências

**Pronto e vivo:** Dashboard, Produtos (grade multicanal + ficha Anymarket ao vivo), Precificação, Logística, Afiliados, SAC, Inteligência (4 camadas de comando), Financeiro, Conteúdo, IA & Automações, Aprovações, Publicidade (leitura), Integrações.

**Pendências (retomar com o dono):**
- **Escrita da ficha Anymarket** (editar título/descrição/características/dimensões via `PUT /products`), **preço por canal** e **(re)transmitir os ~717 em erro** (writers existem: `anymarket_preco_log`, `anymarket_reenvio_log`).
- **Ligar mais agentes ao motor** (Preço, Estoque, Promoções…) para proporem sozinhos.
- **Scraper pago de concorrência** (`hub-conco ?acao=scrape`): definir o actor Apify em `hub_config_kv.conco_scrape_actor`.
- **Escrita do Mercado Ads** bloqueada (401 — liberar no painel do anunciante).
- **Custo do TikTok** — 19 produtos ACTIVATE sem custo em `tiktok_produto.custo`.
- **Publicar a cabine** (ver §12).
- **Afiliados via Apify** (Shopee/creators) — vínculo pendente.

---

## 12. Publicar a cabine (produção)

Build estático (`npm run build` → `dist/`). Alvo recomendado: **Cloudflare Pages/Workers** (`npx wrangler login` depois `wrangler pages deploy dist`). Só é preciso servir os estáticos — o backend já está no Supabase. A hub_key continua a ser o login.

---

## 13. Mapa rápido (de onde vem cada número)

| Vejo na tela | Vem de |
|---|---|
| Receita/pedidos/ABC do Dashboard | `v_vendas_ref` + `anymarket_pedido` + token ML (reputação) |
| Grade de produtos + chips por canal | `anymarket_anuncio` (+ `anymarket_sku`, `foto_ecom_scan`, `v_vendas_ref`) |
| Ficha do produto (abas) | API REAL do Anymarket via `hub-am` (gumgaToken) |
| Margem por canal | `hub-precos`/`hub-fin` (taxas reais + custo Sankhya + imposto por regime) |
| Ruptura / cobertura | `precificacao_produto.estoque_cd` ÷ giro de `v_vendas_ref` |
| Buy Box / concorrência | `anuncio_proprio.ptw_*` (price_to_win) |
| Fila de aprovações | `squad_acao` |
| Saúde dos conectores | tokens (`*_token`) + `cron.job_run_details` |

---

**Em uma frase:** é uma cabine React enxuta que lê um backend Supabase já rico (espelho do Anymarket + conectores + squad de IA) por 14 funções `hub-*` autenticadas por uma chave simples, mostra tudo ao vivo e só age com aprovação humana. Comece por §2 (rodar), §6 (funções) e §11 (pendências).

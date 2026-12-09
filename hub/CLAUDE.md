# Mundo D · Commerce Hub

Cabine (cockpit) React própria para operar os marketplaces das lojas **Nitron** e **Mundo UD** (Mercado Livre, Shopee, TikTok Shop, Shopify) sobre o **Anymarket** como centralizador.

## 👉 Leia primeiro

**Antes de qualquer tarefa, leia [`PROJETO-COMPLETO.md`](PROJETO-COMPLETO.md)** — é o dossiê autossuficiente do projeto: arquitetura, as 14 funções `hub-*`, o modelo de dados, os módulos, o squad de IA, as regras e o que falta. Tudo que você precisa para assumir o projeto está lá.

## Resumo de 30 segundos

- **Front:** React 18 + Vite + TS + Tailwind. `npm run dev` → http://localhost:5173. Login = chave de acesso (`hub_config.hub_key`).
- **Backend:** NÃO reconstruir. Já existe no Supabase (projeto `bwbeieumxcuomtrvlqxs`). O front só fala com **14 edge functions `hub-*`** (auth por header `x-hub-key`). Segredos (tokens de marketplace, gumgaToken) ficam no servidor.
- **Dados:** a cabine lê sobretudo o **espelho do Anymarket** (`anymarket_anuncio`/`anymarket_sku`), vendas (`v_vendas_ref`), preço/custo e a fila do squad (`squad_acao`).

## Regras invioláveis (detalhe no §10 do dossiê)

1. **NÃO reconstruir o backend** — só ler e, com aprovação, disparar ações pontuais.
2. **Nada que mexa em dinheiro/mensagem é automático** (preço, pausar/publicar anúncio, Ads, responder comprador, convite) — só com clique + confirmação humana.
3. **IA generativa que altere o produto é PROIBIDA** nas imagens — só foto real + cotas/selos por cima.
4. **Fechar anúncio no ML é irreversível** → pausar antes.
5. Honestidade de dados; privacidade dos tokens; crons curtos (pg_net tem 1 trabalhador).

> Os squads **Teca** e **Nina/CRM** rodam no mesmo backend mas **não são deste projeto** — não misturar. A tabela `automacao` (prospecção fria/reativação/cadência) é da Nina, não da cabine.

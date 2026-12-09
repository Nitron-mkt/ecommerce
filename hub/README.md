# Mundo D · Commerce Hub

Cabine única de operação dos marketplaces (Nitron + Mundo UD), por cima do backend que já existe no Supabase.

- **Front:** React + Vite + Tailwind (este repo)
- **Backend/API:** Supabase — função `hub-api` (BFF, uma função com rotas `?r=dashboard|aprovacoes|decidir|relatorio|ads`)
- **Auth v1:** chave de equipe em `hub_config` (tela de login). Próxima onda: Supabase Auth por usuário/empresa.

## Rodar local
```
npm install
npm run dev
```
Abre em http://localhost:5173 — login com a chave da equipe.

## Módulos (onda 1 — Cockpit)
- **Dashboard** — receita, pedidos, ABC, canais, reputação ao vivo, top produtos.
- **Aprovações** — fila `squad_acao` (agentes propõem → aprovar/recusar).
- **Publicidade** — propostas de Ads dos agentes + campanhas ativas (integração ML Ads na próxima onda).

## Próximas ondas
Produtos & Anúncios (massa + medidas) · Precificação · Full & Logística · Afiliados & Criadores · Conteúdo · Pedidos & SAC · Inteligência · Financeiro · Planejamento · IA & Automações · Integrações.

## Deploy (Cloudflare Pages) — próximo passo
`npm run build` gera `dist/`; publicar via `wrangler pages deploy dist`.

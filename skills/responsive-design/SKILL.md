---
name: responsive-design
description: Define regras de responsividade 100% focadas em iPhone (375px–430px), iPad e Desktop, incluindo safe-areas iOS e alvos de toque Apple HIG.
---

# Responsive Design — Loterias Analytics (iPhone-First)

## 1. Suporte Nativo iPhone / Safari iOS & PWA
- Viewport configurado com `viewport-fit=cover`, `manifest.webmanifest`, ícones PNG dedicados (`apple-touch-icon.png` 180×180, `192×192`, `512×512`) e Service Worker (`public/sw.js`, mantendo chamadas ao Supabase sempre `network-only`).
- Respiro obrigatório no topo para **Dynamic Island / Notch** (câmera dentro da tela): `.safe-pt-header` usa `calc(env(safe-area-inset-top, 0px) + 14px)` no Safari e mínimo de `64px` em modo PWA standalone (`@media (display-mode: standalone)`), evitando qualquer sobreposição com a câmera frontal ou barra de status.
- Uso de `env(safe-area-inset-bottom)`, `safe-area-inset-left` e `safe-area-inset-right` na Bottom Tab Bar e nas laterais.
- Inputs com `font-size >= 16px` no mobile (`text-base sm:text-sm`) para evitar zoom automático do Safari iOS ao focar campos.
- Remoção de highlight cinza bruto (`-webkit-tap-highlight-color: transparent`) com feedback suave de toque (`active:scale-[0.97]`).

## 2. Breakpoints
- **iPhone (`< 640px`):** coluna única, KPIs em 2 colunas compactas (`grid-cols-2` para leitura rápida sem rolagem infinita!), Bottom Tab Bar fixa, botões principais full-width com altura mínima `44px` (padrão Apple HIG).
- **Tablet (`640px – 1023px`):** KPIs em 2–4 colunas, grids adaptativos confortáveis.
- **Desktop (`>= 1024px`):** sidebar fixa lateral, Bottom Tab Bar oculta, grade 12 colunas (`max-w-7xl mx-auto`).

## 3. Volantes e Tabelas no iPhone
- **Lotofácil (25 dezenas):** grade `5×5` com bolinhas de `44px` no iPhone.
- **Mega-Sena (60 dezenas):** grade `6×10` no iPhone (fácil de tocar com o polegar) e `10×6` em telas `>= sm`.
- **Tabelas e listas:** no mobile usar `overflow-x-auto` suave com `-webkit-overflow-scrolling: touch` ou layout de cards empilhados para zero overflow horizontal da página.

## 4. Gate de Validação
- Zero overflow horizontal (`scrollWidth <= innerWidth`) em `375px` (iPhone SE/mini), `390px` (iPhone 14/15/16), `430px` (Pro Max) e `1440px`.
- Alvos de toque mínimos de `44px × 44px` nas ações primárias (Apple HIG).

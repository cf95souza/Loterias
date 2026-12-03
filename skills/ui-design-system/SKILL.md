---
name: ui-design-system
description: Define os padrões visuais estilo Apple / iOS 18 (Human Interface Guidelines) com suporte completo a Modo Claro e Modo Escuro para o Loterias Analytics.
---

# UI Design System — Loterias Analytics (Apple / iOS Style)

## 1. Direção Visual
- **Estilo:** Estética nativa **Apple / iOS 18** (Human Interface Guidelines): superfícies limpas, cards agrupados com bordas hairline, glassmorphism translúcido (`backdrop-filter: saturate(180%) blur(20px)`), cantos generosos (`16px–24px`), feedback tátil (`active:scale-[0.97]`) e legibilidade cristalina no iPhone.
- **Temas Suportados:** **Modo Claro (iOS Light)** e **Modo Escuro (iOS Dark OLED)** com alternância instantânea e persistência em `localStorage`, respeitando a preferência do sistema por padrão.

## 2. Tokens Semânticos (CSS Variables)
| Token | Modo Claro (iOS Light) | Modo Escuro (iOS Dark OLED) | Uso |
| :--- | :--- | :--- | :--- |
| `--ios-bg` | `#F2F2F7` | `#000000` | Fundo agrupado da página |
| `--ios-surface` | `#FFFFFF` | `#1C1C1E` | Cards principais e containers |
| `--ios-surface-2` | `#F2F2F7` | `#2C2C2E` | Inputs, controles segmentados e subcards |
| `--ios-glass` | `rgba(255, 255, 255, 0.78)` | `rgba(28, 28, 30, 0.78)` | Header mobile, Bottom Tab Bar e Sidebar |
| `--ios-border` | `rgba(60, 60, 67, 0.12)` | `rgba(255, 255, 255, 0.11)` | Bordas hairline sutis |
| `--ios-label` | `#1C1C1E` | `#FFFFFF` | Texto primário |
| `--ios-secondary` | `#636366` | `#AEAEB2` | Texto secundário |
| `--ios-tertiary` | `#8E8E93` | `#8E8E93` | Rótulos auxiliares e placeholders |

## 3. Identidade Apple por Modalidade
- **Mega-Sena (iOS System Green):** `#28A745` / `#34C759` (light) e `#30D158` (dark)
- **Lotofácil (iOS System Purple):** `#9333EA` / `#AF52DE` (light) e `#BF5AF2` (dark)
- **Estados Semânticos Apple:**
  - Ação / Link: `#007AFF` (light) / `#0A84FF` (dark)
  - Sucesso / Premiação: `#34C759` / `#30D158`
  - Alerta / Atraso: `#FF9500` / `#FF9F0A`
  - Erro / Prejuízo: `#FF3B30` / `#FF453A`

## 4. Tipografia
- **Interface:** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif`
- **Numérica (`font-mono-num`):** `"SF Mono", "JetBrains Mono", ui-monospace, monospace` com `font-variant-numeric: tabular-nums` obrigatória para dezenas, concursos, percentuais e valores R$.

## 5. Componentes Obrigatórios
- **Bola de Dezena (`NumberBall`):** circular, 2 dígitos (`01–60`), acabamento limpo estilo badge/esfera iOS com variantes `default`, `selected`, `hit`, `hot`, `cold`, `fixed`, `excluded` adaptadas a Light e Dark.
- **Segmented Control iOS (`Mega-Sena | Lotofácil`):** controle segmentado com indicador elevado em pílula.
- **KPI Card (`StatCard`):** card agrupado com cantos `rounded-2xl`, sombra sutil no modo claro e hairline no modo escuro.
- **Gráficos adaptativos:** Recharts lendo cores do tema ativo (`grid`, eixos, tooltips translúcidos) tanto no Claro quanto no Escuro.

## 6. Gate de Validação
- Zero cores escuras fixas (`bg-[#111827]`, `text-slate-100`) que quebrem legibilidade no Modo Claro.
- Contraste WCAG AA em ambos os temas (Claro e Escuro).

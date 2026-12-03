---
name: dashboard-layout
description: Define a arquitetura de navegação nativa iOS (Bottom Tab Bar no iPhone + Sidebar translúcida estilo iPadOS/macOS no Desktop).
---

# Dashboard Layout — Loterias Analytics (iOS & Desktop)

## 1. Navegação Mobile-First (iPhone `< 1024px`)
- **Top Navigation Bar Translúcida (sticky, frosted glass + `safe-area-inset-top`):**
  - Identidade compacta + **Segmented Control iOS** (`Mega-Sena` | `Lotofácil`) sempre visível no topo.
  - Botões circulares de ação rápida à direita: alternador **Claro / Escuro**, atalho **Sync** e menu de **Conta/Sair** (sheet/popover limpo).
- **Bottom Tab Bar Nativa iOS (fixa no rodapé, frosted glass + `safe-area-inset-bottom`):**
  - 5 abas principais ao alcance do polegar:
    1. **Início** (`overview`)
    2. **Padrões** (`stats`)
    3. **Gerar** (`generator`)
    4. **Lab** (`backtesting`)
    5. **Jogos** (`games`)
  - Aba **Importar & Sync** acessível pelo botão de nuvem na barra superior e pela tela Início (além de disponível na sidebar no desktop).
- Espaçamento inferior (`pb-28` + `env(safe-area-inset-bottom)`) no conteúdo para nunca ficar oculto atrás da Tab Bar.

## 2. Navegação Desktop / iPadOS (`>= 1024px`)
- **Sidebar fixa à esquerda (`260px`)** translúcida com estilo macOS/iPadOS:
  - Marca + botão de tema **Claro / Escuro**.
  - **Segmented Control** (`Mega-Sena` | `Lotofácil`).
  - Todas as 6 rotas principais com ícone e estado ativo em pílula arredondada.
  - Rodapé com cartão de perfil e botão Sair.

## 3. Hierarquia de Conteúdo
- `PageHeader` estilo **iOS Large Title** com título forte (`tracking-tight`), badge sutil da modalidade/concurso e ações que se adaptam em largura total no mobile.
- Cards agrupados com `rounded-2xl`, espaçamento generoso (`gap-4` no mobile, `gap-6` no desktop).
- Transparência analítica mantida no **Laboratório (Backtesting)** (custo vs. retorno vs. benchmark aleatório).

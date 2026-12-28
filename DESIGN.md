---
name: CodeBase
description: A precise, calm workspace for generating and verifying programming-contest tests.
colors:
  canvas: "#0D1117"
  sidebar: "#131922"
  surface: "#18202B"
  surface-raised: "#202B3A"
  surface-border: "rgba(148,163,184,0.16)"
  scrim: "rgba(2,6,23,0.76)"
  text-primary: "#F1F5F9"
  text-secondary: "#94A3B8"
  action: "#2563EB"
  action-text: "#FFFFFF"
  link: "#60A5FA"
  success: "#34D399"
  warning: "#FBBF24"
  error: "#F87171"
  feature-surface: "#1A2332"
  feature-text: "#F1F5F9"
  feature-muted: "#94A3B8"
  feature-success: "#34D399"
  feature-warning: "#FBBF24"
  feature-error: "#F87171"
  light-canvas: "#F4F6F9"
  light-surface: "#FFFFFF"
  light-ink: "#0F172A"
  light-muted: "#475569"
typography:
  display:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "clamp(1.75rem, 2.2vw, 2.25rem)"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.3
  heading:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  secondary:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
  navigation:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.4
  caption:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  data:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.55
  code:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  sm: "6px"
  md: "12px"
  lg: "16px"
  xl: "18px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "0 11px"
    height: "34px"
  project-ledger:
    backgroundColor: "{colors.feature-surface}"
    textColor: "{colors.feature-text}"
    rounded: "{rounded.xl}"
    padding: "20px"
  metric-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "15px 16px"
  global-search:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "0 11px"
    height: "39px"
---

# Design System: CodeBase

## Overview

**Creative North Star: "Nordic Slate & Cobalt Workbench"**

The interface pairs a layered cool-slate workbench with crisp Cobalt Blue primary actions and links. Elevated slate surfaces replace stark high-contrast slabs so long desktop coding and test-verification sessions stay calm and easy on the eyes. Emerald, amber, and coral remain reserved strictly for verification verdicts (AC / TLE / WA).

Typography and data presentation favor quick scanning over spectacle. The **light** theme is the default (matching `index.html` and `src/App.tsx`), with a calm Nordic Slate **dark** theme also supported. Surfaces are solid and tonal, with no gradients or decorative blur.

**Key Characteristics:**
- Layered dark slate canvas (`#0D1117`), sidebar (`#131922`), and surfaces (`#18202B` / `#1A2332`) with clear border separation.
- Cobalt Blue (`#2563EB` dark, `#1D4ED8` light) reserved for primary actions, active navigation tint, links, and focus indicators.
- Distinct semantic status colors: emerald for verified/AC, amber for running/warnings, and coral-red for errors/WA.
- Be Vietnam Pro for Vietnamese interface copy; IBM Plex Mono for measured values, identifiers, and IDE-grade syntax highlighting.
- Compact, data-forward layouts with clearly grouped actions.

## Colors

Tokens use a cool-neutral Nordic Slate palette anchored by Cobalt Blue. The same role tokens feed the CSS, Monaco editor themes, HTML explainer preview, and Tailwind configuration.

### Role Rules
- **Dark canvas:** `#0D1117`; the sidebar is `#131922`, standard surfaces are `#18202B`, focal ledger is `#1A2332`, and raised surfaces are `#202B3A`.
- **Light canvas:** `#F4F6F9`; the sidebar is `#EBF0F5`, cards use `#FFFFFF` with `#0F172A` ink and `#D8E0EA` borders.
- **Primary text:** `#F1F5F9` on dark; `#0F172A` on light. **Secondary text:** `#94A3B8` on dark; `#475569` on light.
- **Primary action:** `#2563EB` (hover `#3B82F6`) with `#FFFFFF` text in dark mode; `#1D4ED8` (hover `#1E40AF`) with `#FFFFFF` text in light mode.
- **Active navigation:** subtle cobalt tint (`rgb(37 99 235 / 16%)` with `#93C5FD` ink on dark; `rgb(29 78 216 / 10%)` with `#1D4ED8` ink on light) so solid cobalt stays reserved for primary CTAs.
- **Link and focus:** `#60A5FA` on dark and `#1D4ED8` on light.
- **Verified / success (AC):** `#34D399` on dark and `#059669` on light.
- **Warning (TLE / pending):** `#FBBF24` on dark and `#B45309` on light. **Error (WA / failure):** `#F87171` on dark and `#DC2626` on light.

### Contrast Verification
Keep text and status labels above WCAG 2.2 AA contrast thresholds on their actual dark and light surfaces (≥4.5:1 for body text, ≥3:1 for controls and large text). Status colors always accompany text or an icon; do not use color as the only signal. Shadows use a soft offset, never a colored halo.

### Named Rules
**The Elevated Ledger Rule.** Distinguish the overview's project ledger with tonal slate elevation and clear border framing rather than harsh white slabs on dark backgrounds. **The Accent-as-Signal Rule.** Cobalt carries actions and selection; emerald, amber, and coral carry verification state and are never decorative.

## Typography

**Display Font:** Be Vietnam Pro (Segoe UI, sans-serif fallback)  
**Body Font:** Be Vietnam Pro (Segoe UI, sans-serif fallback)  
**Label/Mono Font:** IBM Plex Mono (monospace fallback)

**Character:** Be Vietnam Pro is designed for Vietnamese text, so stacked tone marks stay clear in long work sessions. IBM Plex Mono keeps code, identifiers, and aligned values easy to distinguish. Only the latin and vietnamese subsets and used weights are loaded, with `font-display: swap`.

### Hierarchy
- **Display** (600, clamp(1.75rem, 2.2vw, 2.25rem), 1.3 line-height): the greeting and primary page heading.
- **Title** (600, 1.375rem, 1.3 line-height): page-level titles.
- **Heading** (600, 1.125rem, 1.3 line-height): prominent section and card headings.
- **Body** (400, 1rem, 1.55 line-height): table data and standard interface copy.
- **Secondary** (400, 0.875rem, 1.55 line-height): descriptions and secondary labels.
- **Navigation** (500, 0.9375rem, 1.4 line-height): sidebar items.
- **Caption** (400, 0.8125rem, 1.5 line-height): non-critical badges and footnotes; never below 0.8125rem.
- **Data** (500, 1.375rem, 1.55 line-height): headline metrics; use tabular numerals.
- **Code** (400, 0.875rem, 1.55 line-height): code blocks and the future Monaco editor; do not use light weights.

The small type scale is applied consistently throughout the app. It keeps captions at 0.8125rem and ordinary body copy at or above 1rem; text size is fixed rather than user-configurable.

### Named Rules
**The Data-in-Mono Rule.** Use IBM Plex Mono for values and identifiers, not as a general-purpose technical costume.

## Code Editor

The Monaco theme definitions in `src/editor/monacoTheme.ts` (`testGeneratorMonacoTheme` and `testGeneratorMonacoLightTheme`) use the same Nordic Slate and Cobalt palette as the app, paired with high-legibility IDE syntax tokens (cobalt keywords, emerald strings, amber numbers, sky types, cool-slate comments). Use IBM Plex Mono at 0.875rem (14px) with a 1.55 line height; code blocks use the same family and metrics.

## Layout

The application frame uses a fixed left navigation beside a compact global header and an independently scrolling workspace. At desktop sizes, the overview leads with four metrics, then a project ledger and analytical panels, followed by recent activity. From 1024px down, the ledger and analytics stack; below 1024px, navigation becomes a dismissible drawer. The project table may scroll horizontally on narrow screens while the page itself remains within the viewport.

Use compact spacing within data groups and wider gaps between major regions. The shell has 258px navigation (274px as a mobile drawer), a 70px desktop header, and 25–34px workspace insets depending on viewport. Metrics use a four-column row on wide screens and a two-column grid on phones. Avoid placing decorative cards around already-contained content.

## Elevation & Depth

Depth comes from Nordic Slate tonal layering, the elevated project ledger (`feature-surface` on dark, `#FFFFFF` bordered surface on light), fine borders, and soft offset shadows. Avoid decorative glass, blur, and flat halos. The main workbench remains calm and easy to scan.

### Shadow Vocabulary
- **Frame shadow** (`14px 0 42px`): separates the persistent sidebar from the workspace.
- **Metric lift** (`0 10px 28px`): subtle depth for standout summary values.
- **Ledger lift** (`0 14px 32px`): anchors the elevated project ledger against the shell.

### Named Rules
**The Solid Surface Rule.** Keep utility panels opaque and readable; use the elevated project ledger (`feature-surface` on dark, `#FFFFFF` with `#D8E0EA` border on light) as the singular focal surface in the overview.

## Shapes

The form language uses softly rounded rectangles with a consistent stroke, not pill-shaped containers everywhere. Small controls use compact corners, interactive and metric surfaces use a medium radius, and the project ledger uses the broadest corners. Fine borders define tonal edges and table divisions; reserve circular shapes for avatars and status markers.

## Components

### Buttons
- **Character:** quiet, tactile controls with a clear focus outline and restrained hover fill.
- **Shape:** gently rounded corners (9px for secondary actions; 11px for icon controls).
- **Secondary:** tonal fill with a fine border, readable foreground, and compact horizontal padding (11px); hover uses the link color.
- **Icon controls:** 38px square, transparent at rest, with a visible surface on hover or focus.
- **Focus:** use the visible cobalt outline (`#60A5FA` on dark, `#1D4ED8` on light) and 3px offset.

### Cards / Containers
- **Metric cards:** tonal slate surface (`#18202B` dark, `#FFFFFF` light), fine border, compact 15–18px padding; the verified metric uses the elevated focal surface with emerald status accents. Values use IBM Plex Mono.
- **Project ledger:** elevated focal surface (`#1A2332` dark with `#F1F5F9` ink, `#FFFFFF` light with `#0F172A` ink), fine border framing, broad corners (18px), and 20px top/side padding.
- **Analytics panels:** solid raised surfaces with a fine border and medium corners (16px); chart data also has a text/table alternative.
- **Shadow strategy:** use the named roles in Elevation & Depth; do not nest containers without a clear hierarchy.

### Inputs / Fields
- **Search:** 39px-tall solid tonal field with a fine border, medium corners (10px), and a quiet icon/shortcut.
- **Focus:** cobalt border shift and a soft 3px focus ring; preserve the global keyboard outline on all other controls.
- **Placeholder:** keep fully legible against either theme and do not use it as the only accessible label.

### Chips
- **Range selector:** a compact grouped control with an unobtrusive frame; the selected range uses cobalt text (`#93C5FD` dark, `#1D4ED8` light) and a subtle cobalt tint (`rgb(37 99 235 / 16%)` dark, `rgb(29 78 216 / 10%)` light).
- **Status:** pair semantic text with a distinct marker and color; do not rely on hue alone.

### Navigation
- **Desktop:** persistent slate rail (`#131922` dark, `#EBF0F5` light) with grouped headings, quiet labels, and a subtle cobalt active pill; the rail can collapse.
- **Mobile:** open the same groups in a fixed drawer below 1024px, with a scrim and Escape/outside dismissal.
- **Badges:** small, legible counts only for items needing attention.

### Project Ledger
- Use a semantic table with a visible divider rhythm, aligned numeric columns, progress indicators, and text status.
- Keep project names, codes, numeric data, and status text explicit; do not rely on color alone.
- On narrow screens, allow the table region to scroll without causing document-level horizontal overflow.

## Do's and Don'ts

### Do:
- **Do** keep data values and project codes in IBM Plex Mono with tabular numerals.
- **Do** maintain distinct contrast and semantic text in both dark and light themes.
- **Do** use the elevated focal surface (`feature-surface` on dark, `#FFFFFF` bordered surface on light) selectively to focus the project ledger and verified metric.
- **Do** preserve clear focus states, reduced-motion support, and labeled icon-only controls.

### Don't:
- **Don't** use a blue-purple gradient or copy a reference brand's exact dashboard.
- **Don't** apply decorative blur or glass to panels and data rows.
- **Don't** nest cards or add a card wrapper where grouping and spacing suffice.
- **Don't** use accent color alone to convey a state.
- **Don't** compress essential data labels below comfortable reading size to fit a table.

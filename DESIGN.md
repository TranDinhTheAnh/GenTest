---
name: Test Generator
description: A precise, calm workspace for generating and verifying programming-contest tests.
colors:
  canvas: "#101110"
  sidebar: "#111211"
  surface: "#1B1C1B"
  surface-raised: "#262726"
  surface-border: "rgba(244,243,237,0.09)"
  scrim: "rgba(0,0,0,0.78)"
  text-primary: "#F3F1EB"
  text-secondary: "#B9B8B0"
  action: "#F0EFE9"
  action-text: "#1A1B19"
  link: "#D5DDD5"
  success: "#7FBE95"
  warning: "#E1B66D"
  error: "#E18880"
  feature-surface: "#F1F0EA"
  feature-text: "#1D1E1A"
  feature-muted: "#565852"
  feature-success: "#286648"
  feature-warning: "#855C16"
  feature-error: "#A4433D"
  light-canvas: "#F1F0EB"
  light-surface: "#FBFAF6"
  light-ink: "#20211D"
  light-muted: "#50524C"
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

# Design System: Test Generator

## Overview

**Creative North Star: "The Quiet Workbench"**

The interface adapts the reference's dark review-workspace mood without borrowing its brand: charcoal frames the work, while a warm ivory ledger gives the most important project information a clear focal point. Sage carries verification and links; amber and coral remain reserved for warnings and errors.

Typography and data presentation favor quick scanning over spectacle. The dark theme is the default, with a warm neutral light theme for alternate use. Surfaces are solid and tonal, with no gradients or decorative blur.

**Key Characteristics:**
- Charcoal canvas and sidebar with a warm ivory project ledger.
- Restrained sage links and verified states, with amber warnings and coral errors.
- Compact, reduced-motion-aware transitions between workspace sections.
- Be Vietnam Pro for interface copy; IBM Plex Mono for measured values and identifiers.
- Compact, data-forward layouts with clearly grouped actions.

## Colors

Tokens use a warm-neutral, charcoal-and-ivory palette. The same role tokens feed the CSS and Tailwind configuration.

### Role Rules
- **Dark canvas:** #101110; the sidebar is #111211 and raised surfaces are #262726.
- **Light canvas:** #F1F0EB; cards use #FBFAF6 with dark ink.
- **Primary text:** #F3F1EB on dark; #20211D on light. **Secondary text:** #B9B8B0 on dark; #50524C on light.
- **Primary action:** #F0EFE9 with dark text in the dark theme; invert to #20211D with light text in the light theme.
- **Link and selection:** restrained sage, #D5DDD5 on dark and #405548 on light.
- **Verified / success:** #7FBE95 on dark and #286B4B on light.
- **Focal ledger:** warm ivory #F1F0EA with dark ink #1D1E1A; use darker sage and semantic colors within it.
- **Warning:** #E1B66D on dark and #825913 on light. **Error:** #E18880 on dark and #A3433C on light.

### Contrast Verification
Keep text and status labels above WCAG 2.2 AA contrast thresholds on their actual dark, light, and ivory surfaces. Status colors always accompany text or an icon; do not use color as the only signal. Shadows use a soft offset, never a colored halo.

### Named Rules
**The Warm Ledger Rule.** Use the ivory surface to focus the overview's project ledger and verified metric, not as a general card color. **The Accent-as-Signal Rule.** Sage, amber, and coral identify links or state; they are not decoration.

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

The Monaco theme definition in `src/editor/monacoTheme.ts` uses the same charcoal, warm-neutral, and sage palette as the app. Monaco is not installed in the current scaffold, so the theme is ready for the editor surface but is not attached to a live editor. When attached, use IBM Plex Mono at 0.875rem (14px) with a 1.55 line height; code blocks use the same family and metrics.

## Layout

The application frame uses a fixed left navigation beside a compact global header and an independently scrolling workspace. At desktop sizes, the overview leads with four metrics, then a project ledger and analytical panels, followed by recent activity. From 1024px down, the ledger and analytics stack; below 1024px, navigation becomes a dismissible drawer. The project table may scroll horizontally on narrow screens while the page itself remains within the viewport.

Use compact spacing within data groups and wider gaps between major regions. The shell has 258px navigation (274px as a mobile drawer), a 70px desktop header, and 25–34px workspace insets depending on viewport. Metrics use a four-column row on wide screens and a two-column grid on phones. Avoid placing decorative cards around already-contained content.

## Elevation & Depth

Depth comes from charcoal tonal layering, the contrasting ivory project ledger, fine borders, and soft offset shadows. Avoid decorative glass, blur, and flat halos. The main workbench remains calm and easy to scan.

### Shadow Vocabulary
- **Frame shadow** (`14px 0 42px`): separates the persistent sidebar from the workspace.
- **Metric lift** (`0 10px 28px`): subtle depth for standout summary values.
- **Ledger lift** (`0 14px 32px`): anchors the ivory project table against the shell.

### Named Rules
**The Solid Surface Rule.** Keep utility panels opaque and readable; use the ivory ledger as the singular surface contrast in the overview.

## Shapes

The form language uses softly rounded rectangles with a consistent stroke, not pill-shaped containers everywhere. Small controls use compact corners, interactive and metric surfaces use a medium radius, and the project ledger uses the broadest corners. Fine borders define tonal edges and table divisions; reserve circular shapes for avatars and status markers.

## Components

### Buttons
- **Character:** quiet, tactile controls with a clear focus outline and restrained hover fill.
- **Shape:** gently rounded corners (9px for secondary actions; 11px for icon controls).
- **Secondary:** tonal fill with a fine border, readable foreground, and compact horizontal padding (11px); hover uses the link color.
- **Icon controls:** 38px square, transparent at rest, with a visible surface on hover or focus.
- **Focus:** use the visible sage outline and 3px offset; the dark theme uses a pale sage tint for contrast.

### Cards / Containers
- **Metric cards:** charcoal surface, fine border, compact 18px padding; the verified metric uses the ivory focal surface. Values use Plex Mono.
- **Project ledger:** warm ivory surface with dark ink, broad corners (18px), and 20px top/side padding.
- **Analytics panels:** solid raised surfaces with a fine border and medium corners (16px); chart data also has a text/table alternative.
- **Shadow strategy:** use the named roles in Elevation & Depth; do not nest containers without a clear hierarchy.

### Inputs / Fields
- **Search:** 39px-tall solid tonal field with a fine border, medium corners (10px), and a quiet icon/shortcut.
- **Focus:** sage border shift and a soft 3px focus ring; preserve the global keyboard outline on all other controls.
- **Placeholder:** keep fully legible against either theme and do not use it as the only accessible label.

### Chips
- **Range selector:** a compact grouped control with an unobtrusive frame; the selected range uses sage text and a quiet sage surface.
- **Status:** pair semantic text with a distinct marker and color; do not rely on hue alone.

### Navigation
- **Desktop:** persistent charcoal rail with grouped headings, quiet labels, and a light active pill; the rail can collapse.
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
- **Do** use the ivory surface selectively to focus the project ledger and verified metric.
- **Do** preserve clear focus states, reduced-motion support, and labeled icon-only controls.

### Don't:
- **Don't** use a blue-purple gradient or copy a reference brand's exact dashboard.
- **Don't** apply decorative blur or glass to panels and data rows.
- **Don't** nest cards or add a card wrapper where grouping and spacing suffice.
- **Don't** use accent color alone to convey a state.
- **Don't** compress essential data labels below comfortable reading size to fit a table.

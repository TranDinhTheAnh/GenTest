---
version: 1
slug: "src-solverpage-tsx"
primary_target: "src/SolverPage.tsx"
related_targets:
  - "src/SolverPage.css"
  - "src/lib/api.ts"
  - "src/App.tsx"
---

## Direction contract

THESIS: Put the confidence signal and its evidence beside a navigable reading column, so users can judge a solution before relying on its code.

OWN-WORLD: Inherit Test Generator's charcoal shell, warm-neutral work surfaces, existing typography, spacing, radii, sage accents, and semantic status tokens. Keep the reading and code surfaces solid and low-distraction; do not introduce a new visual system.

STORY: Users paste a Markdown statement, choose the code language and resource limits, then read the confidence rationale and follow the solution index into constraints, proof, code, and example checks.

FIRST VIEWPORT: The statement editor and its controls lead, with the five-stage progress below. Results follow underneath: a confidence-and-index column beside the ordered accordion. At narrow widths the index stacks above the reading column; below the shell breakpoint, navigation remains the existing drawer.

FORM: Bàn đọc có mục lục; confidence and index stay beside the ordered result accordions on wide screens and stack above them on narrow screens.

FINISH: Every confidence level is named and explained; failed examples cannot produce a high badge. Clearly label mock data, preserve input through errors and cancellation, and keep code read-only and copyable.

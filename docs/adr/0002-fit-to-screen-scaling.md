<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# ADR 0002 — Fit every screen to the device (proportional rem scaling)

> A record of a decision as it was taken (September 2026). The product has changed since — the mockups it speaks of are gone and the AI office was removed; what is built today is in [SYSTEM-DESIGN.md](../SYSTEM-DESIGN.md).

**Status:** accepted · 2026-09-23

## Context
The mockups are drawn on a 1536 × 1024 canvas and every desktop page shows
all of its content without scrolling. The product must look exactly like the
mockups **and** fit perfectly on a 13″ laptop (≈1440×900 CSS px), a 15″/24″
monitor (1920×1080), a 27″ QHD (2560×1440), and so on.

## Decision
1. **One unit: `rem`.** All sizes (spacing, fonts, radii, widths) are written
   in rem through Tailwind's scale. 1 mockup px = 1/16 rem. No `px` sizes
   except 1px hairlines.
2. **Root font-size follows the viewport**:
   `html { font-size: clamp(10px, min(100vw / 96, 100dvh / 64), 28px) }`
   → exactly 16px at 1536×1024; 14px at 1440×900; 16.9px at 1920×1080.
   The whole UI scales proportionally and keeps the mockup's proportions.
3. **Desktop pages are viewport-height grids** (`h-dvh`, `fr` rows/cols,
   `min-h-0`). Pages never scroll; when the screen is wider than 3:2 the
   extra room goes to flexible regions (office scene, charts, tables), and
   long lists scroll *inside* their panel.
4. **Below 1024px wide** (tablet/phone) the root font-size is fixed at 16px
   and pages switch to a stacked, scrolling layout.

## Consequences
- Visual review is done at 1536×1024 (mockup = screenshot, 1:1) and spot
  checked at 1440×900, 1920×1080 and 2560×1440.
- Components must not assume fixed pixel heights; they size to their grid cell.
- Browser zoom still works (it changes the CSS viewport).

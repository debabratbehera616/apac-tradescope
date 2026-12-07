---
version: alpha
name: APAC TradeScope
description: An open-source Asia-Pacific trade and logistics intelligence observatory combining transparent source-attributed statistics with cartographic exploration.
colors:
  ground: "#05080D"
  surface: "#0A1018"
  border: "#1B2838"
  ink: "#EEF2F6"
  muted: "#9BA8B8"
  signal: "#2ED3EC"
  amber: "#E5A93C"
typography:
  display:
    fontFamily: "IBM Plex Sans"
    fontSize: "clamp(2.25rem, 3.9vw, 3.75rem)"
    fontWeight: 600
    letterSpacing: "-0.025em"
  body:
    fontFamily: "IBM Plex Sans"
    fontSize: "1rem"
    lineHeight: 1.6
  mono:
    fontFamily: "IBM Plex Mono"
    fontSize: "0.8125rem"
    lineHeight: 1.5
rounded:
  sm: "2px"
  md: "4px"
spacing:
  sm: "0.75rem"
  md: "1.5rem"
  lg: "4rem"
components:
  button-primary:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.ground}"
    rounded: "{rounded.sm}"
    padding: "0.75rem 1.25rem"
---

## Overview

APAC TradeScope is a research-oriented Asia-Pacific trade and transport observatory for policy analysts, economists, researchers, and supply-chain observers. Its visual vernacular draws from marine admiralty hydrographic charts, customs harmonized-system compendia, coordinate graticules, and calibrated observatory instruments.

Every page and milestone reads this document as the single design-system contract so layout, palette, typography, and component semantics remain consistent across routes.

## Colors

- **Ground (`#05080D`):** Abyssal marine black-navy ground providing quiet depth for cartographic point luminescence and legibility without defaulting to generic Tailwind slate (`#0f172a`).
- **Surface (`#0A1018`):** Recessed hydrographic chart surface separated by hairline rules rather than heavy drop shadows.
- **Border (`#1B2838`):** 1px structural meridian rule used to frame zones and data matrices.
- **Ink (`#EEF2F6`):** Unbleached chalk white for primary headings and copy (>15:1 contrast against ground).
- **Muted (`#9BA8B8`):** Secondary prose and metadata text (~7.8:1 contrast against ground, exceeding WCAG AA/AAA).
- **Signal (`#2ED3EC`):** Restrained hydrographic cyan reserved for keyboard focus rings, active cartographic anchors, primary actions, and future particle-Earth coastline highlights.
- **Amber (`#E5A93C`):** Warm maritime ochre reserved strictly for foundation-stage, placeholder-data, and data-integrity notices so the interface avoids a single-hue blue ramp.

## Typography

- **Display & UI Sans (`IBM Plex Sans`):** Institutional precision and high legibility across long tables and policy prose. The hero display headline (`"The world moves. See how."`) carries emphasis through scale, tight tracking (`-0.025em`), and a deliberate line break in pure `#EEF2F6` ink.
- **Tabular Data & Coordinates (`IBM Plex Mono`):** Reserved strictly for geographic coordinates, ISO economy codes, HS product codes, and aligned tabular figures (`font-variant-numeric: tabular-nums`). Never used on standard navigation buttons or generic eyebrows.

## Layout

- Asymmetric cartographic split composition on desktop (`>= 1024px`): left-aligned editorial proposition and structured datum controls paired with a dedicated right-hand orbital stage for the interactive 3D particle Earth.
- Single-column stacked cadence on mobile (`< 768px`) preserving clean reading order, generous breathing room, and unobstructed vertical scroll.
- Maximum readable prose width capped at `62ch`. Container max-width `1360px` (`85rem`) with consistent horizontal gutter (`1.25rem` mobile, `2.5rem` desktop).

## Elevation & Depth

- Surfaces stay flat and disciplined (`#05080D` and `#0A1018`) bounded by `1px` borders (`#1B2838`). Atmospheric depth belongs to the WebGL particle Earth and its Fresnel rim, never to blurred CSS background blobs or colored glow shadows.

## Shapes

- Sharp architectural geometry (`2px` and `4px` radii). Avoids `rounded-2xl` card kits and uniform pill-badge clutter.

## Components

- **Navbar:** Single horizontal bar with crisp bottom border, custom meridian reticle mark, sentence-case primary navigation (`Explore`, `Commodities`, `Economies`, `Transport`, `About`, `GitHub`), and an accessible mobile drawer (`aria-expanded`, `Escape` dismissal).
- **Footer:** Two-zone institutional footer carrying explicit data-separation disclaimers, MIT source licence notice, and repository link.
- **Data Notices:** Explicit `Amber` status markers indicating foundation/placeholder state wherever non-live indicators or planned views appear.

## Do's and Don'ts

- **Do** reuse the tokens, header, footer, and coordinate framing unchanged across every route.
- **Do** mark every future trade metric or placeholder with source, reporting period, unit, currency, and observation status.
- **Don't change:** `#05080D` ground, `#2ED3EC` cyan highlight discipline, `#E5A93C` provenance accent, `IBM Plex Sans` + `IBM Plex Mono` pairing.
- **Don't use:**
  - `SD1` cream/terracotta or `SD2` acid-green-on-black defaults.
  - `SD4` ALL-CAPS tracked eyebrow tags above every heading, `A · B · C` middle-dot strings, or mono-styled UI buttons.
  - `SD5` one accented/italicized word inside headlines.
  - `SD6` decorative `01 / 02 / 03` numbering on non-sequential items.
  - `SD9` generic Tailwind `slate-900` (`#0f172a`) grounds.
  - `T1`/`T2` `Inter`, `Space Grotesk`, `Geist`, `Syne`, or `Fraunces`.
  - `C1`/`C6`/`C11` purple/indigo gradients, `bg-clip-text` gradient headlines, or decorative blurred bokeh orbs.
  - `L1`/`L2`/`CP3` centered-pill hero over three icon cards or `->` arrows welded onto links and buttons.

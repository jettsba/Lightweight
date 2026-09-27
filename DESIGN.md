---
name: Lightweight
description: A workout card as a pressed print — ink ground, bone type, one red that means either "do this" or "look at this".
colors:
  ground: "#0b0a09"
  raise: "#141210"
  bone: "#e9e1cd"
  ink: "#0b0a09"
  muted: "#aaa294"
  line: "rgba(233, 225, 205, 0.3)"
  line-quiet: "rgba(233, 225, 205, 0.16)"
  red: "#d42a1e"
  red-light: "#ef4a3c"
typography:
  display:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "62px"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "0"
    fontVariation: "font-stretch: 75%"
  headline:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 900
    lineHeight: 0.88
    letterSpacing: "0"
    fontVariation: "font-stretch: 75%"
  title:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "0"
    fontVariation: "font-stretch: 75%"
  numeral:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0"
    fontFeature: "tabular-nums"
    fontVariation: "font-stretch: 75%"
  body:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.05em"
    fontVariation: "font-stretch: 100%; text-transform: uppercase"
  label:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "0.05em"
    fontVariation: "font-stretch: 100%; text-transform: uppercase"
rounded:
  none: "0"
spacing:
  hair: "6px"
  xs: "8px"
  sm: "10px"
  md: "12px"
  lg: "14px"
  xl: "18px"
  gutter: "20px"
  xxl: "22px"
  section: "28px"
components:
  button-go:
    backgroundColor: "{colors.red}"
    textColor: "{colors.ink}"
    typography: "{typography.display}"
    rounded: "{rounded.none}"
    height: "68px"
    width: "100%"
  button-next:
    backgroundColor: "{colors.red}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.none}"
    height: "64px"
  button-fill:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "52px"
  button-line:
    textColor: "{colors.bone}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "52px"
  button-line-danger:
    textColor: "{colors.red-light}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "52px"
  header-button:
    textColor: "{colors.bone}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "44px"
    width: "120px"
  header-button-stop:
    textColor: "{colors.red-light}"
    height: "44px"
  link-quiet:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    padding: "0 12px"
    height: "44px"
  weight-box:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.red-light}"
    rounded: "{rounded.none}"
    height: "64px"
  weight-box-invalid:
    textColor: "{colors.red-light}"
    height: "64px"
  rep-input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.bone}"
    typography: "{typography.numeral}"
    rounded: "{rounded.none}"
    height: "48px"
  rep-input-top:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.ink}"
    typography: "{typography.numeral}"
    height: "48px"
  day-tile:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.bone}"
    rounded: "{rounded.none}"
    padding: "12px"
    height: "110px"
  day-tile-selected:
    textColor: "{colors.red-light}"
    height: "110px"
  feeling-chip:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "56px"
  progression-hint:
    backgroundColor: "{colors.red-light}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "44px"
  dialog:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.bone}"
    rounded: "{rounded.none}"
    padding: "22px 20px 20px"
    width: "min(420px, calc(100vw - 32px))"
  sheet:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.bone}"
    rounded: "{rounded.none}"
    padding: "22px 20px calc(20px + env(safe-area-inset-bottom))"
  tab-active:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "48px"
---

# Design System: Lightweight

## Overview

**Creative North Star: "The Pressed Print"**

Lightweight looks like a black-ink flyer run off a copier, not a fitness dashboard. Every surface is the same near-black ground; nothing floats, nothing glows, nothing is rounded. Structure comes from ruled lines and inset strokes — a hairline divides, a 2px box holds a value you can type into. The only imagery is 1-bit dithered photography printed in red or bone, framed like a plate on a page, with registration marks in the margin.

The type does the shouting. One family, Tektur, carries the whole product: 900 weight compressed to 75% width for names and numbers, 500 at normal width and uppercase for everything else. Numbers are enormous on purpose — a working weight is the biggest thing on the card, not a caption under a chart. Body copy is small, wide-tracked, and deliberately quiet so the numerals have room.

Red is rationed and it carries two distinct meanings, which is the single most important thing to learn about this system. It refuses the category defaults it was designed against: no neon accents, no rounded black cards, no progress rings, no gradient fills, no drop shadows.

**Key Characteristics:**
- Ink ground, bone type, one red — three colours and two greys, nothing else
- Zero radius everywhere; corners are square without exception
- No shadows at all; depth is stroke weight (1px, 1.5px, 2px)
- One typeface in two settings: compressed 900 for data, 500 caps for language
- Grain lives in imagery and effort glyphs, never under a number
- Big targets, big numerals, one-handed and sweaty-handed by design

## Colors

Two inks and one red, printed on near-black paper.

### Primary
- **Press Red** (`{colors.red}`): The deep red, reserved for large fills and printed imagery — the START / NEXT blocks, dithered photography and its hairline frames, the giant exercise-number watermark, the achievement PR badge, chart dots. It only ever carries ink-coloured text at display size, because ink on this red measures 3.9:1.
- **Signal Red** (`{colors.red-light}`): The lighter red, used for everything small — label-size text, 2px attention frames, focus rings, the caret, the active-day outline, the Heavy feeling, small action fills like the Go-up chip.

### Neutral
- **Ink Ground** (`{colors.ground}`): The page. Every screen, header, dialog, sheet and overlay is this one value; there is no second surface tone for elevation.
- **Ink** (`{colors.ink}`): Text and glyphs sitting on a bone or red fill. Numerically identical to the ground, semantically the opposite — keep the two tokens distinct when you author new components.
- **Raise** (`{colors.raise}`): A barely-lifted row tint. Used once, on desktop table-row hover in the logs table. Do not reach for it as a general surface.
- **Bone** (`{colors.bone}`): All primary type, all icon strokes, and the fill that means "top of range".
- **Muted Bone** (`{colors.muted}`): Secondary language — units, sublabels, Russian exercise names, placeholders, disabled day tiles, table headers.
- **Rule** (`{colors.line}`): The standard divider and resting box stroke, at 30% bone.
- **Quiet Rule** (`{colors.line-quiet}`): The lighter divider for dense lists and table bodies, and the skeleton block fill, at 16% bone.

### Named Rules

**The Two Meanings Rule.** A red **fill** is an action — take it (START, NEXT, the Go-up chip). A red **frame** is attention — look at it (a missed set, a destructive control, an invalid field, the Heavy feeling, the selected day). Never fill red to mean "warning" and never frame red to mean "press me."

**The Two Reds Rule.** Press Red is for large fills and imagery only. Anything at label size — text, a 1.5–2px line, a small chip fill — uses Signal Red, because ink on Press Red only reaches 3.9:1 and needs display sizing to pass.

**The Bone Fill Rule.** A bone fill means one thing: a set landed at the top of its range. Nothing else in the product fills bone except the tab and toggle selections that borrow the same "this one is chosen" reading, and the achievement badge plate. Never introduce a bone fill as decoration.

**The Grain Rule.** Grain belongs to imagery and to the effort glyphs, and nowhere else. No dither mask is ever applied beneath a number, a label, or a data row.

## Typography

**Display Font:** Tektur Variable, weight 900 at `font-stretch: 75%` (with Arial Narrow, system-ui fallback)
**Body Font:** Tektur Variable, weight 500 at `font-stretch: 100%`, uppercase, `letter-spacing: 0.05em`
**Label/Mono Font:** none — the same family; numerals use `font-variant-numeric: tabular-nums`

**Character:** One condensed technical face doing two jobs. Compressed and heavy it reads as a stencil on a crate; at 500 with open tracking and full caps it reads as machine annotation. The pairing is the same voice at two volumes, which is why the product never needs a second family.

### Hierarchy
- **Display** (900, 62–84px, line-height 0.8–0.86): The greeting, the finish headline, the logs headline, the body-weight figure, plan names. One per screen.
- **Headline** (900, 44px, 0.88): Exercise names on a full card, section headings in the profile, done-screen stats.
- **Title** (900, 26–34px, 0.9): Compact card names, panel headings, sheet and dialog headings, achievement titles, the clock.
- **Numeral** (900, tabular, 20–76px): The data class. Exercise number (76px), set weight (32px), rep inputs (34–38px in a set row, 30px in a cell, 56px in a sheet), the 250px watermark digit. Numerals never drop below 900/75%.
- **Body** (500, 13px, 1.4, 0.05em, uppercase): Default for everything written in words.
- **Label** (500, 12px, 0.05em, uppercase): Units, sublabels, table headers, hints, legends. **12px is the floor** — nothing in the product is smaller.

### Named Rules

**The One Face Rule.** Tektur only, in exactly two settings: 900 at 75% width with zero letter-spacing for names and numbers, 500 at 100% width uppercase with 0.05em for everything else. There is no third setting and no second family.

**The Ghost Target Rule.** A target is not a value. Rep-input placeholders render at 500 weight, 100% width, 0.62em — visibly lighter and smaller than the 900 numeral the field will hold, so an empty field never reads as data.

## Layout

A single measure, centred, with a fixed gutter. `--col` is 520px on every screen except the logs screen, which widens to 1120px (`.app.wide`) for two-column charting and tables. The screen container is `--col` plus two gutters (`--gutter: 20px`) and holds safe-area padding top and bottom.

The header is sticky, 56px tall, laid out as a rigid `44px | 1fr | 44px` grid so the icon slots are always tap-legal. Tap targets are 44px minimum everywhere; primary actions run 52–68px tall.

The rhythm is small and even: 6/8/10/12/14/18/22/28px gaps, with 20px as the page gutter. There is no 4px step and no 16px step in common use.

Responsive behaviour is three rules, not a breakpoint ladder:
- **900px + fine pointer:** the home screen releases its thumb-zone spacer (`flex: 1` becomes a flat 28px) and the START block shortens from 68px to 60px. On a phone the hole is a reach affordance; on a desktop it is just a hole.
- **900px (logs):** the logs grid splits into 1.4fr / 1fr, top-aligned.
- **max-height 740px:** a compression pass for short screens and an open keyboard — the hero drops from 246px to 176px, the greeting from 62px to 48px, card names and the next/back buttons all step down.
- **max-width 640px (logs):** the KPI strip reflows its borders so odd cells lose their left rule and rows gain a top rule.

**The Thumb Zone Rule.** On the home screen the primary action is pinned to the bottom of the viewport by an expanding spacer, not by fixed positioning. It is a phone rule only, and it is explicitly released above 900px with a fine pointer.

## Elevation & Depth

There are no shadows in this system. `box-shadow` appears constantly, but only as `inset 0 0 0 Npx` — it is the border mechanism, not a lifting device (inset strokes let a box gain a 2px frame without shifting layout by a pixel). The sole non-inset shadow is the bottom sheet's `0 -2px 0 var(--bone)`, which is a printed top rule, not a glow — zero blur, zero spread.

Depth is therefore entirely a matter of stroke weight and overlay order:
- **1px / 1.5px:** the hero image frame, dividers, hairline boxes, quiet list rules.
- **2px:** anything holding a value or offering an action — input boxes, outline buttons, day tiles, achievement stamps.
- Modals do not sit on a lighter surface. A dialog is the same ink ground as the page, separated by an 80%-opaque ink backdrop and its own 2px bone frame.

**The No-Shadow Rule.** Nothing casts. If a surface needs to separate from what is behind it, give it a 2px inset stroke and an opaque ground — never a blur, never an offset.

## Shapes

Radius is zero everywhere, including inputs, dialogs, toasts and image frames; `border-radius: 0` is forced even on third-party toast markup. The form language is the rectangle and the rule.

Icons are hand-authored 24px SVG paths on a 24-grid, stroked in `currentColor` at `stroke-width: 2.25` (`--sw`), with `stroke-linecap: square` and `stroke-linejoin: miter`. No round caps, no fills, no icon font.

Dashed strokes carry a specific meaning: "attached but provisional" — the superset connector and finisher rule (dashed red), the drop-set box (dashed rule), the chart's projection legend, and the expandable log detail rows.

Imagery is always 1-bit dithered, masked through `.mask` / `.tile` with longhand mask properties (never the `mask` shorthand, which Safari will not parse with `var()` inside it), tinted by `--mc` and fed by `--grain-18` / `--grain-50` / `--grain-86` set on the document root. Photographic plates carry a hairline frame plus crop insets and two registration marks.

## Components

### Buttons
- **Shape:** square (0 radius), no borders — outline buttons use a 2px inset stroke.
- **Primary go (`START` / `RESUME`):** full-width Press Red fill, ink text, 68px tall (60px on wide desktop), display numerals at 900/20px for any trailing metadata so ink-on-red stays large-text contrast.
- **Primary next:** Press Red fill, ink text, 64px, paired with a 56px-wide outlined back button in a `56px | 1fr` grid.
- **Outline:** 52px minimum, 2px rule stroke; `.bone` raises the stroke to full bone, `.danger` recolours text and stroke to Signal Red.
- **Bone fill:** bone background, ink text — the confirm-weight action.
- **Hover / Focus / Press:** hover treatments are gated behind `(hover: hover) and (pointer: fine)` and only lift the stroke or the text to full bone. Focus is a 2px Signal Red outline at 3px offset. Press is `scale(0.97)` over 120ms on `--ease-out`.
- **Disabled:** 0.45 opacity, default cursor — except day tiles, which stay at full opacity and recolour to muted instead, so an unavailable day is still readable in gym light.

### Cards / Containers
- **Corner Style:** square.
- **Background:** the ink ground; cards are never tinted.
- **Border:** a full card has none — it is defined by its watermark and spacing. A compact card is separated by a 1.5px top rule; a finisher card by a 1.5px dashed red top rule.
- **Signature:** a 250px 900-weight exercise number bleeds off the top-right at `z-index: -1` under a 50% grain mask — Press Red at 62% for programme exercises, bone at 16% for base work. The card sets `isolation: isolate` so the watermark stays above the body background, and `overflow: clip` (not `hidden`) so focusing an input cannot scroll the card sideways.
- **Internal Padding:** cards pay their rhythm in gaps (10–14px), not padding.

### Inputs / Fields
- **Style:** square, transparent ground, 2px inset stroke. The stroke is full bone when the field holds a value you own; rule-grey when it is static or read-only. Base font-size is 16px so iOS never zooms.
- **Rep input:** 48px tall (52px in a cell, 64px in a full-card cell), centred 900 numerals, 2px rule stroke at rest.
- **Top of range:** bone fill, ink numeral, stroke removed — the one bone fill in the data layer.
- **Missed (`low`):** Signal Red 2px frame on both the row and the input, plus a red marker glyph.
- **Invalid:** Signal Red 2px frame, with a 12px Signal Red message below it.
- **Focus:** profile fields swap their bone stroke for a Signal Red stroke and suppress the outline; elsewhere the global Signal Red focus ring applies.
- **Steppers:** 44px minus/plus cells flanking the value, flashing Signal Red on `:active`.

### Navigation
- **Header:** sticky, 56px, `44px | 1fr | 44px`. Left is the plans overlay, centre is state (`WEEK n / 12` with a muted `/ 12`) or a 120px action button, right is profile. The centre action can be `START`, `RESUME` (Signal Red frame plus a running clock) or `STOP` (Signal Red frame) — a workout in progress is never hidden behind a START button.
- **Profile tabs:** a three-up strip inside one 2px rule box; the current tab is a bone fill with ink text.
- **Plans overlay:** a full-bleed ink panel at `z-index: 25`, list items at 64px display weight with a 1.5px rule beneath; the active plan's name is Signal Red.

### Set Row and Rep Cells (signature)
The workout card's data layer is a ruled table, not a set of tiles. Rows are `18px | 1fr | auto | 72px | 24px` at 60px minimum height, divided by 1.5px rules top and bottom. Weight prints at 32px/900, target reps at 15px, and the rep input sits in the 72px column with a 24px marker slot beside it. The compact rep-cell variant packs `n` inputs plus a 1px separator and two 56px feeling toggles into one grid row, with the unit tucked bottom-left at 12px and the marker top-right.

### Feeling Toggles (signature)
Light and Heavy are drawn as dither density, not as words alone: a 40×30 (32×20 in a cell) swatch masked with the 18% or 86% grain tile, tinted by `--gc`. Unselected is muted on a rule stroke. Selected Light goes bone on bone; selected Heavy goes Signal Red on Signal Red. **Selection is an outline, never a fill** — the only red-adjacent state in the data layer that stays a frame.

### Progression Line (signature)
A permanently present 44px row so the sets below it never shift. Four states share one shape: `up` (bone arrow), `down` (Signal Red arrow, rotated), `hold` / `note` (muted, 1.5px rule stroke) and `hint` — the Go-up chip, the one place a small fill is allowed, in Signal Red with ink text at 700 and its trailing reason dropped back to 500.

### Achievement Stamp (signature)
A `64px | 1fr` row in a 2px box, its badge a bone plate with an ink glyph (Press Red plate for a PR, with the box stroke going Signal Red). This is the only authored motion in the product: `@keyframes stamp` runs 420ms on `--ease-out`, entering at `scale(1.12) rotate(-1.5deg)` and pressing flat, staggered by `--i` at 90ms from a 160ms delay. Under `prefers-reduced-motion` it becomes a 200ms fade with no delay.

### Toasts
Ink ground, 2px bone inset stroke, zero radius, 13px body caps. The error variant recolours text and stroke to Signal Red. All properties are `!important` because the library ships its own.

## Do's and Don'ts

### Do:
- **Do** use a red fill for an action and a red frame for attention, and keep the two apart.
- **Do** pick Signal Red (`{colors.red-light}`) for anything at label size or on a 1.5–2px line, and Press Red (`{colors.red}`) only for large fills and printed imagery.
- **Do** reserve a bone fill for "top of range" in the data layer.
- **Do** set every numeral at 900 / `font-stretch: 75%` / `tabular-nums` / zero letter-spacing.
- **Do** hold the floors on every screen: 12px minimum text, 44px minimum tap target, 4.5:1 contrast (3:1 for large text). An audit across all seven routes at 390px and 1440px currently reports zero violations; keep it there.
- **Do** build borders with `inset 0 0 0 Npx` box-shadows so a state change never reflows the layout.
- **Do** write mask properties in longhand (`mask-image`, `mask-repeat`, `mask-position`, `mask-size` plus `-webkit-` twins) — Safari will not parse `var()` inside the `mask` shorthand.
- **Do** gate every hover treatment behind `(hover: hover) and (pointer: fine)`.
- **Do** keep press feedback to `scale(0.97)` at 120ms on `--ease-out`, and strip movement (never colour) under `prefers-reduced-motion`.

### Don't:
- **Don't** add a radius. Zero everywhere, inputs and dialogs included.
- **Don't** cast a shadow, glow, or gradient. Depth is stroke weight and overlay order.
- **Don't** put grain under a number, a label, or a data row.
- **Don't** introduce a second typeface, a third type setting, or a weight between 500 and 900.
- **Don't** go below 12px, and don't let a placeholder render at the numeral's weight or size.
- **Don't** tint a surface to imply elevation; dialogs, sheets and overlays are all the same ink ground.
- **Don't** put ink text on Press Red below display size — it measures 3.9:1.
- **Don't** add a second accent hue. Red carries every signal this product has.

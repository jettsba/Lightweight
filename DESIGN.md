---
name: Lightweight
description: A workout card as a pressed print — a ground, a type colour, and one accent ink that means either "do this" or "look at this".
colors:
  ground: "#0b0a09"
  raise: "#141210"
  fg: "#e9e1cd"
  ink: "#0b0a09"
  muted: "#aaa294"
  line: "rgba(233, 225, 205, 0.3)"
  line-quiet: "rgba(233, 225, 205, 0.16)"
  accent: "#dd3e30"
  on-accent: "#0b0a09"
  paper-ground: "#ece5d4"
  paper-raise: "#e1d9c5"
  paper-fg: "#17130f"
  paper-ink: "#ece5d4"
  paper-muted: "#6a6255"
  paper-line: "rgba(23, 19, 15, 0.3)"
  paper-line-quiet: "rgba(23, 19, 15, 0.16)"
  dark-blood: "#dd3e30"
  dark-amber: "#ed8011"
  dark-volt: "#b9e60f"
  dark-neon: "#ff2e7e"
  paper-blood: "#c81a10"
  paper-ultramarine: "#2b47b8"
  paper-pine: "#127366"
  paper-fuchsia: "#c11e6c"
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
  poster-words:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "clamp(72px, min(13.2vw, 25vh), 230px)"
    fontWeight: 900
    lineHeight: 0.8
    letterSpacing: "0"
    fontVariation: "'wdth' 75"
  poster-jump:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "clamp(110px, 24vw, 380px)"
    fontWeight: 900
    lineHeight: 0.78
    letterSpacing: "0"
    fontVariation: "'wdth' 75"
  poster-headline:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "clamp(42px, 5.6vw, 88px)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "0"
    fontVariation: "'wdth' 75"
  poster-code:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "clamp(56px, 10vw, 160px)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0"
    fontFeature: "tabular-nums"
    fontVariation: "'wdth' 75"
  poster-marquee:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "clamp(40px, 6vw, 92px)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "0"
    fontVariation: "'wdth' 75"
  prose-title:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "min(92px, 9.6cqi)"
    fontWeight: 900
    lineHeight: 0.85
    letterSpacing: "0"
    fontVariation: "'wdth' 75; text-transform: uppercase"
  prose:
    fontFamily: "Tektur Variable, Arial Narrow, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.65
    letterSpacing: "0.01em"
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
  landing-gutter: "clamp(20px, 4vw, 48px)"
components:
  button-go:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.display}"
    rounded: "{rounded.none}"
    height: "68px"
    width: "100%"
  button-next:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.title}"
    rounded: "{rounded.none}"
    height: "64px"
  button-fill:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "52px"
  button-line:
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "52px"
  button-line-danger:
    textColor: "{colors.accent}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "52px"
  header-button:
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "44px"
    width: "120px"
  header-button-stop:
    textColor: "{colors.accent}"
    height: "44px"
  link-quiet:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    padding: "0 12px"
    height: "44px"
  weight-box:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.accent}"
    rounded: "{rounded.none}"
    height: "64px"
  weight-box-invalid:
    textColor: "{colors.accent}"
    height: "64px"
  rep-input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.fg}"
    typography: "{typography.numeral}"
    rounded: "{rounded.none}"
    height: "48px"
  rep-input-top:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.ink}"
    typography: "{typography.numeral}"
    height: "48px"
  day-tile:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.fg}"
    rounded: "{rounded.none}"
    padding: "12px"
    height: "110px"
  day-tile-selected:
    textColor: "{colors.accent}"
    height: "110px"
  feeling-chip:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "56px"
  progression-hint:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "44px"
  accent-swatch:
    backgroundColor: "{colors.accent}"
    rounded: "{rounded.none}"
    size: "24px"
  dialog:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.fg}"
    rounded: "{rounded.none}"
    padding: "22px 20px 20px"
    width: "min(420px, calc(100vw - 32px))"
  sheet:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.fg}"
    rounded: "{rounded.none}"
    padding: "22px 20px calc(20px + env(safe-area-inset-bottom))"
  tab-active:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    height: "48px"
  landing-go:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.none}"
    padding: "0 26px"
    height: "64px"
  landing-code-tile:
    textColor: "{colors.fg}"
    typography: "{typography.poster-code}"
    rounded: "{rounded.none}"
    height: "clamp(80px, 13vw, 200px)"
  landing-marquee:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.poster-marquee}"
    rounded: "{rounded.none}"
---

# Design System: Lightweight

## Overview

**Creative North Star: "The Pressed Print"**

Lightweight looks like a flyer run off a copier, not a fitness dashboard. Every surface is the same ground; nothing floats, nothing glows, nothing is rounded. Structure comes from ruled lines and inset strokes — a hairline divides, a 2px box holds a value you can type into. The only imagery is 1-bit dithered photography and drawn equipment markers printed in the page's inks, framed like a plate on a page, with registration marks in the margin.

The type does the shouting. One family, Tektur, carries the whole product: 900 weight compressed to 75% width for names and numbers, 500 at normal width and uppercase for everything else. Numbers are enormous on purpose — a working weight is the biggest thing on the card, not a caption under a chart. Body copy is small, wide-tracked, and deliberately quiet so the numerals have room.

The print comes in two papers and one ink at a time. The dark theme is ink ground with bone type; the light theme is bone paper with near-black type. On either, exactly one accent ink is printed — chosen by the user from that paper's own list, or none at all — and it carries two distinct meanings, which is the single most important thing to learn about this system. It refuses the category defaults it was designed against: no rounded black cards, no progress rings, no gradient fills, no drop shadows.

The landing (lightweight.lol) is the same print at poster scale: a Persuade surface where the type grows to wall size, the accent plate prints a hair off the type, and the bar gets loaded before the page lets you scroll.

**Key Characteristics:**
- A ground, a type colour, one accent — per theme, three inks and two greys, nothing else
- Zero radius everywhere; corners are square without exception
- No cast shadows; depth is stroke weight (1px, 1.5px, 2px)
- One typeface in two settings: compressed 900 for data, 500 caps for language
- Grain lives in imagery and effort glyphs (and, on the landing, in the plates and code tiles), never under app data
- Big targets, big numerals, one-handed and sweaty-handed by design

## Colors

Two papers, each with its type colour and its own short list of accent inks; one ink printed at a time.

The colours live in `src/styles/app.css`, keyed on `<html>` by `data-theme` (`dark` | `light`) and `data-accent`. `src/lib/palette.ts` names the same choices for Settings, and `tests/themes.test.ts` holds the two in step: every accent's hex matches, every `--on-accent` is the one `onFill()` picks, and every ink clears 4.2:1 against its ground and its on-accent. The tokens the components read are always the same names — `--ground`, `--raise`, `--fg`, `--ink`, `--muted`, `--line`, `--line-2`, `--accent`, `--on-accent` — so a component never knows which theme it is in.

**Mode.** The theme is `auto` until chosen, and `auto` follows `prefers-color-scheme` live. `public/theme-boot.js` paints `data-theme` and `data-accent` before the first paint (from `lw.theme` and `lw.accent.<theme>`, default `blood`) so paper never flashes dark, and swaps `theme-color` and `color-scheme` to the paper ground. Each theme remembers its own accent; an accent the theme lacks falls back to that theme's first.

### Primary
- **Accent** (`{colors.accent}`, default dark-theme Blood): the one ink, for fills and text alike — START / NEXT, the Go-up chip, attention frames, focus rings, the caret, selection, the selected day, the Heavy feeling, the finisher rule, chart dots, the equipment marker's linework.
- **On Accent** (`{colors.on-accent}`): whatever reads on the accent fill. Not chosen by hand: it is the ground or the type colour, whichever `onFill()` measures higher against the ink. Every shipped ink currently takes the ground.

### Accent inks, per theme
- **Dark (ink ground):** Blood (`{colors.dark-blood}`), Amber (`{colors.dark-amber}`), Volt (`{colors.dark-volt}`), Neon (`{colors.dark-neon}`).
- **Light (paper ground):** Blood (`{colors.paper-blood}`), Ultramarine (`{colors.paper-ultramarine}`), Pine (`{colors.paper-pine}`), Fuchsia (`{colors.paper-fuchsia}`).
- **No accent (`clear`), last in every list:** `--accent` becomes `var(--fg)` and `--on-accent` becomes `var(--ground)` — the type colour does the accent's job, one ink only. Its swatch is an empty square struck through with hard-stop hatching (`repeating-linear-gradient(135deg, var(--fg) 0 1.5px, transparent 1.5px 5px)`) inside a 1.5px fg frame.

### Neutral
- **Ground** (`{colors.ground}` / `{colors.paper-ground}`): the page. Every screen, header, dialog, sheet and overlay is this one value; there is no second surface tone for elevation.
- **Type** (`{colors.fg}` / `{colors.paper-fg}`): bone on dark, near-black on paper. All primary type, all icon strokes, and the fill that means "top of range".
- **Ink** (`{colors.ink}` / `{colors.paper-ink}`): text and glyphs sitting on a type-colour fill. Numerically the ground in each theme, semantically the opposite — keep the two tokens distinct when you author new components.
- **Raise** (`{colors.raise}` / `{colors.paper-raise}`): a barely-lifted tint. Used for the equipment marker's body, desktop table-row hover in the logs, and the empty photo slot. Do not reach for it as a general surface.
- **Muted** (`{colors.muted}` / `{colors.paper-muted}`): secondary language — units, sublabels, Russian exercise names, placeholders, disabled day tiles, table headers.
- **Rule** (`{colors.line}` / `{colors.paper-line}`): the standard divider and resting box stroke, at 30% of the type colour.
- **Quiet Rule** (`{colors.line-quiet}` / `{colors.paper-line-quiet}`): the lighter divider for dense lists and table bodies, and the skeleton block fill, at 16%.

### Named Rules

**The Two Meanings Rule.** An accent **fill** is an action — take it (START, NEXT, the Go-up chip). An accent **frame** is attention — look at it (a missed set, a destructive control, an invalid field, the Heavy feeling, the selected day, the gap mark). Never fill the accent to mean "warning" and never frame it to mean "press me."

**The One Ink Rule.** One `--accent` per theme does fills and text alike, and `--on-accent` is derived by contrast, never picked. Each paper has its own list because an ink that sings on black can vanish on paper; an accent never travels between themes. A new accent lands in both `app.css` and `palette.ts` or the theme test fails.

**The Bone Fill Rule.** A type-colour fill means one thing: a set landed at the top of its range. Nothing else in the product fills with the type colour except the tab and toggle selections that borrow the same "this one is chosen" reading, and the achievement badge plate. Never introduce it as decoration.

**The Grain Rule.** In the app, grain belongs to imagery and to the effort glyphs, and nowhere else. No dither mask is ever applied beneath an app number, label, or data row.

## Typography

**Display Font:** Tektur Variable, weight 900 at `font-stretch: 75%` (with Arial Narrow, system-ui fallback)
**Body Font:** Tektur Variable, weight 500 at `font-stretch: 100%`, uppercase, `letter-spacing: 0.05em`
**Label/Mono Font:** none — the same family; numerals use `font-variant-numeric: tabular-nums`

**Character:** One condensed technical face doing two jobs. Compressed and heavy it reads as a stencil on a crate; at 500 with open tracking and full caps it reads as machine annotation. The pairing is the same voice at two volumes, which is why the product never needs a second family.

### Hierarchy
- **Display** (900, 62–84px, line-height 0.8–0.86): The greeting, the finish headline, the logs headline, the body-weight figure, plan names. One per screen.
- **Headline** (900, 44px, 0.88): Exercise names on a full card, section headings in the profile, done-screen stats.
- **Title** (900, 26–34px, 0.9): Compact card names, panel headings, sheet and dialog headings, achievement titles, the clock.
- **Numeral** (900, tabular, 20–76px): The data class. Exercise number, set weight (32px), rep inputs (34–38px in a set row, 30px in a cell, 56px in a sheet). Numerals never drop below 900/75%.
- **Body** (500, 13px, 1.4, 0.05em, uppercase): Default for everything written in words.
- **Label** (500, 12px, 0.05em, uppercase): Units, sublabels, table headers, hints, legends. **12px is the floor** — nothing in the product is smaller.

### Landing poster scale
The landing uses the same two settings, sized to the viewport instead of the card. On the landing the compressed setting is written as `font-variation-settings: 'wdth' 75` alongside `font-stretch`, because Safari can leave `font-stretch` at the default width.
- **Hero words** (`{typography.poster-words}`): LIGHT / WEIGHT / BABY!, stacked, filling the column from under the header to the lede — as wide as the column allows, as tall as the screen allows.
- **The jump** (`{typography.poster-jump}`): the log's own line, `60 → 65`, as the one spread that runs the width of the page; the arrow is a stroked SVG at `stroke-width: 3.2`, the new weight in the accent.
- **Section headline** (`{typography.poster-headline}`, `text-wrap: balance`).
- **Share-code tiles** (`{typography.poster-code}`): seven tiles across the full page width, each `(page width − gutters − 6 gaps) / 7` wide; the first three framed and set in the accent.
- **Marquee** (`{typography.poster-marquee}`): quoted lines in on-accent on an accent band, separated by a 45%-opacity slash.
- **Privacy title** (`{typography.prose-title}`): sized in container units on a `container-type: inline-size` column so the longest word the site sets, «КОНФИДЕНЦИАЛЬНОСТЬ» (10.1em), fits on one line; `overflow-wrap: anywhere` as the backstop.
- **Privacy prose** (`{typography.prose}`): the one place the site sets sentence case — 15px / 1.65, 0.01em, `text-transform: none`, max 68ch — because it is legal text meant to be read in full.

All other landing copy, the lede and section paragraphs included, is uppercase body at 13–17px. That is deliberate: the landing speaks in the app's machine-annotation voice.

### Named Rules

**The One Face Rule.** Tektur only, in exactly two settings: 900 at 75% width with zero letter-spacing for names and numbers, 500 at 100% width uppercase with 0.05em for everything else. There is no second family. The privacy page's reading setting is the only third setting and stays on that page.

**The Ghost Target Rule.** A target is not a value. Rep-input placeholders render at 500 weight, 100% width, 0.62em — visibly lighter and smaller than the 900 numeral the field will hold, so an empty field never reads as data.

**The Misregistration Rule.** Display type on the landing is printed with a second plate a hair off: a zero-blur `text-shadow` at `0.035em 0.03em` (hero, h2) or `0.03em 0.025em` (the jump), in the accent at 70–75%. Type already set in the accent — BABY!, the jump's new weight — takes a type-colour ghost at 22% instead, because an accent ghost on accent type is invisible. In the dark scheme that ghost is bone.

## Layout

A single measure, centred, with a fixed gutter. `--col` is 520px on a phone, with `--gutter: 20px`; the logs screen widens to 1120px (`.app.wide`) for charting and tables, and its grid splits 1.4fr / 1fr at 900px. The screen container is `--col` plus two gutters and holds safe-area padding top and bottom.

The header is sticky, 56px tall, laid out as a rigid `44px | 1fr | 44px` grid so the icon slots are always tap-legal. Tap targets are 44px minimum everywhere; primary actions run 52–68px tall.

The rhythm is small and even: 6/8/10/12/14/18/22/28px gaps, with 20px as the page gutter. There is no 4px step and no 16px step in common use.

Responsive behaviour is a few rules, not a breakpoint ladder:
- **1024px + fine pointer:** a laptop or desktop with a mouse uses the width instead of being a phone in the middle of a monitor. `--col` becomes 1120px for every screen; each screen splits it its own way (Home: the photograph left, the choice of day and START right, START at the bottom of its column; the workout: the whole day beside the card; the editor: the plan beside its days; profile: the numbers beside the fields). Forms and figures — settings, account, body, data, sign-in, done — keep a 760px measure.
- **max-height 740px:** a compression pass for short screens and an open keyboard — the hero drops from 246px to 176px, the greeting from 62px to 48px, day tiles from 110px to 88px, card names and the next/back buttons all step down.

**The Thumb Zone Rule.** On a phone the home screen's primary action is pinned to the bottom of the viewport by an expanding spacer, not by fixed positioning. It is a phone rule only; the desktop layout replaces it with its own grid.

### Landing
`--col` is 1240px with a fluid gutter of `clamp(20px, 4vw, 48px)`. The hero is a two-column grid: the words stacked on the left at full column height with the action under them, the loaded bar end on the right. Sections alternate heading and copy in two columns; sharing and the accent picker break the rhythm with a heading over a full-width widget. At 860px and below everything stacks: words, then the bar across the lower third, then the action.

## Elevation & Depth

Nothing casts. `box-shadow` appears constantly, but only as `inset 0 0 0 Npx` — it is the border mechanism, not a lifting device (inset strokes let a box gain a 2px frame without shifting layout by a pixel). The sole non-inset box-shadow is the bottom sheet's `0 -2px 0 var(--fg)`, a printed top rule, not a glow — zero blur, zero spread. The landing's misregistration ghost is the same kind of thing for type: a zero-blur offset plate, not depth.

Depth is therefore entirely a matter of stroke weight and overlay order:
- **1px / 1.5px:** the hero image frame, dividers, hairline boxes, quiet list rules.
- **2px:** anything holding a value or offering an action — input boxes, outline buttons, day tiles, achievement stamps.
- Modals do not sit on a lighter surface. A dialog is the same ground as the page, separated by an 80%-ground backdrop and its own 2px type-colour frame.

**The No-Shadow Rule.** Nothing casts. If a surface needs to separate from what is behind it, give it a 2px inset stroke and an opaque ground — never a blur. The only offsets in the system are printed ones with zero blur: the sheet's top rule and the misregistration ghost on type.

## Shapes

Radius is zero everywhere, including inputs, dialogs, toasts and image frames; `border-radius: 0` is forced even on third-party toast markup. The form language is the rectangle and the rule.

Icons are hand-authored 24px SVG paths on a 24-grid, stroked in `currentColor` at `stroke-width: 2.25` (`--sw`), with `stroke-linecap: square` and `stroke-linejoin: miter`. No round caps, no fills, no icon font.

Dashed strokes carry a specific meaning: "attached but provisional" — the superset connector and finisher rule (dashed accent), the drop-set box (dashed rule), the chart's projection legend, and the expandable log detail rows.

Imagery is always 1-bit dithered, masked through `.mask` / `.tile` with longhand mask properties (never the `mask` shorthand, which Safari will not parse with `var()` inside it), tinted by `--mc` and fed by `--grain-18` / `--grain-50` / `--grain-86` set on the document root. Photographic plates carry a hairline frame plus crop insets and two registration marks. Equipment markers are two masks painted with tokens — the body in `--raise`, the linework in `--accent` — so a theme recolours them exactly, with no filters.

## Components

### Buttons
- **Shape:** square (0 radius), no borders — outline buttons use a 2px inset stroke.
- **Primary go (`START` / `RESUME`):** full-width accent fill, on-accent text, 68px tall, display numerals at 900/20px for any trailing metadata.
- **Primary next:** accent fill, on-accent text, 64px, paired with a 56px-wide outlined back button in a `56px | 1fr` grid.
- **Outline:** 52px minimum, 2px rule stroke; `.bone` raises the stroke to the full type colour, `.danger` recolours text and stroke to the accent.
- **Bone fill:** type-colour background, ink text — the confirm-weight action.
- **Hover / Focus / Press:** hover treatments are gated behind `(hover: hover) and (pointer: fine)` and only lift the stroke or the text to the full type colour. Focus is a 2px accent outline at 3px offset. Press is `scale(0.97)` over 120ms on `--ease-out`.
- **Disabled:** 0.45 opacity, default cursor — except day tiles, which stay at full opacity and recolour to muted instead, so an unavailable day is still readable in gym light.

### Cards / Containers
- **Corner Style:** square.
- **Background:** the ground; cards are never tinted.
- **Border:** a full card has none — it is defined by its marker and spacing. A compact card is separated by a 1.5px top rule; a finisher card by a 1.5px dashed accent top rule.
- **Signature:** the equipment marker — the author's drawing of a plate, a dumbbell or a weight stack — sits in the card's top-right corner (108×84px, 85×66px compact) at `z-index: -1` and 40% opacity behind the name, which wraps before the drawing's right three fifths. All markers are scaled to the same area of ink so they weigh the same. The card sets `isolation: isolate` so the marker stays above the body background, and `overflow: clip` (not `hidden`) so focusing an input cannot scroll the card sideways.
- **Internal Padding:** cards pay their rhythm in gaps (10–14px), not padding.

### Inputs / Fields
- **Style:** square, transparent ground, 2px inset stroke. The stroke is the full type colour when the field holds a value you own; rule-grey when it is static or read-only. Base font-size is 16px so iOS never zooms.
- **Rep input:** 48px tall (52px in a cell, 64px in a full-card cell), centred 900 numerals, 2px rule stroke at rest.
- **Top of range:** type-colour fill, ink numeral, stroke removed — the one bone fill in the data layer.
- **Missed (`low`):** accent 2px frame on both the row and the input, plus a marker glyph.
- **Invalid:** accent 2px frame, with a 12px accent message below it.
- **Focus:** text fields show focus by turning their own frame to the accent and suppress the outline; elsewhere the global accent focus ring applies.
- **Steppers:** 44px minus/plus cells flanking the value, flashing the accent on `:active`.

### Navigation
- **Header:** sticky, 56px, `44px | 1fr | 44px`. Left is the plans overlay, centre is state (`WEEK n / 12` with a muted `/ 12`) or a 120px action button, right is profile. The centre action can be `START`, `RESUME` (accent frame plus a running clock) or `STOP` (accent frame) — a workout in progress is never hidden behind a START button.
- **Profile tabs:** a three-up strip inside one 2px rule box; the current tab is a type-colour fill with ink text.
- **Plans overlay:** a full-bleed ground panel at `z-index: 25`, list items at 64px display weight with a 1.5px rule beneath; the active plan's name is in the accent.

### Accent Picker
Settings' accent control is a 44px button framed in a 1.5px rule, its 18px swatch leading the ink's name; open, the frame goes to the full type colour. The menu is a 220px ground panel in a 1.5px type-colour frame, rows 44px with a 24px swatch, the selected row marked by a 3px inset left rule. "No accent" sits last, below a quiet rule, with the hatched swatch.

### Set Row and Rep Cells (signature)
The workout card's data layer is a ruled table, not a set of tiles. Rows are `18px | 1fr | auto | 72px | 24px` at 60px minimum height, divided by 1.5px rules top and bottom. Weight prints at 32px/900, target reps at 15px, and the rep input sits in the 72px column with a 24px marker slot beside it. The compact rep-cell variant packs `n` inputs plus a 1px separator and two 56px feeling toggles into one grid row, with the unit tucked bottom-left at 12px and the marker top-right.

### Feeling Toggles (signature)
Light and Heavy are drawn as dither density, not as words alone: a 40×30 (32×20 in a cell) swatch masked with the 18% or 86% grain tile, tinted by `--gc`. Unselected is muted on a rule stroke. Selected Light goes type-colour on type-colour; selected Heavy goes accent on accent. **Selection is an outline, never a fill.**

### Progression Line (signature)
A permanently present 44px row so the sets below it never shift. Four states share one shape: `up` (type-colour arrow), `down` (accent arrow, rotated), `hold` / `note` (muted, 1.5px rule stroke) and `hint` — the Go-up chip, the one place a small fill is allowed, accent with on-accent text at 700 and its trailing reason dropped back to 500.

### Achievement Stamp (signature)
A `64px | 1fr` row in a 2px box, its badge a type-colour plate with an ink glyph (accent plate for a PR, with the box stroke going accent). In the app this is the one authored moment: `@keyframes stamp` runs 420ms on `--ease-out`, entering at `scale(1.12) rotate(-1.5deg)` and pressing flat, staggered by `--i` at 90ms from a 160ms delay. Under `prefers-reduced-motion` it becomes a 200ms fade with no delay.

### Toasts
Ground, 2px type-colour inset stroke, zero radius, 13px body caps. The error variant recolours text and stroke to the accent. All properties are `!important` because the library ships its own.

### Landing: the Loaded Bar (signature)
The hero's bar end: a sleeve, a collar and seven plates. Plates are type-colour slabs with a 2px ground inset; the last three (`.hot`) are accent. Every plate is printed, not rendered: a `::after` of the ground at 55% opacity masked through `img/grain-w-18.png` at 64px lets a sparse grain of paper through. The share-code tiles carry the same grain at 50% — the plates' print carried down the page.

**Intro choreography.** The bar is loaded in three beats, each a stack rammed home as one with its word: the three 25s and LIGHT, the two 20s and WEIGHT, then a held silence and BABY! in two blows: BA as the red change plates and the lock go home, BY! as the loaded bar slams the floor on the red frame. Plates are slid on from the sleeve end; every clank bends the bar a little more (`--sag`) and sinks the page for good. Every hit squeezes grit, paint chips and chalk out of the ends of the gap the stack slams shut: real arcs under gravity scaled to the plates, landing in a scattered field at their feet, in the page's inks, square, stepped and never faded, on a canvas over the hero; the words are punched in. Then the header drops in and the bottom rises, slamming home on twos while the page's grain fills them in (`design/landing-motion.md`). The intro is a pure function of one clock, so `?t=ms` holds a frame and `scripts/intro-frames.mjs` films it. Any pointer-down, key, wheel or touch-move jumps to the arrival, and a SKIP line sits at the bottom. `landing/gate.js` decides before first paint: once per session (`sessionStorage lw.intro`), never under `prefers-reduced-motion`, `?replay` to see it again; otherwise the page simply stands loaded.

**The go-up stamp.** When the live demo card reaches the top of its range, the Go-up chip lands the way the hero's words do: `up-stamp` 340ms, from `translateY(-60px) scale(1.3, 1.6)` with a 6px motion blur, squashed to `scale(1.06, 0.84)` at 70%, then flat — and the card takes a hit like the bar did. Off under reduced motion.

Other landing motion, all off under reduced motion: the `60 → 62.5 → 65` steps landing like plates (240ms), the share code turning like a combination lock and stopping digit by digit, and the marquee scrolling at 34s linear.

### Landing: Colour Scheme and Inks
The landing has no theme toggle; it follows `prefers-color-scheme`, and the light scheme is the app's paper: bone ground (`{colors.paper-ground}`), near-black type, paper Blood. The ink picker offers five slots (Blood, Amber, Volt, Neon, None) that repaint the page via `data-accent`, remembered in `lw.landing.accent`; on paper the slots take the paper inks positionally (Amber → Ultramarine, Volt → Pine, Neon → Fuchsia), because the bright inks would vanish on it.

### Link Previews (OG images)
`server/og.ts` draws 1200×630 PNGs with nothing but Node (chat apps take PNG, not SVG): dark ground, the landing's loaded bar end with seven plates — the last three in Blood (`{colors.dark-blood}`), every plate speckled at 16% grain — and Tektur set from glyph atlases pre-rendered once in a browser (`scripts/og-font.cjs` → `server/og-font`, display / title / label sizes). Display words are stamped with the same misregistration: a second pass offset by 0.035em × (1, 0.85), in the accent at 75% behind type-colour words, and in the type colour at 22% behind accent words. The landing card stamps LIGHT / WEIGHT, / BABY! (accent); the shared-plan card sets the plan name in the largest size that fits in three lines, over a muted lede and the host in label caps. Previews are always the dark scheme with Blood.

## Do's and Don'ts

### Do:
- **Do** use an accent fill for an action and an accent frame for attention, and keep the two apart.
- **Do** add or change an accent in both `src/styles/app.css` and `src/lib/palette.ts`, and let `tests/themes.test.ts` hold them in step.
- **Do** reserve a type-colour fill for "top of range" in the data layer.
- **Do** set every numeral at 900 / `font-stretch: 75%` / `tabular-nums` / zero letter-spacing.
- **Do** hold the floors on every screen: 12px minimum text, 44px minimum tap target, 4.5:1 contrast (3:1 for large text).
- **Do** build borders with `inset 0 0 0 Npx` box-shadows so a state change never reflows the layout.
- **Do** write mask properties in longhand (`mask-image`, `mask-repeat`, `mask-position`, `mask-size` plus `-webkit-` twins) — Safari will not parse `var()` inside the `mask` shorthand.
- **Do** gate every hover treatment behind `(hover: hover) and (pointer: fine)`.
- **Do** keep press feedback to `scale(0.97)` at 120ms on `--ease-out`, and strip movement (never colour) under `prefers-reduced-motion`.
- **Do** give accent-coloured display type a type-colour ghost, not an accent one.

### Don't:
- **Don't** add a radius. Zero everywhere, inputs and dialogs included.
- **Don't** cast a shadow or a glow, or fill with a gradient. Depth is stroke weight and overlay order; the clear swatch's hard-stop hatching is the only gradient.
- **Don't** put grain under an app number, label, or data row.
- **Don't** introduce a second typeface, or a weight between 500 and 900 outside the Go-up chip's 700.
- **Don't** go below 12px, and don't let a placeholder render at the numeral's weight or size.
- **Don't** tint a surface to imply elevation; dialogs, sheets and overlays are all the same ground.
- **Don't** print two accents at once, or carry a dark-theme ink onto paper.

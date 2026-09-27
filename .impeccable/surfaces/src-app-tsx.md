---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["index.html"]
---

# Lightweight app — surface brief

Scope: the whole v1 PWA (home, workout cards, finish, profile, logs). Visitor mode: Operate on every screen except the finish screen, which may celebrate. Audience and product truth live in PRODUCT.md; screen behaviour lives in docs/SPEC.md.

Memorable moment: the "Go up" line that applies the computed next weight in one tap, and the Light/Heavy toggles drawn as dither density.

Unresolved: quote list needs the author's curation; RPE per set was dropped in favour of per-exercise feeling (confirm with author).

## Direction contract

THESIS: A workout card is a pressed print, not a dashboard tile. The program's prescription and the lifter's numbers share one sharp condensed face, and progression is a computed line he can tap, not a chart. It refuses the category default of neon accents on rounded black cards and progress rings.

OWN-WORLD: Ink ground #0b0a09, bone type #e9e1cd, one red: #d42a1e for fills, #ef4a3c for small text and lines. Tektur only: 900 at 75% width for names and numbers, 500 caps for everything else. Hairline bone rules divide; 2px boxes hold inputs; a bone fill means top of range and nothing else. Imagery and effort glyphs are 1-bit dither printed in red or bone.

STORY: He sees today's day already chosen, starts, and on each card finds the right weight pre-set, the target per set, and whether to go up. He enters reps, marks Light or Heavy, saves, and moves on. The finish tells him what broke through and that the log is really stored.

FIRST VIEWPORT: Header with plans, WEEK n / 12, profile. A red-printed dithered lever photo in a hairline frame with two crops and registration marks. YEAH BUDDY. at 62px. Three square day tiles, the suggested one outlined red with grain behind its letter. A red START WORKOUT block in the thumb zone, the update-body-data link under it.

FORM: Author-pinned hybrid (Red Ink layout and print, Iron's single Tektur family and miss frame, Flyer's boxed fields), chosen over the roll's assignment because a pinned brief beats the roll. Seed key acf6785b.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

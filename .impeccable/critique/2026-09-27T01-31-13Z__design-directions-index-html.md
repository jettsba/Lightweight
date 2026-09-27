---
target: стили раунда 2 (Flyer, Iron, Red Ink)
total_score: 27
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:/Users/casheaterr/Projects/Lightweight/design/directions/index.html"
target_fingerprint: "sha256:bdbabbf46195340ee861146674a32a54f997913b2574cf4430bc515c1dcf463a"
target_path: /Users/casheaterr/Projects/Lightweight/design/directions/index.html
timestamp: 2026-09-27T01-31-13Z
slug: design-directions-index-html
---
Method: dual-agent (A: design review · B: detector + browser)

Target: design/directions/index.html — round 2 style mockups (Flyer, Iron, Red Ink), 3 screens each: home, RPT anchor card, isolation superset with drop set.
Note: priority issues 1–5 and the detector findings below were fixed in the same session AFTER this assessment; the scores describe the assessed (pre-fix) state.

## Design Health Score

| # | Heuristic | Flyer | Iron | Red Ink | Key issue |
|---|---|---|---|---|---|
| 1 | Visibility of System Status | 3 | 3 | 2 | Red Ink below-range state only an underline + chevron; "Copied" 10px and never announced |
| 2 | Match System / Real World | 3 | 3 | 3 | RPT label "−10% · −10%" contradicts rows computed at −10% / −20% of top set |
| 3 | User Control and Freedom | 3 | 3 | 3 | Feeling clears only by re-tap; STOP confirm not shown |
| 4 | Consistency and Standards | 2 | 2 | 3 | Flyer/Iron: STOP and Save & next same filled red |
| 5 | Error Prevention | 3 | 3 | 3 | Light/Heavy 10px from rep cell 3 in superset row |
| 6 | Recognition Rather Than Recall | 3 | 3 | 3 | Feeling labels 9px on superset |
| 7 | Flexibility and Efficiency | 3 | 3 | 3 | Stepper + typing + tap-to-apply Go up |
| 8 | Aesthetic and Minimalist Design | 3 | 2 | 3 | Iron nests frames 4 levels deep |
| 9 | Error Recovery | 2 | 2 | 2 | Invalid weight text kept silently |
| 10 | Help and Documentation | 2 | 2 | 2 | Go up gives no reason |
| **Total** | | **27/40** | **26/40** | **27/40** | Acceptable, just short of Good |

## Design Specificity Verdict
LLM: authored by styling, not structure. The card skeleton (stepper, scheme chip, set rows, two toggles, full-width CTA) is the category default; Lightweight lives in Light/Heavy as dither density, the dithered lever photo with registration marks, "Yeah buddy." and Tektur numerals. Red Ink is the most specific (red works as a second ink). Flyer is faithful and safe. Iron is least specific: cut corners + 3px frames everywhere read as an esports/tactical HUD.
Deterministic scan: CLI 0 anti-patterns, 1 advisory (em-dash-overuse, 9 in body text). In-page detector on 5 URLs: 27 undersized-ui-text (<12px: Copied, −10% · −10%, LIGHT/HEAVY 9px, REPS TO FAILURE), 10 low-contrast (STOP 3.7–3.8:1, Iron GO UP hint 3.7:1, selected HEAVY 3.9:1, page-chrome 01/02/03 4.0:1), 6 all-caps-body, 3 numbered-section-labels, 1 edge-flush-cards, 1 overused-font (Geist Mono 81% on Flyer home).
False positives: all-caps-body (the brand pins the second face to caps), numbered-section-labels and edge-flush-cards (comparison-page chrome, not the app).

## What's Working
- Light/Heavy drawn as grain density: the brand treatment does real work and replaces the old emoji system.
- RPT rows recompute live and the flag "Weight up · 75 → 77.5" is literally the log line: progression is calculated, not remembered.
- Thumb-zone basics: 64px Save & next, ≥48px rep inputs, 44×64 steppers, tabular numerals, states carry a sign as well as colour.

## Priority Issues
1. [P1] Layout clips instead of scrolling (all). `.scr{overflow:hidden}` + flex-shrinking cards: at 375×667 the superset loses 5a's rep cells and the drop set; with a keyboard open Save & next leaves the screen. Fix: scrolling `.wk`, sticky `.next`, non-shrinking cards, height query. /impeccable adapt
2. [P1] Selected Light/Heavy collides with other meanings. Flyer: selected Heavy = same bone fill as top-of-range. Iron/Red: Light and Heavy fill with the STOP/CTA/warning red. Fix: bone fill reserved for top-of-range; selection = outline + glyph colour (Light bone, Heavy red). /impeccable colorize
3. [P1] Small ink text on base red fails AA (3.7–3.9:1) and 9–10px labels unreadable in gym light. Fix: 12px floor; readable red (#ef4a3c) wherever small text sits on or in red. /impeccable typeset
4. [P2] Go up is the key progression action but a 120×26 target, and the flag row appears/disappears shifting the sets ~36px. Fix: permanent 44px full-width row: Hold / Go up (tap) / Weight up|down. /impeccable harden
5. [P2] Destructive and primary look alike; home shows two STARTs. Fix: outlined 44px STOP; home header centre shows state. /impeccable distill

## Persona Red Flags
- Casey (one-handed, distracted): 26px Go up target; feeling toggles 10px from rep cell 3; rows shifting under the thumb; superset cut on small screens.
- Sam (accessibility): html lang=ru for an English UI; radios without a radiogroup; top/below state not exposed; rep labels omit the range; "Copied" live region never changes; 9px labels.
- Max (ex-competitive bench presser between sets): next set's target is 11px muted while the name he knows is 50px; the RPT label contradicts arithmetic he does in his head; Iron's bone rows glare under overhead light.

## Minor Observations
- Red Ink: watermark under the copy icon; selected day label on grain; Martian Mono wraps tile C to 3 lines.
- Iron: `%` renders oddly in Tektur.
- All: empty rep cells have no ghost target; below-range chevron reads as a dropdown; Weight up and Weight down share one red.

## Questions to Consider
- Why is the exercise name the largest element? What if the weight and target were?
- Should feeling be one three-state cell (sparse / none / dense) instead of two buttons?
- What is red for? Pick action or warning, not both.

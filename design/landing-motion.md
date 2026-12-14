# Anim-bible — lightweight.lol (draft 0)

Every animation on the landing follows these rules. The app has no animation on purpose:
it cuts, and that abruptness is part of what makes it feel masculine. The one thing in the
app that moves is the dither grain. The landing borrows the app's motion and does not invent
its own.

## The law

1. **The cut is the default.** Nothing animates by default. Motion has to earn its place,
   and only two reasons count:
   - **Where it went.** For example, the word LIGHTWEIGHT moving from the hero into the header.
   - **How heavy it is.** For example, the plates landing in the intro.

   Decoration, "liveliness" and "polish" are not reasons.

2. **Things arrive, they don't float.** There are two kinds of movement:
   - **Fall.** It accelerates toward the end and stops dead: `cubic-bezier(.6,0,1,.42)`.
   - **Frames.** `steps(n)`, like a storyboard.

   Banned: ease-in-out, smooth glides, springs with overshoot or wobble, parallax, and
   inertial scroll.

3. **Every arrival ends with a hit.** The hit is proportional to the weight. Allowed hits:
   - squash on contact;
   - a shove of whatever was already standing there;
   - the print slipping out of register (misregistration).

   A hit lasts 70–170 ms and plays as 2–3 frames (steps), never as a smooth curve.

4. **The effects come from print, not from screens.** Allowed:
   - misregistration (the accent layer slipping off the base);
   - grain from the 1-bit masks (grain-w-18 / 50 / 86);
   - the stamp.

   Banned: blur, glow, opacity fades as the main event, particles, shadows, gradients.
   Opacity changes only in steps.

5. **Short.** Limits:
   - a card transition is ≤ 240 ms;
   - a hit is ≤ 170 ms;
   - the intro is ≤ 3.6 s, and the only thing allowed to run longer than a second.

6. **Input always wins.** Any input finishes the current motion at once, in its final state:
   - nothing queues;
   - one gesture moves exactly one card;
   - scroll is never locked, except during the intro, which skips on any input.

7. **Nothing lives at rest.** No idle loops, pulsing or floating. The one exception is the
   grain "boiling" (this is the app's only animation, and it may be borrowed).

8. **Reduced motion means cut everywhere.** The content is identical; only the motion is gone.

## The dialect: slam (Удар), chosen 2026-12-11

- **Card transition.** The next card is a slab that always drops from above, whichever way you go: t² free fall `cubic-bezier(.11,0,.5,0)`, 220 ms, with a thin edge line while it falls. It lands dead and the impact shakes the whole screen 7 / −2 / 0 px in 3 frames.
- **The type never deforms or doubles.** No squash, no misregistration flash: both read as a rendering bug.
- **The word moves to the header** on the same fall. «ОТКРЫТЬ» appears on the impact frame.
- **Reduced motion:** cut.

Tried and dropped: `#cut` (Рез), `#step` (Кадры) and `#dither` (Дизер, the app's loading skeleton).

## Card direction (2026-12-14, round 6)

One move, mirrored. Forward (swipe up): the next slab heaves in from below and locks out with an upward jolt. Back (swipe down): the previous slab comes down from above along the same curve and lands with a downward jolt.

## The intro (2026-12-14, round 8: ВЗРЫВ, chosen)

Round 7 (ГРАЙНД, НАВЕСКА, ОТТИСК, УДАР) left only НАВЕСКА, crossed with the very first intro (the escalating plates with flying specks), whose hits had the punch the strict take lacked. Of its three looks (МЕЛ chalk, ЖЕЛЕЗО iron chips and hit-stops, ВЗРЫВ blasts) the user picked ВЗРЫВ; the other two are gone. The effects are back under the old rules for specks: square, in the page's inks, stepped (1 / .5 / .18), never faded or glowing.

**The score:** read the way Coleman says the line, not as three even beats (user, 2026-12-14). Each beat is a stack shoved home as one, and its word lands on the hit: the three 25s are rammed on and LIGHT lands; LIGHTWEIGHT is one word, so only a catch of breath follows: the two 20s are already creeping on, slow at first and gathering, the bar humming under the shove, into WEIGHT; then a real silence, the held breath, with the red change plates and the lock hanging still at the sleeve end; then BABY! in two blows: BA, the last stack rammed home (the word lands), and a beat later BY!, the loaded bar slamming the floor, the longest and loudest hit (the red frame, a half-second rumble, the biggest spray). Plates are slid on, never thrown; every hit bends the bar a little more (`--sag`) and sinks the page for good. No invisible floor and no lines: every speck has its own angle, drag and weight, so a spray breaks up into a cloud and falls away (user, 2026-12-14). 3.1 s with the arrival.

**The hits, round 10 (2026-12-14): back to the first intro's specks, three ways, ?intro=orig|heavy|press.** Round 9's three "real" ideas (a dithered chalk cloud, tumbling chips that stay, dust shed off the edges) were rejected: realism is not the point, nothing falls off a real bar; the specks are there for spectacle, to sell the weight. So all three speak the very first intro's language: every plate of the landing stack spits square specks out of the stack's free face, back the way it came; the landing word kicks dust up from under its letters; a square shock ring opens off the stack; BY! throws dust up off the foot of the whole load, opens the big ring on BABY! and leaves red embers rising for a second. Square, in the page's inks, stepped 1 / .6 / .3, harder with every hit (×1, ×1.9, ×3.4, BY! ×4.4); on the red frame the red specks print black.
- **ОРИГИНАЛ:** the first intro's bursts as they were (speeds, gravity, drag, counts).
- **ГРУЗ:** fewer and twice the size; each burst is frozen in its clump for 3 frames (5 on BY!) before it lets go, a hit-stop on the debris; no rings.
- **ДАВЛЕНИЕ:** twice the specks, shot out hard and stopped dead by the air into a hanging mass that sinks slowly, speeds spread wide so it thins outwards instead of standing as a wall; a double ring.
The words are punched in (scale 1.16 → 1 in three frames).

**The arrival:** then the interface is printed in, not cut in: the header drops from the top while the line under the bar and the buttons rise from the bottom, both landing on the same frame, slamming home like the plates (t², a dead stop) on twos (a new position every other frame: film, not 8-bit), while the page's grain fills them in through mask steps 18 → 50 → 86 % → solid. A tap skips the loading, not the arrival: the clock jumps to the interface coming in.

**Mechanics.** One clock, a pure `pose(t)`; the specks are worked out from a seed per frame, not stepped, so `?t=ms` holds any frame and `?slow=n` plays slower. `scripts/intro-frames.mjs` films it (contact sheet, `--video` for a 60 fps mp4). Any input lands the intro; reduced motion never starts it.

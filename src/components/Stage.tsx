import lever from '../assets/dither/lever-worm.png';

/**
 * The backdrop behind the app on a laptop or desktop: the gym photograph from Home, screen-wide,
 * dimmed far down and fading out towards the centred column. Decoration only — hidden from
 * assistive tech, and not rendered at all below desktop widths (CSS).
 */
export function Stage() {
  return (
    <aside className="stage" aria-hidden="true">
      <div className="stage-art">
        <div className="mask" style={{ ['--m' as string]: `url(${lever})` }} />
      </div>
    </aside>
  );
}

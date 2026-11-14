const PATHS = {
  plans: 'M4 6h16v14H4zM4 10.5h16M8.5 3v5M15.5 3v5M8 14.5h3M13 14.5h3M8 17.5h3',
  profile: 'M12 3.5l4.25 4.25L12 12 7.75 7.75zM4 21v-1.75L8.5 15h7l4.5 4.25V21',
  close: 'M5 5l14 14M19 5L5 19',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  check: 'M4 12.5l5 5L20 6.5',
  low: 'M3 7l6 6 4-4 8 8M21 11v6h-6',
  up: 'M12 20V5M6 11l6-6 6 6',
  // A rising line with one dip: the weight went up.
  rise: 'M2.5 18.5l7-7 4 4 8-9',
  goup: 'M6 13l6-6 6 6M6 19l6-6 6 6',
  next: 'M12 4v15M6 13l6 6 6-6',
  // A bare chevron: a list that unfolds, not a value that fell.
  chev: 'M5 9l7 7 7-7',
  drop: 'M12 4v10M7 9.5l5 5 5-5M5 20h14',
  back: 'M20 12H5M11 6l-6 6 6 6',
  forward: 'M4 12h15M13 6l6 6-6 6',
  download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  settings: 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM10.6 2.6h2.8l.35 2.5 2.1.9 2-1.5 2 2-1.5 2 .9 2.1 2.5.35v2.8l-2.5.35-.9 2.1 1.5 2-2 2-2-1.5-2.1.9-.35 2.5h-2.8l-.35-2.5-2.1-.9-2 1.5-2-2 1.5-2-.9-2.1-2.5-.35v-2.8l2.5-.35.9-2.1-1.5-2 2-2 2 1.5 2.1-.9z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10.5v6.5M12 7v1.5',
  share: 'M12 3v12M7.5 7.5L12 3l4.5 4.5M6 11H4.5v9.5h15V11H18',
  pencil: 'M4 20h4l11-11-4-4L4 16zM14 6l4 4',
  // achievement badges
  // A five-point star: an all-time best.
  star: 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z',
  plate: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  reps: 'M5 5v14M10 5v14M15 5v14M3 12h19',
  bar: 'M3 19h18M3 15h18M3 11h18M3 7h18',
  flag: 'M5 21V4h12l-2 4 2 4H5',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h1.5M4 12h1.5M4 18h1.5',
  // Infinity cut from straight strokes, as the rest of the set: a set taken to failure.
  inf: 'M12 12L8 8H5l-3 3v2l3 3h3l8-8h3l3 3v2l-3 3h-3z',
} as const;

export type IconName = keyof typeof PATHS;

/** The app's own ∞, inline in a line of text and sized by its font; the glyph is still read. */
export function Inf({ className }: { className?: string }) {
  return (
    <span className={className ? `inf ${className}` : 'inf'}>
      <Icon name="inf" />
      <span className="sr-only">∞</span>
    </span>
  );
}

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `i ${className}` : 'i'} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

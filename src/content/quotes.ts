// Short, well-known lines from the author's inspirations. Curate freely: add only
// lines you are sure of, attributed to the person who said them.
export interface Quote {
  text: string;
  who: string;
}

export const QUOTES: Quote[] = [
  { text: 'Light weight, baby!', who: 'Ronnie Coleman' },
  { text: 'Yeah buddy!', who: 'Ronnie Coleman' },
  { text: 'Ain’t nothin’ but a peanut.', who: 'Ronnie Coleman' },
  { text: 'Everybody wants to be a bodybuilder, but nobody wants to lift heavy weight.', who: 'Ronnie Coleman' },
  { text: 'Stay hard.', who: 'David Goggins' },
  { text: 'Who’s gonna carry the boats?', who: 'David Goggins' },
];

export const HEADLINES = ['Great job.', 'Work done.', 'That’s a session.', 'Iron paid.'];

/** Stable pick per workout, so a reload shows the same line. */
export function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

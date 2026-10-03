import type { Lang } from '../lib/i18n';

// The line at the foot of the finish screen: something said by an athlete, that fits a session
// just ended — praise, or a push for the next one. Quotes are never translated, so both pools
// hold the same English lines today; the Russian one is its own list so lines said in Russian
// can be added to it alone. One is drawn at random on every visit.
export interface Quote {
  text: string;
  who: string;
}

const LINES: Quote[] = [
  { text: 'Everybody wants to be a bodybuilder, but nobody wants to lift no heavy-ass weights.', who: 'Ronnie Coleman' },

  { text: 'Don’t stop when you’re tired. Stop when you’re done.', who: 'David Goggins' },
  { text: 'Suffering is the true test of life.', who: 'David Goggins' },
  { text: 'Callus your mind.', who: 'David Goggins' },
  { text: 'No one is going to come help you. No one’s coming to save you.', who: 'David Goggins' },
  { text: 'Denial is the ultimate comfort zone.', who: 'David Goggins' },
  { text: 'Be uncomfortable every fucking day of your life.', who: 'David Goggins' },

  { text: 'The last three or four reps is what makes the muscle grow.', who: 'Arnold Schwarzenegger' },
  { text: 'Strength does not come from winning. Your struggles develop your strengths.', who: 'Arnold Schwarzenegger' },
  { text: 'The mind is the limit.', who: 'Arnold Schwarzenegger' },
  { text: 'There are no shortcuts — everything is reps, reps, reps.', who: 'Arnold Schwarzenegger' },

  { text: 'Welcome to the pain zone. This is where we live.', who: 'Tom Platz' },
  { text: 'Don’t give up on your dreams.', who: 'Tom Platz' },
  { text: 'If you can do this in the gym, you can do anything out there.', who: 'Tom Platz' },

  { text: 'Harder is better.', who: 'Mike Mentzer' },
  { text: 'The longer you train, the more you eat, the more you sleep, the better results you’re gonna get.', who: 'Rich Piana' },

  { text: 'Discipline equals freedom.', who: 'Jocko Willink' },
  { text: 'There’s no talent here, this is hard work. This is an obsession.', who: 'Conor McGregor' },
  { text: 'We’re not here to take part, we’re here to take over.', who: 'Conor McGregor' },
  { text: 'Discipline is doing what you hate to do, but doing it like you love it.', who: 'Mike Tyson' },
  { text: 'Don’t quit. Suffer now and live the rest of your life as a champion.', who: 'Muhammad Ali' },
  { text: 'Blood, sweat and respect. First two you give, last one you earn.', who: 'Dwayne Johnson' },
  { text: 'Job’s not finished.', who: 'Kobe Bryant' },
  { text: 'I’ve failed over and over and over again in my life. And that is why I succeed.', who: 'Michael Jordan' },
  { text: 'Pain is weakness leaving the body.', who: 'US Marine Corps' },
];

export const QUOTES: Record<Lang, Quote[]> = {
  en: LINES,
  ru: LINES,
};

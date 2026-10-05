export type Lang = 'en' | 'ru';

/** The app's language for a device's list of preferred languages (`navigator.languages`): the
 *  first one the app speaks, so "ka, ru" is Russian and "de, en" is English; English otherwise. */
export function langFrom(tags: readonly string[]): Lang {
  for (const tag of tags) {
    const primary = tag.toLowerCase().split(/[-_]/)[0];
    if (primary === 'ru' || primary === 'en') return primary;
  }
  return 'en';
}

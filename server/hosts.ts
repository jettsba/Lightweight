// Which site a request is for, and which language the landing speaks. Pure, so tests/hosts.test.ts
// can hold them; server/main.ts does the serving.

/** app.* is the app and its API; the bare domain is the landing; admin.* is the owner's alone. */
export type Site = 'app' | 'landing' | 'admin' | 'none';

export interface Hosts {
  app: string;
  landing: string;
  admin: string;
}

/**
 * Loopback is the app, whatever the environment: the container's health check, the CI probe and
 * `npm run dev` all reach it there, and from outside nothing arrives with such a Host — Caddy only
 * forwards the names it serves. `landing.localhost` and `admin.localhost` are the other two sites
 * on a laptop (browsers resolve *.localhost to the machine itself).
 */
export function siteOf(hostHeader: string | null | undefined, hosts: Hosts): Site {
  const host = (hostHeader ?? '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return 'app';
  if (host === hosts.app) return 'app';
  if (host === hosts.landing || host === 'landing.localhost') return 'landing';
  if (host === hosts.admin || host === 'admin.localhost') return 'admin';
  return 'none';
}

export type Lang = 'ru' | 'en';

/** Where Russian is the language people read even when the system is set to their own. */
const READS_RUSSIAN = new Set(['be', 'kk', 'ky', 'tg', 'uz', 'tk', 'hy', 'az', 'ka', 'mn', 'os', 'ab', 'tt', 'ba', 'cv', 'sah']);

/**
 * The landing's language for a visitor, best guess first:
 * 1. a language they picked on the landing before (the `lw_lang` cookie);
 * 2. the browser's own list, in its order of preference (`Accept-Language`, q-values honoured):
 *    the first of Russian or English in it wins, so "de, en;q=0.8, ru;q=0.5" is English;
 * 3. failing both, a language from the countries where Russian is read — Kazakh, Georgian,
 *    Armenian, Uzbek and the rest — reads Russian; anything else, English.
 * Search engines and link-preview bots are not guessed for: they index `/` as it is (Russian)
 * and `/en/` as English, which the page's hreflang links tell them.
 */
export function landingLang(acceptLanguage: string | null | undefined, cookie: string | null | undefined): Lang {
  const chosen = /(?:^|;\s*)lw_lang=(ru|en)\b/.exec(cookie ?? '')?.[1];
  if (chosen === 'ru' || chosen === 'en') return chosen;
  const prefs = (acceptLanguage ?? '')
    .split(',')
    .map((part, i) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = Number(params.map((p) => /^\s*q=([\d.]+)/.exec(p)?.[1]).find(Boolean) ?? 1);
      return { primary: tag.split(/[-_]/)[0] ?? '', q: Number.isFinite(q) ? q : 0, i };
    })
    .filter((p) => p.primary && p.primary !== '*' && p.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  const direct = prefs.find((p) => p.primary === 'ru' || p.primary === 'en');
  if (direct) return direct.primary as Lang;
  if (prefs.some((p) => READS_RUSSIAN.has(p.primary))) return 'ru';
  // An empty header is a script or a bot, not a person; Russian is the page at `/`.
  return prefs.length === 0 ? 'ru' : 'en';
}

/** Search engines, AI crawlers and the link-preview fetchers of chat apps: never redirected. */
export const BOT_UA = /googlebot|bingbot|yandex|duckduckbot|baiduspider|applebot|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|perplexitybot|amazonbot|facebookexternalhit|telegrambot|twitterbot|slackbot|discordbot|whatsapp|linkedinbot|skypeuripreview|pinterestbot|bytespider|ccbot|vkshare|crawler|spider/i;

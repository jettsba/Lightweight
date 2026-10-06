import { describe, expect, it } from 'vitest';
import { sessionCookie } from '../server/auth';
import { BOT_UA, landingLang, siteOf } from '../server/hosts';

const HOSTS = { app: 'app.lightweight.lol', landing: 'lightweight.lol', admin: 'admin.lightweight.lol' };

describe('which site a request is for', () => {
  it('tells the three apart by name, port and case aside', () => {
    expect(siteOf('app.lightweight.lol', HOSTS)).toBe('app');
    expect(siteOf('lightweight.lol', HOSTS)).toBe('landing');
    expect(siteOf('Admin.Lightweight.LOL:443', HOSTS)).toBe('admin');
    expect(siteOf('lightweight.lol.', HOSTS)).toBe('landing');
  });
  it('is the app on loopback, where the health check, CI and development reach it', () => {
    expect(siteOf('127.0.0.1:8080', HOSTS)).toBe('app');
    expect(siteOf('localhost:5173', HOSTS)).toBe('app');
    expect(siteOf('landing.localhost:8080', HOSTS)).toBe('landing');
    expect(siteOf('admin.localhost:8080', HOSTS)).toBe('admin');
  });
  it('is nothing for any other name, or none at all', () => {
    expect(siteOf('www.lightweight.lol', HOSTS)).toBe('none');
    expect(siteOf('evil.example', HOSTS)).toBe('none');
    expect(siteOf(undefined, HOSTS)).toBe('none');
  });
});

describe("the landing's language", () => {
  it('keeps a language picked on the landing', () => {
    expect(landingLang('ru-RU,ru;q=0.9', 'lw_lang=en')).toBe('en');
    expect(landingLang('en-US', 'other=1; lw_lang=ru')).toBe('ru');
  });
  it('takes the first of Russian or English in the order the browser prefers', () => {
    expect(landingLang('ru-RU,ru;q=0.9,en-US;q=0.8', null)).toBe('ru');
    expect(landingLang('de-DE,de;q=0.9,en;q=0.8,ru;q=0.7', null)).toBe('en');
    // Out of order in the header, but the q-values say Russian comes first.
    expect(landingLang('en;q=0.5, ru;q=0.9', null)).toBe('ru');
  });
  it('reads Russian for the languages of places where Russian is read, English for the rest', () => {
    expect(landingLang('ka-GE,ka;q=0.9', null)).toBe('ru');
    expect(landingLang('kk-KZ', null)).toBe('ru');
    expect(landingLang('fr-FR,fr;q=0.9', null)).toBe('en');
  });
  it('shows a request with no language at all the page at /', () => {
    expect(landingLang('', null)).toBe('ru');
    expect(landingLang(undefined, undefined)).toBe('ru');
  });
  it('knows a search engine and a link preview from a person', () => {
    expect(BOT_UA.test('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(BOT_UA.test('TelegramBot (like TwitterBot)')).toBe(true);
    expect(BOT_UA.test('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1')).toBe(false);
  });
});

describe('the session cookie', () => {
  it('is set on the bare domain in production, so admin.* shares the session; on the host otherwise', () => {
    expect(sessionCookie('t', 60, 'lightweight.lol')).toContain('Domain=lightweight.lol;');
    expect(sessionCookie('t', 60)).not.toContain('Domain=');
  });
});

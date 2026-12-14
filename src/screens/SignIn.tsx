import { type FormEvent, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { errText, useLang, useT } from '../lib/i18n';
import { useApp } from '../lib/store';
import lever from '../assets/dither/lever-worm.png';
import speck from '../assets/dither/speck.png';

const RESEND_SEC = 30;
/** The legal pages live on the landing, one set per language. */
const SITE = 'https://lightweight.lol';

/**
 * One screen, two steps, and the keyboard never drops between them: the email field is
 * replaced in place by the code field and focus moves in the same tick. A sheet or a second
 * route would cost an animation and a keyboard dismissal for nothing.
 *
 * Signing up and signing in are the same act — the first code for an unknown address creates
 * the account — so the screen never asks which one you meant.
 */
export function SignIn() {
  const load = useApp((s) => s.load);
  const t = useT();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const lang = useLang((s) => s.lang);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (left <= 0) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [left]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    if (busy || !email.trim() || !agreed) return;
    setBusy(true);
    setError(null);
    try {
      await api.auth.requestCode(email.trim());
      setStep('code');
      setCode('');
      setLeft(RESEND_SEC);
      // Same tick as the tap that asked for it, so the keyboard stays up across the swap.
      requestAnimationFrame(() => codeRef.current?.focus());
    } catch (err) {
      setError(errText(t, err, t.signIn.unreachable));
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    setBusy(true);
    setError(null);
    try {
      await api.auth.verify(email.trim(), value);
      await load();
    } catch (err) {
      setError(errText(t, err, t.signIn.unreachable));
      setCode('');
      codeRef.current?.focus();
      setBusy(false);
    }
  }

  function onCode(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setError(null);
    // Six digits is the whole input; waiting for a button press after that is a wasted tap.
    if (digits.length === 6) void verify(digits);
  }

  const legal = SITE + (lang === 'en' ? '/en' : '');

  return (
    <main className="screen signin">
      <div className="si-art" aria-hidden="true">
        <div className="frame">
          <div className="mask" style={{ ['--m' as string]: `url(${lever})` }} />
          <div className="speck tile" style={{ ['--m' as string]: `url(${speck})` }} />
        </div>
      </div>

      {step === 'email' ? (
        <form className="si-body" onSubmit={sendCode}>
          <h1 className="si-h disp">Lightweight!</h1>
          <p className="si-sub">{t.signIn.sub}</p>
          <label className="si-field">
            <span>{t.signIn.email}</span>
            <input
              ref={emailRef}
              type="email"
              inputMode="email"
              autoComplete="email"
              enterKeyHint="go"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
            />
          </label>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {/* The first code for a new address opens the account, so the terms are taken here. */}
          <label className="si-agree">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span className="box" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path d="M3 8.5l3.5 3.5L13 4.5" />
              </svg>
            </span>
            <span className="txt">
              {t.signIn.agree.a}
              <Doc href={`${legal}/terms/`}>{t.signIn.agree.terms}</Doc>
              {t.signIn.agree.b}
              <Doc href={`${legal}/privacy/`}>{t.signIn.agree.privacy}</Doc>
              {t.signIn.agree.c}
              <Doc href={`${legal}/consent/`}>{t.signIn.agree.consent}</Doc>
              {t.signIn.agree.d}
            </span>
          </label>
          <button type="submit" className="btn-go disp" disabled={busy || !email.trim() || !agreed}>
            {busy ? t.signIn.sending : t.signIn.send}
          </button>
        </form>
      ) : (
        <div className="si-body">
          <h1 className="si-h disp">{t.signIn.checkMail}</h1>
          <p className="si-sub">
            {t.signIn.sentBefore}
            <b>{email.trim()}</b>
            {t.signIn.sentAfter(15)}
          </p>

          {/* One real input behind six cells: iOS fills `one-time-code` into a field, not into
              a row of boxes, and six separate inputs break paste and backspace. */}
          <div className={error ? 'si-code bad' : 'si-code'} onClick={() => codeRef.current?.focus()}>
            <input
              ref={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              enterKeyHint="go"
              maxLength={6}
              aria-label={t.signIn.codeAria}
              aria-invalid={error ? true : undefined}
              value={code}
              disabled={busy}
              onChange={(e) => onCode(e.target.value)}
            />
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className={i === code.length && !busy ? 'cell on' : 'cell'} aria-hidden="true">
                {code[i] ?? ''}
              </span>
            ))}
          </div>

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {busy && <p className="si-sub">{t.signIn.checking}</p>}

          <div className="si-alt">
            <button type="button" className="link" disabled={left > 0 || busy} onClick={() => void sendCode()}>
              {left > 0 ? t.signIn.resendIn(left) : t.signIn.resend}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                setStep('email');
                setCode('');
                setError(null);
                requestAnimationFrame(() => emailRef.current?.focus());
              }}
            >
              {t.signIn.changeEmail}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

/** A legal page opens beside the app; the tap does not tick the box it sits in. */
function Doc({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
      {children}
    </a>
  );
}

import { Dialog } from '@base-ui/react/dialog';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { fmtClock, fmtDuration, fmtKg } from '../../shared/format';
import { setValue } from '../../shared/progression';
import type { AchievementKind, WorkoutDetail, WorkoutSummary } from '../../shared/types';
import { QUOTES } from '../content/quotes';
import { Header } from '../components/Header';
import { Icon, type IconName } from '../components/Icon';
import { api, ApiError } from '../lib/api';
import { achievementText, drawFrom, errText, useDraw, useT } from '../lib/i18n';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import bell from '../assets/dither/bell-stipple.png';

const ICON: Record<AchievementKind, IconName> = {
  pr: 'peak',
  new_weight: 'plate',
  rep_pr: 'reps',
  maxed: 'bar',
};

export function Done({ id }: { id: string }) {
  const handed = useApp((s) => s.summary);
  const [summary, setSummary] = useState<WorkoutSummary | null>(handed?.workout.id === id ? handed : null);
  const [error, setError] = useState<string | null>(null);
  const [showAch, setShowAch] = useState(false);
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const t = useT();

  useEffect(() => {
    let alive = true;
    api.workout(id).then((d) => alive && setDetail(d)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    let alive = true;
    // Always read back from the database: "Log saved" is a claim this screen has to be able to back.
    api
      .summary(id)
      .then((s) => {
        if (!alive) return;
        setSummary(s);
        const seen = sessionStorage.getItem(`lw.ach.${id}`);
        if (s.achievements.length > 0 && !seen) setShowAch(true);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && e.code === 'not_finished') navigate(`/workout/${id}`, { replace: true });
        else setError(errText(t, e, t.done.couldNotRead));
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const headline = drawFrom(t.done.headlines, useDraw());
  const quote = drawFrom(QUOTES[t.lang], useDraw());
  const v = summary?.verification;

  return (
    <>
      <Header />
      <main className="screen">
        <div className="done">
          <h1 className="disp">{headline}</h1>

          <div className="done-stats">
            <div>
              <b className="disp">{summary ? fmtClock(summary.durationSec) : '—'}</b>
              <span>{t.done.time}</span>
            </div>
            <div>
              <b className="disp">{v ? `${v.exercises} · ${v.sets}` : '—'}</b>
              <span>{t.done.exSets}</span>
            </div>
          </div>

          {error ? (
            <div className="verify bad" role="alert">
              <Icon name="low" /> {t.done.notConfirmed(error)}
              <button type="button" className="link" onClick={() => location.reload()}>
                {t.done.retry}
              </button>
            </div>
          ) : !summary ? (
            <div className="verify" aria-busy="true">
              {t.done.checking}
            </div>
          ) : v && v.exercises > 0 ? (
            <div className="verify ok">
              <Icon name="check" /> {t.done.savedOk}
            </div>
          ) : (
            <div className="verify bad">
              <Icon name="low" /> {t.done.nothing}
            </div>
          )}

          {summary && summary.changes.length > 0 && (
            <ul className="changes" aria-label={t.done.changes}>
              {summary.changes.map((c) => (
                <li key={c.exerciseId}>
                  <span>{c.name}</span>
                  <span className={c.to > c.from ? 'num' : 'num red'}>{t.fmt.loadChange(c.load, c.from, c.to)}</span>
                </li>
              ))}
            </ul>
          )}

          {detail && (
            <ul className="done-log" aria-label={t.done.logged}>
              {detail.exercises.flatMap((e) => {
                const l = detail.logs[e.id];
                if (!l) return [];
                const done = [...l.sets].sort((a, b) => a.idx - b.idx).map((s) => setValue(e, s));
                if (done.every((v) => v === null)) return [];
                return [
                  <li key={e.id}>
                    <span className="n">{e.slot}</span>
                    <span>
                      {e.name}
                      {l.feeling !== 'normal' && <span className={l.feeling === 'heavy' ? 'fl heavy' : 'fl'}> · {l.feeling === 'heavy' ? t.card.heavy : t.card.light}</span>}
                    </span>
                    <span className="v disp">
                      {l.weight !== null && `${t.fmt.load(e.load, l.weight)} · `}
                      {done.map((v) => (v === null ? '—' : e.measure === 's' ? fmtDuration(v) : fmtKg(v))).join(' · ')}
                      {e.measure === 'm' ? ` ${t.unit.m}` : ''}
                      {l.dropReps !== null && ` + ${l.dropReps}`}
                    </span>
                  </li>,
                ];
              })}
            </ul>
          )}

          <blockquote className="quote">
            <span className="mask" style={{ ['--m' as string]: `url(${bell})` }} aria-hidden="true" />
            {/* Sized by length, so a long line costs lines rather than pushing Finish off the screen. */}
            <p className={clsx('disp', quote.text.length > 64 ? 'long' : quote.text.length > 36 && 'mid')}>“{quote.text}”</p>
            <cite>{quote.who}</cite>
          </blockquote>

          <div style={{ flex: 1, minHeight: 12 }} />
          <button type="button" className="btn-go disp" onClick={() => navigate('/')}>
            {t.done.finish}
          </button>
        </div>
      </main>

      <Dialog.Root
        open={showAch}
        onOpenChange={(o) => {
          setShowAch(o);
          if (!o) sessionStorage.setItem(`lw.ach.${id}`, '1');
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup className="ach">
            <div className="ach-in">
              <Dialog.Title className="disp">{t.done.brokeThrough}</Dialog.Title>
              <ol>
                {summary?.achievements.map((a, i) => (
                  <li key={a.exerciseId} className={clsx('stamp', a.kind === 'pr' && 'pr')} style={{ ['--i' as string]: i }}>
                    <span className="badge">
                      <Icon name={ICON[a.kind]} />
                    </span>
                    <div>
                      <span className="kind">{t.done.kind[a.kind]}</span>
                      <b className="disp">{a.name}</b>
                      <span className="det">{achievementText(t, a)}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <div style={{ flex: 1 }} />
              <Dialog.Close className="btn-go disp">{t.done.hellYeah}</Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

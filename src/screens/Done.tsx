import { Dialog } from '@base-ui/react/dialog';
import clsx from 'clsx';
import { Fragment, useEffect, useState } from 'react';
import { fmtKg } from '../../shared/format';
import { Dur } from '../components/Clock';
import { setValue } from '../../shared/progression';
import type { WorkoutDetail, WorkoutSummary } from '../../shared/types';
import { QUOTES } from '../content/quotes';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { api, ApiError } from '../lib/api';
import { achievementText, drawFrom, errText, useDraw, useT } from '../lib/i18n';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import bell from '../assets/dither/bell-stipple.png';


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
        if (s.achievements.some((a) => a.kind === 'pr') && !seen) setShowAch(true);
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
  // The records screen shows all-time bests only; the rest of the list is noise after a heavy day.
  const records = summary?.achievements.filter((a) => a.kind === 'pr') ?? [];
  // Weight went up for these: the log marks them, there is no separate list of changes any more.
  const raised = new Set(summary?.changes.filter((c) => c.to > c.from).map((c) => c.exerciseId));

  return (
    <>
      <Header />
      <main className="screen done-screen">
        <div className="done">
          <h1 className="disp">{headline}</h1>

          <div className="done-stats">
            <div>
              <b className="disp">{summary ? <Dur seconds={summary.durationSec} /> : '—'}</b>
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
          ) : (
            summary &&
            !(v && v.exercises > 0) && (
              <div className="verify bad">
                <Icon name="low" /> {t.done.nothing}
              </div>
            )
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
                      {/* The space breaks, the dot does not: "· Heavy" always moves as one. */}
                      {l.feeling !== 'normal' && (
                        <>
                          {' '}
                          <span className={l.feeling === 'heavy' ? 'fl heavy' : 'fl'}>· {l.feeling === 'heavy' ? t.card.heavy : t.card.light}</span>
                        </>
                      )}
                    </span>
                    {/* "88.45kg / 12 · 12 · 12": units written as time is — attached, a step smaller. */}
                    <span className="v disp">
                      {raised.has(e.id) && <Icon name="rise" className="raised" />}
                      {l.weight !== null && (
                        <>
                          {e.load === 'added' && l.weight === 0 ? (
                            t.unit.bodyweight
                          ) : (
                            <>
                              {e.load === 'added' && '+'}
                              {t.fmt.weightNum(l.weight)}
                              <small className="tu">{t.fmt.loadUnit(e.load)}</small>
                            </>
                          )}
                          {' / '}
                        </>
                      )}
                      {e.measure === 's'
                        ? // Time as the plan writes it: 1m 30s · 1m 45s.
                          done.map((v, i) => (
                            <Fragment key={i}>
                              {i > 0 && ' · '}
                              {v === null ? '—' : <Dur seconds={v} />}
                            </Fragment>
                          ))
                        : done.map((v) => (v === null ? '—' : fmtKg(v))).join(' · ')}
                      {l.dropReps !== null && ` + ${l.dropReps}`}
                      {e.measure === 'm' && <small className="tu">{t.unit.m}</small>}
                    </span>
                  </li>,
                ];
              })}
            </ul>
          )}

          {!error && (
            <p className="verify-note" aria-busy={!summary}>
              {!summary ? (
                t.done.checking
              ) : v && v.exercises > 0 ? (
                <>
                  <Icon name="check" /> {t.done.savedOk}
                </>
              ) : null}
            </p>
          )}

          {/* Free room goes here, under the log: the quote and Finish sit together at the bottom. */}
          <div style={{ flex: 1, minHeight: 0 }} />
          <blockquote className="quote">
            <span className="mask" style={{ ['--m' as string]: `url(${bell})` }} aria-hidden="true" />
            {/* Sized by length, so a long line costs lines rather than pushing Finish off the screen. */}
            <p className={clsx('disp', quote.text.length > 64 ? 'long' : quote.text.length > 36 && 'mid')}>“{quote.text}”</p>
            <cite>{quote.who}</cite>
          </blockquote>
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
                {records.map((a, i) => (
                  <li key={a.exerciseId} className="stamp pr" style={{ ['--i' as string]: i }}>
                    <span className="badge">
                      <Icon name="star" />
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

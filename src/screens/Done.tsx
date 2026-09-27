import { Dialog } from '@base-ui/react/dialog';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { fmtDuration, fmtKg, fmtLoad, fmtLoadChange } from '../../shared/format';
import type { AchievementKind, WorkoutDetail, WorkoutSummary } from '../../shared/types';
import { HEADLINES, pick, QUOTES } from '../content/quotes';
import { Header } from '../components/Header';
import { Icon, type IconName } from '../components/Icon';
import { api, ApiError } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import bell from '../assets/dither/bell-stipple.png';

const KIND: Record<AchievementKind, { label: string; icon: IconName }> = {
  pr: { label: 'All-time best', icon: 'peak' },
  new_weight: { label: 'New weight', icon: 'plate' },
  rep_pr: { label: 'Rep record', icon: 'reps' },
  maxed: { label: 'Maxed out', icon: 'bar' },
};

export function Done({ id }: { id: string }) {
  const handed = useApp((s) => s.summary);
  const [summary, setSummary] = useState<WorkoutSummary | null>(handed?.workout.id === id ? handed : null);
  const [error, setError] = useState<string | null>(null);
  const [showAch, setShowAch] = useState(false);
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);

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
        else setError(e instanceof ApiError ? e.message : 'Could not read the log back');
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const quote = pick(QUOTES, id);
  const headline = pick(HEADLINES, id);
  const v = summary?.verification;

  return (
    <>
      <Header />
      <main className="screen">
        <div className="done">
          <h1 className="disp">{headline}</h1>

          <div className="done-stats">
            <div>
              <b className="disp">{summary ? fmtDuration(summary.durationSec) : '—'}</b>
              <span>Time</span>
            </div>
            <div>
              <b className="disp">{v ? `${v.exercises} · ${v.sets}` : '—'}</b>
              <span>Exercises · sets</span>
            </div>
          </div>

          {error ? (
            <div className="verify bad" role="alert">
              <Icon name="low" /> Log not confirmed: {error}
              <button type="button" className="link" onClick={() => location.reload()}>
                Retry
              </button>
            </div>
          ) : !summary ? (
            <div className="verify" aria-busy="true">
              Checking the log…
            </div>
          ) : v && v.exercises > 0 ? (
            <div className="verify ok">
              <Icon name="check" /> Log saved · read back from the database
            </div>
          ) : (
            <div className="verify bad">
              <Icon name="low" /> Nothing was logged in this workout
            </div>
          )}

          {summary && summary.changes.length > 0 && (
            <ul className="changes" aria-label="Weight changes">
              {summary.changes.map((c) => (
                <li key={c.exerciseId}>
                  <span>{c.nameEn}</span>
                  <span className={c.to > c.from ? 'num' : 'num red'}>{fmtLoadChange(c.load, c.from, c.to)}</span>
                </li>
              ))}
            </ul>
          )}

          {detail && (
            <ul className="done-log" aria-label="What was logged">
              {detail.exercises.flatMap((e) => {
                const l = detail.logs[e.id];
                if (!l) return [];
                const done = [...l.sets].sort((a, b) => a.idx - b.idx).map((s) => (e.scheme === 'distance' ? s.distance : s.reps));
                if (done.every((v) => v === null)) return [];
                return [
                  <li key={e.id}>
                    <span className="n">{e.slot}</span>
                    <span>
                      {e.nameEn}
                      {l.feeling && <span className={l.feeling === 'heavy' ? 'fl heavy' : 'fl'}> · {l.feeling}</span>}
                    </span>
                    <span className="v disp">
                      {l.weight !== null && `${fmtLoad(e.load, l.weight)} · `}
                      {done.map((v) => (v === null ? '—' : fmtKg(v))).join(' · ')}
                      {e.scheme === 'distance' ? ' m' : ''}
                      {l.dropReps !== null && ` + ${l.dropReps}`}
                    </span>
                  </li>,
                ];
              })}
            </ul>
          )}

          <blockquote className="quote">
            <span className="mask" style={{ ['--m' as string]: `url(${bell})` }} aria-hidden="true" />
            <p className="disp">“{quote.text}”</p>
            <cite>{quote.who}</cite>
          </blockquote>

          <div style={{ flex: 1, minHeight: 12 }} />
          <button type="button" className="btn-go disp" onClick={() => navigate('/')}>
            Finish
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
              <Dialog.Title className="disp">Broke through</Dialog.Title>
              <ol>
                {summary?.achievements.map((a, i) => (
                  <li key={a.exerciseId} className={clsx('stamp', a.kind === 'pr' && 'pr')} style={{ ['--i' as string]: i }}>
                    <span className="badge">
                      <Icon name={KIND[a.kind].icon} />
                    </span>
                    <div>
                      <span className="kind">{KIND[a.kind].label}</span>
                      <b className="disp">{a.nameEn}</b>
                      <span className="det">{a.detail}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <div style={{ flex: 1 }} />
              <Dialog.Close className="btn-go disp">Hell yeah</Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

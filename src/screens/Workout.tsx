import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../components/Pill';
import { pagesOf } from '../../shared/program';
import type { WorkoutDetail } from '../../shared/types';
import { Clock, UnitTime, useElapsed } from '../components/Clock';
import { ConfirmDialog } from '../components/Dialogs';
import { buildBody, draftFromLog, ExerciseCard, freshDraft, knownWeights } from '../components/ExerciseCard';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { errText, useT } from '../lib/i18n';
import { fmtWeight, parseWeightKg, useUnits } from '../lib/units';
import { type CardDraft, clearDrafts, loadDrafts, saveDrafts } from '../lib/draft';
import { fmtHMS, restOf, useRestTimer } from '../lib/rest';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';

export function WorkoutScreen({ id }: { id: string }) {
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, CardDraft>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [stopOpen, setStopOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [armDiscard, setArmDiscard] = useState(false);
  /** True when a card was refused for what is in it, false when the server was the problem. */
  const [blocked, setBlocked] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const load = useApp((s) => s.load);
  const setSummary = useApp((s) => s.setSummary);
  const elapsed = useElapsed(detail?.workout.startedAt ?? null);
  const restOn = useRestTimer((s) => s.on);
  const t = useT();
  const sys = useUnits((s) => s.sys);

  // ---- load: server logs win unless this device holds newer unsaved edits
  useEffect(() => {
    let alive = true;
    api
      .workout(id)
      .then((d) => {
        if (!alive) return;
        if (d.workout.status === 'done') {
          navigate(`/done/${id}`, { replace: true });
          return;
        }
        const local = loadDrafts(id);
        const next: Record<string, CardDraft> = {};
        for (const def of d.exercises) {
          const l = local[def.id];
          const log = d.logs[def.id];
          const base = l?.dirty ? l : log ? draftFromLog(def, log, sys) : freshDraft(def, d.last[def.id] ?? null, sys);
          // A saved card reloads from the server, but the rest it started is still running.
          next[def.id] = l?.setAt !== undefined ? { ...base, setAt: l.setAt } : base;
        }
        setDrafts(next);
        setDetail(d);
      })
      .catch((e: unknown) => alive && setLoadError(errText(t, e, t.workout.couldNotLoad)));
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    if (detail) saveDrafts(id, drafts);
  }, [id, detail, drafts]);

  // Switching units mid-workout rewrites each weight field from the old unit to the new one, so a
  // field typed in kg is never later read as pounds. Only the shown number changes — the stored
  // kilograms, and whether the card is saved, do not.
  const prevSys = useRef(sys);
  useEffect(() => {
    if (prevSys.current === sys) return;
    const from = prevSys.current;
    prevSys.current = sys;
    setDrafts((d) => {
      const next = { ...d };
      for (const key of Object.keys(next)) {
        const w = next[key]!.weight;
        if (w.trim() === '') continue;
        const kg = parseWeightKg(w, from);
        if (kg !== null) next[key] = { ...next[key]!, weight: fmtWeight(kg, sys) };
      }
      return next;
    });
  }, [sys]);

  const pages = useMemo(() => (detail ? pagesOf(detail.exercises) : []), [detail]);

  // The furthest page shown so far. Going back to check something must not make the pages past
  // it look untouched, so "behind you" is measured against this, not against the current page.
  const [reached, setReached] = useState(0);
  useEffect(() => setReached((r) => Math.max(r, page)), [page]);

  /** Exercises on pages already reached that are not fully in the log: never saved, edited since
   *  the last save, or saved with sets left empty. Save & next lets all three through on purpose —
   *  a set can be skipped — so they are pointed out instead of blocked. */
  const gaps = useMemo(() => {
    if (!detail) return [];
    return pages.flatMap((defs, p) =>
      p > reached
        ? []
        : defs.flatMap((def) => {
            const d = drafts[def.id];
            if (!d) return [];
            if (!d.savedAt || d.dirty) return [{ def, page: p, empty: 0 }];
            const empty = d.sets.slice(0, def.sets).filter((v) => v.trim() === '').length;
            return empty > 0 ? [{ def, page: p, empty }] : [];
          }),
    );
  }, [detail, pages, drafts, reached]);
  // The page you are on says it itself, under the card; the marker is for what is behind you.
  const behind = gaps.filter((g) => g.page !== page);

  // On open, land where the work is: an explicit #p=N, else the first card not saved yet.
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || !detail || pages.length === 0) return;
    landed.current = true;
    const fromHash = Number(new URLSearchParams(location.hash.slice(1)).get('p'));
    const firstOpen = pages.findIndex((defs) => defs.some((d) => !drafts[d.id]?.savedAt || drafts[d.id]?.dirty));
    setPage(Number.isInteger(fromHash) && fromHash > 0 ? Math.min(fromHash, pages.length) - 1 : Math.max(0, firstOpen));
  }, [detail, pages, drafts]);

  // One card at a time: a new page always starts at its top, even if the last one was scrolled.
  useEffect(() => {
    pageRef.current?.scrollTo({ top: 0 });
  }, [page]);

  const patch = (exId: string, p: Partial<CardDraft>) => {
    // Typing a set starts the rest; the timer counts from the last one written.
    const stamp = p.sets ? { setAt: Date.now() } : {};
    setDrafts((d) => ({ ...d, [exId]: { ...d[exId]!, ...p, ...stamp, dirty: true } }));
    setErrors((e) => (e[exId] ? { ...e, [exId]: null } : e));
  };

  /** Saves every edited card on a page. Returns false and shows why when something blocks it. */
  async function savePage(i: number): Promise<boolean> {
    if (!detail) return false;
    const defs = pages[i] ?? [];
    const jobs: { exId: string; run: () => Promise<void> }[] = [];
    const errs: Record<string, string | null> = {};
    for (const def of defs) {
      const d = drafts[def.id];
      if (!d) continue;
      const r = buildBody(def, d, sys, knownWeights(def, detail.last[def.id] ?? null));
      if (r.empty) continue;
      if (r.error !== null) {
        errs[def.id] = r.error;
        continue;
      }
      if (!d.dirty && d.savedAt) continue;
      jobs.push({
        exId: def.id,
        run: async () => {
          const { log } = await api.saveExercise(id, def.id, r.body);
          setDrafts((prev) => ({
            ...prev,
            [def.id]: { ...prev[def.id]!, dirty: false, savedAt: log?.savedAt ?? new Date().toISOString() },
          }));
        },
      });
    }
    if (Object.values(errs).some(Boolean)) {
      setErrors((e) => ({ ...e, ...errs }));
      setBlocked(true);
      return false;
    }
    setBlocked(false);
    if (jobs.length === 0) return true;
    setBusy(true);
    try {
      await Promise.all(jobs.map((j) => j.run()));
      return true;
    } catch (e) {
      const msg = errText(t, e, t.common.couldNotSave).replace(/\.$/, '');
      toast.error(t.workout.notSaved(msg));
      // Keep the entered reps: the drafts stay dirty and on this device until a save lands.
      setErrors((prev) => ({ ...prev, ...Object.fromEntries(jobs.map((j) => [j.exId, t.workout.repsKept(msg)])) }));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveAndNext() {
    const ok = await savePage(page);
    if (!ok) return;
    if (page >= pages.length - 1) setFinishOpen(true);
    else goTo(page + 1);
  }

  function goTo(i: number) {
    setPage(Math.min(Math.max(0, i), Math.max(0, pages.length - 1)));
  }

  async function finish() {
    if (!detail) return;
    setFinishOpen(false);
    setStopOpen(false);
    // Anything typed but not saved goes in first; a card that fails validation stops the finish.
    for (let i = 0; i < pages.length; i++) {
      const pending = (pages[i] ?? []).some((def) => {
        const d = drafts[def.id];
        return d?.dirty && !buildBody(def, d, sys, knownWeights(def, detail.last[def.id] ?? null)).empty;
      });
      if (pending && !(await savePage(i))) {
        setPage(i);
        toast.error(t.workout.fixFirst);
        return;
      }
    }
    setBusy(true);
    try {
      const s = await api.finish(id);
      clearDrafts(id);
      setSummary(s);
      void load();
      navigate(`/done/${id}`, { replace: true });
    } catch (e) {
      toast.error(errText(t, e, t.workout.couldNotFinish));
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    if (!armDiscard) {
      setArmDiscard(true);
      setTimeout(() => setArmDiscard(false), 3500);
      return;
    }
    setBusy(true);
    try {
      await api.discard(id);
      clearDrafts(id);
      setStopOpen(false);
      await load();
      navigate('/', { replace: true });
      toast(t.workout.discarded);
    } catch (e) {
      toast.error(errText(t, e, t.workout.couldNotDiscard));
    } finally {
      setBusy(false);
    }
  }

  const stopButton = (
    <button
      type="button"
      className="hd-btn stop disp"
      aria-label={behind.length ? `STOP · ${t.workout.unfinishedAria(behind.length)}` : undefined}
      onClick={() => setStopOpen(true)}
      disabled={!detail}
    >
      STOP
      {behind.length > 0 && <i className="gap-mark" aria-hidden="true" />}
    </button>
  );

  /** What was left behind, each a way back to it. Shown wherever the workout can be ended. */
  const gapList = (list: typeof gaps) =>
    list.length > 0 && (
      <div className="gaps">
        <p>{t.workout.unfinished}</p>
        <ul>
          {list.map((g) => (
            <li key={g.def.id}>
              <button
                type="button"
                onClick={() => {
                  setStopOpen(false);
                  setFinishOpen(false);
                  goTo(g.page);
                }}
              >
                <span>
                  {g.def.slot} {g.def.name}
                </span>
                <em>{g.empty ? t.workout.gapEmpty(g.empty) : t.workout.gapUnsaved}</em>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );

  if (loadError) {
    return (
      <>
        <Header />
        <main className="screen">
          <div className="center-note">
            <h2 className="disp">{t.workout.didntLoad}</h2>
            <p>{loadError}</p>
            <button type="button" className="btn-line" onClick={() => location.reload()}>
              {t.common.tryAgain}
            </button>
          </div>
        </main>
      </>
    );
  }

  const savedCount = detail ? detail.exercises.filter((e) => drafts[e.id]?.savedAt && !drafts[e.id]?.dirty).length : 0;
  const last = page >= pages.length - 1;

  return (
    <>
      <Header center={stopButton} />
      <main className="screen">
        <div className="wk">
          <h1 className="sr-only">
            {detail ? t.workout.srTitle(detail.workout.dayCode, detail.workout.week) : t.workout.workout}
          </h1>
          <div className="wk-bar">
            <Clock seconds={elapsed} className="clock disp" stopwatch />
            <span className="num">
              {pages.length ? `${Math.min(page + 1, pages.length)} / ${pages.length}` : ''}
            </span>
          </div>

          {!detail ? (
            <div className="page" aria-busy="true">
              <div className="sk" style={{ height: 120 }} />
              <div className="sk" style={{ height: 64 }} />
              <div className="sk" style={{ height: 180 }} />
            </div>
          ) : (
            (() => {
              const defs = pages[page] ?? [];
              const compact = defs.length > 1;
              const allSaved = defs.every((d) => drafts[d.id]?.savedAt && !drafts[d.id]?.dirty);
              const anyError = defs.some((d) => errors[d.id]);
              const emptyHere = gaps.filter((g) => g.page === page).reduce((n, g) => n + g.empty, 0);
              return (
                <section
                  key={defs.map((d) => d.id).join('+')}
                  className="page"
                  ref={pageRef}
                  aria-label={t.workout.screenOf(page + 1, pages.length)}
                >
                  {compact && (
                    <div className="ss-mark">
                      <span>{t.workout.superset}</span>
                    </div>
                  )}
                  {defs.map((def) => (
                    <ExerciseCard
                      key={def.id}
                      def={def}
                      draft={drafts[def.id]!}
                      last={detail.last[def.id] ?? null}
                      variant={compact ? 'compact' : 'full'}
                      error={errors[def.id] ?? null}
                      onChange={(p) => patch(def.id, p)}
                      onInfo={(info) =>
                        setDetail((d) => d && { ...d, exercises: d.exercises.map((e) => (e.id === def.id ? { ...e, ...info } : e)) })
                      }
                    />
                  ))}
                  <p className={anyError ? 'page-state error' : allSaved ? 'page-state saved' : 'page-state'}>
                    {anyError ? (
                      blocked ? t.workout.fixField : t.workout.notSavedRetry
                    ) : allSaved ? (
                      <>
                        <Icon name="check" /> {t.workout.saved}
                        {emptyHere > 0 && <em className="gap-note"> · {t.workout.gapEmpty(emptyHere)}</em>}
                      </>
                    ) : (
                      t.workout.notSavedYet
                    )}
                    <RestTimer rest={restOn ? restOf(defs.map((d) => ({ sets: d.sets, rest: d.rest, draft: drafts[d.id] }))) : null} />
                  </p>
                </section>
              );
            })()
          )}

          {/* Paging is by button only: a swipe belongs to the card, not to the workout. */}
          <div className="wk-actions">
            <button type="button" className="btn-step" aria-label={t.workout.prev} disabled={!detail || page === 0 || busy} onClick={() => goTo(page - 1)}>
              <Icon name="next" />
            </button>
            <button type="button" className="btn-next disp" disabled={!detail || busy} onClick={saveAndNext}>
              {busy ? t.common.saving : last ? t.workout.saveFinish : t.workout.saveNext}
              {!busy && last && <Icon name="check" />}
            </button>
            <button type="button" className="btn-step fwd" aria-label={t.workout.next} disabled={!detail || last || busy} onClick={() => goTo(page + 1)}>
              <Icon name="next" />
            </button>
          </div>

          {/* The whole day at a glance, beside the card — a desktop has the room a phone does not.
              Each line goes to its screen; hidden on a phone, where STOP lists what is left. */}
          {detail && (
            <aside className="wk-rail" aria-label={t.workout.today}>
              <p className="wk-rail-h disp">
                <b>{detail.workout.dayCode}</b> {detail.workout.dayTitle}
              </p>
              <ol>
                {pages.map((defs, i) => (
                  <li key={defs.map((d) => d.id).join('+')}>
                    <button type="button" aria-current={i === page ? 'step' : undefined} onClick={() => goTo(i)}>
                      {defs.map((d) => {
                        const saved = !!drafts[d.id]?.savedAt && !drafts[d.id]?.dirty;
                        const gap = i !== page && gaps.some((g) => g.def.id === d.id);
                        return (
                          <span key={d.id} className={saved && !gap ? 'wk-rail-ex saved' : gap ? 'wk-rail-ex gap' : 'wk-rail-ex'}>
                            <b className="disp">{d.slot}</b>
                            <span>{d.name}</span>
                            {saved && !gap ? <Icon name="check" /> : gap ? <em>{t.workout.gapUnsaved}</em> : null}
                          </span>
                        );
                      })}
                    </button>
                  </li>
                ))}
              </ol>
              <p className="wk-rail-k">{t.workout.savedOf(savedCount, detail.exercises.length)}</p>
            </aside>
          )}
        </div>
      </main>

      <ConfirmDialog
        open={finishOpen}
        onOpenChange={setFinishOpen}
        title={t.workout.finishQ}
        description={t.workout.finishDesc(savedCount, detail?.exercises.length ?? 0)}
        extra={gapList(gaps)}
      >
        <button type="button" className="btn-go disp" onClick={finish} disabled={busy}>
          {t.workout.finish}
        </button>
        <button type="button" className="btn-line" onClick={() => setFinishOpen(false)}>
          {t.workout.keepGoing}
        </button>
      </ConfirmDialog>

      <ConfirmDialog
        open={stopOpen}
        onOpenChange={(o) => {
          setStopOpen(o);
          if (!o) setArmDiscard(false);
        }}
        title={t.workout.stopQ}
        description={t.workout.stopDesc}
        extra={gapList(gaps)}
      >
        <button type="button" className="btn-line bone" onClick={() => setStopOpen(false)}>
          {t.workout.keepGoing}
        </button>
        <button type="button" className="btn-fill" onClick={finish} disabled={busy}>
          {t.workout.finishNow}
        </button>
        <button type="button" className="btn-line danger" onClick={discard} disabled={busy}>
          {armDiscard ? t.workout.tapDiscard : t.workout.discard}
        </button>
      </ConfirmDialog>
    </>
  );
}

/** Time since the last set on this screen, at the right end of the save line. Fades in when the
 *  first set is typed and out when the last one is; while leaving it keeps the time it stopped at. */
function RestTimer({ rest }: { rest: { since: number; limit: number | null } | null }) {
  const t = useT();
  const since = rest?.since ?? null;
  const [shown, setShown] = useState(since);
  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (since !== null) {
      setShown(since);
      setLeaving(false);
      setNow(Date.now());
      const i = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(i);
    }
    setLeaving(true);
    const out = setTimeout(() => setShown(null), 220);
    return () => clearTimeout(out);
  }, [since]);

  if (shown === null) return null;
  const secs = (now - shown) / 1000;
  const text = fmtHMS(secs, t.unit.hms);
  // The planned rest is up: red, with a small shake now and then — time for the next set.
  const over = !leaving && rest?.limit != null && secs >= rest.limit;
  return (
    <span className={clsx('rest-timer', leaving && 'out', over && 'over')} role="timer" aria-label={t.workout.restAria(text)}>
      <UnitTime text={text} />
    </span>
  );
}

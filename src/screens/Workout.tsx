import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fmtDuration } from '../../shared/format';
import { pagesOf } from '../../shared/program';
import type { WorkoutDetail } from '../../shared/types';
import { ConfirmDialog } from '../components/Dialogs';
import { buildBody, draftFromLog, ExerciseCard, freshDraft } from '../components/ExerciseCard';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { api, ApiError } from '../lib/api';
import { type CardDraft, clearDrafts, firstLightOf, loadDrafts, saveDrafts } from '../lib/draft';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';

function useElapsed(startedAt: string | null): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return startedAt ? fmtDuration((now - Date.parse(startedAt)) / 1000) : '0:00';
}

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
  const pagesRef = useRef<HTMLDivElement>(null);
  const navLock = useRef(0);
  const load = useApp((s) => s.load);
  const setSummary = useApp((s) => s.setSummary);
  const elapsed = useElapsed(detail?.workout.startedAt ?? null);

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
          next[def.id] = l?.dirty ? l : log ? draftFromLog(def, log, d.deload) : freshDraft(def, d.last[def.id] ?? null, d.deload);
        }
        setDrafts(next);
        setDetail(d);
      })
      .catch((e: unknown) => alive && setLoadError(e instanceof ApiError ? e.message : 'Could not load the workout'));
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    if (detail) saveDrafts(id, drafts);
  }, [id, detail, drafts]);

  const pages = useMemo(() => (detail ? pagesOf(detail.exercises) : []), [detail]);

  // ---- which page is on screen: read from the scroll position, never from a stale event
  const domPage = useCallback((): number => {
    const root = pagesRef.current;
    if (!root) return 0;
    const top = root.getBoundingClientRect().top;
    const probe = root.clientHeight * 0.45;
    let cur = 0;
    root.querySelectorAll<HTMLElement>('[data-page]').forEach((el) => {
      if (el.getBoundingClientRect().top - top <= probe) cur = Number(el.dataset.page);
    });
    return cur;
  }, []);

  useEffect(() => {
    const root = pagesRef.current;
    if (!root || pages.length === 0) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPage(domPage()));
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      root.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [pages, domPage]);

  // On open, land where the work is: an explicit #p=N, else the first card not saved yet.
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || !detail || pages.length === 0) return;
    landed.current = true;
    const fromHash = Number(new URLSearchParams(location.hash.slice(1)).get('p'));
    const firstOpen = pages.findIndex((defs) => defs.some((d) => !drafts[d.id]?.savedAt || drafts[d.id]?.dirty));
    const target = Number.isInteger(fromHash) && fromHash > 0 ? Math.min(fromHash, pages.length) - 1 : Math.max(0, firstOpen);
    if (target > 0) {
      requestAnimationFrame(() => {
        pagesRef.current?.querySelector<HTMLElement>(`[data-page="${target}"]`)?.scrollIntoView({ block: 'start' });
        setPage(target);
      });
    }
  }, [detail, pages, drafts]);

  const scrollToPage = useCallback((i: number) => {
    const el = pagesRef.current?.querySelector<HTMLElement>(`[data-page="${i}"]`);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, []);

  const patch = (exId: string, p: Partial<CardDraft>) => {
    setDrafts((d) => ({ ...d, [exId]: { ...d[exId]!, ...p, dirty: true } }));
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
      const r = buildBody(def, d, detail.deload);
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
      const msg = (e instanceof ApiError ? e.message : 'Could not save').replace(/\.$/, '');
      toast.error(`Not saved. ${msg}.`);
      // Keep the entered reps: the drafts stay dirty and on this device until a save lands.
      setErrors((prev) => ({ ...prev, ...Object.fromEntries(jobs.map((j) => [j.exId, `${msg}. Your reps are kept — tap Save again.`])) }));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveAndNext() {
    if (Date.now() < navLock.current) return; // a scroll is still landing: ignore the double tap
    const at = domPage();
    setPage(at);
    const ok = await savePage(at);
    if (!ok) return;
    if (at >= pages.length - 1) setFinishOpen(true);
    else goTo(at + 1);
  }

  /** Moves to a page and blocks taps until the scroll lands, so nothing acts on a page not yet seen. */
  function goTo(i: number) {
    navLock.current = Date.now() + 450;
    setPage(i);
    scrollToPage(i);
  }

  async function finish() {
    if (!detail) return;
    setFinishOpen(false);
    setStopOpen(false);
    // Anything typed but not saved goes in first; a card that fails validation stops the finish.
    for (let i = 0; i < pages.length; i++) {
      const pending = (pages[i] ?? []).some((def) => {
        const d = drafts[def.id];
        return d?.dirty && !buildBody(def, d, detail.deload).empty;
      });
      if (pending && !(await savePage(i))) {
        scrollToPage(i);
        toast.error('Fix this card before finishing');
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
      toast.error(e instanceof ApiError ? e.message : 'Could not finish the workout');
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
      toast('Workout discarded');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not discard');
    } finally {
      setBusy(false);
    }
  }

  const stopButton = (
    <button type="button" className="hd-btn stop disp" onClick={() => setStopOpen(true)} disabled={!detail}>
      STOP
    </button>
  );

  if (loadError) {
    return (
      <>
        <Header />
        <main className="screen">
          <div className="center-note">
            <h2 className="disp">Workout didn’t load</h2>
            <p>{loadError}</p>
            <button type="button" className="btn-line" onClick={() => location.reload()}>
              Try again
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
            {detail ? `Day ${detail.workout.dayCode}, week ${detail.workout.week}` : 'Workout'}
          </h1>
          <div className="wk-bar">
            <span className="clock disp" aria-label={`Workout time ${elapsed}`}>
              {elapsed}
            </span>
            {detail?.deload && <span className="tag">Deload week</span>}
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
            <div className="pages" ref={pagesRef}>
              {pages.map((defs, i) => {
                const compact = defs.length > 1;
                const allSaved = defs.every((d) => drafts[d.id]?.savedAt && !drafts[d.id]?.dirty);
                const anyError = defs.some((d) => errors[d.id]);
                return (
                  <section key={defs.map((d) => d.id).join('+')} className="page" data-page={i} aria-label={`Screen ${i + 1} of ${pages.length}`}>
                    {compact && (
                      <div className="ss-mark">
                        <span>Superset {defs.map((d) => d.slot).join(' + ')}</span>
                      </div>
                    )}
                    {defs.map((def) => (
                      <ExerciseCard
                        key={def.id}
                        def={def}
                        draft={drafts[def.id]!}
                        last={detail.last[def.id] ?? null}
                        deload={detail.deload}
                        variant={compact ? 'compact' : 'full'}
                        error={errors[def.id] ?? null}
                        onChange={(p) => patch(def.id, p)}
                        onLight={() => {
                          if (drafts[def.id]?.feeling !== 'light' && firstLightOf(id)) {
                            toast('Light weight, baby!', { description: 'Ronnie Coleman' });
                          }
                        }}
                      />
                    ))}
                    <p className={anyError ? 'page-state error' : allSaved ? 'page-state saved' : 'page-state'}>
                      {anyError ? (
                        blocked ? 'Fix the marked field to save' : 'Not saved — tap Save again'
                      ) : allSaved ? (
                        <>
                          <Icon name="check" /> Saved
                        </>
                      ) : (
                        'Not saved yet'
                      )}
                    </p>
                  </section>
                );
              })}
            </div>
          )}

          <div className="wk-actions">
            <button type="button" className="btn-back" aria-label="Previous screen" disabled={!detail || page === 0 || busy} onClick={() => goTo(Math.max(0, domPage() - 1))}>
              <Icon name="next" />
            </button>
            <button type="button" className="btn-next disp" disabled={!detail || busy} onClick={saveAndNext}>
              {busy ? 'Saving…' : last ? 'Save & finish' : 'Save & next'}
              {!busy && <Icon name={last ? 'check' : 'next'} />}
            </button>
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={finishOpen}
        onOpenChange={setFinishOpen}
        title="Finish workout?"
        description={`${savedCount} of ${detail?.exercises.length ?? 0} exercises saved. The log gets written when you finish.`}
      >
        <button type="button" className="btn-go disp" onClick={finish} disabled={busy}>
          Finish
        </button>
        <button type="button" className="btn-line" onClick={() => setFinishOpen(false)}>
          Keep going
        </button>
      </ConfirmDialog>

      <ConfirmDialog
        open={stopOpen}
        onOpenChange={(o) => {
          setStopOpen(o);
          if (!o) setArmDiscard(false);
        }}
        title="Stop workout?"
        description="Finish now keeps every saved exercise in the log. Discard deletes this workout for good."
      >
        <button type="button" className="btn-line bone" onClick={() => setStopOpen(false)}>
          Keep going
        </button>
        <button type="button" className="btn-fill" onClick={finish} disabled={busy}>
          Finish now
        </button>
        <button type="button" className="btn-line danger" onClick={discard} disabled={busy}>
          {armDiscard ? 'Tap again to discard' : 'Discard workout'}
        </button>
      </ConfirmDialog>
    </>
  );
}

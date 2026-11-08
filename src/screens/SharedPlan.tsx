import { useEffect, useState } from 'react';
import { toast } from '../components/Pill';
import { LETTERS, type PlanDoc, slotsOf } from '../../shared/plan';
import { Prescription } from '../components/ExerciseSheet';
import { Header } from '../components/Header';
import { api, ApiError } from '../lib/api';
import { errText, useT } from '../lib/i18n';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import { SignIn } from './SignIn';

type Shared = { doc: PlanDoc; author: string | null; weights: boolean };

/**
 * `/p/:code`: a shared plan, shown before anything is added. It opens for someone who is not
 * signed in too — a link from a message lands in a browser that never was — and asks for the
 * email only when they choose to add it. Signing in happens on this same address, so they come
 * back here, signed in, with the plan still on screen.
 */
export function SharedPlanScreen({ code, signedIn }: { code: string; signedIn: boolean }) {
  const t = useT();
  const load = useApp((s) => s.load);
  const [plan, setPlan] = useState<Shared | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const [conflict, setConflict] = useState<{ kind: 'already' | 'own'; planId: string } | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .shared(code)
      .then((p) => alive && setPlan(p))
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 404) setMissing(true);
        else setError(errText(t, e, t.shared.couldNotLoad));
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  if (signing && !signedIn) return <SignIn />;

  async function add(replace = false) {
    setBusy(true);
    try {
      await api.importShared(code, replace);
      await load();
      toast(replace ? t.shared.updated : t.shared.added);
      navigate('/plans');
    } catch (e) {
      const planId = e instanceof ApiError && typeof e.data?.planId === 'string' ? e.data.planId : null;
      if (planId && e instanceof ApiError && (e.code === 'already_imported' || e.code === 'own_plan')) {
        setConflict({ kind: e.code === 'own_plan' ? 'own' : 'already', planId });
      } else toast.error(errText(t, e, t.shared.couldNotLoad));
      setBusy(false);
    }
  }

  const body = missing ? (
    <div className="center-note">
      <h2 className="disp">{t.shared.notFound}</h2>
      <p>{t.shared.notFoundHint}</p>
    </div>
  ) : error ? (
    <div className="center-note">
      <h2 className="disp">{t.shared.couldNotLoad}</h2>
      <p>{error}</p>
    </div>
  ) : !plan ? (
    <div aria-busy="true" style={{ display: 'grid', gap: 12, paddingTop: 16 }}>
      <div className="sk" style={{ height: 60 }} />
      <div className="sk" style={{ height: 240 }} />
    </div>
  ) : (
    <>
      {/* The author follows the name on its last line, in body type: a credit, not a second title. */}
      <h1 className="section-h sp-name">
        <span className="disp">{plan.doc.name}</span>
        {plan.author && <span className="sp-by">{t.shared.by(plan.author)}</span>}
      </h1>
      {plan.doc.description && <p className="sp-desc">{plan.doc.description}</p>}
      <p className="sp-meta">
        {[t.plans.days(plan.doc.days.length), plan.doc.weeks ? t.plans.weeks(plan.doc.weeks) : null, plan.weights ? t.shared.withWeights : null]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <div className="sp-days">
        {plan.doc.days.map((d, di) => {
          const slots = slotsOf(d.items);
          return (
            <section key={di} className="sp-day">
              <h2 className="disp">
                <b>{LETTERS[di]}</b> {d.title}
              </h2>
              <ol>
                {d.items.map((e, i) => (
                  <li key={i}>
                    <span className="sp-slot disp">{slots[i]}</span>
                    <span className="sp-ex">{e.name}</span>
                    <span className="sp-rx">
                      <Prescription e={e} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
      <div className="pe-save">
        {conflict ? (
          <div className="sp-conflict">
            <p>{conflict.kind === 'own' ? t.shared.own : t.shared.already}</p>
            {conflict.kind === 'own' ? (
              <button type="button" className="btn-fill" onClick={() => navigate(`/plans/${encodeURIComponent(conflict.planId)}/edit`)}>
                {t.shared.openOwn}
              </button>
            ) : (
              <button type="button" className="btn-fill" disabled={busy} onClick={() => void add(true)}>
                {busy ? t.shared.adding : t.shared.update}
              </button>
            )}
            <button type="button" className="btn-line" onClick={() => setConflict(null)}>
              {t.shared.cancel}
            </button>
          </div>
        ) : signedIn ? (
          <button type="button" className="btn-go disp" disabled={busy} onClick={() => void add()}>
            {busy ? t.shared.adding : t.shared.add}
          </button>
        ) : (
          <button type="button" className="btn-go disp" onClick={() => setSigning(true)}>
            {t.shared.signInToAdd}
          </button>
        )}
      </div>
    </>
  );

  return (
    <>
      {signedIn ? <Header /> : <div className="sp-top" />}
      <main className="screen pe">{body}</main>
    </>
  );
}

import { fmtDate } from '../../shared/format';
import { Header } from '../components/Header';
import { useApp } from '../lib/store';

/** The plan list, as a page rather than an overlay: the icon that opens it behaves like the
 *  profile icon, and the browser's back button does what you expect. */
export function PlansScreen() {
  const boot = useApp((s) => s.boot)!;
  const plan = boot.plan;
  return (
    <>
      <Header />
      <main className="screen">
        <h1 className="section-h disp">Plans</h1>
        <ul className="plan-list">
          {boot.plans.map((p) => (
            <li key={p.id} data-active={p.active}>
              <button type="button" aria-current={p.active ? 'true' : undefined}>
                <b className="disp">{p.name}</b>
                <span>
                  {p.active
                    ? `Active · ${plan.days.length} days · from ${fmtDate(`${plan.startDate}T12:00:00`)}`
                    : 'Saved'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn-line" disabled aria-describedby="new-plan-note" style={{ width: '100%' }}>
          New plan
        </button>
        <p id="new-plan-note" className="hint-text" style={{ textAlign: 'center', marginTop: 10 }}>
          Building plans in the app comes later.
        </p>
      </main>
    </>
  );
}

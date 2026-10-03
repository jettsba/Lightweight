import { Header } from '../components/Header';
import { useT } from '../lib/i18n';
import { useApp } from '../lib/store';

/** The plan list, as a page rather than an overlay: the icon that opens it behaves like the
 *  profile icon, and the browser's back button does what you expect. */
export function PlansScreen() {
  const boot = useApp((s) => s.boot)!;
  const t = useT();
  return (
    <>
      <Header />
      <main className="screen">
        <h1 className="section-h disp">{t.plans.title}</h1>
        <ul className="plan-list">
          {boot.plans.map((p) => (
            <li key={p.id} data-active={p.active}>
              <button type="button" aria-current={p.active ? 'true' : undefined}>
                <b className="disp">{p.name}</b>
                <span>
                  {p.active && boot.plan ? t.plans.active(p.days, t.fmt.date(`${boot.plan.startDate}T12:00:00`)) : t.plans.saved}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn-line" disabled aria-describedby="new-plan-note" style={{ width: '100%' }}>
          {t.plans.newPlan}
        </button>
        <p id="new-plan-note" className="hint-text" style={{ textAlign: 'center', marginTop: 10 }}>
          {t.plans.later}
        </p>
      </main>
    </>
  );
}

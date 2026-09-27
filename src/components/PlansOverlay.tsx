import { useEffect } from 'react';
import { useApp } from '../lib/store';
import { useUi } from '../lib/ui';

/** Full-screen plan list under the header; the plans icon becomes the close button. */
export function PlansOverlay() {
  const open = useUi((s) => s.plansOpen);
  const setOpen = useUi((s) => s.setPlansOpen);
  const boot = useApp((s) => s.boot);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;
  const plan = boot?.plan;
  return (
    <div className="plans" role="dialog" aria-modal="true" aria-label="Training plans">
      <div className="plans-in">
        <ul>
          {(boot?.plans ?? []).map((p) => (
            <li key={p.id} data-active={p.active}>
              <button type="button" onClick={() => setOpen(false)} aria-current={p.active ? 'true' : undefined}>
                <b className="disp">{p.name}</b>
                <span>
                  {p.active && plan ? `Active · ${plan.weeks} weeks · ${plan.days.length} days · from ${plan.startDate.split('-').reverse().join('.')}` : 'Saved'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn-line" disabled aria-describedby="new-plan-note">
          New plan
        </button>
        <p id="new-plan-note" className="muted" style={{ textAlign: 'center', margin: '10px 0 0' }}>
          Building plans in the app comes later
        </p>
      </div>
    </div>
  );
}

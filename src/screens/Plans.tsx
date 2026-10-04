import { useState } from 'react';
import { toast } from 'sonner';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { CodeDialog, ShareDialog } from '../components/ShareDialogs';
import { api } from '../lib/api';
import { errText, useT } from '../lib/i18n';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';

/** The plan list, as a page rather than an overlay: the icon that opens it behaves like the
 *  profile icon, and the browser's back button does what you expect. */
export function PlansScreen() {
  const boot = useApp((s) => s.boot)!;
  const load = useApp((s) => s.load);
  const [busy, setBusy] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const shared = boot.plans.find((p) => p.id === sharing);
  const t = useT();

  async function activate(id: string, name: string) {
    setBusy(id);
    try {
      await api.activatePlan(id);
      await load();
      toast(t.plans.activated(name));
    } catch (e) {
      toast.error(errText(t, e, t.plans.couldNotActivate));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Header />
      <main className="screen">
        <h1 className="section-h disp">{t.plans.title}</h1>
        {boot.plans.length === 0 ? (
          <p className="hint-text">{t.plans.none}</p>
        ) : (
          <ul className="plan-list">
            {boot.plans.map((p) => (
              <li key={p.id} data-active={p.active} aria-current={p.active ? 'true' : undefined}>
                <b className="disp">{p.name}</b>
                {p.description && <span className="pl-desc">{p.description}</span>}
                <span className="pl-meta">
                  {[
                    p.active ? t.plans.active : null,
                    t.plans.days(p.days),
                    p.weeks > 0 ? t.plans.weeks(p.weeks) : null,
                    p.isPublic && p.shareCode ? t.share.meta(p.shareCode) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <div className="pl-acts">
                  <button type="button" className="btn-line" onClick={() => navigate(`/plans/${encodeURIComponent(p.id)}/edit`)}>
                    <Icon name="pencil" /> {t.plans.edit}
                  </button>
                  <button type="button" className="btn-line" onClick={() => setSharing(p.id)}>
                    <Icon name="share" /> {t.plans.share}
                  </button>
                  {!p.active && (
                    <button type="button" className="btn-line" disabled={busy !== null} onClick={() => void activate(p.id, p.name)}>
                      {busy === p.id ? '…' : t.plans.makeActive}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="pl-new">
          <button type="button" className="btn-line bone" onClick={() => navigate('/plans/new')}>
            <Icon name="plus" /> {t.plans.newPlan}
          </button>
          <button type="button" className="btn-line" onClick={() => setEntering(true)}>
            {t.plans.enterCode}
          </button>
        </div>
      </main>
      {shared && <ShareDialog plan={shared} onClose={() => setSharing(null)} />}
      {entering && <CodeDialog onClose={() => setEntering(false)} />}
    </>
  );
}

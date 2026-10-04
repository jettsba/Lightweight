import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { showPill } from '../components/Pill';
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
  const lastTap = useRef({ id: '', at: 0 });
  const hinted = useRef(0);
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

  /** One tap only says how; the hint is not repeated while it is still on screen. */
  function tapName(id: string, name: string) {
    const now = Date.now();
    if (lastTap.current.id === id && now - lastTap.current.at < 400) {
      lastTap.current = { id: '', at: 0 };
      if (busy === null) void activate(id, name);
      return;
    }
    lastTap.current = { id, at: now };
    setTimeout(() => {
      if (lastTap.current.id === id && lastTap.current.at === now && now - hinted.current > 2500) {
        hinted.current = Date.now();
        showPill(t.plans.tapTwice);
      }
    }, 420);
  }

  return (
    <>
      <Header />
      <main className="screen plans-screen">
        <h1 className="section-h disp">{t.plans.title}</h1>
        {boot.plans.length === 0 ? (
          <p className="hint-text">{t.plans.none}</p>
        ) : (
          <ul className="plan-list">
            {boot.plans.map((p) => (
              <li key={p.id} data-active={p.active} aria-current={p.active ? 'true' : undefined}>
                {/* Two taps on the name make it the plan you train: a button for it took a row on
                    every card for something done once in six weeks. */}
                <b
                  className="disp pl-name"
                  title={p.active ? undefined : t.plans.tapTwice}
                  onPointerUp={() => (p.active ? undefined : tapName(p.id, p.name))}
                >
                  {p.name}
                </b>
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
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="spacer" />
        <div className="pl-new">
          <button type="button" className="btn-line" onClick={() => setEntering(true)}>
            {t.plans.enterCode}
          </button>
          <button type="button" className="btn-line bone" onClick={() => navigate('/plans/new')}>
            <Icon name="plus" /> {t.plans.newPlan}
          </button>
        </div>
      </main>
      {shared && <ShareDialog plan={shared} onClose={() => setSharing(null)} />}
      {entering && <CodeDialog onClose={() => setEntering(false)} />}
    </>
  );
}

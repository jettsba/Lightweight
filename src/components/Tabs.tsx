import { useEffect } from 'react';
import { Link } from '../lib/router';
import { useT } from '../lib/i18n';
import { warmProfile } from '../lib/api';
import { onDrop } from '../lib/cache';
import { Icon } from './Icon';

// Warm the logs page's code while any profile tab is open: it is the one behind a lazy
// import, and fetching it on the tap was half of the grey wait.
const preloadLogs = () => void import('../screens/Logs');

export type ProfileTab = 'profile' | 'body' | 'data' | 'settings';

/** The one nav for everything behind the profile icon. Settings is an icon, not a word:
 *  it is the only tab you open to change something rather than to look at something. */
export function Tabs({ tab }: { tab: ProfileTab }) {
  const t = useT();
  useEffect(preloadLogs, []);
  // The other tabs' data, fetched while this one is read, and again after a save here.
  useEffect(() => {
    warmProfile();
    return onDrop(() => setTimeout(warmProfile));
  }, []);
  return (
    <nav className="tabs" aria-label={t.tabs.label}>
      <Link to="/profile" aria-current={tab === 'profile' ? 'page' : undefined}>
        {t.tabs.profile}
      </Link>
      <Link to="/profile/body" aria-current={tab === 'body' ? 'page' : undefined}>
        {t.tabs.body}
      </Link>
      <Link to="/profile/data" aria-current={tab === 'data' ? 'page' : undefined}>
        {t.tabs.data}
      </Link>
      <Link to="/profile/settings" className="ic-tab" aria-label={t.tabs.settings} aria-current={tab === 'settings' ? 'page' : undefined}>
        <Icon name="settings" />
      </Link>
    </nav>
  );
}

import { Link } from '../lib/router';
import { Icon } from './Icon';

export type ProfileTab = 'profile' | 'body' | 'data' | 'settings';

/** The one nav for everything behind the profile icon. Settings is an icon, not a word:
 *  it is the only tab you open to change something rather than to look at something. */
export function Tabs({ tab }: { tab: ProfileTab }) {
  return (
    <nav className="tabs" aria-label="Profile sections">
      <Link to="/profile" aria-current={tab === 'profile' ? 'page' : undefined}>
        Profile
      </Link>
      <Link to="/profile/body" aria-current={tab === 'body' ? 'page' : undefined}>
        Body
      </Link>
      <Link to="/profile/data" aria-current={tab === 'data' ? 'page' : undefined}>
        Data
      </Link>
      <Link to="/profile/settings" className="ic-tab" aria-label="Settings" aria-current={tab === 'settings' ? 'page' : undefined}>
        <Icon name="settings" />
      </Link>
    </nav>
  );
}

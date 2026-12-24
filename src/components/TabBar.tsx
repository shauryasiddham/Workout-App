import { NavLink } from 'react-router-dom';
import { Icon } from './Icon';

const tabs = [
  { to: '/', label: 'Today', icon: 'today' as const },
  { to: '/goals', label: 'Goals', icon: 'goals' as const },
  { to: '/progress', label: 'Progress', icon: 'progress' as const },
  { to: '/settings', label: 'Settings', icon: 'settings' as const },
];

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Main">
      <div className="tabbar-inner">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => 'tab' + (isActive ? ' active' : '')}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useNav } from '../nav';
import { reduced } from '../motion';
import { Icon } from './Icon';

const tabs = [
  { to: '/', label: 'Today', icon: 'today' as const },
  { to: '/goals', label: 'Goals', icon: 'goals' as const },
  { to: '/progress', label: 'Progress', icon: 'progress' as const },
  { to: '/settings', label: 'Settings', icon: 'settings' as const },
];

export function TabBar() {
  const { pathname } = useLocation();
  const nav = useNav();
  const here = pathname.startsWith('/settings') ? 3 : Math.max(0, tabs.findIndex((t) => t.to === pathname));
  // the marker moves on your tap, before the next page is even built
  const [going, setGoing] = useState<number | null>(null);
  useEffect(() => setGoing(null), [pathname]);
  const at = going ?? here;
  return (
    <nav className="tabbar" aria-label="Main">
      <div className="tabbar-inner">
        <i className="tab-pill" style={{ transform: `translateX(${at * 100}%)` }} aria-hidden="true" />
        {tabs.map((t, i) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.to === '/'}
            className={'tab' + (at === i ? ' active' : '')}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              // tapping the tab you're on takes you back to the top
              if (pathname === t.to) window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
              else {
                setGoing(i);
                requestAnimationFrame(() => setTimeout(() => nav(t.to)));
              }
            }}
          >
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

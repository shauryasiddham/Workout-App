import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { TabBar } from './components/TabBar';
import { Toast } from './components/Toast';
import { useStore } from './store/store';
import { useApplyTheme } from './theme';
import { maybeApplyUpdate, setSafeCheck } from './pwa/updater';
import Today from './screens/Today';
import Workout from './screens/Workout';
import Settings from './screens/Settings';

const Progress = lazy(() => import('./screens/Progress'));
const RoutineEditor = lazy(() => import('./screens/RoutineEditor'));
const ExerciseDetail = lazy(() => import('./screens/ExerciseDetail'));
const Onboarding = lazy(() => import('./screens/Onboarding'));
const Goals = lazy(() => import('./screens/Goals'));
const Morning = lazy(() => import('./screens/Morning'));
const SkillPath = lazy(() => import('./screens/SkillPath'));

export default function App() {
  const ready = useStore((s) => s.ready);
  const loc = useLocation();
  useApplyTheme();

  const fullScreen = loc.pathname.startsWith('/workout') || loc.pathname.startsWith('/routine') || loc.pathname.startsWith('/progress/exercise') ||
    loc.pathname.startsWith('/progress/skill') ||
    loc.pathname.startsWith('/coach') ||
    loc.pathname.startsWith('/morning');

  const path = useRef(loc.pathname);
  path.current = loc.pathname;
  useEffect(() => {
    // Router paths are relative to the base path, so this works on GitHub Pages too.
    setSafeCheck(() => !path.current.startsWith('/workout') && !path.current.startsWith('/morning'));
  }, []);
  useEffect(() => {
    maybeApplyUpdate();
    if (loc.hash) document.getElementById(loc.hash.slice(1))?.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [loc.pathname, loc.hash]);

  if (!ready) return <div className="app" aria-busy="true" />;

  return (
    <div className="app">
      <Suspense fallback={<div className="screen" />}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/workout" element={<Workout />} />
          <Route path="/routine/:id" element={<RoutineEditor />} />
          <Route path="/progress/exercise/:id" element={<ExerciseDetail />} />
          <Route path="/progress/skill/:id" element={<SkillPath />} />
          <Route path="/coach" element={<Onboarding />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/morning" element={<Morning />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {!fullScreen && <TabBar />}
      <Toast withTabs={!fullScreen} />
    </div>
  );
}

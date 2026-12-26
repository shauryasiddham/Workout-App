import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { TabBar } from './components/TabBar';
import { Toast } from './components/Toast';
import { useStore } from './store/store';
import { useApplyTheme } from './theme';
import { maybeApplyUpdate, setSafeCheck } from './pwa/updater';
import Today from './screens/Today';

const LoadProblem = lazy(() => import('./components/LoadProblem').then((m) => ({ default: m.LoadProblem })));
const Workout = lazy(() => import('./screens/Workout'));
const Settings = lazy(() => import('./screens/Settings'));
const PastWorkout = lazy(() => import('./screens/PastWorkout'));
const Progress = lazy(() => import('./screens/Progress'));
const RoutineEditor = lazy(() => import('./screens/RoutineEditor'));
const ExerciseDetail = lazy(() => import('./screens/ExerciseDetail'));
const Onboarding = lazy(() => import('./screens/Onboarding'));
const Goals = lazy(() => import('./screens/Goals'));
const Morning = lazy(() => import('./screens/Morning'));
const Food = lazy(() => import('./screens/Food'));
const Week = lazy(() => import('./screens/Week'));
const SkillPath = lazy(() => import('./screens/SkillPath'));

export default function App() {
  const ready = useStore((s) => s.ready);
  const loadFailed = useStore((s) => s.loadFailed);
  const saveFailed = useStore((s) => s.saveFailed);
  const loc = useLocation();
  useApplyTheme();

  const fullScreen = loc.pathname.startsWith('/workout') || loc.pathname.startsWith('/routine') || loc.pathname.startsWith('/progress/exercise') ||
    loc.pathname.startsWith('/progress/workout') ||
    loc.pathname.startsWith('/progress/skill') ||
    loc.pathname.startsWith('/coach') ||
    loc.pathname.startsWith('/food') ||
    loc.pathname.startsWith('/week') ||
    loc.pathname.startsWith('/morning');

  const path = useRef(loc.pathname);
  path.current = loc.pathname;
  useEffect(() => {
    // Router paths are relative to the base path, so this works on GitHub Pages too.
    setSafeCheck(() => !path.current.startsWith('/workout') && !path.current.startsWith('/morning') && !document.querySelector('[role="dialog"]'));
  }, []);
  useEffect(() => {
    maybeApplyUpdate();
    if (!loc.hash) {
      window.scrollTo(0, 0);
      return;
    }
    // lazy screens render a moment later: wait for the target to appear
    let tries = 0;
    let raf = 0;
    const seek = () => {
      const el = document.getElementById(loc.hash.slice(1));
      if (el) el.scrollIntoView({ block: 'start' });
      else if (tries++ < 60) raf = requestAnimationFrame(seek);
    };
    seek();
    return () => cancelAnimationFrame(raf);
  }, [loc.pathname, loc.hash]);
  useEffect(() => {
    // warm up the screens you're likely to open next, once the app is idle
    const warm = () => {
      void import('./screens/Workout');
      void import('./screens/Settings');
      void import('./screens/Progress');
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(warm);
    else setTimeout(warm, 1500);
  }, []);

  if (loadFailed)
    return (
      <div className="app">
        <Suspense fallback={null}>
          <LoadProblem onFixed={() => useStore.setState({ loadFailed: false })} />
        </Suspense>
      </div>
    );
  if (!ready) return <div className="app" aria-busy="true" />;

  return (
    <div className="app">
      {saveFailed && (
        <div className="save-warning" role="alert">
          Your last change isn’t saved yet. Keep the app open while it tries again, and free up some phone storage if this stays.
        </div>
      )}
      <Suspense fallback={<div className="screen" />}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/:page" element={<Settings />} />
          <Route path="/progress/workout/:id" element={<PastWorkout />} />
          <Route path="/workout" element={<Workout />} />
          <Route path="/routine/:id" element={<RoutineEditor />} />
          <Route path="/progress/exercise/:id" element={<ExerciseDetail />} />
          <Route path="/progress/skill/:id" element={<SkillPath />} />
          <Route path="/coach" element={<Onboarding />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/morning" element={<Morning />} />
          <Route path="/food" element={<Food />} />
          <Route path="/week/:key" element={<Week />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {!fullScreen && <TabBar />}
      <Toast withTabs={!fullScreen} />
    </div>
  );
}

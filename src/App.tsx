import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { TabBar } from './components/TabBar';
import { useClaude } from './claude';
import { Toast } from './components/Toast';
import { usePeople } from './store/people';
import { useStore } from './store/store';
import { useApplyTheme } from './theme';
import { initFrames } from './frames';
import { initWakeLock } from './wakeLock';
import { maybeApplyUpdate, setSafeCheck } from './pwa/updater';
import Today from './screens/Today';
import { arrive, hasTabs, isForeign } from './nav';
import { ExerciseDetail, Food, Goals, Morning, MusclePage, Onboarding, PastWorkout, Progress, RoutineEditor, Settings, SkillPath, keepReady, warmAll, Week, Workout } from './screens';

const CoachChanges = lazy(() => import('./components/CoachChanges').then((m) => ({ default: m.CoachChanges })));
const LoadProblem = lazy(() => import('./components/LoadProblem').then((m) => ({ default: m.LoadProblem })));

export default function App() {
  const ready = useStore((s) => s.ready);
  const loadFailed = useStore((s) => s.loadFailed);
  const saveFailed = useStore((s) => s.saveFailed);
  const fromClaude = useClaude((s) => !!(s.changes || s.note));
  const person = usePeople((s) => s.current);
  const loc = useLocation();
  useApplyTheme();

  const fullScreen = !hasTabs(loc.pathname);
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (ready) arrive(loc, type, person);
  }, [loc.key, ready, person]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => initWakeLock(), []);
  useEffect(() => initFrames(), []);

  const path = useRef(loc.pathname);
  path.current = loc.pathname;
  useEffect(() => {
    // Router paths are relative to the base path, so this works on GitHub Pages too.
    setSafeCheck(() => !path.current.startsWith('/workout') && !path.current.startsWith('/morning') && !document.querySelector('[role="dialog"]'));
  }, []);
  useEffect(() => {
    maybeApplyUpdate();
    if (!loc.hash) return;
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
    const warm = () => void warmAll().then(keepReady);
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
  if (ready && isForeign(loc.pathname, type, person)) return <Navigate to="/" replace />;
  if (!ready) return <div className="app" aria-busy="true" />;

  return (
    <div className="app">
      {saveFailed && (
        <div className="save-warning" role="alert">
          Your last change isn’t saved yet. Keep the app open while it tries again, and free up some phone storage if this stays.
        </div>
      )}
      <Fragment key={person}>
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
          <Route path="/muscle/:id" element={<MusclePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      </Fragment>
      {!fullScreen && <TabBar />}
      {fromClaude && (
        <Suspense fallback={null}>
          <CoachChanges />
        </Suspense>
      )}
      <Toast withTabs={!fullScreen} />
    </div>
  );
}

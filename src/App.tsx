import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, HashRouter, Navigate, Routes, Route } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Layout } from './Layout';

const Home = lazy(() => import('./pages/Home').then((module) => ({ default: module.Home })));
const Studio = lazy(() => import('./pages/Studio').then((module) => ({ default: module.Studio })));
const Catalogue = lazy(() => import('./pages/Works/Catalogue').then((module) => ({ default: module.Catalogue })));
const ProjectDetail = lazy(() => import('./pages/Works/ProjectDetail').then((module) => ({ default: module.ProjectDetail })));
const Documentation = lazy(() => import('./pages/Documentation').then((module) => ({ default: module.Documentation })));
const Router = import.meta.env.BASE_URL === '/' ? BrowserRouter : HashRouter;

// Authentic 5x5 Minecraft Java ChunkStatus loading emblem (white core + green/blue/grey fringe)
const FALLBACK_CHUNK_ROWS: readonly (readonly string[])[] = [
  ['#999999', '#31517d', '#22ab22', '#31517d', '#999999'],
  ['#31517d', '#22ab22', '#ffffff', '#22ab22', '#31517d'],
  ['#22ab22', '#ffffff', '#ffffff', '#ffffff', '#22ab22'],
  ['#31517d', '#22ab22', '#ffffff', '#22ab22', '#31517d'],
  ['#999999', '#31517d', '#22ab22', '#31517d', '#999999'],
];

function RoutePage({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Suspense
      fallback={(
        <div role="status" className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 pt-28 pb-24">
          <div aria-hidden="true" className="grid grid-cols-5 bg-black/80 p-1.5 border border-line shadow-md">
            {FALLBACK_CHUNK_ROWS.flatMap((row, r) =>
              row.map((color, c) => {
                const dist = Math.max(Math.abs(r - 2), Math.abs(c - 2));
                return (
                  <span
                    key={`${r}-${c}`}
                    className="chunk-fallback-cell block h-2.5 w-2.5"
                    style={{ backgroundColor: color, animationDelay: `${dist * 140}ms` }}
                  />
                );
              }),
            )}
          </div>
          <span className="font-mono text-xs tracking-wider text-content-muted">{t('project.loading')}</span>
        </div>
      )}
    >
      {children}
    </Suspense>
  );
}

function App() {
  return (
    <Router useTransitions={false}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<RoutePage><Home /></RoutePage>} />
          <Route path="studio" element={<RoutePage><Studio /></RoutePage>} />
          <Route path="docs" element={<RoutePage><Documentation /></RoutePage>} />
          <Route path="docs/:slug" element={<RoutePage><Documentation /></RoutePage>} />
          <Route path="works" element={<RoutePage><Catalogue /></RoutePage>} />
          <Route path="works/maps" element={<Navigate to="/works?type=bedrock" replace />} />
          <Route path="works/mods" element={<Navigate to="/works?type=mods" replace />} />
          <Route path="works/tools" element={<Navigate to="/works?type=tools" replace />} />
          <Route path="works/:slug" element={<RoutePage><ProjectDetail /></RoutePage>} />
          <Route path="contact" element={<Navigate to="/studio#contact" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;

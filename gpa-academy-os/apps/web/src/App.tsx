import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Shell } from './components/shell';
import { Spinner } from './components/ui';
import { useAuth } from './lib/auth';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { PathPage } from './pages/PathPage';
import { CohortPage, EvaluationsPage, LaboratoryPage, LibraryPage, ProgressPage, TechniquePage, UnderDevelopmentPage } from './pages/StudyPages';

// Three.js solo se descarga al abrir un simulador.
const SimulatorPage = lazy(() => import('./pages/SimulatorPage'));

function Protected() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="p-10"><Spinner /></div>;
  if (!user) return <Navigate to="/entrar" replace state={{ from: loc.pathname + loc.search }} />;
  return <Shell />;
}

function StaffOnly() {
  const { user } = useAuth();
  return user && (user.role === 'instructor' || user.role === 'admin') ? <Outlet /> : <Navigate to="/app" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/app" replace />} />
      <Route path="/entrar" element={<LoginPage />} />
      <Route path="/registro" element={<RegisterPage />} />
      <Route path="/app" element={<Protected />}>
        <Route index element={<DashboardPage />} />
        <Route path="ruta" element={<PathPage />} />
        <Route path="anatomia" element={<UnderDevelopmentPage title="Anatomía 3D" what="Un visor anatómico con capas (piel, fascia, músculo, vasos, nervios) para estudiar la región antes de operar." covers="Hoy el laboratorio trabaja sobre una figura plana de práctica; no hay modelos anatómicos." />} />
        <Route path="tecnicas" element={<LibraryPage />} />
        <Route path="tecnicas/:id" element={<TechniquePage />} />
        <Route path="instrumentos" element={<UnderDevelopmentPage title="Instrumental quirúrgico" what="Un catálogo visual del instrumental con su uso, sus partes y la forma correcta de sujetarlo." />} />
        <Route path="laboratorio" element={<LaboratoryPage />} />
        <Route path="laboratorio/:id" element={<Suspense fallback={<Spinner label="Cargando el simulador…" />}><SimulatorPage /></Suspense>} />
        <Route path="animaciones" element={<UnderDevelopmentPage title="Animaciones" what="Secuencias animadas de cada procedimiento, reproducibles paso a paso." covers="Las animaciones que sí existen hoy son las del laboratorio: incisión y transferencia del colgajo, y recorrido de la aguja." />} />
        <Route path="evaluaciones" element={<EvaluationsPage />} />
        <Route path="progreso" element={<ProgressPage />} />
        <Route element={<StaffOnly />}><Route path="cohorte" element={<CohortPage />} /></Route>
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}

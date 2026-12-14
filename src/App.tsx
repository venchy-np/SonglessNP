import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { TopBar } from './components/layout/TopBar.tsx';
import { HowToPlayModal } from './components/modals/HowToPlayModal.tsx';
import { ProfileModal } from './components/modals/ProfileModal.tsx';
import { SonglessProvider } from './context/SonglessContext.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LeaderboardPage } from './pages/LeaderboardPage.tsx';
import { PartyPage } from './pages/PartyPage.tsx';
import { UnlimitedPage } from './pages/UnlimitedPage.tsx';

export default function App() {
  return (
    <ErrorBoundary>
      <SonglessProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <div className="min-h-dvh bg-[#0E120F] text-[#EDF2EE] flex flex-col overflow-x-clip">
            <TopBar />
            <div className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/daily" element={<HomePage />} />
                <Route path="/unlimited" element={<UnlimitedPage />} />
                <Route path="/party" element={<PartyPage />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
            <HowToPlayModal />
            <ProfileModal />
          </div>
        </BrowserRouter>
      </SonglessProvider>
    </ErrorBoundary>
  );
}

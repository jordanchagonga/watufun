import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import HighScoresPage from './HighScoresPage.tsx';
import CreditsPage from './CreditsPage.tsx';
import { ControlPanel, HostHome } from './host/HostApp.tsx';
import PlayerApp from './player/PlayerApp.tsx';
import ScreenApp from './screen/ScreenApp.tsx';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PlayerApp />} />
        <Route path="/join" element={<PlayerApp />} />
        <Route path="/host" element={<HostHome />} />
        <Route path="/host/:code" element={<ControlPanel />} />
        <Route path="/screen/:code" element={<ScreenApp />} />
        <Route path="/highscores" element={<HighScoresPage />} />
        <Route path="/credits" element={<CreditsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

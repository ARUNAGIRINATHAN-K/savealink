import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { LibraryProvider } from './hooks/useLibrary';
import { ToastProvider } from './hooks/useToast';
import { AllSaved } from './pages/AllSaved';
import { Collections } from './pages/Collections';
import { Dashboard } from './pages/Dashboard';
import { Favorites } from './pages/Favorites';
import { Images } from './pages/Images';
import { Links } from './pages/Links';
import { RecentlyAdded } from './pages/RecentlyAdded';
import { Settings } from './pages/Settings';
import { Trash } from './pages/Trash';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <LibraryProvider>
          <BrowserRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/all" element={<AllSaved />} />
                <Route path="/links" element={<Links />} />
                <Route path="/images" element={<Images />} />
                <Route path="/collections" element={<Collections />} />
                <Route path="/collections/:id" element={<Collections />} />
                <Route path="/favorites" element={<Favorites />} />
                <Route path="/recent" element={<RecentlyAdded />} />
                <Route path="/trash" element={<Trash />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppShell>
          </BrowserRouter>
        </LibraryProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

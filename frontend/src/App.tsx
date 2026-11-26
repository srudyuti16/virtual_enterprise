import React, { useEffect } from 'react';
import { useAuthStore } from './stores/useAuthStore';
import { AuthView } from './components/auth/AuthView';
import { FounderDashboard } from './components/dashboard/FounderDashboard';
import { ToastContainer } from './components/ui';
import { Activity } from 'lucide-react';

export const App: React.FC = () => {
  const { token, isLoading, initialize } = useAuthStore();

  useEffect(() => {
    initialize();

    const handleUnauthorized = () => {
      useAuthStore.getState().logout();
    };

    window.addEventListener('veos_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('veos_unauthorized', handleUnauthorized);
  }, [initialize]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center text-slate-600 gap-3">
        <Activity className="w-6 h-6 text-indigo-600 animate-spin" />
        <span className="text-xs font-mono tracking-wider uppercase font-semibold text-slate-700">
          Loading Virtual Enterprise OS...
        </span>
      </div>
    );
  }

  return (
    <>
      {token ? <FounderDashboard /> : <AuthView />}
      <ToastContainer />
    </>
  );
};

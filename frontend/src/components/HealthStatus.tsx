import React, { useEffect, useState, useCallback } from 'react';
import { fetchHealthCheck, HealthCheckResponse } from '../api/health';
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw, Database, Server, Activity } from 'lucide-react';

export const HealthStatus: React.FC = () => {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealthCheck();
      setHealth(data);
      setLastChecked(new Date());
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to reach backend API');
      }
      setHealth(null);
      setLastChecked(new Date());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    // Poll every 10 seconds for real-time status reflection
    const interval = setInterval(checkHealth, 10000);
    return () => clearInterval(interval);
  }, [checkHealth]);

  const getStatusBadge = () => {
    if (loading && !health) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 animate-pulse">
          <Activity className="w-3.5 h-3.5 animate-spin" />
          Probing Backend...
        </span>
      );
    }

    if (error || !health) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3.5 h-3.5" />
          Backend Unreachable
        </span>
      );
    }

    if (health.status === 'healthy') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5" />
          System Operational
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <AlertTriangle className="w-3.5 h-3.5" />
        System Degraded
      </span>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Server className="w-5 h-5 text-blue-600" />
            Backend Connectivity Status
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Real-time health verification for FastAPI, PostgreSQL, and network transport.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {getStatusBadge()}
          <button
            onClick={checkHealth}
            disabled={loading}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors border border-slate-200 disabled:opacity-50"
            title="Refresh connectivity probe"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
        {/* API Server Card */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">FastAPI Core</span>
            <span className={`w-2 h-2 rounded-full ${health ? 'bg-emerald-500' : 'bg-rose-500'}`} />
          </div>
          <div className="text-base font-bold text-slate-900">
            {health ? `${health.app} v${health.version}` : 'Offline'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Env: <span className="text-slate-700 font-mono font-medium">{health?.environment || 'N/A'}</span>
          </div>
        </div>

        {/* Database Card */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-blue-600" />
              PostgreSQL
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                health?.database.status === 'connected' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
          </div>
          <div className="text-base font-bold text-slate-900">
            {health?.database.status === 'connected' ? 'Connected (Pool Active)' : 'Disconnected'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Probe Latency:{' '}
            <span className="text-slate-700 font-mono font-medium">
              {health?.database.latency_ms !== undefined ? `${health.database.latency_ms} ms` : 'N/A'}
            </span>
          </div>
        </div>

        {/* Transport & Latency Card */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Telemetry</span>
            <span className="text-[10px] text-slate-500 font-mono">
              {lastChecked ? lastChecked.toLocaleTimeString() : 'Never'}
            </span>
          </div>
          <div className="text-base font-bold text-slate-900">
            Endpoint: <span className="font-mono text-xs text-blue-600 font-medium">/api/health</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Status Code: <span className="text-emerald-700 font-mono font-semibold">{health ? '200 OK' : error ? 'Network Error' : 'Pending'}</span>
          </div>
        </div>
      </div>

      {/* Diagnostics / Error Callout if any */}
      {(error || health?.database.error) && (
        <div className="mt-4 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono">
          <span className="font-semibold text-rose-900">Diagnostics: </span>
          {error || health?.database.error}
        </div>
      )}
    </div>
  );
};

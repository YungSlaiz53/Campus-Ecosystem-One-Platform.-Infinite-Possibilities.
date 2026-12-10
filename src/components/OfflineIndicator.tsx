import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { getPendingSyncCount, processSyncQueue } from '../services/db';

interface OfflineIndicatorProps {
  onSyncComplete?: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ onSyncComplete }) => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const refreshQueueCount = async () => {
    try {
      const count = await getPendingSyncCount();
      setPendingCount(count);
    } catch {
      // ignore
    }
  };

  const triggerSync = async () => {
    if (!navigator.onLine || isSyncing) return;
    setIsSyncing(true);
    try {
      await processSyncQueue();
      await refreshQueueCount();
      onSyncComplete?.();
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    refreshQueueCount();
    const timer = setInterval(refreshQueueCount, 10000);

    const handleOnline = () => {
      setIsOnline(true);
      triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline && pendingCount === 0) {
    return (
      <span
        className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#141821] border border-[#2A2E35] text-xs text-[#9CA3AF] whitespace-nowrap shrink-0"
        title="Network connected and offline changes synchronized"
      >
        <Wifi className="w-3.5 h-3.5 text-emerald-400" />
        Synced
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={triggerSync}
      disabled={!isOnline || isSyncing}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
        !isOnline
          ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          : 'bg-[#141821] border-[#F5C518]/30 text-[#F5C518] hover:bg-[#1E2330] cursor-pointer'
      }`}
      title={
        !isOnline
          ? 'Offline mode active — edits are queued in IndexedDB and will sync automatically when online'
          : `${pendingCount} queued offline change(s) — click to sync now`
      }
    >
      {!isOnline ? (
        <WifiOff className="w-3.5 h-3.5" />
      ) : (
        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
      )}
      <span>
        {!isOnline
          ? `Offline${pendingCount > 0 ? ` (${pendingCount} queued)` : ''}`
          : `Sync ${pendingCount}`}
      </span>
    </button>
  );
};

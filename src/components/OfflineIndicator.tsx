import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg border border-[#3B2618]/20 bg-[#2E1E14] px-3.5 py-2 text-xs font-medium text-[#FAF6EE] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#E8C88E]" aria-hidden="true" />
      <span>Offline mode — local play ready</span>
    </div>
  );
};

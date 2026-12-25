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
      className="dojo-card fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
      <span>Offline mode — local play ready</span>
    </div>
  );
};

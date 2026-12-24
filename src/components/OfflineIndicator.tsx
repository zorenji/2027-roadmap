import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2.5 rounded-lg bg-[#FFFBEB] dark:bg-[#1E1B10] border border-[#F59E0B]/40 px-3.5 py-2 text-xs font-medium text-[#92400E] dark:text-[#FCD34D]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — changes save locally and sync when you reconnect.</span>
    </div>
  );
}

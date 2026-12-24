import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/40 border border-[#BFDBFE] dark:border-[#1D4ED8]/40 rounded-lg transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install for offline use</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/40 border border-[#BFDBFE] dark:border-[#1D4ED8]/40 rounded-lg transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install on iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 dark:bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl bg-white dark:bg-[#111827] border border-[#E4E7EC] dark:border-[#1E293B] p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                >
                  Install Horizon 2027
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#334155] dark:text-[#CBD5E1]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#64748B] mt-0.5 tabular-nums">1.</span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Tap the <Share className="w-3.5 h-3.5 inline text-[#1D4ED8] dark:text-[#60A5FA]" />{' '}
                    <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Share</strong> button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#64748B] mt-0.5 tabular-nums">2.</span>
                  <span>
                    Scroll down and tap{' '}
                    <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      Add to Home Screen
                    </strong>
                    .
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0F172A] dark:bg-[#1D4ED8] hover:opacity-90 py-2 text-sm font-medium text-white transition-opacity cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

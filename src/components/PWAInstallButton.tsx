import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#3B2618]/20 bg-[#FBF7F0] px-3 py-1.5 text-xs font-medium text-[#2A1B12] transition-colors hover:bg-[#EFE7DA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#3B2618]/20 bg-[#FBF7F0] px-3 py-1.5 text-xs font-medium text-[#2A1B12] transition-colors hover:bg-[#EFE7DA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          <Share className="h-3.5 w-3.5" aria-hidden="true" />
          Install App
        </button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          labelledBy="ios-install-title"
          className="w-full max-w-sm"
        >
          <div className="w-full rounded-xl border border-[#3B2618]/15 bg-[#FAF6EE] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h1 id="ios-install-title" className="text-lg font-semibold text-[#23160E]">
                Install on iPhone or iPad
              </h1>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="rounded-md p-1 text-[#6B5748] hover:bg-[#EAE2D3] hover:text-[#23160E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#4E3B2E]">
              <li>1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
              <li>2. Scroll down and select <strong>Add to Home Screen</strong>.</li>
              <li>3. Tap <strong>Add</strong> to play offline anytime.</li>
            </ol>
            <button
              type="button"
              autoFocus
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#2E1E14] py-2.5 text-sm font-medium text-[#FAF6EE] transition-colors hover:bg-[#3F2A1D]"
            >
              Done
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
};

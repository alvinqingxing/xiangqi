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
        className="dojo-btn-accent inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)]"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="dojo-btn-accent inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)]"
        >
          <Share className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Install App</span>
        </button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          labelledBy="ios-install-title"
          className="max-w-sm"
        >
          <div className="dojo-card w-full rounded-2xl p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h1
                id="ios-install-title"
                className="text-lg font-semibold text-[var(--text-primary)]"
              >
                Install on iPhone or iPad
              </h1>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              <li>
                1. Tap the <strong className="text-[var(--text-primary)]">Share</strong> icon in
                Safari&apos;s toolbar.
              </li>
              <li>
                2. Scroll down and select{' '}
                <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
              </li>
              <li>
                3. Tap <strong className="text-[var(--text-primary)]">Add</strong> to play offline
                anytime.
              </li>
            </ol>
            <button
              type="button"
              autoFocus
              onClick={() => setShowIOSGuide(false)}
              className="dojo-btn-accent mt-5 w-full rounded-lg py-2.5 text-sm font-medium"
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

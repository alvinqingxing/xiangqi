import React, { useEffect, useState } from 'react';
import { Check, Copy, Upload, X } from 'lucide-react';
import { FEN_PRESETS, parseFen } from '../game/fen';
import { Board, Side } from '../game/types';
import { Modal } from './Modal';

interface FenModalProps {
  open: boolean;
  currentFen: string;
  onLoadPosition: (board: Board, turn: Side, halfMoveClock: number) => void;
  onClose: () => void;
}

export const FenModal: React.FC<FenModalProps> = ({
  open,
  currentFen,
  onLoadPosition,
  onClose,
}) => {
  const [fenInput, setFenInput] = useState(currentFen);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setFenInput(currentFen);
      setError(null);
      setCopied(false);
    }
  }, [open, currentFen]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentFen);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy automatically — select the FEN text and press Ctrl+C.');
    }
  };

  const handleLoad = (fenToLoad: string) => {
    const parsed = parseFen(fenToLoad);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onLoadPosition(parsed.board, parsed.turn, parsed.halfMoveClock);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy="fen-modal-title" className="w-full max-w-xl">
      <div className="max-h-[86dvh] w-full overflow-y-auto rounded-xl border border-[#3B2618]/15 bg-[#FAF6EE] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#3B2618]/12 pb-4">
          <div>
            <h1
              id="fen-modal-title"
              className="text-xl font-semibold text-[#23160E]"
              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
            >
              FEN Import &amp; Export
            </h1>
            <p className="mt-1 text-xs text-[#6B5748]">
              Copy the current board position or load any standard UCCI / WXF Xiangqi FEN.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close FEN dialog"
            className="rounded-md p-1.5 text-[#6B5748] hover:bg-[#EAE2D3] hover:text-[#23160E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Current Position Export */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="current-fen-field" className="text-xs font-semibold text-[#23160E]">
                Current position FEN
              </label>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3B2618]/18 bg-[#F4EEE2] px-2.5 py-1 text-xs font-medium text-[#2E1E14] transition-colors hover:bg-[#EAE1D0]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span className="text-[#0F766E]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy FEN</span>
                  </>
                )}
              </button>
            </div>
            <input
              id="current-fen-field"
              type="text"
              readOnly
              value={currentFen}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-1.5 w-full rounded-lg border border-[#3B2618]/15 bg-[#EFE8DA] px-3 py-2 font-mono text-xs text-[#23160E] focus:outline-2 focus:outline-[#0F766E]"
            />
          </div>

          {/* Import FEN */}
          <div>
            <label htmlFor="import-fen-field" className="block text-xs font-semibold text-[#23160E]">
              Load custom FEN
            </label>
            <textarea
              id="import-fen-field"
              rows={2}
              value={fenInput}
              onChange={(e) => {
                setFenInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1"
              className="mt-1.5 w-full resize-none rounded-lg border border-[#3B2618]/20 bg-white px-3 py-2 font-mono text-xs text-[#23160E] focus:outline-2 focus:outline-[#0F766E]"
            />
            {error && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#9E1B1B]">
                {error}
              </p>
            )}
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => handleLoad(fenInput)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-[#FAF6EE] transition-colors hover:bg-[#0D635D]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Load Position</span>
              </button>
            </div>
          </div>

          {/* Study Presets */}
          <div className="border-t border-[#3B2618]/12 pt-4">
            <div className="text-xs font-semibold text-[#23160E]">Study presets</div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FEN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoad(preset.fen)}
                  className="flex flex-col rounded-lg border border-[#3B2618]/15 bg-[#F4EEE2] p-3 text-left transition-colors hover:border-[#0F766E]/40 hover:bg-[#EAE1D0]"
                >
                  <span className="text-xs font-semibold text-[#23160E]">{preset.name}</span>
                  <span className="mt-0.5 text-[11px] leading-snug text-[#5E4B3C]">
                    {preset.description}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};

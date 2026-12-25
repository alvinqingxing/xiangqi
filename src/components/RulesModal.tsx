import React from 'react';
import { X } from 'lucide-react';
import { PIECE_HANZI, PIECE_NAME } from '../game/xiangqi';
import { PieceType } from '../game/types';
import { Modal } from './Modal';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const PIECE_RULES: Array<{ type: PieceType; summary: string }> = [
  {
    type: 'general',
    summary:
      'Moves 1 step horizontally or vertically inside the 3×3 palace. The two generals may never face each other on the same open file.',
  },
  {
    type: 'advisor',
    summary: 'Moves 1 step diagonally inside the 3×3 palace to protect the general.',
  },
  {
    type: 'elephant',
    summary:
      'Moves exactly 2 steps diagonally. Cannot cross the river and is blocked if a piece occupies the midpoint square.',
  },
  {
    type: 'horse',
    summary:
      'Moves 1 orthogonal step then 1 diagonal step outward. Blocked if a piece stands adjacent in the first orthogonal step.',
  },
  {
    type: 'chariot',
    summary: 'Moves any number of unobstructed squares horizontally or vertically, capturing the first enemy piece.',
  },
  {
    type: 'cannon',
    summary:
      'Moves like a chariot when not capturing. To capture, it must jump over exactly one intervening piece (screen).',
  },
  {
    type: 'soldier',
    summary:
      'Moves 1 step forward. After crossing the river, it may also move 1 step sideways left or right. Never retreats.',
  },
];

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  return (
    <Modal open={open} onClose={onClose} labelledBy="rules-modal-title" className="max-w-xl">
      <div className="dojo-card max-h-[86dvh] w-full overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <h1
              id="rules-modal-title"
              className="text-xl font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
            >
              How to Play Xiangqi
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Red moves first. Win by checkmate, stalemate, or opponent perpetual check (長將).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
          {PIECE_RULES.map(({ type, summary }) => (
            <li key={type} className="flex items-start gap-4 py-3.5">
              <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#9E1B1B]/50 bg-[#F4E6CA] text-lg font-bold text-[#9E1B1B] shadow-sm"
                  style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                >
                  {PIECE_HANZI.red[type]}
                </span>
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#1E1A17]/50 bg-[#F4E6CA] text-lg font-bold text-[#1E1A17] shadow-sm"
                  style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                >
                  {PIECE_HANZI.black[type]}
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {PIECE_NAME[type]}
                </div>
                <p className="mt-0.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {summary}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="font-semibold text-[var(--text-primary)]">Controls:</strong> Click
            or drag pieces to move. Press{' '}
            <kbd className="rounded border border-[var(--border-control)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
              H
            </kbd>{' '}
            for Hint,{' '}
            <kbd className="rounded border border-[var(--border-control)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
              U
            </kbd>{' '}
            to Undo,{' '}
            <kbd className="rounded border border-[var(--border-control)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
              F
            </kbd>{' '}
            to Flip, and{' '}
            <kbd className="rounded border border-[var(--border-control)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
              ←
            </kbd>
            /
            <kbd className="rounded border border-[var(--border-control)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
              →
            </kbd>{' '}
            to review move history.
          </p>
          <p>
            <strong className="font-semibold text-[var(--text-primary)]">Special rules:</strong> 60
            full moves without a capture ends in a draw. Repeating a position three times is a draw
            unless one side is delivering perpetual check (長將), which forfeits the game.
          </p>
        </div>

        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="dojo-btn-accent mt-5 w-full rounded-lg py-2.5 text-sm font-medium"
        >
          Close Rules
        </button>
      </div>
    </Modal>
  );
};

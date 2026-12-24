import React, { useEffect, useState } from 'react';
import { Bot, Users, X } from 'lucide-react';
import { Difficulty, GameMode, GameStats, Side } from '../game/types';
import { Modal } from './Modal';

interface NewGameModalProps {
  open: boolean;
  initialMode: GameMode;
  initialSide: Side;
  initialDifficulty: Difficulty;
  stats: GameStats;
  onStart: (mode: GameMode, side: Side, difficulty: Difficulty) => void;
  onClose: () => void;
}

const DIFFICULTIES: Array<{ value: Difficulty; label: string; detail: string }> = [
  { value: 'easy', label: 'Easy', detail: 'Depth 2 search with natural variety for relaxed play' },
  { value: 'medium', label: 'Medium', detail: 'Depth 3 alpha-beta search with classical opening book' },
  {
    value: 'hard',
    label: 'Hard',
    detail: 'Iterative deepening up to depth 5 with transposition table & quiescence',
  },
];

export const NewGameModal: React.FC<NewGameModalProps> = ({
  open,
  initialMode,
  initialSide,
  initialDifficulty,
  stats,
  onStart,
  onClose,
}) => {
  const [mode, setMode] = useState<GameMode>(initialMode);
  const [side, setSide] = useState<Side>(initialSide);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setSide(initialSide);
      setDifficulty(initialDifficulty);
    }
  }, [open, initialMode, initialSide, initialDifficulty]);

  return (
    <Modal open={open} onClose={onClose} labelledBy="new-game-title" className="w-full max-w-md">
      <div className="max-h-[86dvh] w-full overflow-y-auto rounded-xl border border-[#3B2618]/15 bg-[#FAF6EE] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#3B2618]/12 pb-4">
          <div>
            <h1
              id="new-game-title"
              className="text-xl font-semibold text-[#23160E]"
              style={{ fontFamily: "'Fraunces', Georgia, serif" }}
            >
              New Game
            </h1>
            <p className="mt-1 text-xs tabular-nums text-[#6B5748]">
              vs. AI record: {stats.wins} wins · {stats.losses} losses · {stats.draws} draws
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new game dialog"
            className="rounded-md p-1.5 text-[#6B5748] hover:bg-[#EAE2D3] hover:text-[#23160E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Game Mode */}
          <div>
            <span className="block text-sm font-medium text-[#23160E]">Game mode</span>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('ai')}
                aria-pressed={mode === 'ai'}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  mode === 'ai'
                    ? 'border-[#2E1E14] bg-[#2E1E14] text-[#FAF6EE]'
                    : 'border-[#3B2618]/18 bg-[#F4EEE2] text-[#3B2618] hover:bg-[#EAE1D0]'
                }`}
              >
                <Bot className="h-4 w-4" aria-hidden="true" />
                <span>vs Computer</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('local')}
                aria-pressed={mode === 'local'}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  mode === 'local'
                    ? 'border-[#2E1E14] bg-[#2E1E14] text-[#FAF6EE]'
                    : 'border-[#3B2618]/18 bg-[#F4EEE2] text-[#3B2618] hover:bg-[#EAE1D0]'
                }`}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>2-Player Local</span>
              </button>
            </div>
          </div>

          {mode === 'ai' ? (
            <>
              <div>
                <span className="block text-sm font-medium text-[#23160E]">Choose your side</span>
                <div className="mt-2 grid grid-cols-2 gap-2.5">
                  {(['red', 'black'] as Side[]).map((option) => {
                    const selected = side === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setSide(option)}
                        aria-pressed={selected}
                        className={`flex items-center justify-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
                          selected
                            ? 'border-[#2E1E14] bg-[#2E1E14] text-[#FAF6EE]'
                            : 'border-[#3B2618]/18 bg-[#F4EEE2] text-[#3B2618] hover:bg-[#EAE1D0]'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full border bg-[#F4E6CA] text-sm font-bold ${
                            option === 'red'
                              ? 'border-[#9E1B1B]/50 text-[#9E1B1B]'
                              : 'border-[#1E1A17]/50 text-[#1E1A17]'
                          }`}
                          style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                        >
                          {option === 'red' ? '帥' : '將'}
                        </span>
                        <span>{option === 'red' ? 'Red (First)' : 'Black (Second)'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-[#23160E]">Computer strength</span>
                <div className="mt-2 space-y-2">
                  {DIFFICULTIES.map((item) => {
                    const selected = difficulty === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setDifficulty(item.value)}
                        aria-pressed={selected}
                        className={`flex w-full flex-col rounded-lg border px-4 py-2.5 text-left transition-colors ${
                          selected
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#113D3A]'
                            : 'border-[#3B2618]/15 bg-[#F4EEE2] text-[#2E1E14] hover:bg-[#EAE1D0]'
                        }`}
                      >
                        <span className="text-sm font-semibold">{item.label}</span>
                        <span className="mt-0.5 text-xs text-[#5E4B3C]">{item.detail}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-[#3B2618]/15 bg-[#F4EEE2] p-4 text-sm leading-relaxed text-[#4E3B2E]">
              <strong className="font-semibold text-[#23160E]">Pass &amp; Play mode:</strong> Red and Black take turns
              on the same board. Both sides can use Undo, Flip, Hints, and Move History review.
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-[#3B2618]/18 bg-[#F4EEE2] py-2.5 text-sm font-medium text-[#3B2618] transition-colors hover:bg-[#EAE1D0]"
          >
            Cancel
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => onStart(mode, side, difficulty)}
            className="flex-1 rounded-lg bg-[#9E1B1B] py-2.5 text-sm font-medium text-[#FAF6EE] transition-colors hover:bg-[#841616]"
          >
            Start Game
          </button>
        </div>
      </div>
    </Modal>
  );
};

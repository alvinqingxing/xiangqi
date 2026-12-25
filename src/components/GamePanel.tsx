import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import {
  Difficulty,
  GameMode,
  GameResult,
  GameSettings,
  GameStats,
  MoveRecord,
  Piece,
  Side,
} from '../game/types';
import { PIECE_HANZI, PIECE_NAME } from '../game/xiangqi';

interface GamePanelProps {
  gameMode: GameMode;
  turn: Side;
  playerSide: Side;
  isComputerThinking: boolean;
  gameResult: GameResult;
  capturedByRed: Piece[];
  capturedByBlack: Piece[];
  history: MoveRecord[];
  viewPly: number | null;
  totalPlies: number;
  hintActive: boolean;
  hintLoading: boolean;
  canUndo: boolean;
  settings: GameSettings;
  stats: GameStats;
  onHintToggle: () => void;
  onUndo: () => void;
  onFlip: () => void;
  onResign: () => void;
  onStartNewGame: (mode: GameMode, side: Side, difficulty: Difficulty) => void;
  onOpenRules: () => void;
  onOpenFen: () => void;
  onSelectPly: (ply: number | null) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onToggleSubLabels: () => void;
  onToggleLegalMoves: () => void;
  onToggleNotation: () => void;
}

export const GamePanel: React.FC<GamePanelProps> = ({
  gameMode,
  turn,
  playerSide,
  isComputerThinking,
  gameResult,
  capturedByRed,
  capturedByBlack,
  history,
  viewPly,
  totalPlies,
  hintActive,
  hintLoading,
  canUndo,
  settings,
  stats,
  onHintToggle,
  onUndo,
  onFlip,
  onResign,
  onStartNewGame,
  onOpenRules,
  onOpenFen,
  onSelectPly,
  onDifficultyChange,
  onToggleSubLabels,
  onToggleLegalMoves,
  onToggleNotation,
}) => {
  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const [setupMode, setSetupMode] = useState<GameMode>(gameMode);
  const [setupDifficulty, setSetupDifficulty] = useState<Difficulty>(settings.difficulty);
  const [setupSide, setSetupSide] = useState<Side>(playerSide);

  useEffect(() => {
    setSetupMode(gameMode);
  }, [gameMode]);

  useEffect(() => {
    setSetupDifficulty(settings.difficulty);
  }, [settings.difficulty]);

  useEffect(() => {
    setSetupSide(playerSide);
  }, [playerSide]);

  const isReviewing = viewPly !== null && viewPly < totalPlies;
  const activePly = viewPly ?? totalPlies;

  const isPlaying = gameResult.status === 'playing';
  const isHumanTurn =
    isPlaying &&
    !isReviewing &&
    !isComputerThinking &&
    (gameMode === 'local' || turn === playerSide);

  // Auto-scroll move log to latest move when live
  useEffect(() => {
    if (isReviewing) return;
    const container = historyScrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [history.length, isReviewing]);

  // Build numbered move pairs for Move Log table (each entry tracks its 1-indexed ply)
  const movePairs: Array<{
    num: number;
    red?: { record: MoveRecord; ply: number };
    black?: { record: MoveRecord; ply: number };
  }> = [];
  for (let i = 0; i < history.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      red: { record: history[i], ply: i + 1 },
      black: history[i + 1] ? { record: history[i + 1], ply: i + 2 } : undefined,
    });
  }

  const formatRecordLabel = (rec: MoveRecord) =>
    settings.notationStyle === 'traditional' && rec.traditionalNotation
      ? rec.traditionalNotation
      : rec.notation;

  const hasCaptures = capturedByRed.length > 0 || capturedByBlack.length > 0;

  return (
    <aside className="flex w-full max-w-[580px] flex-col gap-4 lg:w-[440px] lg:shrink-0">
      {/* Card 1: Game Controls */}
      <section className="dojo-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Game Controls</h2>
          <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
            Move {Math.ceil(activePly / 2)}
          </span>
        </div>

        {/* Action Button Row */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onHintToggle}
            disabled={!isHumanTurn}
            aria-pressed={hintActive}
            className="dojo-btn-accent inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {hintLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{hintLoading ? 'Thinking...' : hintActive ? 'Hide Hint' : 'Hint'}</span>
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="dojo-btn-outline rounded-lg px-3.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45"
          >
            Undo
          </button>

          <button
            type="button"
            onClick={onFlip}
            className="dojo-btn-outline rounded-lg px-3.5 py-2 text-sm font-medium"
          >
            Flip Board
          </button>

          <button
            type="button"
            onClick={onOpenFen}
            className="dojo-btn-outline rounded-lg px-3.5 py-2 text-sm font-medium"
          >
            FEN
          </button>

          {isPlaying ? (
            <button
              type="button"
              onClick={onResign}
              className="dojo-btn-danger rounded-lg px-3.5 py-2 text-sm font-medium"
            >
              Resign
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStartNewGame(setupMode, setupSide, setupDifficulty)}
              className="dojo-btn-danger rounded-lg px-3.5 py-2 text-sm font-medium"
            >
              Play Again
            </button>
          )}
        </div>

        {/* Toggle Switches */}
        <div className="mt-5 space-y-4 border-t border-[var(--border-subtle)] pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-primary)]">
                Show Legal Moves
              </span>
              <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                Highlights valid destination squares when a piece is selected
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.alwaysShowLegalMoves}
              onChange={onToggleLegalMoves}
              className="dojo-switch"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-primary)]">
                Traditional Notation
              </span>
              <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                Displays classical Chinese notation (炮二平五) and board files
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.notationStyle === 'traditional'}
              onChange={onToggleNotation}
              className="dojo-switch"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-primary)]">
                Show Piece Letters
              </span>
              <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                Adds subtle English initials on pieces for quick recognition
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.showSubLabels}
              onChange={onToggleSubLabels}
              className="dojo-switch"
            />
          </label>
        </div>
      </section>

      {/* Card 2: Match Setup */}
      <section className="dojo-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Match Setup</h2>
            {setupMode === 'ai' && (
              <p className="mt-0.5 text-xs tabular-nums text-[var(--text-muted)]">
                Record: {stats.wins}W · {stats.losses}L · {stats.draws}D
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onStartNewGame(setupMode, setupSide, setupDifficulty)}
            className="dojo-btn-outline shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium"
          >
            Start New Game
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="block text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--text-muted)]">
              Mode
            </span>
            <select
              value={setupMode}
              onChange={(e) => setSetupMode(e.target.value as GameMode)}
              className="dojo-select mt-1.5 w-full rounded-lg px-2.5 py-2 text-sm font-medium"
            >
              <option value="ai">vs AI</option>
              <option value="local">2-Player</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--text-muted)]">
              AI Level
            </span>
            <select
              value={setupDifficulty}
              disabled={setupMode === 'local'}
              onChange={(e) => {
                const next = e.target.value as Difficulty;
                setSetupDifficulty(next);
                if (gameMode === 'ai') {
                  onDifficultyChange(next);
                }
              }}
              className="dojo-select mt-1.5 w-full rounded-lg px-2.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--text-muted)]">
              You Play
            </span>
            <select
              value={setupSide}
              disabled={setupMode === 'local'}
              onChange={(e) => setSetupSide(e.target.value as Side)}
              className="dojo-select mt-1.5 w-full rounded-lg px-2.5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45"
            >
              <option value="red">Red (1st)</option>
              <option value="black">Black (2nd)</option>
            </select>
          </label>
        </div>
      </section>

      {/* Card 3: Move Log */}
      <section className="dojo-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Move Log</h2>
          {totalPlies === 0 ? (
            <button
              type="button"
              onClick={onOpenRules}
              className="dojo-btn-outline rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              New to Xiangqi? Rules
            </button>
          ) : (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onSelectPly(0)}
                disabled={activePly === 0}
                aria-label="Jump to initial position"
                className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
              >
                <ChevronFirst className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectPly(Math.max(0, activePly - 1))}
                disabled={activePly === 0}
                aria-label="Previous move"
                className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = activePly + 1;
                  onSelectPly(next >= totalPlies ? null : next);
                }}
                disabled={!isReviewing}
                aria-label="Next move"
                className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectPly(null)}
                disabled={!isReviewing}
                aria-label="Return to live position"
                className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
              >
                <ChevronLast className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div ref={historyScrollRef} className="mt-3 max-h-[210px] overflow-y-auto pr-1">
          {movePairs.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No moves played yet.</p>
          ) : (
            <table className="w-full text-left text-xs tabular-nums">
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {movePairs.map((pair) => (
                  <tr key={pair.num}>
                    <td className="w-8 py-1.5 text-[var(--text-muted)]">{pair.num}.</td>
                    <td className="py-1 pr-1.5">
                      {pair.red && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPly(pair.red!.ply === totalPlies ? null : pair.red!.ply)
                          }
                          className={`w-full rounded-md px-2 py-1 text-left font-medium transition-colors ${
                            activePly === pair.red.ply
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-text)]/35'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          {formatRecordLabel(pair.red.record)}
                        </button>
                      )}
                    </td>
                    <td className="py-1">
                      {pair.black && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPly(pair.black!.ply === totalPlies ? null : pair.black!.ply)
                          }
                          className={`w-full rounded-md px-2 py-1 text-left font-medium transition-colors ${
                            activePly === pair.black.ply
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-text)]/35'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          {formatRecordLabel(pair.black.record)}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {hasCaptures && (
          <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {capturedByRed.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                  Red took
                </span>
                <div className="flex flex-wrap gap-1">
                  {capturedByRed.map((p) => (
                    <span
                      key={p.id}
                      title={PIECE_NAME[p.type]}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-[#1E1A17]/35 bg-[#EFE4CC] text-xs font-bold text-[#1E1A17]"
                      style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                    >
                      {PIECE_HANZI[p.side][p.type]}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {capturedByBlack.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                  Black took
                </span>
                <div className="flex flex-wrap gap-1">
                  {capturedByBlack.map((p) => (
                    <span
                      key={p.id}
                      title={PIECE_NAME[p.type]}
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-[#9E1B1B]/35 bg-[#EFE4CC] text-xs font-bold text-[#9E1B1B]"
                      style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                    >
                      {PIECE_HANZI[p.side][p.type]}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </aside>
  );
};

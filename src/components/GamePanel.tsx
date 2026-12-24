import React, { useEffect, useRef } from 'react';
import {
  ArrowUpDown,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileCode2,
  Flag,
  Languages,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Difficulty,
  GameMode,
  GameResult,
  GameSettings,
  GameStats,
  HintResult,
  MoveRecord,
  Piece,
  Side,
} from '../game/types';
import { PIECE_HANZI, PIECE_NAME, getMaterialScore, squareToCoord } from '../game/xiangqi';
import { formatEvalScore } from '../game/minimax';

interface GamePanelProps {
  gameMode: GameMode;
  turn: Side;
  playerSide: Side;
  isComputerThinking: boolean;
  inCheckSide: Side | null;
  gameResult: GameResult;
  boardMaterial: ReturnType<typeof getMaterialScore>;
  capturedByRed: Piece[];
  capturedByBlack: Piece[];
  history: MoveRecord[];
  viewPly: number | null;
  totalPlies: number;
  hintActive: boolean;
  hintLoading: boolean;
  hintResult: HintResult | null;
  canUndo: boolean;
  settings: GameSettings;
  stats: GameStats;
  onHintToggle: () => void;
  onApplyHint: () => void;
  onUndo: () => void;
  onFlip: () => void;
  onResign: () => void;
  onNewGame: () => void;
  onOpenFen: () => void;
  onSelectPly: (ply: number | null) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onToggleSound: () => void;
  onToggleSubLabels: () => void;
  onToggleLegalMoves: () => void;
  onToggleNotation: () => void;
}

export const GamePanel: React.FC<GamePanelProps> = ({
  gameMode,
  turn,
  playerSide,
  isComputerThinking,
  inCheckSide,
  gameResult,
  boardMaterial,
  capturedByRed,
  capturedByBlack,
  history,
  viewPly,
  totalPlies,
  hintActive,
  hintLoading,
  hintResult,
  canUndo,
  settings,
  stats,
  onHintToggle,
  onApplyHint,
  onUndo,
  onFlip,
  onResign,
  onNewGame,
  onOpenFen,
  onSelectPly,
  onDifficultyChange,
  onToggleSound,
  onToggleSubLabels,
  onToggleLegalMoves,
  onToggleNotation,
}) => {
  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const isReviewing = viewPly !== null && viewPly < totalPlies;
  const activePly = viewPly ?? totalPlies;

  const isPlaying = gameResult.status === 'playing';
  const isHumanTurn =
    isPlaying &&
    !isReviewing &&
    !isComputerThinking &&
    (gameMode === 'local' || turn === playerSide);

  // Auto-scroll move history to the latest move when live
  useEffect(() => {
    if (isReviewing) return;
    const container = historyScrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [history.length, isReviewing]);

  // Compute material / evaluation bar share (Red percentage)
  const evalForBar =
    hintActive && hintResult && !isReviewing
      ? hintResult.redScore
      : boardMaterial.red - boardMaterial.black;
  const clamped = Math.max(-1200, Math.min(1200, evalForBar));
  const redSharePct = 50 + (clamped / 1200) * 42;

  // Build numbered move pairs for Move History table (each entry tracks its 1-indexed ply)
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

  const materialDiff = (boardMaterial.red - boardMaterial.black) / 100;
  const materialLabel =
    Math.abs(materialDiff) < 0.01
      ? 'Equal material'
      : materialDiff > 0
        ? `Red +${materialDiff.toFixed(0)}`
        : `Black +${Math.abs(materialDiff).toFixed(0)}`;

  return (
    <aside className="flex w-full flex-col gap-5 lg:w-[356px] lg:shrink-0">
      {/* Turn status & evaluation summary */}
      <section className="rounded-xl border border-[#3B2618]/12 bg-[#FAF6EE] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-lg font-bold shadow-sm ${
                turn === 'red'
                  ? 'border-[#9E1B1B]/50 bg-[#F4E6CA] text-[#9E1B1B]'
                  : 'border-[#1E1A17]/50 bg-[#F4E6CA] text-[#1E1A17]'
              }`}
              style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
            >
              {turn === 'red' ? '帥' : '將'}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold text-[#23160E]">
                {isReviewing
                  ? `Reviewing ply ${activePly} of ${totalPlies}`
                  : !isPlaying
                    ? gameResult.winner
                      ? `${gameResult.winner === 'red' ? 'Red' : 'Black'} wins`
                      : 'Draw'
                    : isComputerThinking
                      ? 'Computer thinking'
                      : turn === 'red'
                        ? 'Red to move'
                        : 'Black to move'}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6B5748]">
                {isReviewing ? (
                  <button
                    type="button"
                    onClick={() => onSelectPly(null)}
                    className="font-medium text-[#0F766E] underline underline-offset-2 hover:text-[#0B5A54]"
                  >
                    Return to live board
                  </button>
                ) : !isPlaying ? (
                  <span className="truncate">{gameResult.reason}</span>
                ) : (
                  <>
                    <span>
                      {gameMode === 'local'
                        ? '2-Player Local'
                        : turn === playerSide
                          ? 'Your turn'
                          : 'Computer'}
                    </span>
                    {inCheckSide && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#9E1B1B]">In check</span>
                      </>
                    )}
                    {isComputerThinking && (
                      <Loader2 className="h-3 w-3 animate-spin text-[#6B5748]" aria-hidden="true" />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="shrink-0 text-right text-xs tabular-nums text-[#6B5748]">
            <div className="font-medium text-[#2E1E14]">{materialLabel}</div>
            <div className="mt-0.5">Move {Math.floor(activePly / 2) + 1}</div>
          </div>
        </div>

        {/* Clean evaluation balance bar */}
        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#2C2420]">
            <div
              className="h-full bg-[#A82020] transition-[width] duration-300 ease-out"
              style={{ width: `${redSharePct}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-[#6B5748]">
            <span>Red</span>
            <span>
              {hintActive && hintResult && !isReviewing
                ? `Minimax ${formatEvalScore(hintResult.redScore)} (Red perspective)`
                : 'Position balance'}
            </span>
            <span>Black</span>
          </div>
        </div>

        {/* Primary action controls */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onHintToggle}
            disabled={!isHumanTurn}
            aria-pressed={hintActive}
            className={`col-span-2 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] disabled:cursor-not-allowed disabled:opacity-50 ${
              hintActive
                ? 'bg-[#0F766E] text-[#FAF6EE] hover:bg-[#0D635D]'
                : 'bg-[#2E1E14] text-[#FAF6EE] hover:bg-[#412B1E]'
            }`}
          >
            {hintLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {hintLoading
                ? 'Evaluating moves...'
                : hintActive
                  ? 'Hide hint'
                  : 'Hint (minimax best move)'}
            </span>
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B2618]/18 bg-[#F4EEE2] px-3 py-2 text-xs font-medium text-[#2E1E14] transition-colors hover:bg-[#EAE1D0] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={onFlip}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B2618]/18 bg-[#F4EEE2] px-3 py-2 text-xs font-medium text-[#2E1E14] transition-colors hover:bg-[#EAE1D0]"
          >
            <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Flip board</span>
          </button>
        </div>
      </section>

      {/* Minimax Hint Evaluation Panel */}
      {hintActive && !isReviewing && (
        <section className="rounded-xl border border-[#0F766E]/25 bg-[#F2F7F6] p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#113D3A]">Minimax hint</h2>
            {hintResult && (
              <span className="text-xs tabular-nums text-[#3B6662]">
                Depth {hintResult.depth} · {hintResult.nodes.toLocaleString()} nodes
              </span>
            )}
          </div>

          {hintLoading && (
            <p className="mt-2.5 text-sm text-[#2F5955]">
              Analyzing legal moves with iterative-deepening alpha-beta search.
            </p>
          )}

          {!hintLoading && hintResult && (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-[#0F766E]/15 pb-3">
                <div className="min-w-0">
                  <div className="text-xs text-[#3B6662]">Recommended move</div>
                  <div className="mt-0.5 text-base font-semibold text-[#0F2F2C] tabular-nums">
                    {settings.notationStyle === 'traditional' && hintResult.candidates[0]?.traditionalNotation
                      ? `${hintResult.candidates[0].traditionalNotation} (${squareToCoord(hintResult.bestMove.from)}→${squareToCoord(hintResult.bestMove.to)})`
                      : `${PIECE_NAME[hintResult.bestPiece.type]} ${squareToCoord(hintResult.bestMove.from)} → ${squareToCoord(hintResult.bestMove.to)}`}
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xs text-[#3B6662]">Score</div>
                  <div className="mt-0.5 text-base font-semibold text-[#0F766E]">
                    {formatEvalScore(hintResult.redScore)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-[#3B6662]">Top evaluated candidates</div>
                {hintResult.candidates.map((cand, idx) => (
                  <div
                    key={`${cand.notation}-${idx}`}
                    className="flex items-center justify-between text-xs tabular-nums text-[#1A423E]"
                  >
                    <span className={idx === 0 ? 'font-semibold' : ''}>
                      {idx + 1}.{' '}
                      {settings.notationStyle === 'traditional' && cand.traditionalNotation
                        ? cand.traditionalNotation
                        : cand.notation}
                    </span>
                    <span className="font-medium text-[#2E5D58]">
                      {formatEvalScore(cand.redScore)}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={!isHumanTurn}
                onClick={onApplyHint}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-2 text-xs font-medium text-[#FAF6EE] transition-colors hover:bg-[#0C615A] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play suggested move</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Captured Pieces */}
      <section className="rounded-xl border border-[#3B2618]/12 bg-[#FAF6EE] p-4">
        <div className="text-xs font-medium text-[#6B5748]">Captured pieces</div>
        <div className="mt-2.5 space-y-2.5">
          <div className="flex min-h-[26px] items-center gap-1.5">
            <span className="w-11 shrink-0 text-[11px] text-[#6B5748]">Red</span>
            <div className="flex flex-wrap gap-1">
              {capturedByRed.length === 0 ? (
                <span className="text-xs text-[#9C8B7B]">None</span>
              ) : (
                capturedByRed.map((p) => (
                  <span
                    key={p.id}
                    title={PIECE_NAME[p.type]}
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-[#1E1A17]/35 bg-[#EFE4CC] text-xs font-bold text-[#1E1A17]"
                    style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                  >
                    {PIECE_HANZI[p.side][p.type]}
                  </span>
                ))
              )}
            </div>
          </div>
          <div className="flex min-h-[26px] items-center gap-1.5">
            <span className="w-11 shrink-0 text-[11px] text-[#6B5748]">Black</span>
            <div className="flex flex-wrap gap-1">
              {capturedByBlack.length === 0 ? (
                <span className="text-xs text-[#9C8B7B]">None</span>
              ) : (
                capturedByBlack.map((p) => (
                  <span
                    key={p.id}
                    title={PIECE_NAME[p.type]}
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-[#9E1B1B]/35 bg-[#EFE4CC] text-xs font-bold text-[#9E1B1B]"
                    style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                  >
                    {PIECE_HANZI[p.side][p.type]}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Move History with Replay Navigation */}
      <section className="rounded-xl border border-[#3B2618]/12 bg-[#FAF6EE] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-medium text-[#6B5748]">Move history</h2>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onSelectPly(0)}
              disabled={totalPlies === 0 || activePly === 0}
              aria-label="Jump to initial position"
              className="rounded p-1 text-[#5E4B3C] hover:bg-[#EDE5D6] hover:text-[#23160E] disabled:opacity-35"
            >
              <ChevronFirst className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(Math.max(0, activePly - 1))}
              disabled={totalPlies === 0 || activePly === 0}
              aria-label="Previous move"
              className="rounded p-1 text-[#5E4B3C] hover:bg-[#EDE5D6] hover:text-[#23160E] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = activePly + 1;
                onSelectPly(next >= totalPlies ? null : next);
              }}
              disabled={!isReviewing}
              aria-label="Next move"
              className="rounded p-1 text-[#5E4B3C] hover:bg-[#EDE5D6] hover:text-[#23160E] disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(null)}
              disabled={!isReviewing}
              aria-label="Return to live position"
              className="rounded p-1 text-[#5E4B3C] hover:bg-[#EDE5D6] hover:text-[#23160E] disabled:opacity-35"
            >
              <ChevronLast className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={historyScrollRef}
          className="mt-2.5 max-h-[192px] overflow-y-auto pr-1"
        >
          {movePairs.length === 0 ? (
            <p className="py-3 text-xs text-[#8A7968]">
              No moves yet.{' '}
              {gameMode === 'local' || playerSide === 'red'
                ? 'Select or drag a Red piece to begin.'
                : 'Waiting for Red opening.'}
            </p>
          ) : (
            <table className="w-full text-left text-xs tabular-nums">
              <tbody className="divide-y divide-[#3B2618]/8">
                {movePairs.map((pair) => (
                  <tr key={pair.num}>
                    <td className="w-7 py-1 text-[#8A7968]">{pair.num}.</td>
                    <td className="py-1 pr-1">
                      {pair.red && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPly(pair.red!.ply === totalPlies ? null : pair.red!.ply)
                          }
                          className={`w-full rounded px-1.5 py-0.5 text-left font-medium transition-colors ${
                            activePly === pair.red.ply
                              ? 'bg-[#9E1B1B]/14 text-[#7D1D1D] ring-1 ring-[#9E1B1B]/30'
                              : 'text-[#7D1D1D] hover:bg-[#EDE5D6]'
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
                          className={`w-full rounded px-1.5 py-0.5 text-left font-medium transition-colors ${
                            activePly === pair.black.ply
                              ? 'bg-[#2E1E14]/14 text-[#23160E] ring-1 ring-[#2E1E14]/30'
                              : 'text-[#2A221C] hover:bg-[#EDE5D6]'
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
      </section>

      {/* Difficulty & Quick Preferences */}
      <section className="space-y-3.5 rounded-xl border border-[#3B2618]/12 bg-[#FAF6EE] p-4">
        {gameMode === 'ai' ? (
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-[#6B5748]">Difficulty</span>
              <span className="text-[11px] tabular-nums text-[#8A7968]">
                {stats.wins}W · {stats.losses}L · {stats.draws}D
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[#EDE5D6] p-1">
              {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => onDifficultyChange(level)}
                  className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                    settings.difficulty === level
                      ? 'bg-[#FAF6EE] text-[#23160E] shadow-sm'
                      : 'text-[#6B5748] hover:text-[#23160E]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs text-[#6B5748]">
            <span className="font-medium text-[#23160E]">2-Player Local</span>
            <button
              type="button"
              onClick={onNewGame}
              className="font-medium text-[#0F766E] hover:underline underline-offset-2"
            >
              Switch mode
            </button>
          </div>
        )}

        {/* Preference toggles */}
        <div className="grid grid-cols-2 gap-1.5 border-t border-[#3B2618]/10 pt-3">
          <button
            type="button"
            onClick={onToggleLegalMoves}
            aria-pressed={settings.alwaysShowLegalMoves}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
              settings.alwaysShowLegalMoves
                ? 'bg-[#0F766E]/12 text-[#113D3A]'
                : 'text-[#4E3B2E] hover:bg-[#EDE5D6]'
            }`}
          >
            {settings.alwaysShowLegalMoves ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{settings.alwaysShowLegalMoves ? 'Legal dots on' : 'Legal dots off'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleNotation}
            aria-pressed={settings.notationStyle === 'traditional'}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
              settings.notationStyle === 'traditional'
                ? 'bg-[#2E1E14]/10 text-[#23160E]'
                : 'text-[#4E3B2E] hover:bg-[#EDE5D6]'
            }`}
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{settings.notationStyle === 'traditional' ? '傳統記譜' : 'Algebraic a1'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={settings.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[#4E3B2E] transition-colors hover:bg-[#EDE5D6]"
          >
            {settings.soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{settings.soundEnabled ? 'Sound on' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSubLabels}
            className="inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[#4E3B2E] transition-colors hover:bg-[#EDE5D6]"
          >
            <span>{settings.showSubLabels ? 'Hide letters' : 'Piece letters'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-[#3B2618]/10 pt-3">
          <button
            type="button"
            onClick={onOpenFen}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[#4E3B2E] transition-colors hover:bg-[#EDE5D6]"
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>FEN Import / Export</span>
          </button>

          {isPlaying ? (
            <button
              type="button"
              onClick={onResign}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-[#8B322C] transition-colors hover:bg-[#9E1B1B]/10"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resign</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onNewGame}
              className="rounded-md px-2 py-1.5 text-xs font-semibold text-[#9E1B1B] hover:bg-[#9E1B1B]/10"
            >
              Play again
            </button>
          )}
        </div>
      </section>
    </aside>
  );
};

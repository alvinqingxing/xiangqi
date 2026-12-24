import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Lightbulb, RotateCcw } from 'lucide-react';
import { XiangqiBoard } from './components/XiangqiBoard';
import { GamePanel } from './components/GamePanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RulesModal } from './components/RulesModal';
import { NewGameModal } from './components/NewGameModal';
import { FenModal } from './components/FenModal';
import { Modal } from './components/Modal';
import {
  Board,
  Difficulty,
  GameMode,
  GameResult,
  GameSettings,
  GameSnapshot,
  GameStats,
  HintResult,
  Move,
  MoveRecord,
  Side,
  Square,
} from './game/types';
import {
  applyMove,
  boardToKey,
  createInitialBoard,
  formatMoveNotation,
  getCapturedPieces,
  getGameResult,
  getLegalMovesForSquare,
  getMaterialScore,
  isInCheck,
  oppositeSide,
} from './game/xiangqi';
import { formatMoveTraditional } from './game/notation';
import { boardToFen } from './game/fen';
import { analyzePosition, chooseComputerMove } from './game/minimax';
import type { WorkerRequest, WorkerResponse } from './game/aiWorker';
import {
  playCaptureSound,
  playCheckSound,
  playGameOverSound,
  playHintSound,
  playMoveSound,
} from './game/sound';
import {
  loadSavedGame,
  loadSettings,
  loadStats,
  saveActiveGame,
  saveSettings,
  saveStats,
} from './game/storage';

const PLAYING_RESULT: GameResult = {
  status: 'playing',
  winner: null,
  reason: '',
};

function createSnapshotFromBoard(
  board: Board = createInitialBoard(),
  turn: Side = 'red',
  halfMoveClock = 0
): GameSnapshot {
  const key = boardToKey(board, turn);
  return {
    board,
    turn,
    history: [],
    lastMove: null,
    positionCounts: { [key]: 1 },
    positionHistory: [key],
    halfMoveClock,
  };
}

export default function App() {
  const initialSaved = useMemo(() => loadSavedGame(), []);

  const [settings, setSettings] = useState<GameSettings>(() => {
    const loaded = loadSettings();
    if (initialSaved) {
      return {
        ...loaded,
        gameMode: initialSaved.gameMode,
        playerSide: initialSaved.playerSide,
        difficulty: initialSaved.difficulty,
      };
    }
    return loaded;
  });
  const [stats, setStats] = useState<GameStats>(() => loadStats());

  const [snapshots, setSnapshots] = useState<GameSnapshot[]>(() =>
    initialSaved ? initialSaved.snapshots : [createSnapshotFromBoard()]
  );
  const [gameResult, setGameResult] = useState<GameResult>(() =>
    initialSaved ? initialSaved.gameResult : PLAYING_RESULT
  );
  const [flipped, setFlipped] = useState<boolean>(() =>
    initialSaved ? initialSaved.flipped : settings.gameMode === 'ai' && settings.playerSide === 'black'
  );

  // Move-history review state (`null` means viewing live board)
  const [viewPly, setViewPly] = useState<number | null>(null);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [isComputerThinking, setIsComputerThinking] = useState(false);

  // Hint state
  const [hintActive, setHintActive] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintResult, setHintResult] = useState<HintResult | null>(null);

  // Modals
  const [showRules, setShowRules] = useState(false);
  const [showNewGame, setShowNewGame] = useState(false);
  const [showFen, setShowFen] = useState(false);
  const [showGameOverBanner, setShowGameOverBanner] = useState(false);

  // Refs for Web Worker lifecycle, request cancellation, and safe reading inside async callbacks
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const pendingCallbacksRef = useRef<Map<number, (result: HintResult | null) => void>>(new Map());
  const botTimerRef = useRef<number | null>(null);
  const gameEpochRef = useRef(0);
  const selectedSquareRef = useRef<Square | null>(selectedSquare);
  selectedSquareRef.current = selectedSquare;

  const liveSnapshot = snapshots[snapshots.length - 1];
  const totalPlies = snapshots.length - 1;
  const isReviewing = viewPly !== null && viewPly < totalPlies;
  const displayedSnapshot = isReviewing ? snapshots[viewPly] : liveSnapshot;

  const spawnWorker = useCallback(() => {
    try {
      const worker = new Worker(new URL('./game/aiWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const { id, result } = event.data;
        const cb = pendingCallbacksRef.current.get(id);
        if (cb) {
          pendingCallbacksRef.current.delete(id);
          cb(result);
        }
      };
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }
  }, []);

  /**
   * Immediately terminates any in-flight minimax calculation and spawns a fresh worker
   * so stale searches never hog CPU after Undo, New Game, Resign, or FEN load.
   */
  const resetWorker = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    pendingCallbacksRef.current.clear();
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    spawnWorker();
  }, [spawnWorker]);

  useEffect(() => {
    spawnWorker();
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      pendingCallbacksRef.current.clear();
    };
  }, [spawnWorker]);

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Persist stats
  useEffect(() => {
    saveStats(stats);
  }, [stats]);

  // Persist active game across reloads / PWA reopens
  useEffect(() => {
    saveActiveGame({
      snapshots,
      gameResult,
      gameMode: settings.gameMode,
      playerSide: settings.playerSide,
      difficulty: settings.difficulty,
      flipped,
    });
  }, [snapshots, gameResult, settings.gameMode, settings.playerSide, settings.difficulty, flipped]);

  const runWorkerSearch = useCallback(
    (
      payload:
        | {
            type: 'computerMove';
            board: Board;
            side: Side;
            difficulty: Difficulty;
            positionHistory: string[];
          }
        | {
            type: 'hint';
            board: Board;
            side: Side;
            depth?: number;
            positionHistory: string[];
          }
    ): Promise<HintResult | null> => {
      const worker = workerRef.current;
      if (!worker) {
        return new Promise((resolve) => {
          window.setTimeout(() => {
            if (payload.type === 'computerMove') {
              resolve(
                chooseComputerMove(
                  payload.board,
                  payload.side,
                  payload.difficulty,
                  payload.positionHistory
                )
              );
            } else {
              resolve(
                analyzePosition(
                  payload.board,
                  payload.side,
                  payload.depth ?? 4,
                  3,
                  2200,
                  payload.positionHistory
                )
              );
            }
          }, 20);
        });
      }

      return new Promise((resolve) => {
        const id = ++reqIdRef.current;
        pendingCallbacksRef.current.set(id, resolve);
        const message: WorkerRequest = { id, ...payload };
        worker.postMessage(message);
      });
    },
    []
  );

  const inCheckSide = useMemo<Side | null>(() => {
    if (isInCheck(displayedSnapshot.board, displayedSnapshot.turn)) {
      return displayedSnapshot.turn;
    }
    return null;
  }, [displayedSnapshot.board, displayedSnapshot.turn]);

  const boardMaterial = useMemo(
    () => getMaterialScore(displayedSnapshot.board),
    [displayedSnapshot.board]
  );
  const { capturedByRed, capturedByBlack } = useMemo(
    () => getCapturedPieces(displayedSnapshot.board),
    [displayedSnapshot.board]
  );

  const currentFen = useMemo(
    () =>
      boardToFen(
        displayedSnapshot.board,
        displayedSnapshot.turn,
        displayedSnapshot.halfMoveClock,
        Math.floor(displayedSnapshot.history.length / 2) + 1
      ),
    [
      displayedSnapshot.board,
      displayedSnapshot.turn,
      displayedSnapshot.halfMoveClock,
      displayedSnapshot.history.length,
    ]
  );

  const recordOutcomeStats = useCallback(
    (result: GameResult, playerSide: Side, mode: GameMode) => {
      if (mode !== 'ai' || result.status === 'playing') return;
      setStats((prev) => {
        if (result.winner === null) return { ...prev, draws: prev.draws + 1 };
        if (result.winner === playerSide) return { ...prev, wins: prev.wins + 1 };
        return { ...prev, losses: prev.losses + 1 };
      });
    },
    []
  );

  const executeMove = useCallback(
    (move: Move, snapshot: GameSnapshot, evalScore?: number) => {
      const { board: sourceBoard, turn: currentTurn, history, positionCounts, positionHistory, halfMoveClock } =
        snapshot;
      const piece = sourceBoard[move.from.row][move.from.col];
      if (!piece) return;

      const captured = sourceBoard[move.to.row][move.to.col];
      const nextBoard = applyMove(sourceBoard, move);
      const nextTurn = oppositeSide(currentTurn);
      const checkNext = isInCheck(nextBoard, nextTurn);
      const notation = formatMoveNotation(piece, move, !!captured, checkNext);
      const traditionalNotation = formatMoveTraditional(sourceBoard, piece, move, checkNext);

      const newRecord: MoveRecord = {
        move,
        piece,
        captured,
        notation,
        traditionalNotation,
        isCheck: checkNext,
        evalScore,
      };

      const nextKey = boardToKey(nextBoard, nextTurn);
      const nextCounts = {
        ...positionCounts,
        [nextKey]: (positionCounts[nextKey] || 0) + 1,
      };
      const nextPositionHistory = [...positionHistory, nextKey];
      // Authentic Xiangqi 60-move rule: resets ONLY on captures
      const nextHalfMove = captured ? 0 : halfMoveClock + 1;
      const nextHistory = [...history, newRecord];

      const nextSnapshot: GameSnapshot = {
        board: nextBoard,
        turn: nextTurn,
        history: nextHistory,
        lastMove: move,
        positionCounts: nextCounts,
        positionHistory: nextPositionHistory,
        halfMoveClock: nextHalfMove,
      };

      setSnapshots((prev) => [...prev, nextSnapshot]);
      setViewPly(null);
      setSelectedSquare(null);
      setLegalMoves([]);
      // Clear hint state completely so no stale arrow or empty hint card lingers
      setHintActive(false);
      setHintResult(null);
      setHintLoading(false);

      const result = getGameResult(
        nextBoard,
        nextTurn,
        nextCounts,
        nextHalfMove,
        nextHistory,
        nextPositionHistory
      );
      setGameResult(result);

      if (result.status !== 'playing') {
        setShowGameOverBanner(true);
        recordOutcomeStats(result, settings.playerSide, settings.gameMode);
        if (settings.soundEnabled) {
          const isVictorySound =
            settings.gameMode === 'local'
              ? result.winner !== null
              : result.winner === settings.playerSide;
          playGameOverSound(isVictorySound);
        }
      } else if (settings.soundEnabled) {
        if (checkNext) playCheckSound();
        else if (captured) playCaptureSound();
        else playMoveSound();
      }
    },
    [recordOutcomeStats, settings.gameMode, settings.playerSide, settings.soundEnabled]
  );

  // Trigger computer opponent turn automatically in AI mode
  useEffect(() => {
    if (settings.gameMode !== 'ai') return;
    if (gameResult.status !== 'playing') return;
    if (liveSnapshot.turn === settings.playerSide) return;

    const epoch = gameEpochRef.current;
    setIsComputerThinking(true);
    setHintActive(false);
    setHintResult(null);
    setHintLoading(false);

    const startTime = Date.now();
    const minDelay = 380;

    void runWorkerSearch({
      type: 'computerMove',
      board: liveSnapshot.board,
      side: liveSnapshot.turn,
      difficulty: settings.difficulty,
      positionHistory: liveSnapshot.positionHistory,
    }).then((result) => {
      if (epoch !== gameEpochRef.current) return;
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, minDelay - elapsed);

      botTimerRef.current = window.setTimeout(() => {
        if (epoch !== gameEpochRef.current) return;
        setIsComputerThinking(false);
        if (result) {
          executeMove(result.bestMove, liveSnapshot, result.redScore);
        }
      }, remaining);
    });

    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [
    executeMove,
    gameResult.status,
    liveSnapshot,
    runWorkerSearch,
    settings.difficulty,
    settings.gameMode,
    settings.playerSide,
  ]);

  const isHumanTurn =
    gameResult.status === 'playing' &&
    !isReviewing &&
    !isComputerThinking &&
    (settings.gameMode === 'local' || liveSnapshot.turn === settings.playerSide);

  const handleSelectPieceForDrag = useCallback(
    (row: number, col: number) => {
      if (!isHumanTurn) return;
      const piece = liveSnapshot.board[row][col];
      if (!piece || piece.side !== liveSnapshot.turn) return;
      setSelectedSquare({ row, col });
      setLegalMoves(getLegalMovesForSquare(liveSnapshot.board, row, col));
    },
    [isHumanTurn, liveSnapshot.board, liveSnapshot.turn]
  );

  const handleDragMove = useCallback(
    (move: Move) => {
      if (!isHumanTurn) return;
      executeMove(move, liveSnapshot);
    },
    [executeMove, isHumanTurn, liveSnapshot]
  );

  const handleSquareClick = useCallback(
    (row: number, col: number) => {
      if (!isHumanTurn) return;

      const board = liveSnapshot.board;
      const clickedPiece = board[row][col];

      // Execute legal move destination for currently selected piece
      if (selectedSquare) {
        const chosenMove = legalMoves.find((m) => m.to.row === row && m.to.col === col);
        if (chosenMove) {
          executeMove(chosenMove, liveSnapshot);
          return;
        }
      }

      // Select/deselect piece belonging to the active human side
      if (clickedPiece && clickedPiece.side === liveSnapshot.turn) {
        if (selectedSquare && selectedSquare.row === row && selectedSquare.col === col) {
          setSelectedSquare(null);
          setLegalMoves([]);
          return;
        }
        setSelectedSquare({ row, col });
        setLegalMoves(getLegalMovesForSquare(board, row, col));
        return;
      }

      setSelectedSquare(null);
      setLegalMoves([]);
    },
    [executeMove, isHumanTurn, legalMoves, liveSnapshot, selectedSquare]
  );

  const handleHintToggle = useCallback(() => {
    if (!isHumanTurn) return;

    // Clicking Hint while loading cancels the search cleanly instead of duplicating work
    if (hintLoading) {
      gameEpochRef.current += 1;
      resetWorker();
      setHintLoading(false);
      setHintActive(false);
      setHintResult(null);
      return;
    }

    // If hint is already showing for this position, toggle it off
    if (hintActive && hintResult) {
      setHintActive(false);
      setHintResult(null);
      return;
    }

    const epoch = gameEpochRef.current;
    setHintActive(true);
    setHintLoading(true);
    setStats((prev) => ({ ...prev, hintsUsed: prev.hintsUsed + 1 }));

    const targetBoard = liveSnapshot.board;
    const targetSide = liveSnapshot.turn;

    void runWorkerSearch({
      type: 'hint',
      board: targetBoard,
      side: targetSide,
      depth: 4,
      positionHistory: liveSnapshot.positionHistory,
    }).then((result) => {
      if (epoch !== gameEpochRef.current) return;
      setHintLoading(false);
      if (result) {
        setHintResult(result);
        // Select recommended piece if none is selected (no side effects inside state updater)
        if (!selectedSquareRef.current) {
          setSelectedSquare(result.bestMove.from);
          setLegalMoves(
            getLegalMovesForSquare(
              targetBoard,
              result.bestMove.from.row,
              result.bestMove.from.col
            )
          );
        }
        if (settings.soundEnabled) playHintSound();
      }
    });
  }, [
    hintActive,
    hintLoading,
    hintResult,
    isHumanTurn,
    liveSnapshot.board,
    liveSnapshot.positionHistory,
    liveSnapshot.turn,
    resetWorker,
    runWorkerSearch,
    settings.soundEnabled,
  ]);

  const handleApplyHint = useCallback(() => {
    if (!hintResult || !isHumanTurn) return;
    executeMove(hintResult.bestMove, liveSnapshot, hintResult.redScore);
  }, [executeMove, hintResult, isHumanTurn, liveSnapshot]);

  // Prevent undoing before Red's opening move when player is Black in AI mode
  const canUndo =
    settings.gameMode === 'local'
      ? snapshots.length > 1
      : settings.playerSide === 'black'
        ? snapshots.length > 2
        : snapshots.length > 1;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;

    gameEpochRef.current += 1;
    resetWorker();
    setIsComputerThinking(false);

    let targetIdx = snapshots.length - 2;
    if (settings.gameMode === 'ai') {
      if (liveSnapshot.turn === settings.playerSide && snapshots.length >= 3) {
        targetIdx = snapshots.length - 3;
      } else {
        targetIdx = snapshots.length - 2;
      }
      if (settings.playerSide === 'black' && targetIdx < 1) {
        targetIdx = 1;
      }
    }

    setSnapshots((prev) => prev.slice(0, targetIdx + 1));
    setViewPly(null);
    setSelectedSquare(null);
    setLegalMoves([]);
    setHintActive(false);
    setHintResult(null);
    setHintLoading(false);
    setGameResult(PLAYING_RESULT);
    setShowGameOverBanner(false);
  }, [canUndo, liveSnapshot.turn, resetWorker, settings.gameMode, settings.playerSide, snapshots.length]);

  const startNewGame = useCallback(
    (mode: GameMode, side: Side, difficulty: Difficulty) => {
      gameEpochRef.current += 1;
      resetWorker();

      setSnapshots([createSnapshotFromBoard()]);
      setViewPly(null);
      setSettings((prev) => ({ ...prev, gameMode: mode, playerSide: side, difficulty }));
      setFlipped(mode === 'ai' && side === 'black');
      setSelectedSquare(null);
      setLegalMoves([]);
      setIsComputerThinking(false);
      setHintActive(false);
      setHintLoading(false);
      setHintResult(null);
      setGameResult(PLAYING_RESULT);
      setShowGameOverBanner(false);
      setShowNewGame(false);
    },
    [resetWorker]
  );

  const handleLoadFen = useCallback(
    (newBoard: Board, newTurn: Side, newHalfMoveClock: number) => {
      gameEpochRef.current += 1;
      resetWorker();

      const snap = createSnapshotFromBoard(newBoard, newTurn, newHalfMoveClock);
      const result = getGameResult(
        snap.board,
        snap.turn,
        snap.positionCounts,
        snap.halfMoveClock,
        snap.history,
        snap.positionHistory
      );

      setSnapshots([snap]);
      setViewPly(null);
      setSelectedSquare(null);
      setLegalMoves([]);
      setIsComputerThinking(false);
      setHintActive(false);
      setHintLoading(false);
      setHintResult(null);
      setGameResult(result);
      setShowGameOverBanner(result.status !== 'playing');
    },
    [resetWorker]
  );

  const handleResign = useCallback(() => {
    if (gameResult.status !== 'playing') return;
    gameEpochRef.current += 1;
    resetWorker();
    setIsComputerThinking(false);

    const resigningSide =
      settings.gameMode === 'local' ? liveSnapshot.turn : settings.playerSide;
    const winner = oppositeSide(resigningSide);
    const result: GameResult = {
      status: 'resigned',
      winner,
      reason: `${resigningSide === 'red' ? 'Red' : 'Black'} resigned`,
    };
    setGameResult(result);
    setViewPly(null);
    setShowGameOverBanner(true);
    recordOutcomeStats(result, settings.playerSide, settings.gameMode);
    if (settings.soundEnabled) playGameOverSound(false);
  }, [
    gameResult.status,
    liveSnapshot.turn,
    recordOutcomeStats,
    resetWorker,
    settings.gameMode,
    settings.playerSide,
    settings.soundEnabled,
  ]);

  const handleSelectPly = useCallback(
    (ply: number | null) => {
      setSelectedSquare(null);
      setLegalMoves([]);
      if (ply === null || ply >= totalPlies) {
        setViewPly(null);
      } else {
        setViewPly(Math.max(0, ply));
      }
    },
    [totalPlies]
  );

  const handleDifficultyChange = useCallback((difficulty: Difficulty) => {
    setSettings((prev) => ({ ...prev, difficulty }));
  }, []);

  // Keyboard shortcuts (native <dialog> handles Escape for open modals)
  const anyModalOpen = showRules || showNewGame || showFen || showGameOverBanner;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setSelectedSquare(null);
        setLegalMoves([]);
        if (isReviewing) setViewPly(null);
      } else if (e.key.toLowerCase() === 'h') {
        handleHintToggle();
      } else if (e.key.toLowerCase() === 'u') {
        handleUndo();
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((prev) => !prev);
      } else if (e.key === 'ArrowLeft' && totalPlies > 0) {
        e.preventDefault();
        const cur = viewPly ?? totalPlies;
        if (cur > 0) handleSelectPly(cur - 1);
      } else if (e.key === 'ArrowRight' && isReviewing) {
        e.preventDefault();
        const cur = viewPly ?? totalPlies;
        handleSelectPly(cur + 1 >= totalPlies ? null : cur + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyModalOpen,
    handleHintToggle,
    handleSelectPly,
    handleUndo,
    isReviewing,
    totalPlies,
    viewPly,
  ]);

  const showLegalMoves = hintActive || settings.alwaysShowLegalMoves;

  const gameOverHeadline =
    gameResult.winner === null
      ? 'Draw'
      : settings.gameMode === 'local'
        ? `${gameResult.winner === 'red' ? 'Red' : 'Black'} Wins`
        : gameResult.winner === settings.playerSide
          ? 'Victory'
          : 'Defeat';

  return (
    <div className="min-h-screen bg-[#ECE5D8] text-[#23160E]">
      {/* Clean single-row top bar */}
      <header className="border-b border-[#3B2618]/12 bg-[#F5F0E6]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-15 max-w-[1240px] items-center justify-between gap-6 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="shrink-0 whitespace-nowrap text-xl font-semibold tracking-tight text-[#23160E]"
            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
          >
            Xiangqi
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#5E4B3C] sm:flex">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#23160E] hover:underline underline-offset-4"
            >
              Rules
            </button>
            <button
              type="button"
              onClick={handleHintToggle}
              disabled={!isHumanTurn}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#23160E] hover:underline underline-offset-4 disabled:opacity-45"
            >
              Hint
            </button>
            <button
              type="button"
              onClick={() => setShowFen(true)}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#23160E] hover:underline underline-offset-4"
            >
              FEN
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setShowNewGame(true)}
              className="shrink-0 whitespace-nowrap rounded-lg bg-[#2E1E14] px-3.5 py-1.5 text-xs font-medium text-[#FAF6EE] transition-colors hover:bg-[#422C1E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] sm:px-4 sm:py-2"
            >
              New Game
            </button>
          </div>
        </div>
      </header>

      {/* Main game workspace */}
      <main className="mx-auto max-w-[1240px] px-3 py-4 sm:px-6 sm:py-7">
        <div className="flex flex-col items-center gap-5 lg:flex-row lg:items-start lg:justify-center lg:gap-8">
          {/* Dominant focal anchor: Tactile Xiangqi board */}
          <div className="w-full max-w-[600px] lg:max-w-[min(640px,calc((100vh-120px)*0.9038))]">
            <XiangqiBoard
              board={displayedSnapshot.board}
              activeTurn={liveSnapshot.turn}
              flipped={flipped}
              selectedSquare={isReviewing ? null : selectedSquare}
              legalMoves={isReviewing ? [] : legalMoves}
              showLegalMoves={showLegalMoves}
              lastMove={displayedSnapshot.lastMove}
              hintResult={isReviewing ? null : hintResult}
              hintActive={!isReviewing && hintActive}
              inCheckSide={inCheckSide}
              showSubLabels={settings.showSubLabels}
              traditionalCoords={settings.traditionalCoords}
              disabled={!isHumanTurn}
              onSquareClick={handleSquareClick}
              onSelectPieceForDrag={handleSelectPieceForDrag}
              onDragMove={handleDragMove}
            />

            {/* Quick thumb action strip on mobile/tablet */}
            <div className="mt-3 grid grid-cols-3 gap-2 lg:hidden">
              <button
                type="button"
                onClick={handleHintToggle}
                disabled={!isHumanTurn}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-45 ${
                  hintActive
                    ? 'bg-[#0F766E] text-[#FAF6EE]'
                    : 'bg-[#2E1E14] text-[#FAF6EE]'
                }`}
              >
                <Lightbulb className="h-4 w-4" aria-hidden="true" />
                <span>{hintActive ? 'Hide Hint' : 'Hint'}</span>
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#3B2618]/20 bg-[#FAF6EE] text-xs font-medium text-[#2E1E14] disabled:opacity-45"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={() => setFlipped((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#3B2618]/20 bg-[#FAF6EE] text-xs font-medium text-[#2E1E14]"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                <span>Flip</span>
              </button>
            </div>
          </div>

          {/* Control, minimax hint & interactive move history side panel */}
          <GamePanel
            gameMode={settings.gameMode}
            turn={displayedSnapshot.turn}
            playerSide={settings.playerSide}
            isComputerThinking={isComputerThinking}
            inCheckSide={inCheckSide}
            gameResult={gameResult}
            boardMaterial={boardMaterial}
            capturedByRed={capturedByRed}
            capturedByBlack={capturedByBlack}
            history={liveSnapshot.history}
            viewPly={viewPly}
            totalPlies={totalPlies}
            hintActive={hintActive}
            hintLoading={hintLoading}
            hintResult={hintResult}
            canUndo={canUndo}
            settings={settings}
            stats={stats}
            onHintToggle={handleHintToggle}
            onApplyHint={handleApplyHint}
            onUndo={handleUndo}
            onFlip={() => setFlipped((prev) => !prev)}
            onResign={handleResign}
            onNewGame={() => setShowNewGame(true)}
            onOpenFen={() => setShowFen(true)}
            onSelectPly={handleSelectPly}
            onDifficultyChange={handleDifficultyChange}
            onToggleSound={() =>
              setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
            }
            onToggleSubLabels={() =>
              setSettings((prev) => ({ ...prev, showSubLabels: !prev.showSubLabels }))
            }
            onToggleLegalMoves={() =>
              setSettings((prev) => ({
                ...prev,
                alwaysShowLegalMoves: !prev.alwaysShowLegalMoves,
              }))
            }
            onToggleNotation={() =>
              setSettings((prev) => {
                const nextStyle = prev.notationStyle === 'traditional' ? 'algebraic' : 'traditional';
                return {
                  ...prev,
                  notationStyle: nextStyle,
                  traditionalCoords: nextStyle === 'traditional',
                };
              })
            }
          />
        </div>
      </main>

      {/* Quiet footer */}
      <footer className="mx-auto max-w-[1240px] px-4 pb-8 pt-2 text-center text-xs text-[#7D6B5B]">
        <span>Traditional Chinese chess</span>
        <span aria-hidden="true" className="mx-2">·</span>
        <span>Iterative-deepening minimax opponent</span>
        <span aria-hidden="true" className="mx-2">·</span>
        <button
          type="button"
          onClick={() => setShowRules(true)}
          className="underline-offset-2 hover:text-[#23160E] hover:underline"
        >
          Piece rules
        </button>
        <span aria-hidden="true" className="mx-2">·</span>
        <span>
          Created by{' '}
          <a
            href="https://alvinlim.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#5E4B3C] underline decoration-[#5E4B3C]/35 underline-offset-2 transition-colors hover:text-[#23160E]"
          >
            alvinlim.dev
          </a>
        </span>
      </footer>

      {/* Game Over Modal (native <dialog>) */}
      <Modal
        open={showGameOverBanner && gameResult.status !== 'playing'}
        onClose={() => setShowGameOverBanner(false)}
        labelledBy="game-over-title"
        className="w-full max-w-sm"
      >
        <div className="w-full rounded-xl border border-[#3B2618]/15 bg-[#FAF6EE] p-6 text-center shadow-2xl">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#3B2618]/25 bg-[#F4E6CA] text-3xl font-bold shadow-sm"
            style={{
              fontFamily: "'Noto Serif TC', Georgia, serif",
              color:
                gameResult.winner === 'red'
                  ? '#9E1B1B'
                  : gameResult.winner === 'black'
                    ? '#1E1A17'
                    : '#6B5748',
            }}
          >
            {gameResult.winner === 'red'
              ? '帥'
              : gameResult.winner === 'black'
                ? '將'
                : '和'}
          </div>
          <h1
            id="game-over-title"
            className="mt-4 text-2xl font-semibold text-[#23160E]"
            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
          >
            {gameOverHeadline}
          </h1>
          <p className="mt-1.5 text-sm text-[#5E4B3C]">{gameResult.reason}</p>
          <p className="mt-3 text-xs tabular-nums text-[#7D6B5B]">
            {Math.ceil(liveSnapshot.history.length / 2)} moves
            {settings.gameMode === 'ai'
              ? ` · Record ${stats.wins}W / ${stats.losses}L / ${stats.draws}D`
              : ' · 2-Player Local'}
          </p>
          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={() => setShowGameOverBanner(false)}
              className="flex-1 rounded-lg border border-[#3B2618]/18 bg-[#F4EEE2] py-2.5 text-sm font-medium text-[#2E1E14] transition-colors hover:bg-[#EAE1D0]"
            >
              Review Board
            </button>
            <button
              type="button"
              autoFocus
              onClick={() =>
                startNewGame(settings.gameMode, settings.playerSide, settings.difficulty)
              }
              className="flex-1 rounded-lg bg-[#9E1B1B] py-2.5 text-sm font-medium text-[#FAF6EE] transition-colors hover:bg-[#841616]"
            >
              Play Again
            </button>
          </div>
        </div>
      </Modal>

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
      <NewGameModal
        open={showNewGame}
        initialMode={settings.gameMode}
        initialSide={settings.playerSide}
        initialDifficulty={settings.difficulty}
        stats={stats}
        onStart={startNewGame}
        onClose={() => setShowNewGame(false)}
      />
      <FenModal
        open={showFen}
        currentFen={currentFen}
        onLoadPosition={handleLoadFen}
        onClose={() => setShowFen(false)}
      />
      <OfflineIndicator />
    </div>
  );
}

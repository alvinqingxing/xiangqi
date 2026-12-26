import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import { XiangqiBoard } from './components/XiangqiBoard';
import { GamePanel } from './components/GamePanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RulesModal } from './components/RulesModal';
import { FenModal } from './components/FenModal';
import { Modal } from './components/Modal';
import { useColorScheme } from './hooks/useColorScheme';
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
  PIECE_NAME,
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
  squareToCoord,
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
  const [showFen, setShowFen] = useState(false);
  const [showGameOverBanner, setShowGameOverBanner] = useState(false);
  const { isDark, toggle: toggleColorScheme } = useColorScheme();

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
  const anyModalOpen = showRules || showFen || showGameOverBanner;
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

  const activePly = viewPly ?? totalPlies;
  const difficultyLabel =
    settings.difficulty.charAt(0).toUpperCase() + settings.difficulty.slice(1);
  const materialDiff = (boardMaterial.red - boardMaterial.black) / 100;
  const materialSummary =
    Math.abs(materialDiff) < 0.01
      ? 'Even'
      : materialDiff > 0
        ? `Red +${materialDiff.toFixed(0)}`
        : `Black +${Math.abs(materialDiff).toFixed(0)}`;

  const leftSide: Side = settings.gameMode === 'ai' ? settings.playerSide : 'red';
  const rightSide: Side = oppositeSide(leftSide);
  const leftName =
    settings.gameMode === 'ai'
      ? `You (${leftSide === 'red' ? 'Red' : 'Black'})`
      : 'Red (1st)';
  const rightName =
    settings.gameMode === 'ai' ? `AI · ${difficultyLabel}` : 'Black (2nd)';
  const leftCaptures = leftSide === 'red' ? capturedByRed.length : capturedByBlack.length;
  const rightCaptures = rightSide === 'red' ? capturedByRed.length : capturedByBlack.length;

  const centerStatusTitle = isReviewing
    ? `Reviewing move ${Math.ceil(activePly / 2)}`
    : gameResult.status !== 'playing'
      ? gameResult.winner
        ? `${gameResult.winner === 'red' ? 'Red' : 'Black'} wins`
        : 'Draw'
      : isComputerThinking
        ? 'AI thinking...'
        : inCheckSide
          ? `${inCheckSide === 'red' ? 'Red' : 'Black'} in check`
          : `${displayedSnapshot.turn === 'red' ? 'Red' : 'Black'} to play`;

  const centerStatusSubtitle =
    gameResult.status !== 'playing' && !isReviewing
      ? gameResult.reason
      : settings.gameMode === 'ai'
        ? `vs AI · ${difficultyLabel} · ${materialSummary}`
        : `2-Player Local · ${materialSummary}`;

  const lastMoveRecord = displayedSnapshot.history[displayedSnapshot.history.length - 1] ?? null;
  const lastMoveText = lastMoveRecord
    ? settings.notationStyle === 'traditional' && lastMoveRecord.traditionalNotation
      ? lastMoveRecord.traditionalNotation
      : lastMoveRecord.notation
    : null;

  const recommendedMoveText = hintResult
    ? settings.notationStyle === 'traditional' && hintResult.candidates[0]?.traditionalNotation
      ? `${hintResult.candidates[0].traditionalNotation} (${squareToCoord(hintResult.bestMove.from)}→${squareToCoord(hintResult.bestMove.to)})`
      : `${PIECE_NAME[hintResult.bestPiece.type]} ${squareToCoord(hintResult.bestMove.from)} → ${squareToCoord(hintResult.bestMove.to)}`
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Go Dojo–inspired 3-zone top bar */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)]">
        <div className="mx-auto flex min-h-16 max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          {/* Left: App Icon + Title + Subtitle */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex shrink-0 items-center gap-2.5"
          >
            <img
              src="/icon.svg"
              alt=""
              className="h-9 w-9 shrink-0 rounded-[7px] shadow-xs"
            />
            <span className="flex flex-col leading-none">
              <span className="flex items-baseline gap-1.5">
                <span
                  className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                  style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                >
                  Xiangqi
                </span>
                <span
                  lang="zh-Hant"
                  className="text-base font-semibold text-[var(--text-secondary)]"
                  style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                >
                  象棋
                </span>
              </span>
              <span className="mt-1 text-[10px] font-semibold tracking-[0.11em] uppercase text-[var(--text-muted)]">
                Traditional Chinese Chess
              </span>
            </span>
          </a>

          {/* Center: Mode Switcher Segmented Pill */}
          <nav
            aria-label="Game mode"
            className="order-3 flex w-full justify-center sm:order-2 sm:w-auto"
          >
            <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                aria-pressed={settings.gameMode === 'ai'}
                onClick={() => {
                  if (settings.gameMode !== 'ai') {
                    startNewGame('ai', settings.playerSide, settings.difficulty);
                  }
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  settings.gameMode === 'ai'
                    ? 'bg-[var(--bg-control)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Play vs AI
              </button>
              <button
                type="button"
                aria-pressed={settings.gameMode === 'local'}
                onClick={() => {
                  if (settings.gameMode !== 'local') {
                    startNewGame('local', settings.playerSide, settings.difficulty);
                  }
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  settings.gameMode === 'local'
                    ? 'bg-[var(--bg-control)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                2-Player Local
              </button>
            </div>
          </nav>

          {/* Right: Utility Actions */}
          <div className="order-2 flex shrink-0 items-center gap-2 sm:order-3">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="dojo-btn-outline rounded-lg px-3 py-1.5 text-sm font-medium sm:px-3.5"
            >
              Rules
            </button>
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              aria-pressed={settings.soundEnabled}
              className="dojo-btn-outline rounded-lg px-3 py-1.5 text-sm font-medium sm:px-3.5"
            >
              Sound: {settings.soundEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={toggleColorScheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="dojo-btn-outline rounded-lg px-3 py-1.5 text-sm font-medium sm:px-3.5"
            >
              {isDark ? 'Light' : 'Dark'}
            </button>
          </div>
        </div>
      </header>

      {/* Main game workspace */}
      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-start lg:justify-center">
          {/* Left column: Player strip + Tactile board + Guidance/Hint strip */}
          <div className="w-full max-w-[580px] lg:max-w-[min(580px,calc((100vh-200px)*0.9038))]">
            {/* Player & Turn Status Strip */}
            <div className="dojo-card player-status-strip mb-3 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
              <div className="player-status-grid">
                {/* Turn / Status */}
                <div className="player-status-center min-w-0 text-center">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    {centerStatusTitle}
                  </div>
                  <div className="text-xs tabular-nums text-[var(--text-muted)]">
                    {centerStatusSubtitle}
                  </div>
                </div>

                {/* Left Player */}
                <div className="player-status-left flex min-w-0 items-center gap-2 sm:gap-2.5">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-[#F4E6CA] text-xs font-bold shadow-xs ${
                      leftSide === 'red'
                        ? 'border-[#9E1B1B]/50 text-[#9E1B1B]'
                        : 'border-[#1E1A17]/50 text-[#1E1A17]'
                    }`}
                    style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                  >
                    {leftSide === 'red' ? '帥' : '將'}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {leftName}
                    </div>
                    <div className="whitespace-nowrap text-xs tabular-nums text-[var(--text-muted)]">
                      Captures: {leftCaptures}
                    </div>
                  </div>
                </div>

                {/* Right Player */}
                <div className="player-status-right flex min-w-0 items-center justify-end gap-2 sm:gap-2.5">
                  <div className="min-w-0 text-right">
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {rightName}
                    </div>
                    <div className="whitespace-nowrap text-xs tabular-nums text-[var(--text-muted)]">
                      Captures: {rightCaptures}
                    </div>
                  </div>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-[#F4E6CA] text-xs font-bold shadow-xs ${
                      rightSide === 'red'
                        ? 'border-[#9E1B1B]/50 text-[#9E1B1B]'
                        : 'border-[#1E1A17]/50 text-[#1E1A17]'
                    }`}
                    style={{ fontFamily: "'Noto Serif TC', Georgia, serif" }}
                  >
                    {rightSide === 'red' ? '帥' : '將'}
                  </span>
                </div>
              </div>
            </div>

            {/* Xiangqi Board */}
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

            {/* Guidance / Hint Banner directly below the board */}
            <div className="mt-3 flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-[var(--border-banner)] bg-[var(--bg-banner)] px-4 py-2.5 text-sm text-[var(--text-secondary)]">
              {isReviewing ? (
                <>
                  <span>
                    Reviewing ply <strong className="text-[var(--text-primary)]">{activePly}</strong>{' '}
                    of {totalPlies}.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectPly(null)}
                    className="dojo-btn-outline shrink-0 rounded-lg px-3 py-1 text-xs font-medium"
                  >
                    Return to live
                  </button>
                </>
              ) : hintActive && hintLoading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Finding recommended move...</span>
                </span>
              ) : hintActive && recommendedMoveText ? (
                <>
                  <span className="min-w-0 truncate">
                    Recommended move:{' '}
                    <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
                      {recommendedMoveText}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={!isHumanTurn}
                    onClick={handleApplyHint}
                    className="dojo-btn-accent inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-45"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Play move</span>
                  </button>
                </>
              ) : gameResult.status !== 'playing' ? (
                <>
                  <span>
                    <strong className="text-[var(--text-primary)]">{gameOverHeadline}</strong> —{' '}
                    {gameResult.reason}.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      startNewGame(settings.gameMode, settings.playerSide, settings.difficulty)
                    }
                    className="dojo-btn-accent shrink-0 rounded-lg px-3 py-1 text-xs font-medium"
                  >
                    Play Again
                  </button>
                </>
              ) : inCheckSide ? (
                <span className="font-medium text-[var(--danger)]">
                  {inCheckSide === 'red' ? 'Red' : 'Black'} is in check — defend the General.
                </span>
              ) : lastMoveText ? (
                <span>
                  Last move:{' '}
                  <strong className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {lastMoveText}
                  </strong>
                </span>
              ) : (
                <span>
                  {settings.gameMode === 'local' || settings.playerSide === 'red'
                    ? 'Select or drag a Red piece to play your opening move.'
                    : 'Waiting for Red to play the opening move.'}
                </span>
              )}
            </div>
          </div>

          {/* Right column: Game Controls, Match Setup & Move Log */}
          <GamePanel
            gameMode={settings.gameMode}
            turn={displayedSnapshot.turn}
            playerSide={settings.playerSide}
            isComputerThinking={isComputerThinking}
            gameResult={gameResult}
            capturedByRed={capturedByRed}
            capturedByBlack={capturedByBlack}
            history={liveSnapshot.history}
            viewPly={viewPly}
            totalPlies={totalPlies}
            hintActive={hintActive}
            hintLoading={hintLoading}
            canUndo={canUndo}
            settings={settings}
            stats={stats}
            onHintToggle={handleHintToggle}
            onUndo={handleUndo}
            onFlip={() => setFlipped((prev) => !prev)}
            onResign={handleResign}
            onStartNewGame={startNewGame}
            onOpenRules={() => setShowRules(true)}
            onOpenFen={() => setShowFen(true)}
            onSelectPly={handleSelectPly}
            onDifficultyChange={handleDifficultyChange}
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

      {/* Go Dojo–style full-width footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-chrome)] py-4 text-center text-xs text-[var(--text-muted)]">
        <span>
          An app from{' '}
          <a
            href="https://alvinlim.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent-text)] transition-colors hover:underline underline-offset-2"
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
        className="max-w-sm"
      >
        <div className="dojo-card w-full rounded-2xl p-6 text-center shadow-2xl">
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
            className="mt-4 text-2xl font-semibold text-[var(--text-primary)]"
            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
          >
            {gameOverHeadline}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{gameResult.reason}</p>
          <p className="mt-3 text-xs tabular-nums text-[var(--text-muted)]">
            {Math.ceil(liveSnapshot.history.length / 2)} moves
            {settings.gameMode === 'ai'
              ? ` · Record ${stats.wins}W / ${stats.losses}L / ${stats.draws}D`
              : ' · 2-Player Local'}
          </p>
          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={() => setShowGameOverBanner(false)}
              className="dojo-btn-outline flex-1 rounded-lg py-2.5 text-sm font-medium"
            >
              Review Board
            </button>
            <button
              type="button"
              autoFocus
              onClick={() =>
                startNewGame(settings.gameMode, settings.playerSide, settings.difficulty)
              }
              className="dojo-btn-accent flex-1 rounded-lg py-2.5 text-sm font-medium"
            >
              Play Again
            </button>
          </div>
        </div>
      </Modal>

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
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

import {
  BOARD_COLS,
  BOARD_ROWS,
  Board,
  Difficulty,
  HintCandidate,
  HintResult,
  Move,
  PieceType,
  Side,
} from './types';
import {
  PIECE_VALUE,
  applyMoveInPlace,
  boardToKey,
  cloneBoard,
  formatMoveNotation,
  getAllLegalMoves,
  getLegalCaptureMoves,
  isInCheck,
  oppositeSide,
  undoMoveInPlace,
} from './xiangqi';
import { formatMoveTraditional } from './notation';
import { pickOpeningBookMove } from './openingBook';
import {
  SIDE_TO_MOVE_HI,
  SIDE_TO_MOVE_LO,
  TT_EXACT,
  TT_LOWER,
  TT_UPPER,
  TranspositionTable,
  computeBoardHash,
  encodeMove,
  getZobristHi,
  getZobristLo,
} from './zobrist';

// Piece-square tables oriented from Red's perspective (row 0 = top enemy rank, row 9 = Red back rank)
// Values are in centipawns.
const PST_SOLDIER: number[][] = [
  [9, 9, 9, 11, 13, 11, 9, 9, 9],
  [19, 24, 34, 42, 44, 42, 34, 24, 19],
  [19, 24, 32, 37, 37, 37, 32, 24, 19],
  [19, 23, 27, 29, 30, 29, 27, 23, 19],
  [14, 18, 20, 27, 29, 27, 20, 18, 14],
  [7, 0, 13, 0, 16, 0, 13, 0, 7],
  [7, 0, 7, 0, 15, 0, 7, 0, 7],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
];

const PST_HORSE: number[][] = [
  [4, 8, 16, 12, 4, 12, 16, 8, 4],
  [4, 10, 28, 16, 8, 16, 28, 10, 4],
  [12, 14, 16, 20, 18, 20, 16, 14, 12],
  [8, 24, 18, 24, 20, 24, 18, 24, 8],
  [6, 16, 14, 18, 16, 18, 14, 16, 6],
  [4, 12, 16, 14, 12, 14, 16, 12, 4],
  [2, 6, 8, 6, 10, 6, 8, 6, 2],
  [4, 2, 8, 8, 4, 8, 8, 2, 4],
  [0, 2, 4, 4, -2, 4, 4, 2, 0],
  [0, -4, 0, 0, 0, 0, 0, -4, 0],
];

const PST_CHARIOT: number[][] = [
  [14, 14, 12, 18, 16, 18, 12, 14, 14],
  [16, 20, 18, 24, 26, 24, 18, 20, 16],
  [12, 12, 12, 18, 18, 18, 12, 12, 12],
  [12, 18, 16, 22, 22, 22, 16, 18, 12],
  [12, 14, 12, 18, 18, 18, 12, 14, 12],
  [12, 16, 14, 20, 20, 20, 14, 16, 12],
  [6, 10, 8, 14, 14, 14, 8, 10, 6],
  [4, 8, 6, 14, 12, 14, 6, 8, 4],
  [8, 4, 8, 16, 8, 16, 8, 4, 8],
  [-2, 10, 6, 14, 12, 14, 6, 10, -2],
];

const PST_CANNON: number[][] = [
  [6, 4, 0, -10, -12, -10, 0, 4, 6],
  [2, 2, 0, -4, -14, -4, 0, 2, 2],
  [2, 2, 0, -10, -8, -10, 0, 2, 2],
  [0, 0, -2, 4, 10, 4, -2, 0, 0],
  [0, 0, 0, 2, 8, 2, 0, 0, 0],
  [-2, 0, 4, 2, 6, 2, 4, 0, -2],
  [0, 0, 0, 2, 4, 2, 0, 0, 0],
  [4, 0, 8, 6, 10, 6, 8, 0, 4],
  [0, 2, 4, 6, 6, 6, 4, 2, 0],
  [0, 0, 2, 6, 6, 6, 2, 0, 0],
];

const PST_ELEPHANT: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 2, 0, 0, 0, 2, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [4, 0, 0, 0, 8, 0, 0, 0, 4],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 4, 0, 0, 0, 4, 0, 0],
];

const PST_ADVISOR: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 2, 0, 2, 0, 0, 0],
  [0, 0, 0, 0, 6, 0, 0, 0, 0],
  [0, 0, 0, 4, 0, 4, 0, 0, 0],
];

const PST_GENERAL: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, -4, 0, 0, 0, 0],
  [0, 0, 0, 2, 4, 2, 0, 0, 0],
  [0, 0, 0, 4, 8, 4, 0, 0, 0],
];

const PST_MAP: Record<PieceType, number[][]> = {
  soldier: PST_SOLDIER,
  horse: PST_HORSE,
  chariot: PST_CHARIOT,
  cannon: PST_CANNON,
  elephant: PST_ELEPHANT,
  advisor: PST_ADVISOR,
  general: PST_GENERAL,
};

export const MATE_SCORE = 50000;
const MATE_THRESHOLD = MATE_SCORE - 500;
const INF = 1000000;
const MAX_QUIESCENCE_DEPTH = 6;
const MAX_PLY = 32;

// Persistent transposition table reused across turns inside the worker/thread
const globalTT = new TranspositionTable();

export function clearTranspositionTable(): void {
  globalTT.clear();
}

/**
 * Phase-aware static evaluation in centipawns from the perspective of `side`.
 * Positive = favorable for `side`.
 * Scales Cannon stronger in crowded boards (more screens) and Horse stronger in open endgames.
 */
export function evaluateBoard(board: Board, side: Side): number {
  let redScore = 0;
  let blackScore = 0;
  let totalPieces = 0;

  let redCannons = 0;
  let blackCannons = 0;
  let redHorses = 0;
  let blackHorses = 0;
  let redAdvisors = 0;
  let blackAdvisors = 0;
  let redElephants = 0;
  let blackElephants = 0;

  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      totalPieces++;
      const base = PIECE_VALUE[p.type];
      if (p.side === 'red') {
        redScore += base + PST_MAP[p.type][r][c];
        if (p.type === 'cannon') redCannons++;
        else if (p.type === 'horse') redHorses++;
        else if (p.type === 'advisor') redAdvisors++;
        else if (p.type === 'elephant') redElephants++;
      } else {
        blackScore += base + PST_MAP[p.type][9 - r][c];
        if (p.type === 'cannon') blackCannons++;
        else if (p.type === 'horse') blackHorses++;
        else if (p.type === 'advisor') blackAdvisors++;
        else if (p.type === 'elephant') blackElephants++;
      }
    }
  }

  // Game phase adjustment (crowdedness in [0..1] based on total piece count 2..32)
  const crowded = Math.max(0, Math.min(1, (totalPieces - 8) / 24));
  const cannonAdj = Math.round((crowded - 0.35) * 55); // +35 in opening, -20 in sparse endgame
  const horseAdj = Math.round((0.55 - crowded) * 65); // -29 in opening, +36 in open endgame

  redScore += redCannons * cannonAdj + redHorses * horseAdj;
  blackScore += blackCannons * cannonAdj + blackHorses * horseAdj;

  // Palace defender synergy (having complete Advisor / Elephant pairs)
  if (redAdvisors === 2) redScore += 18;
  if (blackAdvisors === 2) blackScore += 18;
  if (redElephants === 2) redScore += 15;
  if (blackElephants === 2) blackScore += 15;

  const diff = redScore - blackScore;
  return side === 'red' ? diff + 8 : -diff + 8;
}

interface SearchContext {
  nodes: number;
  deadline: number;
  aborted: boolean;
  killers: number[][]; // [ply][2] encoded killer moves
  pathHashes: Set<string>;
  historyCounts: Map<string, number>;
}

function hashToMapKey(hi: number, lo: number): string {
  return `${hi}:${lo}`;
}

function scoreMoveForOrdering(
  board: Board,
  move: Move,
  ttMove: number,
  ply: number,
  killers: number[][]
): number {
  const encoded = encodeMove(move);
  if (ttMove !== 0 && encoded === ttMove) return 1_000_000;

  const mover = board[move.from.row][move.from.col];
  const captured = board[move.to.row][move.to.col];

  if (captured && mover) {
    // MVV-LVA: prioritize capturing high-value pieces with low-value pieces
    return 100_000 + PIECE_VALUE[captured.type] * 10 - PIECE_VALUE[mover.type];
  }

  if (ply < MAX_PLY) {
    const k = killers[ply];
    if (k[0] === encoded) return 50_000;
    if (k[1] === encoded) return 45_000;
  }

  if (mover) {
    const table = PST_MAP[mover.type];
    const fromR = mover.side === 'red' ? move.from.row : 9 - move.from.row;
    const toR = mover.side === 'red' ? move.to.row : 9 - move.to.row;
    return table[toR][move.to.col] - table[fromR][move.from.col];
  }

  return 0;
}

function recordKiller(killers: number[][], ply: number, encoded: number): void {
  if (ply >= MAX_PLY) return;
  const k = killers[ply];
  if (k[0] !== encoded) {
    k[1] = k[0];
    k[0] = encoded;
  }
}

function checkTimeout(ctx: SearchContext): boolean {
  if (ctx.aborted) return true;
  if ((ctx.nodes & 511) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return true;
  }
  return false;
}

function updateHashForMove(
  hi: number,
  lo: number,
  mover: NonNullable<Board[number][number]>,
  captured: Board[number][number],
  move: Move
): [number, number] {
  let nextHi = (hi ^ getZobristHi(mover, move.from.row, move.from.col)) >>> 0;
  let nextLo = (lo ^ getZobristLo(mover, move.from.row, move.from.col)) >>> 0;
  if (captured) {
    nextHi = (nextHi ^ getZobristHi(captured, move.to.row, move.to.col)) >>> 0;
    nextLo = (nextLo ^ getZobristLo(captured, move.to.row, move.to.col)) >>> 0;
  }
  nextHi = (nextHi ^ getZobristHi(mover, move.to.row, move.to.col) ^ SIDE_TO_MOVE_HI) >>> 0;
  nextLo = (nextLo ^ getZobristLo(mover, move.to.row, move.to.col) ^ SIDE_TO_MOVE_LO) >>> 0;
  return [nextHi, nextLo];
}

function scoreToTT(score: number, ply: number): number {
  if (score >= MATE_THRESHOLD) return score + ply;
  if (score <= -MATE_THRESHOLD) return score - ply;
  return score;
}

function scoreFromTT(score: number, ply: number): number {
  if (score >= MATE_THRESHOLD) return score - ply;
  if (score <= -MATE_THRESHOLD) return score + ply;
  return score;
}

/**
 * Quiescence search:
 * - When IN CHECK, never allows stand-pat; searches all legal check evasions so forced mates/forks aren't hidden.
 * - When NOT in check, generates captures directly via `getLegalCaptureMoves` for speed.
 */
function quiescence(
  board: Board,
  side: Side,
  ply: number,
  qDepth: number,
  alpha: number,
  beta: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if (checkTimeout(ctx)) return 0;

  const inCheck = isInCheck(board, side);
  let best = -INF;

  if (!inCheck) {
    const standPat = evaluateBoard(board, side);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    best = standPat;
    if (qDepth <= 0) return standPat;
  } else if (qDepth <= 0) {
    // Even at qDepth limit, verify whether we are mated
    const evasions = getAllLegalMoves(board, side);
    if (evasions.length === 0) return -MATE_SCORE + ply;
    return evaluateBoard(board, side);
  }

  const moves = inCheck ? getAllLegalMoves(board, side) : getLegalCaptureMoves(board, side);
  if (inCheck && moves.length === 0) {
    return -MATE_SCORE + ply;
  }

  moves.sort(
    (a, b) => scoreMoveForOrdering(board, b, 0, ply, ctx.killers) - scoreMoveForOrdering(board, a, 0, ply, ctx.killers)
  );

  for (const move of moves) {
    // Delta pruning for hopeless captures when not in check
    if (!inCheck) {
      const target = board[move.to.row][move.to.col];
      if (target && best + PIECE_VALUE[target.type] + 180 < alpha) {
        continue;
      }
    }

    const captured = applyMoveInPlace(board, move);
    const val = -quiescence(board, oppositeSide(side), ply + 1, qDepth - 1, -beta, -alpha, ctx);
    undoMoveInPlace(board, move, captured);

    if (ctx.aborted) return 0;
    if (val > best) best = val;
    if (val >= beta) return beta;
    if (val > alpha) alpha = val;
  }

  return best === -INF ? alpha : best;
}

/**
 * Negamax alpha-beta search with Transposition Table, repetition awareness,
 * killer move ordering, check extensions, and quiescence search.
 */
function negamax(
  board: Board,
  side: Side,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
  hi: number,
  lo: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if (checkTimeout(ctx)) return 0;

  // Repetition detection inside search
  const posKey = hashToMapKey(hi, lo);
  if (ply > 0 && (ctx.pathHashes.has(posKey) || (ctx.historyCounts.get(posKey) ?? 0) >= 2)) {
    // Penalize perpetual check slightly if side is giving check, otherwise treat repetition as draw (0)
    return 0;
  }

  const origAlpha = alpha;
  const ttEntry = globalTT.probe(hi, lo);
  let ttMove = 0;

  if (ttEntry.hit) {
    ttMove = ttEntry.bestMove;
    if (ttEntry.depth >= depth) {
      const ttScore = scoreFromTT(ttEntry.score, ply);
      if (ttEntry.flag === TT_EXACT) return ttScore;
      if (ttEntry.flag === TT_LOWER && ttScore > alpha) alpha = ttScore;
      else if (ttEntry.flag === TT_UPPER && ttScore < beta) beta = ttScore;
      if (alpha >= beta) return ttScore;
    }
  }

  const inCheck = isInCheck(board, side);
  // Single-ply check extension so tactical checks don't hit the horizon blindly
  const effectiveDepth = inCheck && depth === 0 && ply < MAX_PLY - 4 ? 1 : depth;

  if (effectiveDepth <= 0) {
    return quiescence(board, side, ply, MAX_QUIESCENCE_DEPTH, alpha, beta, ctx);
  }

  const moves = getAllLegalMoves(board, side);
  if (moves.length === 0) {
    // In Xiangqi both checkmate and stalemate are losses for side to move
    return -MATE_SCORE + ply;
  }

  moves.sort(
    (a, b) =>
      scoreMoveForOrdering(board, b, ttMove, ply, ctx.killers) -
      scoreMoveForOrdering(board, a, ttMove, ply, ctx.killers)
  );

  ctx.pathHashes.add(posKey);

  let bestScore = -INF;
  let bestMoveEncoded = 0;

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const mover = board[move.from.row][move.from.col]!;
    const captured = applyMoveInPlace(board, move);
    const [nextHi, nextLo] = updateHashForMove(hi, lo, mover, captured, move);

    let score: number;
    if (i === 0) {
      score = -negamax(board, oppositeSide(side), effectiveDepth - 1, ply + 1, -beta, -alpha, nextHi, nextLo, ctx);
    } else {
      // Principal Variation Search (zero-window scout first)
      score = -negamax(
        board,
        oppositeSide(side),
        effectiveDepth - 1,
        ply + 1,
        -alpha - 1,
        -alpha,
        nextHi,
        nextLo,
        ctx
      );
      if (!ctx.aborted && score > alpha && score < beta) {
        score = -negamax(board, oppositeSide(side), effectiveDepth - 1, ply + 1, -beta, -alpha, nextHi, nextLo, ctx);
      }
    }

    undoMoveInPlace(board, move, captured);

    if (ctx.aborted) {
      ctx.pathHashes.delete(posKey);
      return 0;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoveEncoded = encodeMove(move);
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      if (!captured) {
        recordKiller(ctx.killers, ply, encodeMove(move));
      }
      break;
    }
  }

  ctx.pathHashes.delete(posKey);

  let flag = TT_EXACT;
  if (bestScore <= origAlpha) flag = TT_UPPER;
  else if (bestScore >= beta) flag = TT_LOWER;

  globalTT.store(hi, lo, effectiveDepth, scoreToTT(bestScore, ply), flag, bestMoveEncoded);
  return bestScore;
}

/**
 * Evaluates legal moves using Iterative Deepening + Root Alpha-Beta Pruning + Zobrist TT.
 * Discards incomplete iterations on timeout so returned scores are always consistent and sound.
 */
export function analyzePosition(
  sourceBoard: Board,
  side: Side,
  maxDepth = 4,
  topN = 3,
  timeBudgetMs = 2400,
  positionHistory: string[] = []
): HintResult | null {
  const start = Date.now();
  const deadline = start + timeBudgetMs;
  const board = cloneBoard(sourceBoard);
  const legalMoves = getAllLegalMoves(board, side);
  if (legalMoves.length === 0) return null;

  globalTT.nextSearch();

  // Build repetition map for root history (note: exact boardToKey checks for root moves, Zobrist inside tree)
  const rootHistoryCounts = new Map<string, number>();
  for (const k of positionHistory) {
    rootHistoryCounts.set(k, (rootHistoryCounts.get(k) ?? 0) + 1);
  }

  const [rootHi, rootLo] = computeBoardHash(board, side);
  const rootKeyStr = hashToMapKey(rootHi, rootLo);

  const ctx: SearchContext = {
    nodes: 0,
    deadline,
    aborted: false,
    killers: Array.from({ length: MAX_PLY }, () => [0, 0]),
    pathHashes: new Set<string>([rootKeyStr]),
    historyCounts: new Map<string, number>([[rootKeyStr, 1]]),
  };

  // Initial move order from static heuristics + TT
  const ttRoot = globalTT.probe(rootHi, rootLo);
  let orderedMoves = [...legalMoves].sort(
    (a, b) =>
      scoreMoveForOrdering(board, b, ttRoot.bestMove, 0, ctx.killers) -
      scoreMoveForOrdering(board, a, ttRoot.bestMove, 0, ctx.killers)
  );

  // If there is only one legal move, return immediately after a quick evaluation
  if (orderedMoves.length === 1) {
    const onlyMove = orderedMoves[0];
    const piece = sourceBoard[onlyMove.from.row][onlyMove.from.col]!;
    const captured = sourceBoard[onlyMove.to.row][onlyMove.to.col];
    const nextBoard = cloneBoard(sourceBoard);
    applyMoveInPlace(nextBoard, onlyMove);
    const score = -evaluateBoard(nextBoard, oppositeSide(side));
    const check = isInCheck(nextBoard, oppositeSide(side));
    const redScore = side === 'red' ? score : -score;
    const cand: HintCandidate = {
      move: onlyMove,
      piece,
      score,
      redScore,
      notation: formatMoveNotation(piece, onlyMove, !!captured, check),
      traditionalNotation: formatMoveTraditional(sourceBoard, piece, onlyMove, check),
    };
    return {
      side,
      bestMove: cand.move,
      bestPiece: cand.piece,
      score: cand.score,
      redScore: cand.redScore,
      depth: 1,
      nodes: 1,
      durationMs: Date.now() - start,
      candidates: [cand],
    };
  }

  let completedDepth = 0;
  let completedScored: Array<{ move: Move; score: number }> = [];

  for (let currentDepth = 1; currentDepth <= maxDepth; currentDepth++) {
    // Always complete depth 1 regardless of tiny time budgets so a valid move is guaranteed
    ctx.aborted = false;
    ctx.deadline = currentDepth === 1 ? start + Math.max(timeBudgetMs, 5000) : deadline;

    const iterScored: Array<{ move: Move; score: number }> = [];
    const wantK = Math.min(topN, orderedMoves.length);
    let rootAlpha = -INF;

    for (let i = 0; i < orderedMoves.length; i++) {
      const move = orderedMoves[i];
      const mover = board[move.from.row][move.from.col]!;
      const captured = applyMoveInPlace(board, move);
      const [nextHi, nextLo] = updateHashForMove(rootHi, rootLo, mover, captured, move);

      // Check immediate threefold repetition against game history at root
      const nextBoardKey = boardToKey(board, oppositeSide(side));
      const priorCount = rootHistoryCounts.get(nextBoardKey) ?? 0;

      let score: number;
      if (priorCount >= 2) {
        // Repeating a position for the 3rd time: if this move gives check, heavily penalize (perpetual check loss!)
        score = isInCheck(board, oppositeSide(side)) ? -MATE_SCORE + 2 : 0;
      } else if (wantK === 1 && i > 0) {
        // Single-best-move root search: narrow alpha aggressively with PVS
        score = -negamax(
          board,
          oppositeSide(side),
          currentDepth - 1,
          1,
          -rootAlpha - 1,
          -rootAlpha,
          nextHi,
          nextLo,
          ctx
        );
        if (!ctx.aborted && score > rootAlpha) {
          score = -negamax(
            board,
            oppositeSide(side),
            currentDepth - 1,
            1,
            -INF,
            -rootAlpha,
            nextHi,
            nextLo,
            ctx
          );
        }
      } else {
        // Multi-candidate (top-K) root search: keep exact scores for the top K moves, prune below K-th best
        score = -negamax(
          board,
          oppositeSide(side),
          currentDepth - 1,
          1,
          -INF,
          -rootAlpha,
          nextHi,
          nextLo,
          ctx
        );
      }

      undoMoveInPlace(board, move, captured);

      if (ctx.aborted) break;

      iterScored.push({ move, score });

      // Update rootAlpha threshold
      if (wantK === 1) {
        if (score > rootAlpha) rootAlpha = score;
      } else if (iterScored.length >= wantK) {
        // Maintain alpha at the K-th highest score - 1 so all top-K candidates remain exact
        const topScores = iterScored.map((s) => s.score).sort((a, b) => b - a);
        const kthScore = topScores[wantK - 1];
        if (kthScore - 1 > rootAlpha) {
          rootAlpha = kthScore - 1;
        }
      }
    }

    if (ctx.aborted) {
      // Discard partial iteration — keep the last completely verified depth!
      break;
    }

    iterScored.sort((a, b) => b.score - a.score);
    completedScored = iterScored;
    completedDepth = currentDepth;

    // Re-order moves for the next deeper iteration (best moves first -> massive alpha-beta cutoffs)
    orderedMoves = iterScored.map((s) => s.move);

    // Store root PV in TT
    if (iterScored.length > 0) {
      globalTT.store(
        rootHi,
        rootLo,
        currentDepth,
        scoreToTT(iterScored[0].score, 0),
        TT_EXACT,
        encodeMove(iterScored[0].move)
      );
    }

    // Stop early if forced mate is found or remaining time is too small for another ply
    if (Math.abs(iterScored[0].score) >= MATE_THRESHOLD) break;
    if (Date.now() - start > timeBudgetMs * 0.55) break;
  }

  // Filter moves that actually have exact scores (top wantK)
  const candidates: HintCandidate[] = completedScored.slice(0, topN).map(({ move, score }) => {
    const piece = sourceBoard[move.from.row][move.from.col]!;
    const captured = sourceBoard[move.to.row][move.to.col];
    const nextBoard = cloneBoard(sourceBoard);
    applyMoveInPlace(nextBoard, move);
    const check = isInCheck(nextBoard, oppositeSide(side));
    const redScore = side === 'red' ? score : -score;
    return {
      move,
      piece,
      score,
      redScore,
      notation: formatMoveNotation(piece, move, !!captured, check),
      traditionalNotation: formatMoveTraditional(sourceBoard, piece, move, check),
    };
  });

  const best = candidates[0];
  return {
    side,
    bestMove: best.move,
    bestPiece: best.piece,
    score: best.score,
    redScore: best.redScore,
    depth: completedDepth,
    nodes: ctx.nodes,
    durationMs: Date.now() - start,
    candidates,
  };
}

/**
 * Selects the computer opponent's move based on difficulty level.
 * Uses the classical opening book on early moves and distinct iterative-deepening depths per tier.
 */
export function chooseComputerMove(
  board: Board,
  side: Side,
  difficulty: Difficulty,
  positionHistory: string[] = []
): HintResult | null {
  // Check canonical Xiangqi opening book first for varied, authentic openings
  const useBook = difficulty !== 'easy' || Math.random() < 0.65;
  if (useBook) {
    const bookMove = pickOpeningBookMove(board, side);
    if (bookMove) {
      const piece = board[bookMove.from.row][bookMove.from.col]!;
      const captured = board[bookMove.to.row][bookMove.to.col];
      const nextBoard = cloneBoard(board);
      applyMoveInPlace(nextBoard, bookMove);
      const check = isInCheck(nextBoard, oppositeSide(side));
      const score = -evaluateBoard(nextBoard, oppositeSide(side));
      const redScore = side === 'red' ? score : -score;
      const cand: HintCandidate = {
        move: bookMove,
        piece,
        score,
        redScore,
        notation: formatMoveNotation(piece, bookMove, !!captured, check),
        traditionalNotation: formatMoveTraditional(board, piece, bookMove, check),
      };
      return {
        side,
        bestMove: bookMove,
        bestPiece: piece,
        score,
        redScore,
        depth: 0,
        nodes: 1,
        durationMs: 1,
        candidates: [cand],
        isBookMove: true,
      };
    }
  }

  if (difficulty === 'easy') {
    const analysis = analyzePosition(board, side, 2, 4, 600, positionHistory);
    if (!analysis || analysis.candidates.length === 0) return analysis;
    // Allow natural variety among reasonable moves on Easy while never hanging the general
    const top = analysis.candidates[0];
    if (Math.abs(top.score) >= MATE_THRESHOLD) return analysis;
    const playable = analysis.candidates.filter((c) => top.score - c.score <= 150);
    const chosen = playable[Math.floor(Math.random() * playable.length)] || top;
    return {
      ...analysis,
      bestMove: chosen.move,
      bestPiece: chosen.piece,
      score: chosen.score,
      redScore: chosen.redScore,
    };
  }

  if (difficulty === 'medium') {
    const analysis = analyzePosition(board, side, 3, 3, 1400, positionHistory);
    if (!analysis || analysis.candidates.length <= 1) return analysis;
    // Tiny tie-breaking variety among near-identical moves (within 10cp) so games aren't 100% deterministic
    const top = analysis.candidates[0];
    if (Math.abs(top.score) >= MATE_THRESHOLD) return analysis;
    const tied = analysis.candidates.filter((c) => top.score - c.score <= 10);
    const chosen = tied[Math.floor(Math.random() * tied.length)] || top;
    return {
      ...analysis,
      bestMove: chosen.move,
      bestPiece: chosen.piece,
      score: chosen.score,
      redScore: chosen.redScore,
    };
  }

  // Hard: iterative deepening up to depth 5 with root PVS, Zobrist TT, and capture-only quiescence
  return analyzePosition(board, side, 5, 1, 2600, positionHistory);
}

export function formatEvalScore(redCentipawns: number): string {
  if (Math.abs(redCentipawns) >= MATE_THRESHOLD) {
    return redCentipawns > 0 ? '+M' : '-M';
  }
  const pawns = redCentipawns / 100;
  const sign = pawns > 0.005 ? '+' : '';
  return `${sign}${pawns.toFixed(2)}`;
}

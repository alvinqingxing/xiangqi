import { BOARD_COLS, BOARD_ROWS, Board, Move, Piece, PieceType, Side } from './types';

const PIECE_INDEX: Record<PieceType, number> = {
  general: 0,
  advisor: 1,
  elephant: 2,
  horse: 3,
  chariot: 4,
  cannon: 5,
  soldier: 6,
};

// 14 piece-side kinds (0..6 red, 7..13 black) * 90 squares
const TABLE_LEN = 14 * BOARD_ROWS * BOARD_COLS;
const ZOBRIST_HI = new Uint32Array(TABLE_LEN);
const ZOBRIST_LO = new Uint32Array(TABLE_LEN);

// Deterministic Mulberry32 PRNG for reproducible Zobrist keys
function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0);
  };
}

const rng = createPrng(0x5849414e); // "XIAN"
for (let i = 0; i < TABLE_LEN; i++) {
  ZOBRIST_HI[i] = rng();
  ZOBRIST_LO[i] = rng();
}
export const SIDE_TO_MOVE_HI = rng();
export const SIDE_TO_MOVE_LO = rng();

export function pieceSquareIdx(side: Side, type: PieceType, row: number, col: number): number {
  const kind = PIECE_INDEX[type] + (side === 'black' ? 7 : 0);
  return kind * 90 + row * BOARD_COLS + col;
}

export function getZobristHi(piece: Piece, row: number, col: number): number {
  return ZOBRIST_HI[pieceSquareIdx(piece.side, piece.type, row, col)];
}

export function getZobristLo(piece: Piece, row: number, col: number): number {
  return ZOBRIST_LO[pieceSquareIdx(piece.side, piece.type, row, col)];
}

export function computeBoardHash(board: Board, side: Side): [number, number] {
  let hi = 0;
  let lo = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      const idx = pieceSquareIdx(p.side, p.type, r, c);
      hi = (hi ^ ZOBRIST_HI[idx]) >>> 0;
      lo = (lo ^ ZOBRIST_LO[idx]) >>> 0;
    }
  }
  if (side === 'black') {
    hi = (hi ^ SIDE_TO_MOVE_HI) >>> 0;
    lo = (lo ^ SIDE_TO_MOVE_LO) >>> 0;
  }
  return [hi, lo];
}

export function encodeMove(move: Move): number {
  const from = move.from.row * BOARD_COLS + move.from.col;
  const to = move.to.row * BOARD_COLS + move.to.col;
  return (from | (to << 7)) + 1; // +1 so 0 means "no move"
}

export function movesMatchEncoded(move: Move, encoded: number): boolean {
  if (encoded === 0) return false;
  return encodeMove(move) === encoded;
}

export const TT_EXACT = 1;
export const TT_LOWER = 2;
export const TT_UPPER = 3;

const TT_BITS = 17; // 131,072 entries (~1.5 MB flat typed arrays)
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;

export class TranspositionTable {
  private keyHi = new Uint32Array(TT_SIZE);
  private keyLo = new Uint32Array(TT_SIZE);
  private scores = new Int32Array(TT_SIZE);
  private depths = new Int8Array(TT_SIZE);
  private flags = new Uint8Array(TT_SIZE);
  private bestMoves = new Uint16Array(TT_SIZE);
  private generation = new Uint8Array(TT_SIZE);
  private currentGen = 1;

  public nextSearch(): void {
    this.currentGen = (this.currentGen % 254) + 1;
  }

  public clear(): void {
    this.flags.fill(0);
    this.generation.fill(0);
    this.bestMoves.fill(0);
    this.currentGen = 1;
  }

  public probe(
    hi: number,
    lo: number
  ): {
    hit: boolean;
    score: number;
    depth: number;
    flag: number;
    bestMove: number;
  } {
    const idx = lo & TT_MASK;
    if (this.flags[idx] !== 0 && this.keyHi[idx] === hi && this.keyLo[idx] === lo) {
      return {
        hit: true,
        score: this.scores[idx],
        depth: this.depths[idx],
        flag: this.flags[idx],
        bestMove: this.bestMoves[idx],
      };
    }
    return { hit: false, score: 0, depth: -1, flag: 0, bestMove: 0 };
  }

  public store(
    hi: number,
    lo: number,
    depth: number,
    score: number,
    flag: number,
    bestMove: number
  ): void {
    const idx = lo & TT_MASK;
    const samePos = this.flags[idx] !== 0 && this.keyHi[idx] === hi && this.keyLo[idx] === lo;
    const isOld = this.generation[idx] !== this.currentGen;

    // Replace if empty, old search generation, same position with >= depth, or deeper search
    if (this.flags[idx] === 0 || isOld || depth >= this.depths[idx] || (samePos && flag === TT_EXACT)) {
      this.keyHi[idx] = hi;
      this.keyLo[idx] = lo;
      this.scores[idx] = score;
      this.depths[idx] = depth;
      this.flags[idx] = flag;
      if (bestMove !== 0 || !samePos) {
        this.bestMoves[idx] = bestMove;
      }
      this.generation[idx] = this.currentGen;
    }
  }
}

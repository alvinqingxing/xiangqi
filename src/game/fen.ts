import { BOARD_COLS, BOARD_ROWS, Board, Piece, PieceType, Side } from './types';
import { findGeneral, generalsFacing, isInCheck, isInsidePalace, oppositeSide } from './xiangqi';

export const INITIAL_FEN =
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

const PIECE_TO_FEN: Record<PieceType, string> = {
  general: 'K',
  advisor: 'A',
  elephant: 'B',
  horse: 'N',
  chariot: 'R',
  cannon: 'C',
  soldier: 'P',
};

const FEN_TO_PIECE: Record<string, PieceType> = {
  k: 'general',
  a: 'advisor',
  b: 'elephant',
  e: 'elephant', // Common Xiangqi alias
  n: 'horse',
  h: 'horse', // Common Xiangqi alias
  r: 'chariot',
  c: 'cannon',
  p: 'soldier',
};

export interface FenPreset {
  id: string;
  name: string;
  description: string;
  fen: string;
}

export const FEN_PRESETS: FenPreset[] = [
  {
    id: 'initial',
    name: 'Standard Starting Position',
    description: 'Full 32-piece traditional Xiangqi opening setup.',
    fen: INITIAL_FEN,
  },
  {
    id: 'double-chariot-mate',
    name: 'Double Chariot Mate in 1',
    description: 'Red to move and deliver checkmate on the back rank.',
    fen: '3ak4/4a4/9/9/9/9/9/R8/1R7/4K4 w - - 0 1',
  },
  {
    id: 'horse-cannon-tactic',
    name: 'Horse & Cannon Attack',
    description: 'Red coordinates Horse, Cannon, and Chariot against the Black palace.',
    fen: '3akab2/9/4b4/9/4N4/9/9/4C4/3R5/4KA3 w - - 0 1',
  },
  {
    id: 'endgame-study',
    name: 'Endgame: Chariot & Soldier',
    description: 'Classic practical endgame with crossed-river soldier vs defenders.',
    fen: '4k4/4a4/3ab4/9/9/3P5/9/9/4A4/3AKR3 w - - 0 1',
  },
];

export type FenParseResult =
  | {
      ok: true;
      board: Board;
      turn: Side;
      halfMoveClock: number;
      fullMoveNumber: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Exports the board state to a standard UCCI / WXF Xiangqi FEN string.
 */
export function boardToFen(
  board: Board,
  turn: Side,
  halfMoveClock = 0,
  fullMoveNumber = 1
): string {
  const ranks: string[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    let rank = '';
    let empty = 0;
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rank += String(empty);
          empty = 0;
        }
        const ch = PIECE_TO_FEN[p.type];
        rank += p.side === 'red' ? ch : ch.toLowerCase();
      }
    }
    if (empty > 0) rank += String(empty);
    ranks.push(rank);
  }

  const sideToken = turn === 'red' ? 'w' : 'b';
  const hmc = Math.max(0, Math.floor(halfMoveClock));
  const fmn = Math.max(1, Math.floor(fullMoveNumber));
  return `${ranks.join('/')} ${sideToken} - - ${hmc} ${fmn}`;
}

/**
 * Parses and validates a Xiangqi FEN string.
 * Supports standard UCCI/WXF notation (K/A/B/N/R/C/P) as well as E/H aliases and 'w'/'r'/'b' side tokens.
 */
export function parseFen(input: string): FenParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'FEN string is empty.' };
  }

  const parts = trimmed.split(/\s+/);
  const placement = parts[0];
  const sideToken = (parts[1] ?? 'w').toLowerCase();

  if (sideToken !== 'w' && sideToken !== 'r' && sideToken !== 'b') {
    return { ok: false, error: `Invalid side to move "${parts[1]}". Expected "w" (Red) or "b" (Black).` };
  }
  const turn: Side = sideToken === 'b' ? 'black' : 'red';

  const ranks = placement.split('/');
  if (ranks.length !== BOARD_ROWS) {
    return { ok: false, error: `Expected ${BOARD_ROWS} ranks separated by "/", found ${ranks.length}.` };
  }

  const board: Board = Array.from({ length: BOARD_ROWS }, () =>
    Array<Piece | null>(BOARD_COLS).fill(null)
  );

  let nextId = 1;
  let redGenerals = 0;
  let blackGenerals = 0;

  for (let r = 0; r < BOARD_ROWS; r++) {
    let col = 0;
    for (const ch of ranks[r]) {
      if (ch >= '1' && ch <= '9') {
        col += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        const type = FEN_TO_PIECE[lower];
        if (!type) {
          return { ok: false, error: `Unknown piece symbol "${ch}" in rank ${r + 1}.` };
        }
        if (col >= BOARD_COLS) {
          return { ok: false, error: `Rank ${r + 1} has more than ${BOARD_COLS} files.` };
        }
        const side: Side = ch === ch.toUpperCase() ? 'red' : 'black';
        if (type === 'general') {
          if (!isInsidePalace(side, r, col)) {
            return {
              ok: false,
              error: `${side === 'red' ? 'Red' : 'Black'} General must be inside its 3×3 palace.`,
            };
          }
          if (side === 'red') redGenerals++;
          else blackGenerals++;
        }
        board[r][col] = {
          id: `${side[0]}-${type[0]}-${nextId++}`,
          side,
          type,
        };
        col++;
      }
    }
    if (col !== BOARD_COLS) {
      return {
        ok: false,
        error: `Rank ${r + 1} has ${col} files; expected ${BOARD_COLS}.`,
      };
    }
  }

  if (redGenerals !== 1 || blackGenerals !== 1) {
    return {
      ok: false,
      error: 'Position must have exactly one Red General (K) and one Black General (k).',
    };
  }

  if (!findGeneral(board, 'red') || !findGeneral(board, 'black')) {
    return { ok: false, error: 'Generals must be placed inside their palaces.' };
  }

  if (generalsFacing(board)) {
    return { ok: false, error: 'Illegal position: the two Generals are facing each other on an open file.' };
  }

  const waitingSide = oppositeSide(turn);
  if (isInCheck(board, waitingSide)) {
    return {
      ok: false,
      error: `Illegal position: ${waitingSide === 'red' ? 'Red' : 'Black'} is already in check on ${turn === 'red' ? 'Red' : 'Black'}'s turn.`,
    };
  }

  const halfMoveClock = parts[4] !== undefined ? Number(parts[4]) : 0;
  const fullMoveNumber = parts[5] !== undefined ? Number(parts[5]) : 1;

  if (!Number.isFinite(halfMoveClock) || halfMoveClock < 0) {
    return { ok: false, error: 'Half-move clock must be a non-negative integer.' };
  }
  if (!Number.isFinite(fullMoveNumber) || fullMoveNumber < 1) {
    return { ok: false, error: 'Full-move number must be a positive integer.' };
  }

  return {
    ok: true,
    board,
    turn,
    halfMoveClock: Math.floor(halfMoveClock),
    fullMoveNumber: Math.floor(fullMoveNumber),
  };
}

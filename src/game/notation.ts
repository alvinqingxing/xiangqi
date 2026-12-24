import { BOARD_ROWS, Board, Move, Piece, Side } from './types';
import { PIECE_HANZI } from './xiangqi';

export const RED_FILE_LABELS = ['九', '八', '七', '六', '五', '四', '三', '二', '一'] as const;
export const BLACK_FILE_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

const RED_NUMERALS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;

function formatNumber(side: Side, n: number): string {
  if (side === 'red') {
    return RED_NUMERALS[n] ?? String(n);
  }
  return String(n);
}

/**
 * Converts a board column (0..8) into the side's traditional file number (1..9).
 * Red counts right-to-left (col 8 -> 1, col 0 -> 9).
 * Black counts left-to-right (col 0 -> 1, col 8 -> 9).
 */
export function colToTraditionalFile(side: Side, col: number): number {
  return side === 'red' ? 9 - col : col + 1;
}

/**
 * Formats a move in traditional Chinese Xiangqi notation (e.g., 炮二平五, 馬8進7, 前車進二+).
 * Requires the board state *before* the move is applied so same-file pieces can be disambiguated.
 */
export function formatMoveTraditional(
  boardBeforeMove: Board,
  piece: Piece,
  move: Move,
  isCheck: boolean
): string {
  const { side, type } = piece;
  const hanzi = PIECE_HANZI[side][type];

  // Find all friendly pieces of the same type on the starting file
  const sameFileRows: number[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const p = boardBeforeMove[r][move.from.col];
    if (p && p.side === side && p.type === type) {
      sameFileRows.push(r);
    }
  }

  // Sort from front (closest to opponent's back rank) to rear
  sameFileRows.sort((a, b) => (side === 'red' ? a - b : b - a));

  let prefix: string;
  if (sameFileRows.length <= 1) {
    const fromFile = colToTraditionalFile(side, move.from.col);
    prefix = `${hanzi}${formatNumber(side, fromFile)}`;
  } else {
    const idx = sameFileRows.indexOf(move.from.row);
    if (sameFileRows.length === 2) {
      prefix = `${idx === 0 ? '前' : '後'}${hanzi}`;
    } else if (sameFileRows.length === 3) {
      const labels = ['前', '中', '後'] as const;
      prefix = `${labels[idx] ?? '中'}${hanzi}`;
    } else {
      prefix = `${formatNumber(side, idx + 1)}${hanzi}`;
    }
  }

  const rowDiff = move.to.row - move.from.row;
  let action: string;
  let target: string;

  if (rowDiff === 0) {
    action = '平';
    target = formatNumber(side, colToTraditionalFile(side, move.to.col));
  } else {
    const isForward = side === 'red' ? rowDiff < 0 : rowDiff > 0;
    action = isForward ? '進' : '退';
    if (type === 'advisor' || type === 'elephant' || type === 'horse') {
      target = formatNumber(side, colToTraditionalFile(side, move.to.col));
    } else {
      target = formatNumber(side, Math.abs(rowDiff));
    }
  }

  return `${prefix}${action}${target}${isCheck ? '+' : ''}`;
}

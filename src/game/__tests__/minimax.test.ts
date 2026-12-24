import { beforeEach, describe, expect, it } from 'vitest';
import {
  MATE_SCORE,
  analyzePosition,
  chooseComputerMove,
  clearTranspositionTable,
} from '../minimax';
import { parseFen } from '../fen';
import { applyMove, createInitialBoard, getAllLegalMoves, getGameResult } from '../xiangqi';
import { pickOpeningBookMove } from '../openingBook';

function mustParseFen(fen: string) {
  const res = parseFen(fen);
  if (!res.ok) throw new Error(`Failed to parse test FEN: ${res.error}`);
  return res;
}

describe('Minimax AI Engine', () => {
  beforeEach(() => {
    clearTranspositionTable();
  });

  it('finds a forced mate-in-1 immediately', () => {
    // Black General at (0,4), advisors at (0,3) and (1,4). Red Chariots at (7,0) and (8,1).
    // Moving Chariot (7,0) -> (0,0) isn't mate because advisor at (0,3) blocks!
    // Use clean double-chariot back-rank mate: Black General at (0,4), Red Chariot at (1,0) and (2,1)
    // Wait: (2,1) -> (0,1) checks (0,4) while (1,0) seals rank 1 -> Checkmate!
    const { board } = mustParseFen('4k4/R8/1R7/9/9/9/9/9/9/3K5 w - - 0 1');
    const result = analyzePosition(board, 'red', 3, 3, 1500);
    expect(result).not.toBeNull();
    expect(result!.score).toBeGreaterThanOrEqual(MATE_SCORE - 50);

    const after = applyMove(board, result!.bestMove);
    const outcome = getGameResult(after, 'black', {}, 1);
    expect(outcome.status).toBe('checkmate');
    expect(outcome.winner).toBe('red');
  });

  it('captures an undefended enemy Chariot', () => {
    // Red Chariot at (5,0), undefended Black Chariot at (5,8)
    const { board } = mustParseFen('3ak4/4a4/9/9/9/R7r/9/9/4A4/4KA3 w - - 0 1');
    const result = analyzePosition(board, 'red', 3, 3, 1500);
    expect(result).not.toBeNull();
    expect(result!.bestMove.from).toEqual({ row: 5, col: 0 });
    expect(result!.bestMove.to).toEqual({ row: 5, col: 8 });
  });

  it('finds a forced mate-in-2 cleanly', () => {
    // Red Chariots at (2,0) and (3,1); Black General at (0,4) with advisor at (1,4)
    // 1. R(3,1)->(1,1) checks? No, (1,4) is on rank 1.
    // Clean mate in 2: Black General at (0,3), Black Advisor at (1,4), Red Chariot at (2,0), Red Chariot at (3,1)
    // Wait: 1. R(2,0)->(0,0)+ forces K(0,3)->(1,3), 2. R(3,1)->(1,1)#!
    const { board } = mustParseFen('3k5/4a4/R8/1R7/9/9/9/9/9/4K4 w - - 0 1');
    const result = analyzePosition(board, 'red', 4, 1, 2000);
    expect(result).not.toBeNull();
    expect(result!.score).toBeGreaterThanOrEqual(MATE_SCORE - 50);
  });

  it('returns legal moves from the classical opening book', () => {
    const board = createInitialBoard();
    const legal = getAllLegalMoves(board, 'red');
    const bookMove = pickOpeningBookMove(board, 'red');
    expect(bookMove).not.toBeNull();
    expect(
      legal.some(
        (m) =>
          m.from.row === bookMove!.from.row &&
          m.from.col === bookMove!.from.col &&
          m.to.row === bookMove!.to.row &&
          m.to.col === bookMove!.to.col
      )
    ).toBe(true);
  });

  it('returns sound depth-1 fallback even under an ultra-tight time budget', () => {
    // Red has a free capture of a Black Chariot; ensure 1ms timeout still completes depth 1 cleanly
    const { board } = mustParseFen('3ak4/4a4/9/9/9/R7r/9/9/4A4/4KA3 w - - 0 1');
    const result = analyzePosition(board, 'red', 5, 3, 1);
    expect(result).not.toBeNull();
    expect(result!.depth).toBeGreaterThanOrEqual(1);
    expect(result!.bestMove.to).toEqual({ row: 5, col: 8 });
  });

  it('chooseComputerMove works across all three difficulty levels', () => {
    const { board } = mustParseFen('3akab2/9/4b4/9/4N4/9/9/4C4/3R5/4KA3 w - - 0 1');
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const res = chooseComputerMove(board, 'red', diff);
      expect(res).not.toBeNull();
      expect(res!.depth).toBeGreaterThanOrEqual(1);
    }
  });
});

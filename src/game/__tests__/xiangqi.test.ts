import { describe, expect, it } from 'vitest';
import {
  applyMove,
  boardToKey,
  createInitialBoard,
  detectPerpetualCheck,
  generalsFacing,
  getAllLegalMoves,
  getGameResult,
  getLegalCaptureMoves,
  getLegalMovesForSquare,
  isInCheck,
} from '../xiangqi';
import { parseFen } from '../fen';
import { MoveRecord } from '../types';

function mustParseFen(fen: string) {
  const res = parseFen(fen);
  if (!res.ok) throw new Error(`Failed to parse test FEN: ${res.error}`);
  return res;
}

describe('Xiangqi Rules & Move Generation', () => {
  it('initializes standard 32-piece board with 44 legal Red opening moves', () => {
    const board = createInitialBoard();
    let count = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell) count++;
      }
    }
    expect(count).toBe(32);
    expect(getAllLegalMoves(board, 'red').length).toBe(44);
    expect(isInCheck(board, 'red')).toBe(false);
    expect(isInCheck(board, 'black')).toBe(false);
  });

  it('enforces General palace bounds and flying-general rule', () => {
    // Red General at (9,4), Black General at (0,4), Red Horse blocking at (5,4)
    const { board } = mustParseFen('4k4/9/9/9/9/4N4/9/9/9/4K4 w - - 0 1');
    expect(generalsFacing(board)).toBe(false);

    // Horse at (5,4) is completely pinned because moving off file 4 exposes flying generals
    expect(getLegalMovesForSquare(board, 5, 4)).toHaveLength(0);

    // Red General at (9,4) can move inside palace (left, right, up), never outside
    const genMoves = getLegalMovesForSquare(board, 9, 4);
    expect(genMoves).toHaveLength(3);
    expect(genMoves.every((m) => m.to.row >= 7 && m.to.row <= 9 && m.to.col >= 3 && m.to.col <= 5)).toBe(true);
  });

  it('blocks Horse movement when horse leg is occupied', () => {
    // Red Horse at (5,4) with a blocking soldier at (4,4) (top leg)
    const { board } = mustParseFen('4k4/9/9/9/4P4/4N4/9/9/9/3K5 w - - 0 1');
    const horseMoves = getLegalMovesForSquare(board, 5, 4);
    // Upward 2-step L-jumps (-2,-1) and (-2,+1) must be blocked
    expect(horseMoves.some((m) => m.to.row === 3 && m.to.col === 3)).toBe(false);
    expect(horseMoves.some((m) => m.to.row === 3 && m.to.col === 5)).toBe(false);
    // Other 6 L-jumps remain legal
    expect(horseMoves.length).toBe(6);
  });

  it('enforces Elephant river boundary and elephant-eye blocking', () => {
    // Red Elephant at (5,2) cannot cross to row 3; eye at (6,3) blocked by soldier
    const { board } = mustParseFen('4k4/9/9/9/9/2B6/3P5/9/9/3K5 w - - 0 1');
    const elephantMoves = getLegalMovesForSquare(board, 5, 2);
    // Only (7,0) is legal: (3,0)/(3,4) cross the river, (7,4) is blocked by eye at (6,3)
    expect(elephantMoves).toHaveLength(1);
    expect(elephantMoves[0].to).toEqual({ row: 7, col: 0 });
  });

  it('enforces Cannon screen capture (must jump exactly 1 piece to capture)', () => {
    // Red Cannon at (7,1), screen soldier at (5,1), enemy chariot at (3,1), enemy horse behind at (1,1)
    const { board } = mustParseFen('4k4/1n7/9/1r7/9/1P7/9/1C7/9/3K5 w - - 0 1');
    const cannonMoves = getLegalMovesForSquare(board, 7, 1);
    // Can capture chariot at (3,1), cannot jump 2 screens to capture horse at (1,1)
    expect(cannonMoves.some((m) => m.to.row === 3 && m.to.col === 1)).toBe(true);
    expect(cannonMoves.some((m) => m.to.row === 1 && m.to.col === 1)).toBe(false);
    // Cannot jump screen to land on empty square (4,1)
    expect(cannonMoves.some((m) => m.to.row === 4 && m.to.col === 1)).toBe(false);

    // Legal capture generator returns exactly the chariot capture
    const captures = getLegalCaptureMoves(board, 'red');
    expect(captures.some((m) => m.from.row === 7 && m.to.row === 3 && m.to.col === 1)).toBe(true);
  });

  it('enforces Soldier movement before and after crossing the river', () => {
    // Red soldier at (6,4) (before river) and (4,4) (after river)
    const { board } = mustParseFen('3k5/9/9/9/4P4/9/4P4/9/9/4K4 w - - 0 1');
    const beforeRiver = getLegalMovesForSquare(board, 6, 4);
    expect(beforeRiver).toHaveLength(1);
    expect(beforeRiver[0].to).toEqual({ row: 5, col: 4 });

    const afterRiver = getLegalMovesForSquare(board, 4, 4);
    expect(afterRiver).toHaveLength(3); // forward (3,4), left (4,3), right (4,5)
    expect(afterRiver.some((m) => m.to.row === 5)).toBe(false); // never retreats
  });

  it('treats both checkmate and stalemate as wins for the opponent in Xiangqi', () => {
    // Checkmate: Black General at (0,4), Red Chariot at (0,0) giving check, Red Chariot at (1,1) covering rank 1
    const matePos = mustParseFen('R3k4/1R7/9/9/9/9/9/9/9/3K5 b - - 0 1');
    const mateResult = getGameResult(matePos.board, 'black', {}, 0);
    expect(mateResult.status).toBe('checkmate');
    expect(mateResult.winner).toBe('red');

    // Stalemate: Black General at (0,3), Red General at (9,4) controls file 4, Red Chariot at (1,0) controls row 1
    // Black General is NOT in check, but (0,4) faces Red General and (1,3) is attacked by Red Chariot
    const stalePos = mustParseFen('3k5/R8/9/9/9/9/9/9/9/4K4 b - - 0 1');
    expect(isInCheck(stalePos.board, 'black')).toBe(false);
    const staleResult = getGameResult(stalePos.board, 'black', {}, 0);
    expect(staleResult.status).toBe('stalemate');
    expect(staleResult.winner).toBe('red');
  });

  it('triggers 60-move draw at halfMoveClock >= 120', () => {
    const board = createInitialBoard();
    expect(getGameResult(board, 'red', {}, 119).status).toBe('playing');
    const res = getGameResult(board, 'red', {}, 120);
    expect(res.status).toBe('draw_sixty_move');
    expect(res.winner).toBeNull();
  });

  it('distinguishes perpetual check (長將) loss from normal threefold repetition draw', () => {
    // Red Chariot perpetually checks Black General back and forth:
    // Start: Black General (0,4), Red Chariot (0,1) — Red checks (0,1)->(0,2) or moves between (1,4) and (0,4)
    // Position: Black General at (0,3), Red Chariot at (2,3) [not check? wait (2,3) IS check]
    // Let's construct a clean 4-ply perpetual check loop:
    // Initial (Red to move): Black General at (0,3), Red Chariot at (2,4), Red General at (9,5)
    let board = mustParseFen('3k5/9/4R4/9/9/9/9/9/9/5K3 w - - 0 1').board;
    const initKey = boardToKey(board, 'red');
    const counts: Record<string, number> = { [initKey]: 1 };
    const posHistory: string[] = [initKey];
    const history: MoveRecord[] = [];

    const play = (fr: number, fc: number, tr: number, tc: number) => {
      const piece = board[fr][fc]!;
      const move = { from: { row: fr, col: fc }, to: { row: tr, col: tc } };
      const next = applyMove(board, move);
      const nextSide = piece.side === 'red' ? 'black' : 'red';
      const check = isInCheck(next, nextSide);
      history.push({
        move,
        piece,
        captured: null,
        notation: '',
        traditionalNotation: '',
        isCheck: check,
      });
      board = next;
      const key = boardToKey(board, nextSide);
      counts[key] = (counts[key] || 0) + 1;
      posHistory.push(key);
      return nextSide;
    };

    // Repeat twice to reach 3 occurrences of the checked position (or initial position)
    for (let cycle = 0; cycle < 2; cycle++) {
      play(2, 4, 2, 3); // Red checks Black general at (0,3)
      play(0, 3, 0, 4); // Black steps to (0,4)
      play(2, 3, 2, 4); // Red checks Black general at (0,4)
      play(0, 4, 0, 3); // Black steps back to (0,3) -> repeats initial position!
    }

    const key = boardToKey(board, 'red');
    expect(counts[key]).toBe(3);
    expect(detectPerpetualCheck(history, posHistory, key, 'red')).toBe('red');
    const result = getGameResult(board, 'red', counts, 8, history, posHistory);
    expect(result.status).toBe('perpetual_check');
    expect(result.winner).toBe('black');
  });
});

import { describe, expect, it } from 'vitest';
import { createInitialBoard } from '../xiangqi';
import { formatMoveTraditional } from '../notation';
import { parseFen } from '../fen';

function mustParseFen(fen: string) {
  const res = parseFen(fen);
  if (!res.ok) throw new Error(`Failed to parse test FEN: ${res.error}`);
  return res.board;
}

describe('Traditional Xiangqi Notation', () => {
  it('formats standard Red opening moves with Chinese numerals (right-to-left)', () => {
    const board = createInitialBoard();

    // Central Cannon: h2 (7,7) -> e2 (7,4) => 炮二平五
    const cannon = board[7][7]!;
    expect(
      formatMoveTraditional(board, cannon, { from: { row: 7, col: 7 }, to: { row: 7, col: 4 } }, false)
    ).toBe('炮二平五');

    // Right Horse develops: h0 (9,7) -> g2 (7,6) => 傌二進三
    const horse = board[9][7]!;
    expect(
      formatMoveTraditional(board, horse, { from: { row: 9, col: 7 }, to: { row: 7, col: 6 } }, false)
    ).toBe('傌二進三');

    // 7th-file Soldier advances: c3 (6,2) -> c4 (5,2) => 兵七進一
    const soldier = board[6][2]!;
    expect(
      formatMoveTraditional(board, soldier, { from: { row: 6, col: 2 }, to: { row: 5, col: 2 } }, false)
    ).toBe('兵七進一');

    // Right Elephant: g0 (9,6) -> e2 (7,4) => 相三進五
    const elephant = board[9][6]!;
    expect(
      formatMoveTraditional(board, elephant, { from: { row: 9, col: 6 }, to: { row: 7, col: 4 } }, false)
    ).toBe('相三進五');
  });

  it('formats standard Black moves with Arabic numerals (left-to-right from Black perspective)', () => {
    const board = createInitialBoard();

    // Black right cannon (col 7 = file 8) to center (col 4 = file 5) => 砲8平5
    const cannon = board[2][7]!;
    expect(
      formatMoveTraditional(board, cannon, { from: { row: 2, col: 7 }, to: { row: 2, col: 4 } }, false)
    ).toBe('砲8平5');

    // Black Horse (0,7) -> (2,6) => 馬8進7
    const horse = board[0][7]!;
    expect(
      formatMoveTraditional(board, horse, { from: { row: 0, col: 7 }, to: { row: 2, col: 6 } }, false)
    ).toBe('馬8進7');

    // Black Soldier (3,6) -> (4,6) => 卒7進1
    const soldier = board[3][6]!;
    expect(
      formatMoveTraditional(board, soldier, { from: { row: 3, col: 6 }, to: { row: 4, col: 6 } }, false)
    ).toBe('卒7進1');
  });

  it('disambiguates two pieces of the same type on the same file with 前/後', () => {
    // Two Red Chariots on col 0 (file 9): front at row 3, rear at row 7
    const board = mustParseFen('4k4/9/9/R8/9/9/9/R8/9/3K5 w - - 0 1');
    const frontChariot = board[3][0]!;
    const rearChariot = board[7][0]!;

    expect(
      formatMoveTraditional(board, frontChariot, { from: { row: 3, col: 0 }, to: { row: 1, col: 0 } }, false)
    ).toBe('前俥進二');
    expect(
      formatMoveTraditional(board, rearChariot, { from: { row: 7, col: 0 }, to: { row: 5, col: 0 } }, false)
    ).toBe('後俥進二');
  });

  it('disambiguates three soldiers on the same file with 前/中/後 and appends + for check', () => {
    const board = mustParseFen('4k4/9/4P4/4P4/4P4/9/9/9/9/3K5 w - - 0 1');
    const frontSoldier = board[2][4]!;
    const midSoldier = board[3][4]!;
    const rearSoldier = board[4][4]!;

    expect(
      formatMoveTraditional(board, frontSoldier, { from: { row: 2, col: 4 }, to: { row: 1, col: 4 } }, true)
    ).toBe('前兵進一+');
    expect(
      formatMoveTraditional(board, midSoldier, { from: { row: 3, col: 4 }, to: { row: 3, col: 3 } }, false)
    ).toBe('中兵平六');
    expect(
      formatMoveTraditional(board, rearSoldier, { from: { row: 4, col: 4 }, to: { row: 4, col: 5 } }, false)
    ).toBe('後兵平四');
  });
});

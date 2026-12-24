import { describe, expect, it } from 'vitest';
import { FEN_PRESETS, INITIAL_FEN, boardToFen, parseFen } from '../fen';
import { createInitialBoard } from '../xiangqi';

describe('Xiangqi FEN Import & Export', () => {
  it('round-trips the standard initial position exactly', () => {
    const board = createInitialBoard();
    const exported = boardToFen(board, 'red', 0, 1);
    expect(exported).toBe(INITIAL_FEN);

    const parsed = parseFen(exported);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.turn).toBe('red');
      expect(parsed.halfMoveClock).toBe(0);
      expect(parsed.fullMoveNumber).toBe(1);
      expect(boardToFen(parsed.board, parsed.turn, parsed.halfMoveClock, parsed.fullMoveNumber)).toBe(
        INITIAL_FEN
      );
    }
  });

  it('supports E/H piece aliases and "r" as Red turn token', () => {
    const res = parseFen('rhbakabhr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR r - - 4 12');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.turn).toBe('red');
      expect(res.board[9][1]?.type).toBe('horse');
      expect(res.board[9][2]?.type).toBe('elephant');
      expect(res.halfMoveClock).toBe(4);
      expect(res.fullMoveNumber).toBe(12);
    }
  });

  it('validates all built-in FEN presets cleanly', () => {
    for (const preset of FEN_PRESETS) {
      const parsed = parseFen(preset.fen);
      expect(parsed.ok, `Preset "${preset.name}" failed: ${!parsed.ok ? parsed.error : ''}`).toBe(true);
    }
  });

  it('rejects malformed or illegal positions', () => {
    // Empty
    expect(parseFen('').ok).toBe(false);
    // Wrong number of ranks
    expect(parseFen('4k4/9/4K4 w - - 0 1').ok).toBe(false);
    // Wrong column count
    expect(parseFen('4k3/9/9/9/9/9/9/9/9/4K4 w - - 0 1').ok).toBe(false);
    // General outside palace
    expect(parseFen('k8/9/9/9/9/9/9/9/9/4K4 w - - 0 1').ok).toBe(false);
    // Generals facing each other directly
    expect(parseFen('4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1').ok).toBe(false);
    // Waiting side (Black) is already in check on Black's opponent (Red)'s turn
    expect(parseFen('R3k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1').ok).toBe(false);
  });
});

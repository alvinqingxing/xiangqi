import { Board, Move, Side } from './types';
import { boardToFen } from './fen';
import { getAllLegalMoves } from './xiangqi';

interface BookEntry {
  from: [number, number];
  to: [number, number];
  weight: number;
  name: string;
}

/**
 * Classical Xiangqi opening book indexed by FEN piece placement + side to move.
 * Covers major Red openings (Central Cannon, Flying Elephant, Pawn Opening, Horse Opening)
 * and standard Black defenses (Screen Horses, Same/Opposite-Direction Cannon, Counter-Pawn).
 */
const OPENING_BOOK: Record<string, BookEntry[]> = {
  // Starting position — Red to move
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w': [
    { from: [7, 7], to: [7, 4], weight: 32, name: 'Central Cannon (炮二平五)' },
    { from: [7, 1], to: [7, 4], weight: 28, name: 'Central Cannon (炮八平五)' },
    { from: [6, 2], to: [5, 2], weight: 16, name: 'Angel’s Guide (兵七進一)' },
    { from: [6, 6], to: [5, 6], weight: 12, name: 'Angel’s Guide (兵三進一)' },
    { from: [9, 6], to: [7, 4], weight: 14, name: 'Flying Elephant (相三進五)' },
    { from: [9, 2], to: [7, 4], weight: 10, name: 'Flying Elephant (相七進五)' },
    { from: [9, 7], to: [7, 6], weight: 10, name: 'Horse Opening (傌二進三)' },
    { from: [9, 1], to: [7, 2], weight: 8, name: 'Horse Opening (傌八進七)' },
  ],

  // After Red 1. 炮二平五 (h2->e2) — Black responses
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR b': [
    { from: [0, 7], to: [2, 6], weight: 38, name: 'Screen Horse Defense (馬8進7)' },
    { from: [0, 1], to: [2, 2], weight: 24, name: 'Screen Horse Defense (馬2進3)' },
    { from: [2, 7], to: [2, 4], weight: 20, name: 'Same-Direction Cannon (砲8平5)' },
    { from: [2, 1], to: [2, 4], weight: 16, name: 'Opposite-Direction Cannon (砲2平5)' },
  ],

  // After Red 1. 炮八平五 (b2->e2) — Black responses
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/4C2C1/9/RNBAKABNR b': [
    { from: [0, 1], to: [2, 2], weight: 38, name: 'Screen Horse Defense (馬2進3)' },
    { from: [0, 7], to: [2, 6], weight: 24, name: 'Screen Horse Defense (馬8進7)' },
    { from: [2, 1], to: [2, 4], weight: 20, name: 'Same-Direction Cannon (砲2平5)' },
    { from: [2, 7], to: [2, 4], weight: 16, name: 'Opposite-Direction Cannon (砲8平5)' },
  ],

  // After Red 1. 兵七進一 (c3->c4) — Black responses
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/2P6/P3P1P1P/1C5C1/9/RNBAKABNR b': [
    { from: [2, 1], to: [2, 2], weight: 32, name: 'Pawn-Line Cannon (砲2平3)' },
    { from: [3, 6], to: [4, 6], weight: 28, name: 'Counter-Pawn (卒7進1)' },
    { from: [0, 2], to: [2, 4], weight: 20, name: 'Flying Elephant (象3進5)' },
    { from: [0, 7], to: [2, 6], weight: 18, name: 'Horse Development (馬8進7)' },
  ],

  // After Red 1. 兵三進一 (g3->g4) — Black responses
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/6P2/P1P1P3P/1C5C1/9/RNBAKABNR b': [
    { from: [2, 7], to: [2, 6], weight: 32, name: 'Pawn-Line Cannon (砲8平7)' },
    { from: [3, 2], to: [4, 2], weight: 28, name: 'Counter-Pawn (卒3進1)' },
    { from: [0, 6], to: [2, 4], weight: 20, name: 'Flying Elephant (象7進5)' },
    { from: [0, 1], to: [2, 2], weight: 18, name: 'Horse Development (馬2進3)' },
  ],

  // After Red 1. 相三進五 (g0->e2) — Black responses
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2B2C1/9/RNBAKA1NR b': [
    { from: [2, 1], to: [2, 3], weight: 30, name: 'Palace-Corner Cannon (砲2平4)' },
    { from: [3, 6], to: [4, 6], weight: 26, name: 'Pawn Advance (卒7進1)' },
    { from: [2, 7], to: [2, 4], weight: 24, name: 'Central Cannon (砲8平5)' },
    { from: [0, 7], to: [2, 6], weight: 20, name: 'Horse Development (馬8進7)' },
  ],

  // After Red 1. 相七進五 (c0->e2) — Black responses
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2B2C1/9/RN1AKABNR b': [
    { from: [2, 7], to: [2, 5], weight: 30, name: 'Palace-Corner Cannon (砲8平6)' },
    { from: [3, 2], to: [4, 2], weight: 26, name: 'Pawn Advance (卒3進1)' },
    { from: [2, 1], to: [2, 4], weight: 24, name: 'Central Cannon (砲2平5)' },
    { from: [0, 1], to: [2, 2], weight: 20, name: 'Horse Development (馬2進3)' },
  ],

  // After 1. 炮二平五 馬8進7 — Red 2nd move
  'rnbakab1r/9/1c4nc1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR w': [
    { from: [9, 7], to: [7, 6], weight: 45, name: 'Develop Right Horse (傌二進三)' },
    { from: [9, 1], to: [7, 2], weight: 25, name: 'Develop Left Horse (傌八進七)' },
  ],

  // After 1. 炮二平五 馬8進7 2. 傌二進三 — Black 2nd move
  'rnbakab1r/9/1c4nc1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C1N2/9/RNBAKAB1R b': [
    { from: [0, 8], to: [0, 7], weight: 38, name: 'Activate Chariot (車9平8)' },
    { from: [3, 6], to: [4, 6], weight: 32, name: 'Open Horse Path (卒7進1)' },
    { from: [0, 1], to: [2, 2], weight: 30, name: 'Complete Screen Horses (馬2進3)' },
  ],

  // After 1. 炮八平五 馬2進3 — Red 2nd move
  'r1bakabnr/9/1cn4c1/p1p1p1p1p/9/9/P1P1P1P1P/4C2C1/9/RNBAKABNR w': [
    { from: [9, 1], to: [7, 2], weight: 45, name: 'Develop Left Horse (傌八進七)' },
    { from: [9, 7], to: [7, 6], weight: 25, name: 'Develop Right Horse (傌二進三)' },
  ],

  // After 1. 炮八平五 馬2進3 2. 傌八進七 — Black 2nd move
  'r1bakabnr/9/1cn4c1/p1p1p1p1p/9/9/P1P1P1P1P/2N1C2C1/9/R1BAKABNR b': [
    { from: [0, 0], to: [0, 1], weight: 38, name: 'Activate Chariot (車1平2)' },
    { from: [3, 2], to: [4, 2], weight: 32, name: 'Open Horse Path (卒3進1)' },
    { from: [0, 7], to: [2, 6], weight: 30, name: 'Complete Screen Horses (馬8進7)' },
  ],

  // After 1. 炮二平五 砲8平5 (Same-Direction Cannon) — Red 2nd move
  'rnbakabnr/9/1c2c4/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR w': [
    { from: [9, 7], to: [7, 6], weight: 50, name: 'Develop Right Horse (傌二進三)' },
    { from: [9, 1], to: [7, 2], weight: 30, name: 'Develop Left Horse (傌八進七)' },
  ],
};

function getBookKey(board: Board, side: Side): string {
  const fullFen = boardToFen(board, side);
  const parts = fullFen.split(' ');
  return `${parts[0]} ${parts[1]}`;
}

/**
 * Picks a weighted-random canonical opening book move if the position is in the book.
 * Always verifies the chosen move is strictly legal on the given board.
 */
export function pickOpeningBookMove(board: Board, side: Side): Move | null {
  const entries = OPENING_BOOK[getBookKey(board, side)];
  if (!entries || entries.length === 0) return null;

  const legalMoves = getAllLegalMoves(board, side);
  const validEntries: Array<{ move: Move; weight: number }> = [];

  for (const entry of entries) {
    const match = legalMoves.find(
      (m) =>
        m.from.row === entry.from[0] &&
        m.from.col === entry.from[1] &&
        m.to.row === entry.to[0] &&
        m.to.col === entry.to[1]
    );
    if (match) {
      validEntries.push({ move: match, weight: entry.weight });
    }
  }

  if (validEntries.length === 0) return null;

  const totalWeight = validEntries.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of validEntries) {
    r -= entry.weight;
    if (r <= 0) return entry.move;
  }
  return validEntries[0].move;
}

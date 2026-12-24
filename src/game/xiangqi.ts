import {
  BOARD_COLS,
  BOARD_ROWS,
  Board,
  GameResult,
  Move,
  MoveRecord,
  Piece,
  PieceType,
  Side,
  Square,
} from './types';

export const PIECE_HANZI: Record<Side, Record<PieceType, string>> = {
  red: {
    general: '帥',
    advisor: '仕',
    elephant: '相',
    horse: '傌',
    chariot: '俥',
    cannon: '炮',
    soldier: '兵',
  },
  black: {
    general: '將',
    advisor: '士',
    elephant: '象',
    horse: '馬',
    chariot: '車',
    cannon: '砲',
    soldier: '卒',
  },
};

export const PIECE_NAME: Record<PieceType, string> = {
  general: 'General',
  advisor: 'Advisor',
  elephant: 'Elephant',
  horse: 'Horse',
  chariot: 'Chariot',
  cannon: 'Cannon',
  soldier: 'Soldier',
};

export const PIECE_SHORT: Record<PieceType, string> = {
  general: 'K',
  advisor: 'A',
  elephant: 'E',
  horse: 'H',
  chariot: 'R',
  cannon: 'C',
  soldier: 'P',
};

export const PIECE_VALUE: Record<PieceType, number> = {
  general: 100000,
  chariot: 900,
  cannon: 450,
  horse: 400,
  elephant: 200,
  advisor: 200,
  soldier: 100,
};

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] as const;

export function oppositeSide(side: Side): Side {
  return side === 'red' ? 'black' : 'red';
}

export function isInsideBoard(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

export function isInsidePalace(side: Side, row: number, col: number): boolean {
  if (col < 3 || col > 5) return false;
  return side === 'red' ? row >= 7 && row <= 9 : row >= 0 && row <= 2;
}

export function hasCrossedRiver(side: Side, row: number): boolean {
  return side === 'red' ? row <= 4 : row >= 5;
}

export function createInitialBoard(): Board {
  const board: Board = Array.from({ length: BOARD_ROWS }, () =>
    Array<Piece | null>(BOARD_COLS).fill(null)
  );

  let nextId = 1;
  const place = (row: number, col: number, side: Side, type: PieceType) => {
    board[row][col] = { id: `${side[0]}-${type[0]}-${nextId++}`, side, type };
  };

  // Black pieces (top, rows 0..4)
  place(0, 0, 'black', 'chariot');
  place(0, 1, 'black', 'horse');
  place(0, 2, 'black', 'elephant');
  place(0, 3, 'black', 'advisor');
  place(0, 4, 'black', 'general');
  place(0, 5, 'black', 'advisor');
  place(0, 6, 'black', 'elephant');
  place(0, 7, 'black', 'horse');
  place(0, 8, 'black', 'chariot');
  place(2, 1, 'black', 'cannon');
  place(2, 7, 'black', 'cannon');
  for (let col = 0; col <= 8; col += 2) {
    place(3, col, 'black', 'soldier');
  }

  // Red pieces (bottom, rows 5..9)
  place(9, 0, 'red', 'chariot');
  place(9, 1, 'red', 'horse');
  place(9, 2, 'red', 'elephant');
  place(9, 3, 'red', 'advisor');
  place(9, 4, 'red', 'general');
  place(9, 5, 'red', 'advisor');
  place(9, 6, 'red', 'elephant');
  place(9, 7, 'red', 'horse');
  place(9, 8, 'red', 'chariot');
  place(7, 1, 'red', 'cannon');
  place(7, 7, 'red', 'cannon');
  for (let col = 0; col <= 8; col += 2) {
    place(6, col, 'red', 'soldier');
  }

  return board;
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.slice());
}

export function applyMove(board: Board, move: Move): Board {
  const next = cloneBoard(board);
  next[move.to.row][move.to.col] = next[move.from.row][move.from.col];
  next[move.from.row][move.from.col] = null;
  return next;
}

export function applyMoveInPlace(board: Board, move: Move): Piece | null {
  const captured = board[move.to.row][move.to.col];
  board[move.to.row][move.to.col] = board[move.from.row][move.from.col];
  board[move.from.row][move.from.col] = null;
  return captured;
}

export function undoMoveInPlace(board: Board, move: Move, captured: Piece | null): void {
  board[move.from.row][move.from.col] = board[move.to.row][move.to.col];
  board[move.to.row][move.to.col] = captured;
}

export function findGeneral(board: Board, side: Side): Square | null {
  const rStart = side === 'red' ? 7 : 0;
  const rEnd = side === 'red' ? 9 : 2;
  for (let r = rStart; r <= rEnd; r++) {
    for (let c = 3; c <= 5; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === 'general') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

export function generalsFacing(board: Board): boolean {
  const redGen = findGeneral(board, 'red');
  const blackGen = findGeneral(board, 'black');
  if (!redGen || !blackGen) return false;
  if (redGen.col !== blackGen.col) return false;
  const col = redGen.col;
  for (let r = blackGen.row + 1; r < redGen.row; r++) {
    if (board[r][col] !== null) return false;
  }
  return true;
}

const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ELEPHANT_DIRS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2, -2, -1, -1],
  [-2, 2, -1, 1],
  [2, -2, 1, -1],
  [2, 2, 1, 1],
];

const HORSE_STEPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2, -1, -1, 0],
  [-2, 1, -1, 0],
  [2, -1, 1, 0],
  [2, 1, 1, 0],
  [-1, -2, 0, -1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [1, 2, 0, 1],
];

const HORSE_ATTACK_CHECKS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2, -1, -1, -1],
  [-2, 1, -1, 1],
  [2, -1, 1, -1],
  [2, 1, 1, 1],
  [-1, -2, -1, -1],
  [1, -2, 1, -1],
  [-1, 2, -1, 1],
  [1, 2, 1, 1],
];

function generatePseudoMovesForPiece(
  board: Board,
  row: number,
  col: number,
  piece: Piece,
  capturesOnly: boolean,
  out: Move[]
): void {
  const { side, type } = piece;

  const pushIfValid = (tr: number, tc: number) => {
    if (!isInsideBoard(tr, tc)) return;
    const target = board[tr][tc];
    if (capturesOnly) {
      if (target && target.side !== side) {
        out.push({ from: { row, col }, to: { row: tr, col: tc }, captured: target });
      }
      return;
    }
    if (!target || target.side !== side) {
      out.push({
        from: { row, col },
        to: { row: tr, col: tc },
        captured: target,
      });
    }
  };

  switch (type) {
    case 'general': {
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (isInsidePalace(side, nr, nc)) {
          pushIfValid(nr, nc);
        }
      }
      break;
    }

    case 'advisor': {
      for (const [dr, dc] of DIAG_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (isInsidePalace(side, nr, nc)) {
          pushIfValid(nr, nc);
        }
      }
      break;
    }

    case 'elephant': {
      for (const [dr, dc, er, ec] of ELEPHANT_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (!isInsideBoard(nr, nc)) continue;
        if (hasCrossedRiver(side, nr)) continue;
        if (board[row + er][col + ec] !== null) continue;
        pushIfValid(nr, nc);
      }
      break;
    }

    case 'horse': {
      for (const [dr, dc, lr, lc] of HORSE_STEPS) {
        const legR = row + lr;
        const legC = col + lc;
        if (!isInsideBoard(legR, legC)) continue;
        if (board[legR][legC] !== null) continue;
        pushIfValid(row + dr, col + dc);
      }
      break;
    }

    case 'chariot': {
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = row + dr;
        let nc = col + dc;
        while (isInsideBoard(nr, nc)) {
          const target = board[nr][nc];
          if (!target) {
            if (!capturesOnly) {
              out.push({ from: { row, col }, to: { row: nr, col: nc }, captured: null });
            }
          } else {
            if (target.side !== side) {
              out.push({ from: { row, col }, to: { row: nr, col: nc }, captured: target });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'cannon': {
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = row + dr;
        let nc = col + dc;
        let jumped = false;
        while (isInsideBoard(nr, nc)) {
          const target = board[nr][nc];
          if (!jumped) {
            if (!target) {
              if (!capturesOnly) {
                out.push({ from: { row, col }, to: { row: nr, col: nc }, captured: null });
              }
            } else {
              jumped = true; // mount/screen found
            }
          } else if (target) {
            if (target.side !== side) {
              out.push({ from: { row, col }, to: { row: nr, col: nc }, captured: target });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'soldier': {
      const forward = side === 'red' ? -1 : 1;
      pushIfValid(row + forward, col);
      if (hasCrossedRiver(side, row)) {
        pushIfValid(row, col - 1);
        pushIfValid(row, col + 1);
      }
      break;
    }
  }
}

export function isSquareAttackedBy(
  board: Board,
  targetRow: number,
  targetCol: number,
  attacker: Side
): boolean {
  // Check straight rays (chariot, cannon, and flying general)
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = targetRow + dr;
    let nc = targetCol + dc;
    let screenCount = 0;
    while (isInsideBoard(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (screenCount === 0) {
          if (p.side === attacker) {
            if (p.type === 'chariot') return true;
            if (p.type === 'general' && dr !== 0 && nc === targetCol) return true;
          }
          screenCount = 1;
        } else {
          if (p.side === attacker && p.type === 'cannon') return true;
          break;
        }
      }
      nr += dr;
      nc += dc;
    }
  }

  // Check horses attacking target
  for (const [hr, hc, lr, lc] of HORSE_ATTACK_CHECKS) {
    const r = targetRow + hr;
    const c = targetCol + hc;
    if (!isInsideBoard(r, c)) continue;
    const p = board[r][c];
    if (p && p.side === attacker && p.type === 'horse') {
      if (board[targetRow + lr][targetCol + lc] === null) return true;
    }
  }

  // Check enemy soldiers attacking target
  const soldierForwardFrom = attacker === 'red' ? 1 : -1;
  const backRow = targetRow + soldierForwardFrom;
  if (isInsideBoard(backRow, targetCol)) {
    const p = board[backRow][targetCol];
    if (p && p.side === attacker && p.type === 'soldier') return true;
  }
  for (const dc of [-1, 1]) {
    const sc = targetCol + dc;
    if (isInsideBoard(targetRow, sc)) {
      const p = board[targetRow][sc];
      if (p && p.side === attacker && p.type === 'soldier' && hasCrossedRiver(attacker, targetRow)) {
        return true;
      }
    }
  }

  // Adjacent enemy general (covers non-general square checks)
  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = targetRow + dr;
    const nc = targetCol + dc;
    if (isInsideBoard(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.side === attacker && p.type === 'general') return true;
    }
  }

  return false;
}

/**
 * Checks whether `side`'s General is currently under attack (including flying-general exposure).
 */
export function isInCheck(board: Board, side: Side): boolean {
  const gen = findGeneral(board, side);
  if (!gen) return true;
  return isSquareAttackedBy(board, gen.row, gen.col, oppositeSide(side));
}

export function getLegalMovesForSquare(board: Board, row: number, col: number): Move[] {
  const piece = board[row][col];
  if (!piece) return [];
  const pseudo: Move[] = [];
  generatePseudoMovesForPiece(board, row, col, piece, false, pseudo);
  const legal: Move[] = [];
  for (const move of pseudo) {
    const captured = applyMoveInPlace(board, move);
    const illegal = isInCheck(board, piece.side);
    undoMoveInPlace(board, move, captured);
    if (!illegal) {
      legal.push(move);
    }
  }
  return legal;
}

export function getAllLegalMoves(board: Board, side: Side): Move[] {
  const pseudo: Move[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side) {
        generatePseudoMovesForPiece(board, r, c, p, false, pseudo);
      }
    }
  }

  const legal: Move[] = [];
  for (const move of pseudo) {
    const captured = applyMoveInPlace(board, move);
    const illegal = isInCheck(board, side);
    undoMoveInPlace(board, move, captured);
    if (!illegal) {
      legal.push(move);
    }
  }
  return legal;
}

/**
 * Generates only legal capture moves for `side` (much faster for quiescence search).
 */
export function getLegalCaptureMoves(board: Board, side: Side): Move[] {
  const pseudo: Move[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side) {
        generatePseudoMovesForPiece(board, r, c, p, true, pseudo);
      }
    }
  }

  const legal: Move[] = [];
  for (const move of pseudo) {
    const captured = applyMoveInPlace(board, move);
    const illegal = isInCheck(board, side);
    undoMoveInPlace(board, move, captured);
    if (!illegal) {
      legal.push(move);
    }
  }
  return legal;
}

export function boardToKey(board: Board, sideToMove: Side): string {
  let key = sideToMove === 'red' ? 'R:' : 'B:';
  for (let r = 0; r < BOARD_ROWS; r++) {
    let empty = 0;
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          key += empty;
          empty = 0;
        }
        const ch = PIECE_SHORT[p.type];
        key += p.side === 'red' ? ch : ch.toLowerCase();
      }
    }
    if (empty > 0) key += empty;
    if (r < BOARD_ROWS - 1) key += '/';
  }
  return key;
}

export function squareToCoord(sq: Square): string {
  return `${FILES[sq.col]}${9 - sq.row}`;
}

export function formatMoveNotation(
  piece: Piece,
  move: Move,
  isCapture: boolean,
  isCheck: boolean
): string {
  const from = squareToCoord(move.from);
  const to = squareToCoord(move.to);
  const sym = PIECE_HANZI[piece.side][piece.type];
  const sep = isCapture ? '×' : '→';
  return `${sym} ${from}${sep}${to}${isCheck ? '+' : ''}`;
}

/**
 * Determines whether a threefold repetition cycle was caused by perpetual check (長將).
 * Returns the offending side if one side delivered check on every turn in the repeating cycle
 * while the other did not; otherwise returns null (mutual check or non-checking repetition = draw).
 */
export function detectPerpetualCheck(
  history: MoveRecord[],
  positionHistory: string[],
  currentKey: string,
  sideToMove: Side
): Side | null {
  if (positionHistory.length < 2 || history.length === 0) return null;

  // positionHistory has length history.length + 1; the last entry is currentKey
  const lastIdx = positionHistory.length - 1;
  let prevIdx = -1;
  for (let i = lastIdx - 1; i >= 0; i--) {
    if (positionHistory[i] === currentKey) {
      prevIdx = i;
      break;
    }
  }
  if (prevIdx < 0) return null;

  const cycleMoves = history.slice(prevIdx);
  if (cycleMoves.length === 0) return null;

  const lastMover = oppositeSide(sideToMove);
  let lastMoverMoves = 0;
  let lastMoverAllChecks = true;
  let defenderMoves = 0;
  let defenderAllChecks = true;

  for (const rec of cycleMoves) {
    if (rec.piece.side === lastMover) {
      lastMoverMoves++;
      if (!rec.isCheck) lastMoverAllChecks = false;
    } else {
      defenderMoves++;
      if (!rec.isCheck) defenderAllChecks = false;
    }
  }

  if (lastMoverMoves > 0 && lastMoverAllChecks && !(defenderMoves > 0 && defenderAllChecks)) {
    return lastMover;
  }
  if (defenderMoves > 0 && defenderAllChecks && !(lastMoverMoves > 0 && lastMoverAllChecks)) {
    return sideToMove;
  }
  return null;
}

export function getGameResult(
  board: Board,
  sideToMove: Side,
  positionCounts: Record<string, number>,
  halfMoveClock: number,
  history: MoveRecord[] = [],
  positionHistory: string[] = []
): GameResult {
  // Check mate / stalemate first so a checkmating move isn't misclassified as a draw
  const legal = getAllLegalMoves(board, sideToMove);
  if (legal.length === 0) {
    const winner = oppositeSide(sideToMove);
    const inCheck = isInCheck(board, sideToMove);
    if (inCheck) {
      return {
        status: 'checkmate',
        winner,
        reason: `${winner === 'red' ? 'Red' : 'Black'} wins by checkmate`,
      };
    }
    // In Xiangqi, stalemate is a loss for the stalemated player
    return {
      status: 'stalemate',
      winner,
      reason: `${winner === 'red' ? 'Red' : 'Black'} wins by stalemate`,
    };
  }

  const key = boardToKey(board, sideToMove);
  if ((positionCounts[key] || 0) >= 3) {
    const perpetualChecker = detectPerpetualCheck(history, positionHistory, key, sideToMove);
    if (perpetualChecker) {
      const winner = oppositeSide(perpetualChecker);
      return {
        status: 'perpetual_check',
        winner,
        reason: `${perpetualChecker === 'red' ? 'Red' : 'Black'} loses by perpetual check (長將)`,
      };
    }
    return {
      status: 'draw_repetition',
      winner: null,
      reason: 'Draw by threefold repetition',
    };
  }

  if (halfMoveClock >= 120) {
    return {
      status: 'draw_sixty_move',
      winner: null,
      reason: 'Draw by 60-move rule without capture',
    };
  }

  return { status: 'playing', winner: null, reason: '' };
}

export function getMaterialScore(board: Board): { red: number; black: number } {
  let red = 0;
  let black = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p || p.type === 'general') continue;
      const val = PIECE_VALUE[p.type];
      if (p.side === 'red') red += val;
      else black += val;
    }
  }
  return { red, black };
}

export function getCapturedPieces(board: Board): { capturedByRed: Piece[]; capturedByBlack: Piece[] } {
  const startingCounts: Record<PieceType, number> = {
    general: 1,
    advisor: 2,
    elephant: 2,
    horse: 2,
    chariot: 2,
    cannon: 2,
    soldier: 5,
  };

  const countSide = (side: Side): Record<PieceType, number> => {
    const counts: Record<PieceType, number> = {
      general: 0,
      advisor: 0,
      elephant: 0,
      horse: 0,
      chariot: 0,
      cannon: 0,
      soldier: 0,
    };
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const p = board[r][c];
        if (p && p.side === side) counts[p.type]++;
      }
    }
    return counts;
  };

  const order: PieceType[] = ['chariot', 'cannon', 'horse', 'elephant', 'advisor', 'soldier'];
  const blackCounts = countSide('black');
  const redCounts = countSide('red');

  const capturedByRed: Piece[] = [];
  const capturedByBlack: Piece[] = [];

  for (const type of order) {
    const blackLost = Math.max(0, startingCounts[type] - blackCounts[type]);
    for (let i = 0; i < blackLost; i++) {
      capturedByRed.push({ id: `cap-b-${type}-${i}`, side: 'black', type });
    }
    const redLost = Math.max(0, startingCounts[type] - redCounts[type]);
    for (let i = 0; i < redLost; i++) {
      capturedByBlack.push({ id: `cap-r-${type}-${i}`, side: 'red', type });
    }
  }

  return { capturedByRed, capturedByBlack };
}

export type Side = 'red' | 'black';

export type GameMode = 'ai' | 'local';

export type NotationStyle = 'traditional' | 'algebraic';

export type PieceType =
  | 'general'
  | 'advisor'
  | 'elephant'
  | 'horse'
  | 'chariot'
  | 'cannon'
  | 'soldier';

export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
}

export type Board = (Piece | null)[][];

export interface Square {
  row: number; // 0 = top (Black back rank), 9 = bottom (Red back rank)
  col: number; // 0 = left (Red file 9), 8 = right (Red file 1)
}

export interface Move {
  from: Square;
  to: Square;
  captured?: Piece | null;
}

export interface MoveRecord {
  move: Move;
  piece: Piece;
  captured: Piece | null;
  notation: string;
  traditionalNotation: string;
  isCheck: boolean;
  evalScore?: number;
}

export type Difficulty = 'easy' | 'medium' | 'hard';

export type GameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'perpetual_check'
  | 'draw_repetition'
  | 'draw_sixty_move'
  | 'resigned';

export interface GameResult {
  status: GameStatus;
  winner: Side | null;
  reason: string;
}

export interface GameSnapshot {
  board: Board;
  turn: Side;
  history: MoveRecord[];
  lastMove: Move | null;
  positionCounts: Record<string, number>;
  positionHistory: string[];
  halfMoveClock: number;
}

export interface HintCandidate {
  move: Move;
  piece: Piece;
  score: number; // from the side-to-move's perspective, in centipawns (positive = good for mover)
  redScore: number; // from Red's perspective
  notation: string;
  traditionalNotation: string;
}

export interface HintResult {
  side: Side;
  bestMove: Move;
  bestPiece: Piece;
  score: number; // side-to-move perspective
  redScore: number; // Red perspective
  depth: number;
  nodes: number;
  durationMs: number;
  candidates: HintCandidate[];
  isBookMove?: boolean;
}

export interface GameStats {
  wins: number;
  losses: number;
  draws: number;
  hintsUsed: number;
}

export interface GameSettings {
  gameMode: GameMode;
  difficulty: Difficulty;
  playerSide: Side;
  soundEnabled: boolean;
  showSubLabels: boolean;
  alwaysShowLegalMoves: boolean;
  notationStyle: NotationStyle;
  traditionalCoords: boolean;
}

export interface SavedGameState {
  snapshots: GameSnapshot[];
  gameResult: GameResult;
  gameMode: GameMode;
  playerSide: Side;
  difficulty: Difficulty;
  flipped: boolean;
}

export const BOARD_ROWS = 10;
export const BOARD_COLS = 9;

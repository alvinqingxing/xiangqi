import {
  BOARD_COLS,
  BOARD_ROWS,
  GameSettings,
  GameSnapshot,
  GameStats,
  SavedGameState,
} from './types';

const STATS_KEY = 'xiangqi_stats_v1';
const SETTINGS_KEY = 'xiangqi_settings_v2';
const LEGACY_SETTINGS_KEY = 'xiangqi_settings_v1';
const ACTIVE_GAME_KEY = 'xiangqi_active_game_v1';

export const DEFAULT_STATS: GameStats = {
  wins: 0,
  losses: 0,
  draws: 0,
  hintsUsed: 0,
};

export const DEFAULT_SETTINGS: GameSettings = {
  gameMode: 'ai',
  difficulty: 'medium',
  playerSide: 'red',
  soundEnabled: true,
  showSubLabels: false,
  alwaysShowLegalMoves: true,
  notationStyle: 'traditional',
  traditionalCoords: true,
};

export function loadStats(): GameStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<GameStats>;
    return {
      wins: Number(parsed.wins) || 0,
      losses: Number(parsed.losses) || 0,
      draws: Number(parsed.draws) || 0,
      hintsUsed: Number(parsed.hintsUsed) || 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: GameStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const isLegacy = !localStorage.getItem(SETTINGS_KEY);
    return {
      gameMode:
        parsed.gameMode === 'ai' || parsed.gameMode === 'local'
          ? parsed.gameMode
          : DEFAULT_SETTINGS.gameMode,
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'medium' ||
        parsed.difficulty === 'hard'
          ? parsed.difficulty
          : DEFAULT_SETTINGS.difficulty,
      playerSide:
        parsed.playerSide === 'red' || parsed.playerSide === 'black'
          ? parsed.playerSide
          : DEFAULT_SETTINGS.playerSide,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      showSubLabels:
        typeof parsed.showSubLabels === 'boolean'
          ? parsed.showSubLabels
          : DEFAULT_SETTINGS.showSubLabels,
      alwaysShowLegalMoves:
        !isLegacy && typeof parsed.alwaysShowLegalMoves === 'boolean'
          ? parsed.alwaysShowLegalMoves
          : DEFAULT_SETTINGS.alwaysShowLegalMoves,
      notationStyle:
        parsed.notationStyle === 'traditional' || parsed.notationStyle === 'algebraic'
          ? parsed.notationStyle
          : DEFAULT_SETTINGS.notationStyle,
      traditionalCoords:
        typeof parsed.traditionalCoords === 'boolean'
          ? parsed.traditionalCoords
          : DEFAULT_SETTINGS.traditionalCoords,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function isValidSnapshot(snap: unknown): snap is GameSnapshot {
  if (!snap || typeof snap !== 'object') return false;
  const s = snap as Partial<GameSnapshot>;
  if (!Array.isArray(s.board) || s.board.length !== BOARD_ROWS) return false;
  if (!s.board.every((row) => Array.isArray(row) && row.length === BOARD_COLS)) return false;
  if (s.turn !== 'red' && s.turn !== 'black') return false;
  if (!Array.isArray(s.history)) return false;
  if (!s.positionCounts || typeof s.positionCounts !== 'object') return false;
  if (!Array.isArray(s.positionHistory)) return false;
  if (typeof s.halfMoveClock !== 'number') return false;
  return true;
}

export function loadSavedGame(): SavedGameState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_GAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedGameState>;
    if (
      !Array.isArray(parsed.snapshots) ||
      parsed.snapshots.length === 0 ||
      !parsed.snapshots.every(isValidSnapshot)
    ) {
      return null;
    }
    if (!parsed.gameResult || typeof parsed.gameResult.status !== 'string') {
      return null;
    }
    return {
      snapshots: parsed.snapshots,
      gameResult: parsed.gameResult,
      gameMode: parsed.gameMode === 'local' ? 'local' : 'ai',
      playerSide: parsed.playerSide === 'black' ? 'black' : 'red',
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'medium' ||
        parsed.difficulty === 'hard'
          ? parsed.difficulty
          : 'medium',
      flipped: Boolean(parsed.flipped),
    };
  } catch {
    return null;
  }
}

export function saveActiveGame(state: SavedGameState): void {
  try {
    localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(ACTIVE_GAME_KEY);
  } catch {
    // Ignore storage errors
  }
}

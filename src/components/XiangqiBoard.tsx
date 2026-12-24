import React, { useEffect, useMemo, useRef, useState } from 'react';
import woodTextureUrl from '../assets/images/board-wood.jpg';
import {
  BOARD_COLS,
  BOARD_ROWS,
  Board,
  HintResult,
  Move,
  Piece,
  Side,
  Square,
} from '../game/types';
import {
  FILES,
  PIECE_HANZI,
  PIECE_NAME,
  PIECE_SHORT,
  findGeneral,
  getLegalMovesForSquare,
} from '../game/xiangqi';
import { BLACK_FILE_LABELS, RED_FILE_LABELS } from '../game/notation';

interface XiangqiBoardProps {
  board: Board;
  activeTurn: Side;
  flipped: boolean;
  selectedSquare: Square | null;
  legalMoves: Move[];
  showLegalMoves: boolean;
  lastMove: Move | null;
  hintResult: HintResult | null;
  hintActive: boolean;
  inCheckSide: Side | null;
  showSubLabels: boolean;
  traditionalCoords: boolean;
  disabled: boolean;
  onSquareClick: (row: number, col: number) => void;
  onSelectPieceForDrag: (row: number, col: number) => void;
  onDragMove: (move: Move) => void;
}

interface DragState {
  piece: Piece;
  from: Square;
  xPct: number;
  yPct: number;
  hoverSquare: Square | null;
}

const CELL = 80;
const PAD_X = 56;
const PAD_Y = 56;
const VB_W = (BOARD_COLS - 1) * CELL + PAD_X * 2; // 752
const VB_H = (BOARD_ROWS - 1) * CELL + PAD_Y * 2; // 832

// Overlay bounds aligned exactly from -0.5 cell to +8.5 / +9.5 cell
const OVERLAY_LEFT = ((PAD_X - CELL / 2) / VB_W) * 100;
const OVERLAY_TOP = ((PAD_Y - CELL / 2) / VB_H) * 100;
const OVERLAY_WIDTH = ((BOARD_COLS * CELL) / VB_W) * 100;
const OVERLAY_HEIGHT = ((BOARD_ROWS * CELL) / VB_H) * 100;

const DRAG_THRESHOLD_PX = 6;

const STAR_POINTS: Array<[number, number]> = [
  // Cannons
  [2, 1],
  [2, 7],
  [7, 1],
  [7, 7],
  // Black soldiers
  [3, 0],
  [3, 2],
  [3, 4],
  [3, 6],
  [3, 8],
  // Red soldiers
  [6, 0],
  [6, 2],
  [6, 4],
  [6, 6],
  [6, 8],
];

function renderCrosshair(row: number, col: number) {
  const x = PAD_X + col * CELL;
  const y = PAD_Y + row * CELL;
  const gap = 6;
  const len = 13;
  const paths: string[] = [];

  if (col > 0) {
    paths.push(`M ${x - gap - len} ${y - gap} L ${x - gap} ${y - gap} L ${x - gap} ${y - gap - len}`);
    paths.push(`M ${x - gap - len} ${y + gap} L ${x - gap} ${y + gap} L ${x - gap} ${y + gap + len}`);
  }
  if (col < BOARD_COLS - 1) {
    paths.push(`M ${x + gap + len} ${y - gap} L ${x + gap} ${y - gap} L ${x + gap} ${y - gap - len}`);
    paths.push(`M ${x + gap + len} ${y + gap} L ${x + gap} ${y + gap} L ${x + gap} ${y + gap + len}`);
  }

  return (
    <path
      key={`star-${row}-${col}`}
      d={paths.join(' ')}
      fill="none"
      stroke="#3F2716"
      strokeWidth={1.9}
      strokeLinecap="square"
      opacity={0.78}
    />
  );
}

export const XiangqiBoard: React.FC<XiangqiBoardProps> = ({
  board,
  activeTurn,
  flipped,
  selectedSquare,
  legalMoves,
  showLegalMoves,
  lastMove,
  hintResult,
  hintActive,
  inCheckSide,
  showSubLabels,
  traditionalCoords,
  disabled,
  onSquareClick,
  onSelectPieceForDrag,
  onDragMove,
}) => {
  const [woodLoaded, setWoodLoaded] = useState(true);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef(false);

  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    from: Square;
    piece: Piece;
    hasDragged: boolean;
    legalMoves: Move[];
  } | null>(null);

  // Cancel active drag if board disables or changes underneath
  useEffect(() => {
    if (disabled) {
      dragSessionRef.current = null;
      setDragState(null);
    }
  }, [disabled, board]);

  useEffect(() => {
    const computeCoords = (clientX: number, clientY: number) => {
      const rect = overlayRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return null;
      const xPct = ((clientX - rect.left) / rect.width) * 100;
      const yPct = ((clientY - rect.top) / rect.height) * 100;
      const vc = Math.floor(((clientX - rect.left) / rect.width) * BOARD_COLS);
      const vr = Math.floor(((clientY - rect.top) / rect.height) * BOARD_ROWS);
      let hoverSquare: Square | null = null;
      if (vr >= 0 && vr < BOARD_ROWS && vc >= 0 && vc < BOARD_COLS) {
        hoverSquare = {
          row: flipped ? BOARD_ROWS - 1 - vr : vr,
          col: flipped ? BOARD_COLS - 1 - vc : vc,
        };
      }
      return { xPct, yPct, hoverSquare };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      if (!session.hasDragged) {
        const dist = Math.hypot(e.clientX - session.startX, e.clientY - session.startY);
        if (dist < DRAG_THRESHOLD_PX) return;
        session.hasDragged = true;
        suppressNextClickRef.current = true;
        onSelectPieceForDrag(session.from.row, session.from.col);
      }

      const coords = computeCoords(e.clientX, e.clientY);
      if (!coords) return;
      setDragState({
        piece: session.piece,
        from: session.from,
        xPct: coords.xPct,
        yPct: coords.yPct,
        hoverSquare: coords.hoverSquare,
      });
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      dragSessionRef.current = null;
      if (session.hasDragged) {
        const coords = computeCoords(e.clientX, e.clientY);
        const dropSq = coords?.hoverSquare;
        if (dropSq) {
          const matched = session.legalMoves.find(
            (m) => m.to.row === dropSq.row && m.to.col === dropSq.col
          );
          if (matched) {
            onDragMove(matched);
          }
        }
        setDragState(null);
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [flipped, onDragMove, onSelectPieceForDrag]);

  const toVisual = (row: number, col: number) => ({
    vr: flipped ? BOARD_ROWS - 1 - row : row,
    vc: flipped ? BOARD_COLS - 1 - col : col,
  });

  const pieces = useMemo(() => {
    const list: Array<{ piece: Piece; row: number; col: number }> = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const piece = board[r][c];
        if (piece) list.push({ piece, row: r, col: c });
      }
    }
    return list;
  }, [board]);

  const effectiveShowLegal = showLegalMoves || dragState !== null;

  const legalMap = useMemo(() => {
    const map = new Map<string, Move>();
    if (effectiveShowLegal) {
      for (const m of legalMoves) {
        map.set(`${m.to.row}-${m.to.col}`, m);
      }
    }
    return map;
  }, [legalMoves, effectiveShowLegal]);

  const checkedSquare = useMemo(
    () => (inCheckSide ? findGeneral(board, inCheckSide) : null),
    [board, inCheckSide]
  );

  // Build hint arrow coordinates in SVG space
  const hintArrow = useMemo(() => {
    if (!hintActive || !hintResult) return null;
    const { from, to } = hintResult.bestMove;
    const vf = toVisual(from.row, from.col);
    const vt = toVisual(to.row, to.col);
    const x1 = PAD_X + vf.vc * CELL;
    const y1 = PAD_Y + vf.vr * CELL;
    const x2 = PAD_X + vt.vc * CELL;
    const y2 = PAD_Y + vt.vr * CELL;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return null;
    const ux = dx / dist;
    const uy = dy / dist;
    const sx = x1 + ux * 20;
    const sy = y1 + uy * 20;
    const ex = x2 - ux * 16;
    const ey = y2 - uy * 16;
    return { x1, y1, x2, y2, sx, sy, ex, ey };
  }, [hintActive, hintResult, flipped]);

  const fileLabels = flipped ? [...FILES].reverse() : FILES;
  const rankLabels = flipped
    ? Array.from({ length: BOARD_ROWS }, (_, i) => i)
    : Array.from({ length: BOARD_ROWS }, (_, i) => 9 - i);

  // Traditional file edge labels: Red's side uses 一..九 (right-to-left from Red's view); Black uses 1..9 (left-to-right from Black's view)
  const topTraditionalLabels = flipped ? [...RED_FILE_LABELS].reverse() : BLACK_FILE_LABELS;
  const bottomTraditionalLabels = flipped ? [...BLACK_FILE_LABELS].reverse() : RED_FILE_LABELS;

  const renderPieceDisc = (piece: Piece, isSelected: boolean, isCaptureTarget: boolean, isLifted = false) => {
    const isRed = piece.side === 'red';
    return (
      <div
        className={`relative flex aspect-square w-[86%] items-center justify-center rounded-full transition-transform duration-150 ${
          isLifted ? 'scale-[1.12]' : isSelected ? 'scale-[1.09]' : ''
        }`}
        style={{
          background:
            'radial-gradient(circle at 34% 28%, #FDF7EA 0%, #F1DFBE 58%, #DEC394 100%)',
          boxShadow: isLifted
            ? '0 16px 28px rgba(24,12,4,0.48), 0 0 0 2.5px #0F766E, inset 0 1px 1px rgba(255,255,255,0.88), inset 0 -2px 3px rgba(130,88,38,0.38)'
            : isSelected
              ? '0 10px 18px rgba(34,18,8,0.42), 0 0 0 2.5px #0F766E, inset 0 1px 1px rgba(255,255,255,0.85), inset 0 -2px 3px rgba(130,88,38,0.38)'
              : '0 4px 6px rgba(34,18,8,0.36), 0 2px 0 #A7824F, inset 0 1px 1px rgba(255,255,255,0.82), inset 0 -2px 3px rgba(130,88,38,0.35)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-[9%] rounded-full border"
          style={{
            borderColor: isRed ? 'rgba(155,28,28,0.58)' : 'rgba(28,25,23,0.54)',
            borderWidth: '1.5px',
          }}
        />
        <span
          className="xiangqi-piece-glyph relative leading-none font-bold"
          style={{
            fontFamily: "'Noto Serif TC', 'KaiTi', 'STKaiti', Georgia, serif",
            color: isRed ? '#9E1B1B' : '#1E1A17',
            transform: showSubLabels ? 'translateY(-7%)' : 'translateY(-1%)',
            textShadow: '0 1px 0 rgba(255,255,255,0.45)',
          }}
        >
          {PIECE_HANZI[piece.side][piece.type]}
        </span>
        {showSubLabels && (
          <span
            className="xiangqi-piece-sublabel pointer-events-none absolute bottom-[11%] font-semibold tracking-wide"
            style={{
              color: isRed ? 'rgba(158,27,27,0.82)' : 'rgba(30,26,23,0.78)',
              fontFamily: "'DM Sans', system-ui, sans-serif",
            }}
          >
            {PIECE_SHORT[piece.type]}
          </span>
        )}
        {isCaptureTarget && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-7%] rounded-full border-[3px] border-[#0F766E] shadow-[0_0_0_1.5px_rgba(255,255,255,0.75)]"
          />
        )}
      </div>
    );
  };

  return (
    <div
      className="relative select-none rounded-[14px] p-2.5 sm:p-3.5 shadow-[0_22px_50px_-14px_rgba(38,22,10,0.45),0_8px_18px_-6px_rgba(38,22,10,0.28)]"
      style={{
        background:
          'linear-gradient(155deg, #4A2E1D 0%, #331F13 48%, #26160D 100%)',
        border: '1px solid rgba(255,226,184,0.14)',
      }}
    >
      {/* Subtle brass inlay trim line + container query root */}
      <div
        className="xiangqi-board-surface relative overflow-hidden rounded-[6px]"
        style={{
          aspectRatio: `${VB_W} / ${VB_H}`,
          background:
            'linear-gradient(180deg, #E3C184 0%, #D9B370 50%, #CEA460 100%)',
          boxShadow:
            'inset 0 1px 0 rgba(255,244,218,0.45), inset 0 0 0 1px rgba(72,44,22,0.55)',
        }}
      >
        {/* Bundled natural camphorwood texture layer with fallback */}
        {woodLoaded && (
          <img
            src={woodTextureUrl}
            alt=""
            aria-hidden="true"
            onError={() => setWoodLoaded(false)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
          />
        )}

        {/* Warm soft-box lighting vignette over wood */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(255,246,220,0.20) 0%, rgba(168,116,48,0.06) 62%, rgba(72,42,18,0.24) 100%)',
          }}
        />

        {/* Crisp SVG Xiangqi grid, river, palace, star markers, coordinates */}
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="pointer-events-none relative z-[1] block h-full w-full"
          aria-hidden="true"
        >
          {/* Double outer border frame */}
          <rect
            x={PAD_X - 9}
            y={PAD_Y - 9}
            width={(BOARD_COLS - 1) * CELL + 18}
            height={(BOARD_ROWS - 1) * CELL + 18}
            fill="none"
            stroke="#3A2313"
            strokeWidth={4}
            opacity={0.86}
          />
          <rect
            x={PAD_X}
            y={PAD_Y}
            width={(BOARD_COLS - 1) * CELL}
            height={(BOARD_ROWS - 1) * CELL}
            fill="none"
            stroke="#3A2313"
            strokeWidth={2}
            opacity={0.88}
          />

          {/* Horizontal lines */}
          {Array.from({ length: BOARD_ROWS }, (_, r) => (
            <line
              key={`h-${r}`}
              x1={PAD_X}
              y1={PAD_Y + r * CELL}
              x2={PAD_X + (BOARD_COLS - 1) * CELL}
              y2={PAD_Y + r * CELL}
              stroke="#3A2313"
              strokeWidth={1.8}
              opacity={0.85}
            />
          ))}

          {/* Vertical lines (inner lines break at the River between row 4 and 5) */}
          {Array.from({ length: BOARD_COLS }, (_, c) => {
            const x = PAD_X + c * CELL;
            if (c === 0 || c === BOARD_COLS - 1) {
              return (
                <line
                  key={`v-${c}`}
                  x1={x}
                  y1={PAD_Y}
                  x2={x}
                  y2={PAD_Y + (BOARD_ROWS - 1) * CELL}
                  stroke="#3A2313"
                  strokeWidth={2}
                  opacity={0.85}
                />
              );
            }
            return (
              <g key={`v-${c}`}>
                <line
                  x1={x}
                  y1={PAD_Y}
                  x2={x}
                  y2={PAD_Y + 4 * CELL}
                  stroke="#3A2313"
                  strokeWidth={1.8}
                  opacity={0.85}
                />
                <line
                  x1={x}
                  y1={PAD_Y + 5 * CELL}
                  x2={x}
                  y2={PAD_Y + 9 * CELL}
                  stroke="#3A2313"
                  strokeWidth={1.8}
                  opacity={0.85}
                />
              </g>
            );
          })}

          {/* Palace diagonals (top & bottom) */}
          <g stroke="#3A2313" strokeWidth={1.8} opacity={0.8}>
            <line x1={PAD_X + 3 * CELL} y1={PAD_Y} x2={PAD_X + 5 * CELL} y2={PAD_Y + 2 * CELL} />
            <line x1={PAD_X + 5 * CELL} y1={PAD_Y} x2={PAD_X + 3 * CELL} y2={PAD_Y + 2 * CELL} />
            <line
              x1={PAD_X + 3 * CELL}
              y1={PAD_Y + 7 * CELL}
              x2={PAD_X + 5 * CELL}
              y2={PAD_Y + 9 * CELL}
            />
            <line
              x1={PAD_X + 5 * CELL}
              y1={PAD_Y + 7 * CELL}
              x2={PAD_X + 3 * CELL}
              y2={PAD_Y + 9 * CELL}
            />
          </g>

          {/* Star corner markers */}
          {STAR_POINTS.map(([r, c]) => renderCrosshair(r, c))}

          {/* River calligraphy */}
          <text
            x={PAD_X + 2 * CELL}
            y={PAD_Y + 4.5 * CELL}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#3A2313"
            opacity={0.72}
            style={{
              fontFamily: "'Noto Serif TC', 'KaiTi', 'STKaiti', Georgia, serif",
              fontSize: '36px',
              fontWeight: 600,
              letterSpacing: '0.28em',
            }}
          >
            {flipped ? '漢界' : '楚河'}
          </text>
          <text
            x={PAD_X + 6 * CELL}
            y={PAD_Y + 4.5 * CELL}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#3A2313"
            opacity={0.72}
            style={{
              fontFamily: "'Noto Serif TC', 'KaiTi', 'STKaiti', Georgia, serif",
              fontSize: '36px',
              fontWeight: 600,
              letterSpacing: '0.28em',
            }}
          >
            {flipped ? '楚河' : '漢界'}
          </text>

          {/* Board edge coordinates (Traditional 一–九 / 1–9 or Algebraic a–i / 0–9) */}
          {traditionalCoords ? (
            <>
              {topTraditionalLabels.map((lbl, idx) => (
                <text
                  key={`trad-t-${idx}`}
                  x={PAD_X + idx * CELL}
                  y={21}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#4A2E1A"
                  opacity={0.72}
                  style={{
                    fontFamily: flipped
                      ? "'Noto Serif TC', Georgia, serif"
                      : "'DM Sans', system-ui, sans-serif",
                    fontSize: flipped ? '15px' : '14px',
                    fontWeight: 600,
                  }}
                >
                  {lbl}
                </text>
              ))}
              {bottomTraditionalLabels.map((lbl, idx) => (
                <text
                  key={`trad-b-${idx}`}
                  x={PAD_X + idx * CELL}
                  y={VB_H - 18}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#4A2E1A"
                  opacity={0.72}
                  style={{
                    fontFamily: flipped
                      ? "'DM Sans', system-ui, sans-serif"
                      : "'Noto Serif TC', Georgia, serif",
                    fontSize: flipped ? '14px' : '15px',
                    fontWeight: 600,
                  }}
                >
                  {lbl}
                </text>
              ))}
            </>
          ) : (
            <>
              {fileLabels.map((file, idx) => (
                <text
                  key={`file-b-${file}`}
                  x={PAD_X + idx * CELL}
                  y={VB_H - 18}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#4A2E1A"
                  opacity={0.62}
                  style={{
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                    fontSize: '15px',
                    fontWeight: 500,
                  }}
                >
                  {file}
                </text>
              ))}
              {rankLabels.map((rank, idx) => (
                <text
                  key={`rank-l-${rank}`}
                  x={21}
                  y={PAD_Y + idx * CELL}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#4A2E1A"
                  opacity={0.62}
                  style={{
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                    fontSize: '14px',
                    fontWeight: 500,
                  }}
                >
                  {rank}
                </text>
              ))}
            </>
          )}
        </svg>

        {/* Interactive grid overlay aligned 1:1 with intersections */}
        <div
          ref={overlayRef}
          className="absolute z-[2]"
          style={{
            left: `${OVERLAY_LEFT}%`,
            top: `${OVERLAY_TOP}%`,
            width: `${OVERLAY_WIDTH}%`,
            height: `${OVERLAY_HEIGHT}%`,
            touchAction: disabled ? 'auto' : 'none',
          }}
        >
          {/* Last move corner brackets */}
          {lastMove &&
            [lastMove.from, lastMove.to].map((sq, idx) => {
              const { vr, vc } = toVisual(sq.row, sq.col);
              return (
                <div
                  key={`last-${idx}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 flex items-center justify-center"
                  style={{
                    width: `${100 / BOARD_COLS}%`,
                    height: `${100 / BOARD_ROWS}%`,
                    transform: `translate3d(${vc * 100}%, ${vr * 100}%, 0)`,
                  }}
                >
                  <div className="relative h-[88%] w-[88%]">
                    <span className="absolute top-0 left-0 h-2.5 w-2.5 border-t-2 border-l-2 border-[#254E3E]" />
                    <span className="absolute top-0 right-0 h-2.5 w-2.5 border-t-2 border-r-2 border-[#254E3E]" />
                    <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b-2 border-l-2 border-[#254E3E]" />
                    <span className="absolute right-0 bottom-0 h-2.5 w-2.5 border-r-2 border-b-2 border-[#254E3E]" />
                  </div>
                </div>
              );
            })}

          {/* Drag drop-target highlight ring */}
          {dragState?.hoverSquare &&
            legalMap.has(`${dragState.hoverSquare.row}-${dragState.hoverSquare.col}`) &&
            (() => {
              const { vr, vc } = toVisual(dragState.hoverSquare.row, dragState.hoverSquare.col);
              return (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-[18] flex items-center justify-center"
                  style={{
                    width: `${100 / BOARD_COLS}%`,
                    height: `${100 / BOARD_ROWS}%`,
                    transform: `translate3d(${vc * 100}%, ${vr * 100}%, 0)`,
                  }}
                >
                  <div className="h-[92%] w-[92%] rounded-full border-[3px] border-[#0F766E] bg-[#0F766E]/20" />
                </div>
              );
            })()}

          {/* Hint source / destination glow ring */}
          {hintActive && hintResult && (
            <>
              {[hintResult.bestMove.from, hintResult.bestMove.to].map((sq, idx) => {
                const { vr, vc } = toVisual(sq.row, sq.col);
                return (
                  <div
                    key={`hint-ring-${idx}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 flex items-center justify-center"
                    style={{
                      width: `${100 / BOARD_COLS}%`,
                      height: `${100 / BOARD_ROWS}%`,
                      transform: `translate3d(${vc * 100}%, ${vr * 100}%, 0)`,
                    }}
                  >
                    <div
                      className={`rounded-full ${
                        idx === 0
                          ? 'h-[94%] w-[94%] border-[2.5px] border-[#0F766E] bg-[#0F766E]/15'
                          : 'h-[86%] w-[86%] border-[2.5px] border-dashed border-[#0F766E] bg-[#0F766E]/20'
                      }`}
                    />
                  </div>
                );
              })}
            </>
          )}

          {/* Check halo under checked general */}
          {checkedSquare &&
            (() => {
              const { vr, vc } = toVisual(checkedSquare.row, checkedSquare.col);
              return (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 flex items-center justify-center"
                  style={{
                    width: `${100 / BOARD_COLS}%`,
                    height: `${100 / BOARD_ROWS}%`,
                    transform: `translate3d(${vc * 100}%, ${vr * 100}%, 0)`,
                  }}
                >
                  <div className="h-[96%] w-[96%] rounded-full bg-[#B91C1C]/35 ring-2 ring-[#B91C1C]" />
                </div>
              );
            })()}

          {/* Smoothly animated carved pieces layer */}
          {pieces.map(({ piece, row, col }) => {
            const { vr, vc } = toVisual(row, col);
            const isSelected =
              selectedSquare !== null &&
              selectedSquare.row === row &&
              selectedSquare.col === col;
            const isBeingDragged =
              dragState !== null &&
              dragState.from.row === row &&
              dragState.from.col === col;
            const isCaptureTarget = legalMap.has(`${row}-${col}`);
            const isHintSource =
              hintActive &&
              hintResult !== null &&
              hintResult.bestMove.from.row === row &&
              hintResult.bestMove.from.col === col;

            return (
              <div
                key={piece.id}
                className={`pointer-events-none absolute top-0 left-0 flex items-center justify-center ${
                  isBeingDragged ? 'opacity-30' : ''
                }`}
                style={{
                  width: `${100 / BOARD_COLS}%`,
                  height: `${100 / BOARD_ROWS}%`,
                  transform: `translate3d(${vc * 100}%, ${vr * 100}%, 0)`,
                  transition: 'transform 210ms cubic-bezier(0.22, 1, 0.36, 1)',
                  zIndex: isSelected ? 20 : isHintSource ? 15 : 10,
                }}
              >
                {renderPieceDisc(piece, isSelected && !isBeingDragged, isCaptureTarget)}
              </div>
            );
          })}

          {/* Legal move empty-square indicators */}
          {effectiveShowLegal &&
            legalMoves
              .filter((m) => board[m.to.row][m.to.col] === null)
              .map((m) => {
                const { vr, vc } = toVisual(m.to.row, m.to.col);
                return (
                  <div
                    key={`legal-${m.to.row}-${m.to.col}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 flex items-center justify-center"
                    style={{
                      width: `${100 / BOARD_COLS}%`,
                      height: `${100 / BOARD_ROWS}%`,
                      transform: `translate3d(${vc * 100}%, ${vr * 100}%, 0)`,
                      zIndex: 25,
                    }}
                  >
                    <span className="h-[29%] w-[29%] rounded-full bg-[#0F766E] ring-[2px] ring-[#FDF8EE]/90 shadow-sm" />
                  </div>
                );
              })}

          {/* Floating dragged piece following pointer */}
          {dragState && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-[40] flex items-center justify-center"
              style={{
                width: `${100 / BOARD_COLS}%`,
                height: `${100 / BOARD_ROWS}%`,
                left: `${dragState.xPct}%`,
                top: `${dragState.yPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              {renderPieceDisc(dragState.piece, true, false, true)}
            </div>
          )}

          {/* Transparent accessible hit targets for all 90 intersections */}
          <div className="absolute inset-0 z-[30] grid grid-cols-9 grid-rows-10">
            {Array.from({ length: BOARD_ROWS * BOARD_COLS }, (_, idx) => {
              const vr = Math.floor(idx / BOARD_COLS);
              const vc = idx % BOARD_COLS;
              const row = flipped ? BOARD_ROWS - 1 - vr : vr;
              const col = flipped ? BOARD_COLS - 1 - vc : vc;
              const piece = board[row][col];
              const isLegal = legalMap.has(`${row}-${col}`);
              const canDragPiece = !disabled && piece !== null && piece.side === activeTurn;
              const coord = `${FILES[col]}${9 - row}`;
              const label = piece
                ? `${piece.side === 'red' ? 'Red' : 'Black'} ${PIECE_NAME[piece.type]} on ${coord}${
                    isLegal ? ', legal capture' : ''
                  }`
                : isLegal
                  ? `Move to ${coord}`
                  : `Empty intersection ${coord}`;

              return (
                <button
                  key={`cell-${row}-${col}`}
                  type="button"
                  disabled={disabled}
                  onPointerDown={(e) => {
                    if (!canDragPiece || e.button !== 0 || !piece) return;
                    dragSessionRef.current = {
                      pointerId: e.pointerId,
                      startX: e.clientX,
                      startY: e.clientY,
                      from: { row, col },
                      piece,
                      hasDragged: false,
                      legalMoves: getLegalMovesForSquare(board, row, col),
                    };
                  }}
                  onClick={() => {
                    if (suppressNextClickRef.current) return;
                    onSquareClick(row, col);
                  }}
                  aria-label={label}
                  className={`h-full w-full rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#0F766E] disabled:cursor-default ${
                    dragState
                      ? 'cursor-grabbing'
                      : canDragPiece
                        ? 'cursor-grab'
                        : 'cursor-pointer'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Minimax Hint Best-Move Arrow Layer */}
        {hintArrow && (
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            className="pointer-events-none absolute inset-0 z-[35] h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="xiangqi-hint-arrowhead"
                markerWidth="6.5"
                markerHeight="6.5"
                refX="4.5"
                refY="3.25"
                orient="auto"
              >
                <polygon points="0 0, 6.5 3.25, 0 6.5" fill="#0F766E" />
              </marker>
            </defs>
            <line
              x1={hintArrow.sx}
              y1={hintArrow.sy}
              x2={hintArrow.ex}
              y2={hintArrow.ey}
              stroke="#FDF8EE"
              strokeWidth={11}
              strokeLinecap="round"
              opacity={0.78}
            />
            <line
              x1={hintArrow.sx}
              y1={hintArrow.sy}
              x2={hintArrow.ex}
              y2={hintArrow.ey}
              stroke="#0F766E"
              strokeWidth={6.5}
              strokeLinecap="round"
              markerEnd="url(#xiangqi-hint-arrowhead)"
              opacity={0.95}
            />
          </svg>
        )}
      </div>
    </div>
  );
};

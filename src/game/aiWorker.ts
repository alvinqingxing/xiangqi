import { analyzePosition, chooseComputerMove } from './minimax';
import { Board, Difficulty, HintResult, Side } from './types';

export type WorkerRequest =
  | {
      id: number;
      type: 'computerMove';
      board: Board;
      side: Side;
      difficulty: Difficulty;
      positionHistory?: string[];
    }
  | {
      id: number;
      type: 'hint';
      board: Board;
      side: Side;
      depth?: number;
      positionHistory?: string[];
    };

export type WorkerResponse = {
  id: number;
  type: 'computerMove' | 'hint';
  result: HintResult | null;
};

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (req.type === 'computerMove') {
    const result = chooseComputerMove(req.board, req.side, req.difficulty, req.positionHistory);
    const response: WorkerResponse = { id: req.id, type: 'computerMove', result };
    self.postMessage(response);
  } else if (req.type === 'hint') {
    const result = analyzePosition(
      req.board,
      req.side,
      req.depth ?? 4,
      3,
      2200,
      req.positionHistory
    );
    const response: WorkerResponse = { id: req.id, type: 'hint', result };
    self.postMessage(response);
  }
};

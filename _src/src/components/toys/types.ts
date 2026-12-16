import type { ReactNode } from 'react';

export interface ToyProps {
  /** True only when the whole card is visible inside the horizontal drawer. */
  active: boolean;
  /** Games call this when a run ends. The drawer handles the QQ leaderboard prompt. */
  onGameOver?: (score: number, extra?: Record<string, unknown>) => void;
}

export interface ToyDefinition {
  id: string;
  title: string;
  subtitle: string;
  kind: 'game' | 'widget';
  icon: ReactNode;
  render: (props: ToyProps) => ReactNode;
}

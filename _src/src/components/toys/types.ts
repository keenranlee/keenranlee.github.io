import type { ReactNode } from 'react';

export interface ToyProps {
  /** True only when the whole card is visible inside the horizontal drawer. */
  active: boolean;
  /** Games call this when a run ends. The drawer handles the QQ leaderboard prompt. */
  onGameOver?: (score: number, extra?: Record<string, unknown>) => void;
}

export interface ToyFrame {
  /** Preferred column width in vh, so proportions scale with the shelf height. */
  widthVh: number;
  /** Upper bound in px on very tall screens. */
  maxWidth: number;
  /** Share of the column height when the column holds two cards. */
  grow: number;
}

export interface ToyDefinition {
  id: string;
  title: string;
  subtitle: string;
  kind: 'game' | 'widget';
  frame: ToyFrame;
  icon: ReactNode;
  render: (props: ToyProps) => ReactNode;
}

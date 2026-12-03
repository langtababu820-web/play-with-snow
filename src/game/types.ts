export type GamePhase = 'title' | 'playing' | 'round_clear' | 'round_fail';

export interface PlowUpgrades {
  bladeWidth: number;   // Lv 1..4
  enginePower: number;  // Lv 1..4
  saltSpreader: number; // Lv 0..3
  driftGrip: number;    // Lv 1..4
}

export type UpgradeKey = keyof PlowUpgrades;

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  effectLabel: (level: number) => string;
}

export interface BuildingFootprint {
  x: number; // center world X
  z: number; // center world Z
  w: number; // width along X
  d: number; // depth along Z
  style: 'cottage' | 'bakery' | 'clocktower' | 'grocer' | 'park' | 'fountain';
  colorVariant: number;
  rotation?: number;
}

export interface DriftMoundSpec {
  x: number;
  z: number;
  radius: number;
}

export interface TownBlockConfig {
  id: number;
  name: string;
  subtitle: string;
  worldSize: number; // square arena width/depth (e.g. 56)
  durationSec: number;
  targetClearPct: number; // e.g. 85%
  snowDepthMultiplier: number;
  coinRewardBase: number;
  spawnPos: { x: number; z: number; heading: number };
  buildings: BuildingFootprint[];
  mounds: DriftMoundSpec[];
  lampPositions: { x: number; z: number }[];
}

export interface HudSnapshot {
  phase: GamePhase;
  roundIndex: number;
  blockName: string;
  blockSubtitle: string;
  clearedPct: number;
  targetPct: number;
  timeRemaining: number;
  totalDuration: number;
  score: number;
  roundScore: number;
  coins: number;
  comboMultiplier: number;
  comboTimerNorm: number; // 0..1
  isDrifting: boolean;
  speedKmh: number;
  maxComboReached: number;
  moundsCleared: number;
  totalMounds: number;
  lastRoundCoinsEarned: number;
  lastTimeBonus: number;
  lastPerfectBonus: number;
  cleanStreakAlert: string | null;
}

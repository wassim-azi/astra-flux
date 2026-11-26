import type { GraphicsQuality } from '../config/gameplay';
import type { RunRewardBreakdown, UpgradeId, VehicleStats } from '../config/economy';

/**
 * Explicit top-level game states required by the ASTRAFLUX architecture.
 */
export type GameState =
  | 'BOOT'
  | 'MAIN_MENU'
  | 'PRE_RUN'
  | 'LAUNCHING'
  | 'RUNNING'
  | 'PAUSED'
  | 'FINISHED'
  | 'UPGRADING';

/**
 * Allowed explicit state transitions.
 * Prevents simultaneous runs or invalid state jumps.
 */
export const VALID_STATE_TRANSITIONS: Record<GameState, readonly GameState[]> = {
  BOOT: ['MAIN_MENU'],
  MAIN_MENU: ['PRE_RUN', 'UPGRADING'],
  UPGRADING: ['MAIN_MENU', 'PRE_RUN'],
  PRE_RUN: ['LAUNCHING', 'MAIN_MENU'],
  LAUNCHING: ['RUNNING', 'MAIN_MENU'],
  RUNNING: ['PAUSED', 'FINISHED'],
  PAUSED: ['RUNNING', 'MAIN_MENU', 'PRE_RUN'],
  FINISHED: ['MAIN_MENU', 'UPGRADING', 'PRE_RUN'],
};

export type RunEndReason = 'NONE' | 'FINISH_PORTAL' | 'FLUX_DEPLETED' | 'HULL_DESTROYED' | 'OFF_TRACK';

/**
 * Versioned persistent player save data schema (stored in localStorage, cloud-migration ready).
 */
export interface SaveDataV1 {
  version: 1;
  cash: number;
  slingshotLevel: number;
  carLevel: number;
  incomeLevel: number;
  bestDistance: number;
  totalRuns: number;
  totalCoins: number;
  levelCompletedCount: number;
  settings: {
    muted: boolean;
    graphicsQuality: GraphicsQuality;
  };
  updatedAt: number;
}

/**
 * Live simulation telemetry snapshot passed to the decoupled UI store at a controlled cadence.
 */
export interface HudSnapshot {
  distance: number;
  totalLength: number;
  speedMps: number;
  speedKmh: number;
  maxSpeedMps: number;
  boostCharge: number; // 0..1
  boostActive: boolean;
  boostTimeRemaining: number;
  fluxRatio: number; // 0..1
  hullIntegrity: number; // 0..100
  coinsCollected: number;
  orbsCollected: number;
  gatesPassed: number;
  airborne: boolean;
  offTrackRatio: number; // 0..1 warning ratio
  sectionIndex: number;
  sectionName: string;
  preRunCountdown: number; // 0..1 normalized progress
  launchProgress: number; // 0..1 normalized progress
  runTime: number;
}

export interface RunSummary {
  endReason: RunEndReason;
  isNewBest: boolean;
  previousBestDistance: number;
  maxSpeedKmh: number;
  orbsCollected: number;
  gatesPassed: number;
  runTime: number;
  rewards: RunRewardBreakdown;
}

export interface UIStoreSnapshot {
  state: GameState;
  save: SaveDataV1;
  stats: VehicleStats;
  hud: HudSnapshot;
  lastRunSummary: RunSummary | null;
  focusedUpgrade: UpgradeId | null;
  bootProgress: number;
  bootMessage: string;
  errorMessage: string | null;
  toastMessage: string | null;
}

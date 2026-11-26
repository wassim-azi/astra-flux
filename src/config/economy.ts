/**
 * Central game economy, upgrade progression, and vehicle performance formulas.
 * All balancing parameters are defined here so tuning never requires hunting across gameplay scripts.
 */

export type UpgradeId = 'slingshot' | 'car' | 'income';

export interface UpgradeConfig {
  readonly id: UpgradeId;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly baseCost: number;
  readonly costGrowthRate: number;
  readonly maxLevel: number;
}

/**
 * Exponential cost scaling formula:
 *   upgradeCost = round(baseCost * growthRate^(currentLevel - 1))
 */
export const DEFAULT_COST_GROWTH_RATE = 1.16;

export const UPGRADE_CONFIGS: Record<UpgradeId, UpgradeConfig> = {
  slingshot: {
    id: 'slingshot',
    name: 'Slingshot',
    shortLabel: 'Launch',
    description: 'Amplifies the electromagnetic catapult rails for higher initial launch velocity.',
    baseCost: 100,
    costGrowthRate: DEFAULT_COST_GROWTH_RATE,
    maxLevel: 25,
  },
  car: {
    id: 'car',
    name: 'Car',
    shortLabel: 'Engine',
    description: 'Upgrades top speed, acceleration, drive core endurance, and rocket booster tier.',
    baseCost: 125,
    costGrowthRate: DEFAULT_COST_GROWTH_RATE,
    maxLevel: 25,
  },
  income: {
    id: 'income',
    name: 'Income',
    shortLabel: 'Credits',
    description: 'Increases the credit multiplier applied to all run earnings and bonuses.',
    baseCost: 90,
    costGrowthRate: DEFAULT_COST_GROWTH_RATE,
    maxLevel: 25,
  },
};

export const PERFORMANCE_BASE = {
  /** Base initial launch speed in m/s at Slingshot Level 1. */
  baseLaunchSpeed: 16,
  /** +6% launch speed per Slingshot level. */
  launchSpeedPerLevel: 0.06,

  /** Base maximum cruising speed in m/s at Car Level 1. */
  baseMaximumSpeed: 32,
  /** +4% maximum speed per Car level. */
  maxSpeedPerLevel: 0.04,

  /** Base forward acceleration in m/s^2 at Car Level 1. */
  baseAcceleration: 5,
  /** +5% acceleration per Car level. */
  accelerationPerLevel: 0.05,

  /** Base Flux Drive core endurance (seconds of powered acceleration) at Car Level 1. */
  baseFluxDuration: 11.5,
  /** Additional powered drive duration per Car level so upgrades steadily push reach from ~520m to 1,200 m. */
  fluxDurationPerLevel: 2.55,

  /** Base Rocket Booster duration in seconds at Rocket Level 1. */
  baseBoostDuration: 1.6,
  /** +0.35s boost duration per Rocket level. */
  boostDurationPerLevel: 0.35,

  /** Base Rocket Booster acceleration multiplier at Rocket Level 1. */
  baseBoostAccelMultiplier: 1.3,
  /** +0.06 acceleration multiplier per Rocket level. */
  boostAccelMultiplierPerLevel: 0.06,

  /** Speed cap bonus multiplier while Rocket Booster is actively firing. */
  boostTopSpeedMultiplier: 1.34,

  /** Portion of booster gauge restored when picking up an Energy Orb (0..1). */
  energyOrbBoostRestore: 0.5,

  /** Portion of Flux Drive core restored when passing a Speed Gate or Energy Orb (0..1). */
  energyOrbFluxRestore: 0.09,
  speedGateFluxRestore: 0.04,

  /** Income multiplier increase per Income level (+10%). */
  incomeMultiplierPerLevel: 0.1,
} as const;

export const REWARD_CONFIG = {
  /** Base cash earned per meter traveled. */
  cashPerMeter: 0.24,
  /** Base cash value of each golden Flux Coin collected. */
  cashPerCoin: 12,
  /** Flat bonus cash awarded for crossing the 1,200 m Finish Portal. */
  finishBonus: 260,
  /** Minimum cash payout for any completed run (ensures even brief runs feel rewarding). */
  minimumRunCash: 25,
} as const;

export interface VehicleStats {
  slingshotLevel: number;
  carLevel: number;
  incomeLevel: number;
  rocketLevel: number;
  initialSpeed: number;
  maximumSpeed: number;
  acceleration: number;
  fluxDuration: number;
  boostDuration: number;
  boostAccelerationMultiplier: number;
  boostTopSpeed: number;
  incomeMultiplier: number;
  carVisualTier: 1 | 2 | 3 | 4;
  slingshotVisualTier: 1 | 2 | 3 | 4;
}

/**
 * Derive rocket booster tier from Car upgrade milestones:
 * Car Lv 1-2 => Rocket Mk.1, Lv 3-4 => Mk.2, Lv 5-6 => Mk.3, etc.
 */
export function getRocketLevelFromCar(carLevel: number): number {
  const safeLevel = Math.max(1, Math.floor(carLevel));
  return 1 + Math.floor((safeLevel - 1) / 2);
}

/**
 * Visual milestone tier (1..4) so the car and slingshot gain meaningful silhouette
 * and lighting upgrades at milestone levels without mutating the whole mesh every click.
 */
export function getVisualMilestoneTier(level: number): 1 | 2 | 3 | 4 {
  if (level >= 7) return 4;
  if (level >= 5) return 3;
  if (level >= 3) return 2;
  return 1;
}

/**
 * Initial launch speed:
 *   initialSpeed = baseLaunchSpeed * (1 + 0.06 * (slingshotLevel - 1))
 */
export function calculateInitialSpeed(slingshotLevel: number): number {
  const lvl = Math.max(1, slingshotLevel);
  return PERFORMANCE_BASE.baseLaunchSpeed * (1 + PERFORMANCE_BASE.launchSpeedPerLevel * (lvl - 1));
}

/**
 * Maximum speed:
 *   maximumSpeed = baseMaximumSpeed * (1 + 0.04 * (carLevel - 1))
 */
export function calculateMaximumSpeed(carLevel: number): number {
  const lvl = Math.max(1, carLevel);
  return PERFORMANCE_BASE.baseMaximumSpeed * (1 + PERFORMANCE_BASE.maxSpeedPerLevel * (lvl - 1));
}

/**
 * Forward acceleration:
 *   acceleration = baseAcceleration * (1 + 0.05 * (carLevel - 1))
 */
export function calculateAcceleration(carLevel: number): number {
  const lvl = Math.max(1, carLevel);
  return PERFORMANCE_BASE.baseAcceleration * (1 + PERFORMANCE_BASE.accelerationPerLevel * (lvl - 1));
}

/**
 * Powered drive duration before coasting.
 */
export function calculateFluxDuration(carLevel: number): number {
  const lvl = Math.max(1, carLevel);
  return PERFORMANCE_BASE.baseFluxDuration + PERFORMANCE_BASE.fluxDurationPerLevel * (lvl - 1);
}

/**
 * Rocket booster duration:
 *   boostDuration = 1.6 + 0.35 * (rocketLevel - 1)
 */
export function calculateBoostDuration(rocketLevel: number): number {
  const lvl = Math.max(1, rocketLevel);
  return PERFORMANCE_BASE.baseBoostDuration + PERFORMANCE_BASE.boostDurationPerLevel * (lvl - 1);
}

/**
 * Rocket booster acceleration multiplier:
 *   boostAccelerationMultiplier = 1.30 + 0.06 * (rocketLevel - 1)
 */
export function calculateBoostAccelerationMultiplier(rocketLevel: number): number {
  const lvl = Math.max(1, rocketLevel);
  return (
    PERFORMANCE_BASE.baseBoostAccelMultiplier +
    PERFORMANCE_BASE.boostAccelMultiplierPerLevel * (lvl - 1)
  );
}

/**
 * Income multiplier:
 *   incomeMultiplier = 1 + 0.10 * (incomeLevel - 1)
 */
export function calculateIncomeMultiplier(incomeLevel: number): number {
  const lvl = Math.max(1, incomeLevel);
  return 1 + PERFORMANCE_BASE.incomeMultiplierPerLevel * (lvl - 1);
}

/**
 * Exponential upgrade price:
 *   upgradeCost = round(baseCost * growthRate^(currentLevel - 1))
 */
export function calculateUpgradeCost(id: UpgradeId, currentLevel: number): number {
  const cfg = UPGRADE_CONFIGS[id];
  const lvl = Math.max(1, currentLevel);
  return Math.round(cfg.baseCost * Math.pow(cfg.costGrowthRate, lvl - 1));
}

/**
 * Compute all derived vehicle and economy stats from upgrade levels.
 */
export function computeVehicleStats(
  slingshotLevel: number,
  carLevel: number,
  incomeLevel: number
): VehicleStats {
  const rocketLevel = getRocketLevelFromCar(carLevel);
  const maximumSpeed = calculateMaximumSpeed(carLevel);
  return {
    slingshotLevel,
    carLevel,
    incomeLevel,
    rocketLevel,
    initialSpeed: calculateInitialSpeed(slingshotLevel),
    maximumSpeed,
    acceleration: calculateAcceleration(carLevel),
    fluxDuration: calculateFluxDuration(carLevel),
    boostDuration: calculateBoostDuration(rocketLevel),
    boostAccelerationMultiplier: calculateBoostAccelerationMultiplier(rocketLevel),
    boostTopSpeed: maximumSpeed * PERFORMANCE_BASE.boostTopSpeedMultiplier,
    incomeMultiplier: calculateIncomeMultiplier(incomeLevel),
    carVisualTier: getVisualMilestoneTier(carLevel),
    slingshotVisualTier: getVisualMilestoneTier(slingshotLevel),
  };
}

export interface RunRewardBreakdown {
  distanceMeters: number;
  coinsCollected: number;
  completedLevel: boolean;
  distanceCash: number;
  coinCash: number;
  finishBonus: number;
  subtotalCash: number;
  incomeMultiplier: number;
  totalCash: number;
}

/**
 * Calculate end-of-run rewards deterministically from run telemetry and Income level.
 */
export function calculateRunRewards(
  distanceMeters: number,
  coinsCollected: number,
  completedLevel: boolean,
  incomeLevel: number
): RunRewardBreakdown {
  const clampedDistance = Math.max(0, Math.round(distanceMeters));
  const clampedCoins = Math.max(0, Math.floor(coinsCollected));

  const distanceCash = Math.round(clampedDistance * REWARD_CONFIG.cashPerMeter);
  const coinCash = clampedCoins * REWARD_CONFIG.cashPerCoin;
  const finishBonus = completedLevel ? REWARD_CONFIG.finishBonus : 0;
  const subtotalCash = Math.max(
    REWARD_CONFIG.minimumRunCash,
    distanceCash + coinCash + finishBonus
  );

  const incomeMultiplier = calculateIncomeMultiplier(incomeLevel);
  const totalCash = Math.round(subtotalCash * incomeMultiplier);

  return {
    distanceMeters: clampedDistance,
    coinsCollected: clampedCoins,
    completedLevel,
    distanceCash,
    coinCash,
    finishBonus,
    subtotalCash,
    incomeMultiplier,
    totalCash,
  };
}

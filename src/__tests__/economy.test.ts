import { describe, expect, it } from 'vitest';
import {
  calculateAcceleration,
  calculateBoostAccelerationMultiplier,
  calculateBoostDuration,
  calculateIncomeMultiplier,
  calculateInitialSpeed,
  calculateMaximumSpeed,
  calculateRunRewards,
  calculateUpgradeCost,
  computeVehicleStats,
} from '../config/economy';
import { createDefaultSaveData, sanitizeSaveData } from '../state/saveSystem';

describe('ASTRAFLUX Economy & Progression Formulas', () => {
  it('computes Slingshot initial speed formula accurately', () => {
    expect(calculateInitialSpeed(1)).toBeCloseTo(16, 5);
    expect(calculateInitialSpeed(2)).toBeCloseTo(16 * 1.06, 5);
    expect(calculateInitialSpeed(6)).toBeCloseTo(16 * 1.3, 5);
  });

  it('computes Car maximum speed and acceleration formulas accurately', () => {
    expect(calculateMaximumSpeed(1)).toBeCloseTo(32, 5);
    expect(calculateMaximumSpeed(5)).toBeCloseTo(32 * 1.16, 5);
    expect(calculateAcceleration(1)).toBeCloseTo(5, 5);
    expect(calculateAcceleration(5)).toBeCloseTo(5 * 1.2, 5);
  });

  it('computes Rocket Booster duration and acceleration multiplier accurately', () => {
    expect(calculateBoostDuration(1)).toBeCloseTo(1.6, 5);
    expect(calculateBoostDuration(3)).toBeCloseTo(2.3, 5);
    expect(calculateBoostAccelerationMultiplier(1)).toBeCloseTo(1.3, 5);
    expect(calculateBoostAccelerationMultiplier(3)).toBeCloseTo(1.42, 5);
  });

  it('computes Income multiplier accurately', () => {
    expect(calculateIncomeMultiplier(1)).toBeCloseTo(1.0, 5);
    expect(calculateIncomeMultiplier(2)).toBeCloseTo(1.1, 5);
    expect(calculateIncomeMultiplier(11)).toBeCloseTo(2.0, 5);
  });

  it('scales exponential upgrade prices with round(baseCost * 1.16^(level - 1))', () => {
    expect(calculateUpgradeCost('slingshot', 1)).toBe(100);
    expect(calculateUpgradeCost('slingshot', 2)).toBe(116);
    expect(calculateUpgradeCost('slingshot', 5)).toBe(Math.round(100 * Math.pow(1.16, 4)));

    expect(calculateUpgradeCost('car', 1)).toBe(125);
    expect(calculateUpgradeCost('car', 2)).toBe(145);

    expect(calculateUpgradeCost('income', 1)).toBe(90);
    expect(calculateUpgradeCost('income', 2)).toBe(Math.round(90 * 1.16));
  });

  it('calculates run rewards with Income multiplier and Finish Portal bonus', () => {
    const partial = calculateRunRewards(420, 8, false, 1);
    expect(partial.finishBonus).toBe(0);
    expect(partial.incomeMultiplier).toBe(1);
    expect(partial.totalCash).toBe(partial.distanceCash + partial.coinCash);
    expect(partial.totalCash).toBeGreaterThan(100);

    const victoryBoosted = calculateRunRewards(1200, 20, true, 6);
    expect(victoryBoosted.finishBonus).toBeGreaterThan(0);
    expect(victoryBoosted.incomeMultiplier).toBeCloseTo(1.5, 5);
    expect(victoryBoosted.totalCash).toBe(
      Math.round((victoryBoosted.distanceCash + victoryBoosted.coinCash + victoryBoosted.finishBonus) * 1.5)
    );
  });

  it('computes derived vehicle stats including visual tiers and rocket milestones', () => {
    const lv1 = computeVehicleStats(1, 1, 1);
    expect(lv1.rocketLevel).toBe(1);
    expect(lv1.carVisualTier).toBe(1);

    const lv7 = computeVehicleStats(7, 7, 4);
    expect(lv7.rocketLevel).toBe(4);
    expect(lv7.carVisualTier).toBe(4);
    expect(lv7.slingshotVisualTier).toBe(4);
    expect(lv7.boostTopSpeed).toBeGreaterThan(lv7.maximumSpeed);
  });

  it('sanitizes corrupted or out-of-range save data safely without negative cash', () => {
    const clean = sanitizeSaveData({
      cash: -500,
      slingshotLevel: 999,
      carLevel: 'broken',
      incomeLevel: 0,
      bestDistance: NaN,
      settings: { muted: true, graphicsQuality: 'invalid' },
    });
    const defaults = createDefaultSaveData();
    expect(clean.cash).toBe(0);
    expect(clean.slingshotLevel).toBeLessThanOrEqual(25);
    expect(clean.carLevel).toBe(defaults.carLevel);
    expect(clean.incomeLevel).toBe(1);
    expect(clean.bestDistance).toBe(0);
    expect(clean.settings.muted).toBe(true);
    expect(clean.settings.graphicsQuality).toBe('high');
  });
});

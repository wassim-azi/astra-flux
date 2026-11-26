import { BRANDING } from '../config/branding';
import { UPGRADE_CONFIGS } from '../config/economy';
import type { GraphicsQuality } from '../config/gameplay';
import type { SaveDataV1 } from '../game/types';

export const CURRENT_SAVE_VERSION = 1 as const;

export function createDefaultSaveData(): SaveDataV1 {
  return {
    version: CURRENT_SAVE_VERSION,
    cash: 0,
    slingshotLevel: 1,
    carLevel: 1,
    incomeLevel: 1,
    bestDistance: 0,
    totalRuns: 0,
    totalCoins: 0,
    levelCompletedCount: 0,
    settings: {
      muted: false,
      graphicsQuality: 'high',
    },
    updatedAt: Date.now(),
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function sanitizeQuality(value: unknown): GraphicsQuality {
  return value === 'performance' ? 'performance' : 'high';
}

/**
 * Validate and normalize parsed save data (supports future schema migrations).
 */
export function sanitizeSaveData(raw: unknown): SaveDataV1 {
  const defaults = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const record = raw as Record<string, unknown>;
  const settingsRaw =
    record.settings && typeof record.settings === 'object'
      ? (record.settings as Record<string, unknown>)
      : {};

  return {
    version: CURRENT_SAVE_VERSION,
    cash: clampInt(record.cash, 0, 999_999_999, defaults.cash),
    slingshotLevel: clampInt(
      record.slingshotLevel,
      1,
      UPGRADE_CONFIGS.slingshot.maxLevel,
      defaults.slingshotLevel
    ),
    carLevel: clampInt(record.carLevel, 1, UPGRADE_CONFIGS.car.maxLevel, defaults.carLevel),
    incomeLevel: clampInt(
      record.incomeLevel,
      1,
      UPGRADE_CONFIGS.income.maxLevel,
      defaults.incomeLevel
    ),
    bestDistance: clampInt(record.bestDistance, 0, 100_000, defaults.bestDistance),
    totalRuns: clampInt(record.totalRuns, 0, 1_000_000, defaults.totalRuns),
    totalCoins: clampInt(record.totalCoins, 0, 100_000_000, defaults.totalCoins),
    levelCompletedCount: clampInt(record.levelCompletedCount, 0, 1_000_000, defaults.levelCompletedCount),
    settings: {
      muted: Boolean(settingsRaw.muted),
      graphicsQuality: sanitizeQuality(settingsRaw.graphicsQuality),
    },
    updatedAt:
      typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
        ? record.updatedAt
        : Date.now(),
  };
}

export interface SaveAdapter {
  load(): SaveDataV1;
  save(data: SaveDataV1): boolean;
  reset(): SaveDataV1;
}

/**
 * Browser localStorage save adapter with graceful fallback when storage is unavailable.
 */
export class LocalStorageSaveAdapter implements SaveAdapter {
  private readonly storageKey: string;

  constructor(storageKey: string = BRANDING.saveStorageKey) {
    this.storageKey = storageKey;
  }

  load(): SaveDataV1 {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return createDefaultSaveData();
      }
      const serialized = window.localStorage.getItem(this.storageKey);
      if (!serialized) {
        return createDefaultSaveData();
      }
      const parsed: unknown = JSON.parse(serialized);
      return sanitizeSaveData(parsed);
    } catch {
      return createDefaultSaveData();
    }
  }

  save(data: SaveDataV1): boolean {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return false;
      }
      const payload: SaveDataV1 = {
        ...sanitizeSaveData(data),
        updatedAt: Date.now(),
      };
      window.localStorage.setItem(this.storageKey, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  reset(): SaveDataV1 {
    const fresh = createDefaultSaveData();
    this.save(fresh);
    return fresh;
  }
}

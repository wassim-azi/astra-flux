/**
 * Core gameplay physics, track dimensions, camera, and visual palette configuration.
 */

export const TRACK_CONFIG = {
  /** Total authored length of Nebula Corridor in meters. */
  totalLength: 1200,
  /** Extra decorative run-off deck after the finish portal. */
  runoffLength: 60,
  /** Total track deck width including illuminated shoulders (meters). */
  trackWidth: 10,
  /** Main drivable surface width inside safety rails (meters). */
  drivableWidth: 8,
  /** Half-width limit for safe driving inside guardrails (meters). */
  safeLateralHalfWidth: 3.65,
  /** Hard outer edge beyond which the vehicle is considered off-track (meters). */
  offTrackHalfWidth: 4.95,
  /** Seconds allowed off-track before terminating the run. */
  maxOffTrackSeconds: 2.0,
} as const;

export const PHYSICS_CONFIG = {
  /** Deterministic fixed simulation timestep (60 Hz). */
  fixedDt: 1 / 60,
  /** Maximum frame delta clamp to avoid tunneling after tab switches. */
  maxFrameDt: 0.1,
  /** Gravitational acceleration in m/s^2 for satisfying arcade air time. */
  gravity: 24.0,
  /** Aerodynamic drag factor while powered. */
  poweredDrag: 0.008,
  /** Coasting deceleration when Flux Drive core reaches 0%. */
  coastingDeceleration: 5.2,
  /** Minimum speed threshold (m/s) when coasting before run concludes. */
  stopSpeedThreshold: 1.4,
  /** Lateral steering acceleration (m/s^2). */
  lateralAcceleration: 36.0,
  /** Maximum lateral velocity (m/s). */
  maxLateralSpeed: 10.5,
  /** Lateral velocity damping when input is released. */
  lateralDamping: 8.5,
  /** Gentle centering return bias so vehicle feels stable on release. */
  lateralReturnStiffness: 0.25,
  /** Forward speed multiplier retained after hitting a standard obstacle. */
  obstacleSpeedRetention: 0.62,
  /** Minimum speed after obstacle hit while Flux is active. */
  obstacleMinSpeed: 8.5,
  /** Invulnerability duration after hitting an obstacle (seconds). */
  collisionCooldown: 0.85,
  /** Maximum hull integrity points before a run-ending crash. */
  maxHullIntegrity: 100,
  /** Hull damage per obstacle collision. */
  obstacleHullDamage: 24,
  /** Speed gate instant speed boost (m/s). */
  speedGateBoost: 8.5,
  /** Pre-run countdown duration in seconds. */
  preRunDuration: 1.65,
  /** Launch catapult animation duration in seconds. */
  launchDuration: 0.7,
} as const;

export const PALETTE = {
  deepNavy: 0x76c7f0,
  midnightBlue: 0x4ca3d8,
  electricCyan: 0x38bdf8,
  vibrantTurquoise: 0x2ec476,
  warmOrange: 0xff7f2a,
  goldenYellow: 0xffc93c,
  magentaAccent: 0xf04848,
  pureWhite: 0xfffdf7,
  metallicSlate: 0x465260,
  carbonDark: 0x2f3842,
} as const;

export type GraphicsQuality = 'high' | 'performance';

export interface GraphicsSettings {
  pixelRatioCap: number;
  bloomEnabled: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  particleDensity: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsSettings> = {
  high: {
    pixelRatioCap: 2.0,
    bloomEnabled: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    particleDensity: 1.0,
  },
  performance: {
    pixelRatioCap: 1.5,
    bloomEnabled: false,
    shadowsEnabled: true,
    shadowMapSize: 512,
    particleDensity: 0.55,
  },
};

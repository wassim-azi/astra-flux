/**
 * Authored level specification for NEBULA CORRIDOR (1,200 meters, 7 curated sections).
 * Every ramp, obstacle, speed gate, coin ribbon, and rocket energy orb is placed deliberately.
 */

export interface LevelSection {
  readonly index: number;
  readonly name: string;
  readonly startDistance: number;
  readonly endDistance: number;
  readonly accentColor: number;
}

export const LEVEL_SECTIONS: readonly LevelSection[] = [
  { index: 0, name: 'MEADOW LAUNCH DECK', startDistance: 0, endDistance: 150, accentColor: 0x2ec476 },
  { index: 1, name: 'SUNLIT STRAIGHTWAY', startDistance: 150, endDistance: 350, accentColor: 0xffc93c },
  { index: 2, name: 'PINE VALLEY CURVES', startDistance: 350, endDistance: 550, accentColor: 0xff7f2a },
  { index: 3, name: 'CLOUD MEGA RAMP', startDistance: 550, endDistance: 750, accentColor: 0x38bdf8 },
  { index: 4, name: 'SKYLINE BOOST RUN', startDistance: 750, endDistance: 950, accentColor: 0xffc93c },
  { index: 5, name: 'GOLDEN RIDGE SPRINT', startDistance: 950, endDistance: 1100, accentColor: 0xff7f2a },
  { index: 6, name: 'FESTIVAL FINISH', startDistance: 1100, endDistance: 1200, accentColor: 0x2ec476 },
];

export function getSectionAtDistance(distance: number): LevelSection {
  for (let i = LEVEL_SECTIONS.length - 1; i >= 0; i--) {
    if (distance >= LEVEL_SECTIONS[i].startDistance) {
      return LEVEL_SECTIONS[i];
    }
  }
  return LEVEL_SECTIONS[0];
}

export type ObstacleKind = 'barrier' | 'pylon' | 'wideGate';

export interface ObstacleDef {
  readonly id: string;
  readonly distance: number;
  readonly lateralOffset: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly height: number;
  readonly kind: ObstacleKind;
}

export interface CoinDef {
  readonly id: string;
  readonly distance: number;
  readonly lateralOffset: number;
  readonly heightOffset: number;
}

export interface EnergyOrbDef {
  readonly id: string;
  readonly distance: number;
  readonly lateralOffset: number;
  readonly heightOffset: number;
}

export interface SpeedGateDef {
  readonly id: string;
  readonly distance: number;
  readonly lateralOffset: number;
  readonly halfWidth: number;
}

export interface RampLaunchDef {
  readonly id: string;
  readonly triggerStart: number;
  readonly triggerEnd: number;
  readonly verticalImpulseRatio: number; // fraction of forward speed converted to upward launch velocity
  readonly minimumUpwardVelocity: number;
}

export const RAMP_LAUNCHES: readonly RampLaunchDef[] = [
  {
    id: 'mega-ramp-lip',
    triggerStart: 616,
    triggerEnd: 624,
    verticalImpulseRatio: 0.44,
    minimumUpwardVelocity: 11.5,
  },
  {
    id: 'final-kicker-lip',
    triggerStart: 1041,
    triggerEnd: 1049,
    verticalImpulseRatio: 0.34,
    minimumUpwardVelocity: 9.0,
  },
];

/**
 * Authored obstacles with generous drivable lanes and readable alternation.
 */
export const LEVEL_OBSTACLES: readonly ObstacleDef[] = [
  // Section 3: First Obstacle Zone (350m - 550m)
  { id: 'obs-301', distance: 372, lateralOffset: -2.25, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-302', distance: 406, lateralOffset: 2.25, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-303', distance: 440, lateralOffset: 0.0, halfWidth: 0.95, halfLength: 0.85, height: 2.2, kind: 'pylon' },
  { id: 'obs-304', distance: 474, lateralOffset: -2.25, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-305', distance: 508, lateralOffset: 2.25, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-306', distance: 536, lateralOffset: -2.1, halfWidth: 1.0, halfLength: 0.85, height: 2.2, kind: 'pylon' },

  // Section 5: Rocket Boost Zone (750m - 950m)
  { id: 'obs-501', distance: 785, lateralOffset: 2.3, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-502', distance: 822, lateralOffset: -2.3, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-503', distance: 862, lateralOffset: 0.0, halfWidth: 0.95, halfLength: 0.85, height: 2.2, kind: 'pylon' },
  { id: 'obs-504', distance: 905, lateralOffset: -2.7, halfWidth: 1.0, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-505', distance: 905, lateralOffset: 2.7, halfWidth: 1.0, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-506', distance: 938, lateralOffset: 2.2, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },

  // Section 6: Final Acceleration (950m - 1100m)
  { id: 'obs-601', distance: 974, lateralOffset: -2.25, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-602', distance: 1004, lateralOffset: 2.25, halfWidth: 1.15, halfLength: 0.75, height: 1.5, kind: 'barrier' },
  { id: 'obs-603', distance: 1082, lateralOffset: -2.65, halfWidth: 1.0, halfLength: 0.8, height: 2.2, kind: 'pylon' },
  { id: 'obs-604', distance: 1082, lateralOffset: 2.65, halfWidth: 1.0, halfLength: 0.8, height: 2.2, kind: 'pylon' },
  { id: 'obs-605', distance: 1126, lateralOffset: 0.0, halfWidth: 0.95, halfLength: 0.85, height: 2.0, kind: 'pylon' },
];

/**
 * Illuminated turquoise Speed Gates providing instant burst velocity and flux recovery.
 */
export const LEVEL_SPEED_GATES: readonly SpeedGateDef[] = [
  { id: 'gate-1', distance: 225, lateralOffset: 0, halfWidth: 2.3 },
  { id: 'gate-2', distance: 315, lateralOffset: -1.2, halfWidth: 2.2 },
  { id: 'gate-3', distance: 575, lateralOffset: 0, halfWidth: 2.4 },
  { id: 'gate-4', distance: 802, lateralOffset: 0, halfWidth: 2.3 },
  { id: 'gate-5', distance: 922, lateralOffset: -1.0, halfWidth: 2.2 },
  { id: 'gate-6', distance: 1022, lateralOffset: 0, halfWidth: 2.3 },
];

/**
 * Rocket Energy Orbs that refill rocket booster charge mid-run.
 */
export const LEVEL_ENERGY_ORBS: readonly EnergyOrbDef[] = [
  { id: 'orb-1', distance: 342, lateralOffset: 1.4, heightOffset: 1.05 },
  { id: 'orb-2', distance: 552, lateralOffset: 0.0, heightOffset: 1.05 },
  { id: 'orb-3', distance: 742, lateralOffset: 0.0, heightOffset: 1.1 },
  { id: 'orb-4', distance: 842, lateralOffset: 1.8, heightOffset: 1.05 },
  { id: 'orb-5', distance: 960, lateralOffset: 1.6, heightOffset: 1.05 },
  { id: 'orb-6', distance: 1096, lateralOffset: 0.0, heightOffset: 1.1 },
];

/**
 * Build authored coin trails that naturally guide the player along optimal racing lines
 * and form a spectacular airborne arc across the Mega Ramp chasm.
 */
function buildLevelCoins(): CoinDef[] {
  const coins: CoinDef[] = [];
  let idx = 1;
  const addLine = (
    startD: number,
    count: number,
    spacing: number,
    lateralStart: number,
    lateralEnd: number,
    heightFn?: (t: number) => number
  ) => {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0;
      coins.push({
        id: `coin-${idx++}`,
        distance: startD + i * spacing,
        lateralOffset: lateralStart + (lateralEnd - lateralStart) * t,
        heightOffset: heightFn ? heightFn(t) : 0.9,
      });
    }
  };

  // Section 1: Launch Deck welcome trail
  addLine(75, 5, 11, 0, 0);

  // Section 2: Acceleration Straight sweeping ribbons
  addLine(165, 6, 9, 0, 0);
  addLine(245, 6, 9, 0, -1.6);
  addLine(308, 4, 8, -1.2, 1.0);

  // Section 3: Obstacle Zone guiding slalom lines (safe lanes around barriers!)
  addLine(360, 5, 8, 1.8, 1.8); // right of obs-301
  addLine(394, 5, 8, -1.8, -1.8); // left of obs-302
  addLine(430, 4, 8, 2.1, 2.1); // right of obs-303
  addLine(464, 5, 8, 1.8, 1.8); // right of obs-304
  addLine(498, 5, 8, -1.8, -1.8); // left of obs-305

  // Section 4: Mega Ramp ascent + dramatic AIRBORNE ARC over chasm!
  addLine(568, 5, 10, 0, 0);
  addLine(626, 7, 7.5, 0, 0, (t) => {
    // Parabolic airborne arc floating high above the recessed chasm bridge
    const arc = Math.sin(t * Math.PI);
    return 11.5 * arc + 4.5 * (1 - t) + 1.2;
  });
  addLine(696, 5, 9, 0, 0);

  // Section 5: Rocket Boost Zone high-speed trails
  addLine(768, 5, 9, -1.8, -1.8);
  addLine(810, 5, 9, 1.8, 1.8);
  addLine(854, 4, 8, -2.0, -2.0);
  addLine(894, 5, 8, 0, 0);

  // Section 6: Final Acceleration + kicker air arc
  addLine(964, 5, 8, 1.8, 1.8);
  addLine(996, 5, 8, -1.6, 0);
  addLine(1049, 5, 6.5, 0, 0, (t) => 5.5 * Math.sin(t * Math.PI) + 1.4);

  // Section 7: Finish approach celebration coins
  addLine(1118, 4, 9, -1.8, 0);
  addLine(1156, 5, 8, 0, 0);

  return coins;
}

export const LEVEL_COINS: readonly CoinDef[] = buildLevelCoins();

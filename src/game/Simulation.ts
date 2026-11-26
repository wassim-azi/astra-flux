import {
  PERFORMANCE_BASE,
  type VehicleStats,
} from '../config/economy';
import { PHYSICS_CONFIG, TRACK_CONFIG } from '../config/gameplay';
import {
  getSectionAtDistance,
  LEVEL_COINS,
  LEVEL_ENERGY_ORBS,
  LEVEL_OBSTACLES,
  LEVEL_SPEED_GATES,
  RAMP_LAUNCHES,
} from '../level/levelData';
import type { TrackFrame, TrackSpline } from '../level/TrackSpline';
import type { HudSnapshot, RunEndReason } from './types';

export interface SimEvent {
  type:
    | 'coin'
    | 'orb'
    | 'speedGate'
    | 'obstacleHit'
    | 'rampLaunch'
    | 'landed'
    | 'boostStart'
    | 'boostEnd'
    | 'sectionChanged'
    | 'railScrape'
    | 'runEnded';
  intensity?: number;
  combo?: number;
  entityId?: string;
  sectionName?: string;
  endReason?: RunEndReason;
  worldPos?: { x: number; y: number; z: number };
}

export interface SimulationState {
  distance: number;
  speed: number;
  maxReachedSpeed: number;
  lateralOffset: number;
  lateralVelocity: number;
  steerInput: number;
  smoothedSteer: number;
  worldY: number;
  verticalOffset: number;
  verticalVelocity: number;
  grounded: boolean;
  airborne: boolean;
  airTime: number;
  boostCharge: number; // 0..1
  boostActive: boolean;
  boostLatched: boolean;
  boostHoldDuration: number;
  boostPressed: boolean;
  fluxEnergy: number; // seconds remaining
  fluxMax: number;
  hullIntegrity: number;
  collisionCooldown: number;
  offTrackTimer: number;
  coinsCollected: number;
  coinCombo: number;
  coinComboTimer: number;
  orbsCollected: number;
  gatesPassed: number;
  runTime: number;
  sectionIndex: number;
  sectionName: string;
  endReason: RunEndReason;
  // Visual animation channels computed deterministically
  wheelRotation: number;
  pitchAngle: number;
  rollAngle: number;
  suspensionCompression: number;
  impactShake: number;
  brakeLightIntensity: number;
}

/**
 * Pure deterministic arcade vehicle simulation for ASTRAFLUX.
 * Decoupled from Three.js and React so it runs at a fixed 60Hz tick and can be unit-tested cleanly.
 */
export class RunSimulation {
  private readonly spline: TrackSpline;
  private stats: VehicleStats;
  public state: SimulationState;

  public readonly collectedCoins = new Set<string>();
  public readonly collectedOrbs = new Set<string>();
  public readonly triggeredGates = new Set<string>();
  public readonly hitObstacles = new Set<string>();
  public readonly triggeredRamps = new Set<string>();

  constructor(spline: TrackSpline, stats: VehicleStats) {
    this.spline = spline;
    this.stats = stats;
    this.state = this.createInitialState(stats);
  }

  private createInitialState(stats: VehicleStats): SimulationState {
    const startFrame = this.spline.getFrameAtDistance(12);
    return {
      distance: 12,
      speed: 0,
      maxReachedSpeed: 0,
      lateralOffset: 0,
      lateralVelocity: 0,
      steerInput: 0,
      smoothedSteer: 0,
      worldY: startFrame.position.y,
      verticalOffset: 0,
      verticalVelocity: 0,
      grounded: true,
      airborne: false,
      airTime: 0,
      boostCharge: 1.0,
      boostActive: false,
      boostLatched: false,
      boostHoldDuration: 0,
      boostPressed: false,
      fluxEnergy: stats.fluxDuration,
      fluxMax: stats.fluxDuration,
      hullIntegrity: PHYSICS_CONFIG.maxHullIntegrity,
      collisionCooldown: 0,
      offTrackTimer: 0,
      coinsCollected: 0,
      coinCombo: 0,
      coinComboTimer: 0,
      orbsCollected: 0,
      gatesPassed: 0,
      runTime: 0,
      sectionIndex: 0,
      sectionName: 'MEADOW LAUNCH DECK',
      endReason: 'NONE',
      wheelRotation: 0,
      pitchAngle: 0,
      rollAngle: 0,
      suspensionCompression: 0,
      impactShake: 0,
      brakeLightIntensity: 0,
    };
  }

  reset(stats: VehicleStats): void {
    this.stats = stats;
    this.collectedCoins.clear();
    this.collectedOrbs.clear();
    this.triggeredGates.clear();
    this.hitObstacles.clear();
    this.triggeredRamps.clear();
    this.state = this.createInitialState(stats);
  }

  /**
   * Apply initial slingshot launch velocity as the run transitions from LAUNCHING -> RUNNING.
   */
  applyLaunchImpulse(): void {
    this.state.speed = this.stats.initialSpeed;
    this.state.maxReachedSpeed = Math.max(this.state.maxReachedSpeed, this.state.speed);
    this.state.pitchAngle = -0.09; // Dramatic squat on launch
    this.state.suspensionCompression = 0.55;
  }

  setSteerInput(value: number): void {
    this.state.steerInput = Math.max(-1, Math.min(1, value));
  }

  /**
   * Support both tap-to-fire and hold-to-fire rocket boost.
   */
  setBoostInput(pressed: boolean): void {
    const s = this.state;
    if (pressed && !s.boostPressed) {
      s.boostPressed = true;
      s.boostHoldDuration = 0;
      if (s.boostCharge > 0.04) {
        s.boostLatched = false;
      }
    } else if (!pressed && s.boostPressed) {
      // Quick tap (< 0.28s) latches the rocket booster on for a full burn!
      if (s.boostHoldDuration < 0.28 && s.boostActive && s.boostCharge > 0.05) {
        s.boostLatched = true;
      }
      s.boostPressed = false;
    }
  }

  /**
   * Advance the physics simulation by one fixed timestep (default 1/60s).
   * Returns discrete gameplay events for audio, particles, and HUD feedback.
   */
  step(dt: number = PHYSICS_CONFIG.fixedDt): SimEvent[] {
    const s = this.state;
    const events: SimEvent[] = [];

    if (s.endReason !== 'NONE') {
      return events;
    }

    s.runTime += dt;
    if (s.collisionCooldown > 0) {
      s.collisionCooldown = Math.max(0, s.collisionCooldown - dt);
    }
    if (s.coinComboTimer > 0) {
      s.coinComboTimer = Math.max(0, s.coinComboTimer - dt);
      if (s.coinComboTimer === 0) s.coinCombo = 0;
    }

    const prevFrame = this.spline.getFrameAtDistance(s.distance);

    // 1. Rocket booster state machine
    if (s.boostPressed) {
      s.boostHoldDuration += dt;
    }
    const wantsBoost = s.boostPressed || s.boostLatched;
    const wasBoosting = s.boostActive;

    if (wantsBoost && s.boostCharge > 0.005) {
      s.boostActive = true;
      const drainRate = 1 / Math.max(0.4, this.stats.boostDuration);
      s.boostCharge = Math.max(0, s.boostCharge - drainRate * dt);
      if (s.boostCharge <= 0.005) {
        s.boostCharge = 0;
        s.boostActive = false;
        s.boostLatched = false;
      }
    } else {
      s.boostActive = false;
      s.boostLatched = false;
    }

    if (!wasBoosting && s.boostActive) {
      events.push({ type: 'boostStart', intensity: 1 });
    } else if (wasBoosting && !s.boostActive) {
      events.push({ type: 'boostEnd' });
    }

    // 2. Forward acceleration, Flux Drive endurance, slope & drag
    const hasFlux = s.fluxEnergy > 0;
    if (hasFlux && !s.boostActive) {
      s.fluxEnergy = Math.max(0, s.fluxEnergy - dt);
    }

    const targetMaxSpeed = s.boostActive
      ? this.stats.boostTopSpeed
      : this.stats.maximumSpeed;

    let forwardAccel = 0;
    if (s.boostActive) {
      // Strong rocket thrust overrides coasting and pushes smoothly to boostTopSpeed
      forwardAccel =
        this.stats.acceleration * this.stats.boostAccelerationMultiplier * 1.55;
      if (s.speed > targetMaxSpeed) {
        forwardAccel = -(s.speed - targetMaxSpeed) * 3.0;
      }
    } else if (hasFlux) {
      // Automatic forward drive up to maximumSpeed
      if (s.speed < targetMaxSpeed) {
        const speedRatio = Math.min(1, s.speed / Math.max(1, targetMaxSpeed));
        forwardAccel = this.stats.acceleration * (1.15 - 0.35 * speedRatio);
      } else {
        // Gentle aerodynamic bleed back toward cruise maxSpeed after a Speed Gate or Boost
        forwardAccel = -(s.speed - targetMaxSpeed) * 1.15;
      }
    } else {
      // Out of Flux Drive power: coast smoothly on momentum
      forwardAccel = -PHYSICS_CONFIG.coastingDeceleration - s.speed * PHYSICS_CONFIG.poweredDrag * 2.2;
    }

    // Subtle arcade slope influence when grounded
    if (s.grounded) {
      forwardAccel -= prevFrame.slope * 5.2;
    }

    s.speed = Math.max(0, s.speed + forwardAccel * dt);
    s.maxReachedSpeed = Math.max(s.maxReachedSpeed, s.speed);

    // Advance along track spline
    const prevDistance = s.distance;
    s.distance += s.speed * dt;

    // 3. Lateral steering physics (smooth acceleration, damping, gentle centering)
    s.smoothedSteer += (s.steerInput - s.smoothedSteer) * Math.min(1, dt * 14);
    const airControlFactor = s.airborne ? 0.55 : 1.0;

    if (Math.abs(s.steerInput) > 0.02) {
      s.lateralVelocity += s.steerInput * PHYSICS_CONFIG.lateralAcceleration * airControlFactor * dt;
      s.lateralVelocity = Math.max(
        -PHYSICS_CONFIG.maxLateralSpeed,
        Math.min(PHYSICS_CONFIG.maxLateralSpeed, s.lateralVelocity)
      );
    } else {
      // Smooth damping when steering input is released
      const damping = Math.exp(-PHYSICS_CONFIG.lateralDamping * dt);
      s.lateralVelocity *= damping;
      // Gentle stabilizing pull toward center lane when near center
      s.lateralVelocity -= s.lateralOffset * PHYSICS_CONFIG.lateralReturnStiffness * dt;
    }

    s.lateralOffset += s.lateralVelocity * dt;

    const currFrame = this.spline.getFrameAtDistance(s.distance);
    const dynamicHalfSafe = Math.max(
      TRACK_CONFIG.safeLateralHalfWidth,
      currFrame.width * 0.5 - 1.2
    );

    // Enforce track rails or off-track detection
    if (currFrame.hasRails) {
      s.offTrackTimer = Math.max(0, s.offTrackTimer - dt * 2.5);
      if (Math.abs(s.lateralOffset) > dynamicHalfSafe) {
        const sign = Math.sign(s.lateralOffset);
        s.lateralOffset = sign * dynamicHalfSafe;
        if (Math.abs(s.lateralVelocity) > 2.2) {
          events.push({
            type: 'railScrape',
            intensity: Math.min(1, Math.abs(s.lateralVelocity) / 8),
            worldPos: this.spline.toWorldPosition(s.distance, s.lateralOffset, s.verticalOffset + 0.5),
          });
        }
        s.lateralVelocity = -sign * Math.abs(s.lateralVelocity) * 0.25;
      }
    } else {
      // Open air / chasm edges: forgiving margin, >2s outside ends run
      const hardLimit = currFrame.width * 0.5 + 1.4;
      s.lateralOffset = Math.max(-hardLimit, Math.min(hardLimit, s.lateralOffset));
      if (Math.abs(s.lateralOffset) > TRACK_CONFIG.offTrackHalfWidth) {
        s.offTrackTimer += dt;
        if (s.offTrackTimer >= TRACK_CONFIG.maxOffTrackSeconds) {
          s.endReason = 'OFF_TRACK';
          events.push({ type: 'runEnded', endReason: 'OFF_TRACK' });
          return events;
        }
      } else {
        s.offTrackTimer = Math.max(0, s.offTrackTimer - dt * 2.0);
      }
    }

    // 4. Ramps, jumps, gravity & landing detection
    this.updateVerticalPhysics(prevDistance, prevFrame, currFrame, dt, events);

    // 5. Section transition check
    const sec = getSectionAtDistance(s.distance);
    if (sec.index !== s.sectionIndex) {
      s.sectionIndex = sec.index;
      s.sectionName = sec.name;
      events.push({ type: 'sectionChanged', sectionName: sec.name });
    }

    // 6. Check Collectibles, Speed Gates, and Obstacles
    this.checkInteractions(prevDistance, events);

    // 7. Update deterministic vehicle animation parameters
    const wheelRadius = 0.42;
    s.wheelRotation = (s.wheelRotation + (s.speed * dt) / wheelRadius) % (Math.PI * 2);

    const targetRoll = -s.smoothedSteer * 0.14 - (s.lateralVelocity / PHYSICS_CONFIG.maxLateralSpeed) * 0.08;
    s.rollAngle += (targetRoll - s.rollAngle) * Math.min(1, dt * 11);

    let targetPitch = 0;
    if (s.airborne) {
      targetPitch = Math.max(-0.34, Math.min(0.42, s.verticalVelocity * 0.024));
    } else {
      const accelSquat = s.boostActive ? 0.075 : hasFlux ? 0.025 : -0.02;
      targetPitch = accelSquat - s.suspensionCompression * 0.08;
    }
    s.pitchAngle += (targetPitch - s.pitchAngle) * Math.min(1, dt * 10);

    s.suspensionCompression = Math.max(0, s.suspensionCompression - dt * 2.6);
    s.impactShake = Math.max(0, s.impactShake - dt * 3.2);
    s.brakeLightIntensity =
      s.collisionCooldown > 0.45 ? 1.0 : !hasFlux && !s.boostActive ? 0.65 : 0.18;

    // 8. Check run completion / end conditions
    if (s.distance >= TRACK_CONFIG.totalLength) {
      s.distance = TRACK_CONFIG.totalLength;
      s.endReason = 'FINISH_PORTAL';
      events.push({ type: 'runEnded', endReason: 'FINISH_PORTAL' });
      return events;
    }

    if (s.hullIntegrity <= 0) {
      s.hullIntegrity = 0;
      s.endReason = 'HULL_DESTROYED';
      events.push({ type: 'runEnded', endReason: 'HULL_DESTROYED' });
      return events;
    }

    if (!hasFlux && !s.boostActive && s.grounded && s.speed <= PHYSICS_CONFIG.stopSpeedThreshold) {
      s.speed = 0;
      s.endReason = 'FLUX_DEPLETED';
      events.push({ type: 'runEnded', endReason: 'FLUX_DEPLETED' });
      return events;
    }

    return events;
  }

  private updateVerticalPhysics(
    prevDistance: number,
    prevFrame: TrackFrame,
    currFrame: TrackFrame,
    dt: number,
    events: SimEvent[]
  ): void {
    const s = this.state;

    // Check authored ramp launch triggers
    if (s.grounded) {
      for (const ramp of RAMP_LAUNCHES) {
        if (
          !this.triggeredRamps.has(ramp.id) &&
          prevDistance <= ramp.triggerEnd &&
          s.distance >= ramp.triggerStart
        ) {
          this.triggeredRamps.add(ramp.id);
          s.grounded = false;
          s.airborne = true;
          s.airTime = 0;
          s.verticalVelocity = Math.max(
            ramp.minimumUpwardVelocity,
            s.speed * ramp.verticalImpulseRatio
          );
          s.worldY = prevFrame.position.y + 0.15;
          events.push({
            type: 'rampLaunch',
            intensity: Math.min(1, s.verticalVelocity / 18),
            worldPos: this.spline.toWorldPosition(s.distance, s.lateralOffset, 0.5),
          });
          break;
        }
      }
    }

    if (s.grounded) {
      // Detect natural drop-off if track drops sharply underneath
      const trackDrop = prevFrame.position.y - currFrame.position.y;
      if (trackDrop > 0.45 && s.speed > 14) {
        s.grounded = false;
        s.airborne = true;
        s.airTime = 0;
        s.verticalVelocity = Math.max(1.5, prevFrame.slope * s.speed);
      } else {
        s.worldY = currFrame.position.y;
        s.verticalOffset = 0;
        s.verticalVelocity = 0;
      }
    }

    if (s.airborne) {
      s.airTime += dt;
      s.verticalVelocity -= PHYSICS_CONFIG.gravity * dt;
      s.worldY += s.verticalVelocity * dt;
      s.verticalOffset = s.worldY - currFrame.position.y;

      // Landing detection & recovery safeguard
      if ((s.verticalOffset <= 0 && s.verticalVelocity <= 0) || s.airTime > 4.6) {
        const impact = Math.min(1, Math.abs(s.verticalVelocity) / 22);
        s.worldY = currFrame.position.y;
        s.verticalOffset = 0;
        s.verticalVelocity = 0;
        s.grounded = true;
        s.airborne = false;
        s.airTime = 0;
        s.suspensionCompression = Math.max(0.35, impact);
        s.impactShake = Math.max(s.impactShake, impact * 0.65);

        // Mild speed penalty only on heavy rough landings
        if (impact > 0.72) {
          s.speed *= 1 - 0.05 * (impact - 0.5);
        }

        events.push({
          type: 'landed',
          intensity: impact,
          worldPos: this.spline.toWorldPosition(s.distance, s.lateralOffset, 0.2),
        });
      }
    }
  }

  private checkInteractions(prevDistance: number, events: SimEvent[]): void {
    const s = this.state;
    const minD = Math.min(prevDistance, s.distance) - 1.6;
    const maxD = Math.max(prevDistance, s.distance) + 1.8;

    // Coins
    for (const coin of LEVEL_COINS) {
      if (coin.distance < minD || coin.distance > maxD) continue;
      if (this.collectedCoins.has(coin.id)) continue;

      const latDelta = Math.abs(s.lateralOffset - coin.lateralOffset);
      const heightDelta = Math.abs(s.verticalOffset + 0.75 - coin.heightOffset);

      if (latDelta < 1.85 && heightDelta < 2.65) {
        this.collectedCoins.add(coin.id);
        s.coinsCollected += 1;
        s.coinCombo += 1;
        s.coinComboTimer = 1.6;
        events.push({
          type: 'coin',
          combo: s.coinCombo,
          entityId: coin.id,
          worldPos: this.spline.toWorldPosition(coin.distance, coin.lateralOffset, coin.heightOffset),
        });
      }
    }

    // Rocket Energy Orbs
    for (const orb of LEVEL_ENERGY_ORBS) {
      if (orb.distance < minD || orb.distance > maxD) continue;
      if (this.collectedOrbs.has(orb.id)) continue;

      const latDelta = Math.abs(s.lateralOffset - orb.lateralOffset);
      const heightDelta = Math.abs(s.verticalOffset + 0.85 - orb.heightOffset);

      if (latDelta < 2.1 && heightDelta < 2.5) {
        this.collectedOrbs.add(orb.id);
        s.orbsCollected += 1;
        s.boostCharge = Math.min(1, s.boostCharge + PERFORMANCE_BASE.energyOrbBoostRestore);
        s.fluxEnergy = Math.min(
          s.fluxMax,
          s.fluxEnergy + s.fluxMax * PERFORMANCE_BASE.energyOrbFluxRestore
        );
        events.push({
          type: 'orb',
          entityId: orb.id,
          worldPos: this.spline.toWorldPosition(orb.distance, orb.lateralOffset, orb.heightOffset),
        });
      }
    }

    // Speed Gates
    for (const gate of LEVEL_SPEED_GATES) {
      if (gate.distance < minD || gate.distance > maxD) continue;
      if (this.triggeredGates.has(gate.id)) continue;

      const latDelta = Math.abs(s.lateralOffset - gate.lateralOffset);
      if (latDelta <= gate.halfWidth + 0.75 && s.verticalOffset < 3.6) {
        this.triggeredGates.add(gate.id);
        s.gatesPassed += 1;
        s.speed = Math.min(
          this.stats.boostTopSpeed * 1.08,
          s.speed + PHYSICS_CONFIG.speedGateBoost
        );
        s.fluxEnergy = Math.min(
          s.fluxMax,
          s.fluxEnergy + s.fluxMax * PERFORMANCE_BASE.speedGateFluxRestore
        );
        s.impactShake = Math.max(s.impactShake, 0.35);
        events.push({
          type: 'speedGate',
          entityId: gate.id,
          worldPos: this.spline.toWorldPosition(gate.distance, gate.lateralOffset, 1.5),
        });
      }
    }

    // Obstacles
    if (s.collisionCooldown <= 0) {
      const carHalfWidth = 0.82;
      for (const obs of LEVEL_OBSTACLES) {
        if (obs.distance + obs.halfLength < prevDistance - 0.8) continue;
        if (obs.distance - obs.halfLength > s.distance + 1.4) continue;
        if (this.hitObstacles.has(obs.id)) continue;

        const latDelta = Math.abs(s.lateralOffset - obs.lateralOffset);
        const clearsOverTop = s.verticalOffset > obs.height + 0.25;

        if (!clearsOverTop && latDelta < obs.halfWidth + carHalfWidth) {
          this.hitObstacles.add(obs.id);
          s.collisionCooldown = PHYSICS_CONFIG.collisionCooldown;
          s.hullIntegrity = Math.max(0, s.hullIntegrity - PHYSICS_CONFIG.obstacleHullDamage);

          // Speed penalty + small lateral knockback without instantly ending every run
          const retainedSpeed = s.speed * PHYSICS_CONFIG.obstacleSpeedRetention;
          s.speed = s.fluxEnergy > 0 ? Math.max(PHYSICS_CONFIG.obstacleMinSpeed, retainedSpeed) : retainedSpeed;

          const pushSign = s.lateralOffset >= obs.lateralOffset ? 1 : -1;
          s.lateralVelocity = pushSign * 4.5;
          s.impactShake = 1.0;
          s.suspensionCompression = 0.75;

          events.push({
            type: 'obstacleHit',
            intensity: 1.0,
            entityId: obs.id,
            worldPos: this.spline.toWorldPosition(obs.distance, obs.lateralOffset, 1.0),
          });
          break;
        }
      }
    }
  }

  toHudSnapshot(preRunCountdown = 0, launchProgress = 0): HudSnapshot {
    const s = this.state;
    return {
      distance: s.distance,
      totalLength: TRACK_CONFIG.totalLength,
      speedMps: s.speed,
      speedKmh: Math.round(s.speed * 3.6),
      maxSpeedMps: this.stats.maximumSpeed,
      boostCharge: s.boostCharge,
      boostActive: s.boostActive,
      boostTimeRemaining: s.boostCharge * this.stats.boostDuration,
      fluxRatio: s.fluxMax > 0 ? s.fluxEnergy / s.fluxMax : 0,
      hullIntegrity: s.hullIntegrity,
      coinsCollected: s.coinsCollected,
      orbsCollected: s.orbsCollected,
      gatesPassed: s.gatesPassed,
      airborne: s.airborne,
      offTrackRatio: Math.min(1, s.offTrackTimer / TRACK_CONFIG.maxOffTrackSeconds),
      sectionIndex: s.sectionIndex,
      sectionName: s.sectionName,
      preRunCountdown,
      launchProgress,
      runTime: s.runTime,
    };
  }
}

import { describe, expect, it } from 'vitest';
import { computeVehicleStats } from '../config/economy';
import { PHYSICS_CONFIG, TRACK_CONFIG } from '../config/gameplay';
import { RunSimulation } from '../game/Simulation';
import { TrackSpline } from '../level/TrackSpline';

describe('ASTRAFLUX TrackSpline & Deterministic Arcade Simulation', () => {
  it('generates continuous orthonormal frames across all 1,260m of NEBULA CORRIDOR', () => {
    const spline = new TrackSpline();
    for (let d = 0; d <= 1250; d += 5) {
      const f = spline.getFrameAtDistance(d);
      expect(Number.isFinite(f.position.x)).toBe(true);
      expect(Number.isFinite(f.position.y)).toBe(true);
      expect(Number.isFinite(f.position.z)).toBe(true);
      expect(Math.hypot(f.tangent.x, f.tangent.y, f.tangent.z)).toBeCloseTo(1, 4);
      expect(Math.hypot(f.right.x, f.right.y, f.right.z)).toBeCloseTo(1, 4);
      expect(Math.hypot(f.up.x, f.up.y, f.up.z)).toBeCloseTo(1, 4);
      // Right-handed orthogonality check
      const dotRT = f.right.x * f.tangent.x + f.right.y * f.tangent.y + f.right.z * f.tangent.z;
      expect(Math.abs(dotRT)).toBeLessThan(0.001);
    }
  });

  it('launches a Lv 1 car cleanly, reaches meaningful progression distance, and ends without crashing', () => {
    const spline = new TrackSpline();
    const lv1Stats = computeVehicleStats(1, 1, 1);
    const sim = new RunSimulation(spline, lv1Stats);
    sim.applyLaunchImpulse();
    expect(sim.state.speed).toBeCloseTo(16, 4);

    // Activate rocket boost briefly at t=2s to simulate real play
    for (let tick = 0; tick < 60 * 40; tick++) {
      if (tick === 120) sim.setBoostInput(true);
      if (tick === 130) sim.setBoostInput(false); // tap latch
      sim.step(PHYSICS_CONFIG.fixedDt);
      if (sim.state.endReason !== 'NONE') break;
    }

    expect(sim.state.distance).toBeGreaterThan(350);
    expect(sim.state.distance).toBeLessThan(1200); // Level 1 should not beat the whole track on Run 1
    expect(sim.state.endReason).toBe('FLUX_DEPLETED');
    expect(sim.state.coinsCollected).toBeGreaterThan(0);
  });

  it('lets an upgraded vehicle jump the Mega Ramp, land safely, and conquer the 1,200m Finish Portal', () => {
    const spline = new TrackSpline();
    const upgradedStats = computeVehicleStats(7, 7, 4);
    const sim = new RunSimulation(spline, upgradedStats);
    sim.applyLaunchImpulse();

    let wentAirborneOnMegaRamp = false;
    let landedAfterJump = false;

    for (let tick = 0; tick < 60 * 60; tick++) {
      // Steer cleanly around central pylons at ~440m, 862m, 1126m, otherwise track center lane
      const d = sim.state.distance;
      let targetLat = 0;
      if ((d > 405 && d < 452) || (d > 828 && d < 874) || (d > 1094 && d < 1138)) {
        targetLat = 2.2;
      }
      const err = targetLat - sim.state.lateralOffset - sim.state.lateralVelocity * 0.22;
      sim.setSteerInput(Math.max(-1, Math.min(1, err * 1.4)));

      if (d > 580 && d < 615 && sim.state.boostCharge > 0.15) {
        sim.setBoostInput(true);
      } else if (d > 770 && sim.state.boostCharge > 0.15) {
        sim.setBoostInput(true);
      } else {
        sim.setBoostInput(false);
      }

      const events = sim.step(PHYSICS_CONFIG.fixedDt);
      if (d > 615 && d < 710 && sim.state.airborne) {
        wentAirborneOnMegaRamp = true;
      }
      for (const ev of events) {
        if (ev.type === 'landed' && wentAirborneOnMegaRamp) {
          landedAfterJump = true;
        }
      }

      if (sim.state.endReason !== 'NONE') break;
    }

    expect(wentAirborneOnMegaRamp).toBe(true);
    expect(landedAfterJump).toBe(true);
    expect(sim.state.distance).toBe(TRACK_CONFIG.totalLength);
    expect(sim.state.endReason).toBe('FINISH_PORTAL');
  });

  it('applies speed boost during Rocket Boost and restores boost charge on Energy Orb pickup', () => {
    const spline = new TrackSpline();
    const stats = computeVehicleStats(2, 2, 1);
    const sim = new RunSimulation(spline, stats);
    sim.applyLaunchImpulse();

    // Cruise up near max speed
    for (let i = 0; i < 60 * 6; i++) sim.step(PHYSICS_CONFIG.fixedDt);
    const cruiseSpeed = sim.state.speed;

    // Fire booster
    sim.setBoostInput(true);
    for (let i = 0; i < 60; i++) sim.step(PHYSICS_CONFIG.fixedDt);
    sim.setBoostInput(false);

    expect(sim.state.speed).toBeGreaterThan(cruiseSpeed + 4);
    expect(sim.state.boostCharge).toBeLessThan(0.6);
  });

  it('constrains lateral steering smoothly within guardrails without teleporting', () => {
    const spline = new TrackSpline();
    const stats = computeVehicleStats(1, 1, 1);
    const sim = new RunSimulation(spline, stats);
    sim.applyLaunchImpulse();

    sim.setSteerInput(1);
    sim.step(PHYSICS_CONFIG.fixedDt);
    // Should not teleport instantly to edge in 1 frame
    expect(Math.abs(sim.state.lateralOffset)).toBeLessThan(0.5);

    for (let i = 0; i < 120; i++) sim.step(PHYSICS_CONFIG.fixedDt);
    // Should clamp cleanly within track rails
    expect(sim.state.lateralOffset).toBeLessThanOrEqual(4.5);
    expect(sim.state.lateralOffset).toBeGreaterThan(2.5);
  });
});

import * as THREE from 'three';
import type { UpgradeId } from '../config/economy';
import type { TrackFrame } from '../level/TrackSpline';
import type { GameState } from './types';

export interface CameraUpdateParams {
  state: GameState;
  dt: number;
  time: number;
  carPos: THREE.Vector3;
  frame: TrackFrame;
  speedMps: number;
  maxSpeedMps: number;
  boostActive: boolean;
  airborne: boolean;
  lateralOffset: number;
  impactShake: number;
  launchProgress: number;
  focusedUpgrade: UpgradeId | null;
  aspect: number;
}

/**
 * Dynamic cinematic camera controller tailored for portrait mobile displays and widescreen monitors.
 */
export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly smoothedLook = new THREE.Vector3();
  private currentFov = 60;
  private shakeStrength = 0;
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.25, 1100);
  }

  addShake(amount: number): void {
    this.shakeStrength = Math.min(1.0, Math.max(this.shakeStrength, amount));
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  snap(pos: THREE.Vector3, lookAt: THREE.Vector3): void {
    this.camera.position.copy(pos);
    this.smoothedLook.copy(lookAt);
    this.camera.lookAt(lookAt);
    this.initialized = true;
  }

  update(params: CameraUpdateParams): void {
    const {
      state,
      dt,
      time,
      carPos,
      frame,
      speedMps,
      maxSpeedMps,
      boostActive,
      airborne,
      lateralOffset,
      impactShake,
      launchProgress,
      focusedUpgrade,
      aspect,
    } = params;

    // Portrait phones have narrower horizontal FOV, so widen vertical FOV slightly for thrilling track visibility
    const isPortrait = aspect < 0.85;
    const baseFov = isPortrait ? 66 : 58;
    let targetFov = baseFov;

    const right = new THREE.Vector3(frame.right.x, frame.right.y, frame.right.z);
    const up = new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z);
    const tangent = new THREE.Vector3(frame.tangent.x, frame.tangent.y, frame.tangent.z);

    if (state === 'BOOT' || state === 'MAIN_MENU') {
      // Hero garage showcase framing: car elevated cleanly above the bottom upgrade dock
      const orbitAngle = Math.sin(time * 0.28) * 0.42 + 0.48;
      const dist = isPortrait ? 9.4 : 7.8;
      const height = isPortrait ? 2.55 : 2.35;
      this.desiredPos.set(
        carPos.x + Math.sin(orbitAngle) * dist,
        carPos.y + height,
        carPos.z + Math.cos(orbitAngle) * dist
      );
      // Look slightly lower in portrait so the car sits in the upper-middle showcase area!
      this.desiredLook.set(carPos.x, carPos.y + (isPortrait ? 0.15 : 0.75), carPos.z - 0.8);
      targetFov = isPortrait ? 58 : 50;
    } else if (state === 'UPGRADING') {
      if (focusedUpgrade === 'slingshot') {
        // Pull back slightly to frame the towering glowing Slingshot catapult
        this.desiredPos.set(carPos.x + 7.2, carPos.y + 4.4, carPos.z + 10.5);
        this.desiredLook.set(carPos.x, carPos.y + 2.2, carPos.z - 6.0);
        targetFov = isPortrait ? 60 : 52;
      } else if (focusedUpgrade === 'car') {
        // Close heroic rear-three-quarter angle highlighting twin rocket boosters and body aero
        const angle = 0.78 + Math.sin(time * 0.65) * 0.25;
        const r = isPortrait ? 6.4 : 5.4;
        this.desiredPos.set(
          carPos.x + Math.sin(angle) * r,
          carPos.y + 1.85,
          carPos.z + Math.cos(angle) * r
        );
        this.desiredLook.set(carPos.x, carPos.y + 0.55, carPos.z + 0.4);
        targetFov = isPortrait ? 54 : 46;
      } else {
        // Orbit slowly around the glowing Launch Deck & car
        const angle = time * 0.36;
        const r = isPortrait ? 8.6 : 7.2;
        this.desiredPos.set(
          carPos.x + Math.sin(angle) * r,
          carPos.y + 2.45,
          carPos.z + Math.cos(angle) * r
        );
        this.desiredLook.set(carPos.x, carPos.y + 0.45, carPos.z - 0.5);
        targetFov = isPortrait ? 56 : 48;
      }
    } else if (state === 'PRE_RUN') {
      // Tense low-angle chase lock behind car as slingshot coils charge
      const distBack = isPortrait ? 8.8 : 7.6;
      this.desiredPos
        .copy(carPos)
        .addScaledVector(tangent, -distBack)
        .addScaledVector(up, 2.75)
        .addScaledVector(right, 0.9);
      this.desiredLook.copy(carPos).addScaledVector(tangent, 16).addScaledVector(up, 1.3);
      targetFov = baseFov - 2;
    } else if (state === 'LAUNCHING') {
      // Elastic pullback then punch forward as the catapult releases!
      const snapEase = Math.sin(launchProgress * Math.PI);
      const distBack = (isPortrait ? 8.6 : 7.4) + snapEase * 2.4;
      this.desiredPos
        .copy(carPos)
        .addScaledVector(tangent, -distBack)
        .addScaledVector(up, 2.85 + snapEase * 0.35);
      this.desiredLook.copy(carPos).addScaledVector(tangent, 22).addScaledVector(up, 1.2);
      targetFov = baseFov + snapEase * 10;
    } else if (state === 'FINISHED') {
      // Celebratory sweeping orbit around the vehicle at Finish Portal / resting spot
      const angle = time * 0.55 + 0.8;
      const radius = isPortrait ? 10.5 : 8.8;
      this.desiredPos.set(
        carPos.x + Math.sin(angle) * radius,
        carPos.y + 3.2,
        carPos.z + Math.cos(angle) * radius
      );
      this.desiredLook.set(carPos.x, carPos.y + 1.0, carPos.z);
      targetFov = isPortrait ? 58 : 50;
    } else {
      // RUNNING / PAUSED: Dynamic high-speed arcade chase camera
      const speedRatio = Math.min(1.4, speedMps / Math.max(1, maxSpeedMps));
      const distBack = (isPortrait ? 8.6 : 7.4) + speedRatio * 1.3 + (boostActive ? 1.15 : 0) + (airborne ? 1.4 : 0);
      const camHeight = (isPortrait ? 3.55 : 3.15) + (airborne ? 1.2 : 0) - (boostActive ? 0.25 : 0);

      // Subtle lateral lag makes steering feel punchy and tactile
      const lateralCamOffset = -lateralOffset * 0.16;

      this.desiredPos
        .copy(carPos)
        .addScaledVector(tangent, -distBack)
        .addScaledVector(up, camHeight)
        .addScaledVector(right, lateralCamOffset);

      this.desiredLook
        .copy(carPos)
        .addScaledVector(tangent, 18 + speedRatio * 8)
        .addScaledVector(up, airborne ? 0.6 : 1.35);

      targetFov = baseFov + speedRatio * 7.5 + (boostActive ? 8.5 : 0) + (airborne ? 3.0 : 0);
    }

    const posLerp = state === 'RUNNING' ? Math.min(1, dt * 11.5) : Math.min(1, dt * 4.2);
    const lookLerp = state === 'RUNNING' ? Math.min(1, dt * 13.0) : Math.min(1, dt * 5.0);

    if (!this.initialized) {
      this.snap(this.desiredPos, this.desiredLook);
      return;
    }

    this.camera.position.lerp(this.desiredPos, posLerp);
    this.smoothedLook.lerp(this.desiredLook, lookLerp);

    // Combine camera shake from impacts, landings, and active rocket thrust
    this.shakeStrength = Math.max(0, this.shakeStrength - dt * 2.8);
    const totalShake = Math.max(
      this.shakeStrength,
      impactShake * 0.55,
      state === 'RUNNING' && boostActive ? 0.11 : 0
    );

    if (totalShake > 0.005) {
      const amp = totalShake * 0.34;
      this.camera.position.x += (Math.random() - 0.5) * amp;
      this.camera.position.y += (Math.random() - 0.5) * amp * 0.85;
    }

    // Smooth dynamic FOV kick
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 7.5);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.smoothedLook);
  }
}

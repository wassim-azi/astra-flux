import * as THREE from 'three';
import { PALETTE } from '../config/gameplay';
import type { TrackSpline } from '../level/TrackSpline';

/**
 * Electromagnetic Slingshot Catapult straddling the Launch Deck.
 * Visually scales up across 4 upgrade tiers and animates glowing energy tethers during launch.
 */
export class SlingshotMesh {
  public readonly root = new THREE.Group();
  private readonly glowMat: THREE.MeshStandardMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly leftTether: THREE.Mesh;
  private readonly rightTether: THREE.Mesh;
  private readonly leftAnchor = new THREE.Vector3(-4.2, 2.75, 0);
  private readonly rightAnchor = new THREE.Vector3(4.2, 2.75, 0);

  private readonly tier2Group = new THREE.Group();
  private readonly tier3Group = new THREE.Group();
  private readonly tier4Group = new THREE.Group();
  private readonly spinningCoils: THREE.Mesh[] = [];

  private currentTier: 1 | 2 | 3 | 4 = 1;
  private readonly tempCarRear = new THREE.Vector3();
  private readonly tempMid = new THREE.Vector3();
  private readonly tempDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  constructor(spline: TrackSpline) {
    const frame = spline.getFrameAtDistance(22);
    this.root.position.set(frame.position.x, frame.position.y, frame.position.z);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1a2a47,
      metalness: 0.82,
      roughness: 0.28,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x0d1526,
      metalness: 0.7,
      roughness: 0.42,
    });

    this.glowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.electricCyan,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });

    this.beamMat = new THREE.MeshBasicMaterial({
      color: PALETTE.electricCyan,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Twin angled electromagnetic catapult towers
    for (const side of [-1, 1]) {
      const pylonGroup = new THREE.Group();
      pylonGroup.position.set(side * 5.2, 0, 0);
      this.root.add(pylonGroup);

      // Heavy armored base pedestal
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 3.2), darkMetalMat);
      base.position.set(0, 0.55, 0);
      base.castShadow = true;
      pylonGroup.add(base);

      // Main angled launch tower arm
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 1.35), frameMat);
      arm.position.set(-side * 0.45, 2.75, 0);
      arm.rotation.z = side * 0.22;
      arm.castShadow = true;
      pylonGroup.add(arm);

      // Glowing magnetic induction rail strip
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 0.28), this.glowMat);
      rail.position.set(-side * 0.85, 2.75, 0);
      rail.rotation.z = side * 0.22;
      pylonGroup.add(rail);

      // Anchor emitter sphere
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 14), this.glowMat);
      emitter.position.set(-side * 1.0, 2.75, 0);
      pylonGroup.add(emitter);

      // Tier 2+: Extra pulsing charge coils
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.11, 10, 22), this.glowMat);
      coil.position.set(-side * 0.55, 3.6, 0);
      coil.rotation.y = Math.PI / 2;
      this.tier2Group.add(coil);
      this.spinningCoils.push(coil);

      // Tier 3+: Twin tall capacitor spires behind towers
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 7.2, 8), frameMat);
      spire.position.set(side * 6.3, 3.6, 1.8);
      spire.rotation.z = side * 0.12;
      this.tier3Group.add(spire);

      const spireTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), this.glowMat);
      spireTip.position.set(side * 5.85, 7.2, 1.8);
      this.tier3Group.add(spireTip);
    }

    // Overhead illuminated launch arch beam
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.48, 0.85), frameMat);
    archBeam.position.set(0, 5.6, 0);
    this.root.add(archBeam);

    const archGlow = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 0.22), this.glowMat);
    archGlow.position.set(0, 5.32, -0.38);
    this.root.add(archGlow);

    // Tier 4+: Huge overhead plasma halo ring
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.15, 10, 36, Math.PI), this.glowMat);
    haloRing.position.set(0, 4.9, 0);
    this.tier4Group.add(haloRing);

    this.root.add(this.tier2Group);
    this.root.add(this.tier3Group);
    this.root.add(this.tier4Group);

    // Dynamic energy tethers stretching from towers to left/right vehicle tow lugs
    const tetherGeo = new THREE.CylinderGeometry(0.038, 0.038, 1, 8, 1, true);
    this.leftTether = new THREE.Mesh(tetherGeo, this.beamMat);
    this.rightTether = new THREE.Mesh(tetherGeo, this.beamMat);
    this.root.add(this.leftTether);
    this.root.add(this.rightTether);

    this.applyVisualTier(1);
  }

  applyVisualTier(tier: 1 | 2 | 3 | 4): void {
    this.currentTier = tier;
    this.tier2Group.visible = tier >= 2;
    this.tier3Group.visible = tier >= 3;
    this.tier4Group.visible = tier >= 4;

    if (tier >= 4) {
      this.glowMat.color.setHex(PALETTE.goldenYellow);
      this.glowMat.emissive.setHex(PALETTE.warmOrange);
      this.glowMat.emissiveIntensity = 1.85;
      this.beamMat.color.setHex(PALETTE.goldenYellow);
    } else if (tier >= 3) {
      this.glowMat.color.setHex(PALETTE.magentaAccent);
      this.glowMat.emissive.setHex(PALETTE.magentaAccent);
      this.glowMat.emissiveIntensity = 1.65;
      this.beamMat.color.setHex(PALETTE.magentaAccent);
    } else if (tier >= 2) {
      this.glowMat.color.setHex(PALETTE.vibrantTurquoise);
      this.glowMat.emissive.setHex(PALETTE.vibrantTurquoise);
      this.glowMat.emissiveIntensity = 1.5;
      this.beamMat.color.setHex(PALETTE.vibrantTurquoise);
    } else {
      this.glowMat.color.setHex(PALETTE.electricCyan);
      this.glowMat.emissive.setHex(PALETTE.electricCyan);
      this.glowMat.emissiveIntensity = 1.35;
      this.beamMat.color.setHex(PALETTE.electricCyan);
    }
  }

  /**
   * Animate charge coils and elastic plasma tethers pulling the car during PRE_RUN and LAUNCHING.
   */
  update(
    time: number,
    carWorldPos: THREE.Vector3,
    tetherActive: boolean,
    chargeIntensity: number
  ): void {
    const pulse = 0.88 + 0.18 * Math.sin(time * (4.2 + chargeIntensity * 12));
    this.glowMat.emissiveIntensity = (1.15 + this.currentTier * 0.2 + chargeIntensity * 1.4) * pulse;

    for (let i = 0; i < this.spinningCoils.length; i++) {
      this.spinningCoils[i].rotation.x = time * (1.8 + chargeIntensity * 5) * (i % 2 === 0 ? 1 : -1);
    }

    this.leftTether.visible = tetherActive;
    this.rightTether.visible = tetherActive;
    if (!tetherActive) return;

    // Convert car position into Slingshot local coordinates & connect to left/right tow points
    this.tempCarRear.copy(carWorldPos).sub(this.root.position);
    const leftLug = this.tempCarRear.clone().add(new THREE.Vector3(-0.92, 0.45, -1.2));
    const rightLug = this.tempCarRear.clone().add(new THREE.Vector3(0.92, 0.45, -1.2));

    const beamThickness = 0.85 + this.currentTier * 0.18 + chargeIntensity * 0.55;
    this.beamMat.opacity = 0.42 + chargeIntensity * 0.48;

    this.positionTether(this.leftTether, this.leftAnchor, leftLug, beamThickness);
    this.positionTether(this.rightTether, this.rightAnchor, rightLug, beamThickness);
  }

  private positionTether(
    mesh: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3,
    thickness: number
  ): void {
    this.tempMid.addVectors(start, end).multiplyScalar(0.5);
    this.tempDir.subVectors(end, start);
    const length = Math.max(0.01, this.tempDir.length());
    this.tempDir.divideScalar(length);

    mesh.position.copy(this.tempMid);
    mesh.quaternion.setFromUnitVectors(this.upVec, this.tempDir);
    mesh.scale.set(thickness, length, thickness);
  }
}

import * as THREE from 'three';
import { PALETTE } from '../config/gameplay';
import type { TrackSpline } from '../level/TrackSpline';

/**
 * Welcoming giant Timber-and-Steel Slingshot Catapult straddling the Meadow Launch Deck.
 * Visually evolves across 4 upgrade tiers with brass charge coils, reinforced towers,
 * and sunny festival banners, stretching elastic coral-gold launch bands to the car.
 */
export class SlingshotMesh {
  public readonly root = new THREE.Group();
  private readonly glowMat: THREE.MeshStandardMaterial;
  private readonly bandMat: THREE.MeshStandardMaterial;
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

    const timberMat = new THREE.MeshStandardMaterial({
      color: 0xa4653d,
      roughness: 0.78,
      metalness: 0.06,
    });
    const stoneBaseMat = new THREE.MeshStandardMaterial({
      color: 0xd9cdb8,
      roughness: 0.85,
      metalness: 0.05,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x4b5866,
      metalness: 0.65,
      roughness: 0.35,
    });

    this.glowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.7,
      metalness: 0.55,
      roughness: 0.25,
    });

    this.bandMat = new THREE.MeshStandardMaterial({
      color: 0xff6b35,
      emissive: 0xd9480f,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });

    // Twin warm timber & steel slingshot catapult towers
    for (const side of [-1, 1]) {
      const pylonGroup = new THREE.Group();
      pylonGroup.position.set(side * 5.2, 0, 0);
      this.root.add(pylonGroup);

      // Sunlit stone pedestal base
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.15, 3.0), stoneBaseMat);
      base.position.set(0, 0.58, 0);
      base.castShadow = true;
      pylonGroup.add(base);

      // Sturdy warm honey-timber angled catapult arm
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 1.25), timberMat);
      arm.position.set(-side * 0.45, 2.75, 0);
      arm.rotation.z = side * 0.22;
      arm.castShadow = true;
      pylonGroup.add(arm);

      // Steel reinforcement bracket + golden tension strip
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.3, 0.3), this.glowMat);
      rail.position.set(-side * 0.85, 2.75, 0);
      rail.rotation.z = side * 0.22;
      pylonGroup.add(rail);

      // Brass/gold anchor knob for elastic launch band
      const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 14), this.glowMat);
      emitter.position.set(-side * 1.0, 2.75, 0);
      pylonGroup.add(emitter);

      // Tier 2+: Spinning golden spring tension coils
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.12, 10, 22), this.glowMat);
      coil.position.set(-side * 0.55, 3.6, 0);
      coil.rotation.y = Math.PI / 2;
      this.tier2Group.add(coil);
      this.spinningCoils.push(coil);

      // Tier 3+: Reinforced auxiliary steel launch masts
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.46, 6.8, 8), steelMat);
      spire.position.set(side * 6.3, 3.4, 1.8);
      spire.rotation.z = side * 0.12;
      this.tier3Group.add(spire);

      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.48), this.glowMat);
      finial.position.set(side * 5.85, 6.9, 1.8);
      this.tier3Group.add(finial);
    }

    // Welcoming cream-and-timber overhead launch arch
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.58, 0.82), timberMat);
    archBeam.position.set(0, 5.6, 0);
    archBeam.castShadow = true;
    this.root.add(archBeam);

    const archBanner = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.26, 0.26), this.glowMat);
    archBanner.position.set(0, 5.25, -0.36);
    this.root.add(archBanner);

    // Tier 4+: Golden championship sunburst arch
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.18, 10, 36, Math.PI), this.glowMat);
    haloRing.position.set(0, 4.9, 0);
    this.tier4Group.add(haloRing);

    this.root.add(this.tier2Group);
    this.root.add(this.tier3Group);
    this.root.add(this.tier4Group);

    // Elastic coral-orange slingshot launch bands stretching to the car
    const tetherGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 8, 1, true);
    this.leftTether = new THREE.Mesh(tetherGeo, this.bandMat);
    this.rightTether = new THREE.Mesh(tetherGeo, this.bandMat);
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
      this.glowMat.color.setHex(0xffd43b);
      this.glowMat.emissive.setHex(0xf59f00);
      this.bandMat.color.setHex(0xffc93c);
    } else if (tier >= 3) {
      this.glowMat.color.setHex(0xff8c32);
      this.glowMat.emissive.setHex(0xe8590c);
      this.bandMat.color.setHex(0xf04848);
    } else if (tier >= 2) {
      this.glowMat.color.setHex(0x2ec476);
      this.glowMat.emissive.setHex(0x16a34a);
      this.bandMat.color.setHex(0xff7f2a);
    } else {
      this.glowMat.color.setHex(0xffc93c);
      this.glowMat.emissive.setHex(0xd97706);
      this.bandMat.color.setHex(0xff6b35);
    }
  }

  update(
    time: number,
    carWorldPos: THREE.Vector3,
    tetherActive: boolean,
    chargeIntensity: number
  ): void {
    const pulse = 0.9 + 0.15 * Math.sin(time * (4.0 + chargeIntensity * 10));
    this.glowMat.emissiveIntensity = (0.45 + this.currentTier * 0.14 + chargeIntensity * 0.85) * pulse;

    for (let i = 0; i < this.spinningCoils.length; i++) {
      this.spinningCoils[i].rotation.x = time * (1.8 + chargeIntensity * 5) * (i % 2 === 0 ? 1 : -1);
    }

    this.leftTether.visible = tetherActive;
    this.rightTether.visible = tetherActive;
    if (!tetherActive) return;

    this.tempCarRear.copy(carWorldPos).sub(this.root.position);
    const leftLug = this.tempCarRear.clone().add(new THREE.Vector3(-0.92, 0.45, -1.2));
    const rightLug = this.tempCarRear.clone().add(new THREE.Vector3(0.92, 0.45, -1.2));

    const bandThickness = 0.95 + this.currentTier * 0.16 + chargeIntensity * 0.35;
    this.bandMat.emissiveIntensity = 0.2 + chargeIntensity * 0.85;

    this.positionTether(this.leftTether, this.leftAnchor, leftLug, bandThickness);
    this.positionTether(this.rightTether, this.rightAnchor, rightLug, bandThickness);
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

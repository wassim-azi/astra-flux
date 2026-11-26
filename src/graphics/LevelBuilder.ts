import * as THREE from 'three';
import { PALETTE, TRACK_CONFIG } from '../config/gameplay';
import {
  LEVEL_COINS,
  LEVEL_ENERGY_ORBS,
  LEVEL_OBSTACLES,
  LEVEL_SPEED_GATES,
  type ObstacleDef,
} from '../level/levelData';
import type { TrackFrame, TrackSpline } from '../level/TrackSpline';
import type { ProceduralTexturePack } from './ProceduralTextures';

function matrixFromFrame(frame: TrackFrame): THREE.Matrix4 {
  // Local +X = right, +Y = up, +Z = -tangent (so local -Z = forward along track)
  const m = new THREE.Matrix4();
  m.makeBasis(
    new THREE.Vector3(frame.right.x, frame.right.y, frame.right.z),
    new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z),
    new THREE.Vector3(-frame.tangent.x, -frame.tangent.y, -frame.tangent.z)
  );
  return m;
}

/**
 * Constructs the entire authored 1,200m NEBULA CORRIDOR track mesh, glowing rails,
 * ramp chevron overlays, obstacles, speed gates, coins, energy orbs, and Finish Portal.
 */
export class LevelBuilder {
  public readonly root = new THREE.Group();

  private readonly coinMeshes = new Map<string, THREE.Object3D>();
  private readonly orbMeshes = new Map<string, THREE.Object3D>();
  private readonly obstacleMeshes = new Map<string, THREE.Object3D>();
  private readonly speedGateCurtains: THREE.Mesh[] = [];
  private readonly finishHaloGroup = new THREE.Group();
  private readonly rampOverlayMat: THREE.MeshBasicMaterial;
  private readonly chasmMat: THREE.MeshBasicMaterial;

  constructor(spline: TrackSpline, textures: ProceduralTexturePack) {
    this.rampOverlayMat = new THREE.MeshBasicMaterial({
      map: textures.rampEmissive,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.chasmMat = new THREE.MeshBasicMaterial({
      color: PALETTE.electricCyan,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.buildContinuousTrackRibbon(spline, textures);
    this.buildSafetyRailsAndStanchions(spline);
    this.buildRampChevronOverlays(spline);
    this.buildObstacles(spline);
    this.buildSpeedGates(spline);
    this.buildCoins(spline);
    this.buildEnergyOrbs(spline);
    this.buildFinishPortal(spline);
  }

  private buildContinuousTrackRibbon(spline: TrackSpline, textures: ProceduralTexturePack): void {
    const samples = spline.getAllSamples();
    const count = samples.length;

    // 1. Top Continuous Drivable Road Deck
    const topPositions: number[] = [];
    const topNormals: number[] = [];
    const topUvs: number[] = [];
    const topIndices: number[] = [];

    // 2. Structural Underside Armored Hull + Side Skirt Walls
    const hullPositions: number[] = [];
    const hullIndices: number[] = [];
    const deckThickness = 1.15;

    for (let i = 0; i < count; i++) {
      const f = samples[i];
      const halfW = f.width * 0.5;

      const lx = f.position.x - f.right.x * halfW;
      const ly = f.position.y - f.right.y * halfW;
      const lz = f.position.z - f.right.z * halfW;

      const rx = f.position.x + f.right.x * halfW;
      const ry = f.position.y + f.right.y * halfW;
      const rz = f.position.z + f.right.z * halfW;

      topPositions.push(lx, ly, lz, rx, ry, rz);
      topNormals.push(f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z);
      const vCoord = f.distance / 12.0; // crisp repeating metallic panel every 12m
      topUvs.push(0, vCoord, 1, vCoord);

      // Hull cross-section: top-left(0), top-right(1), bottom-right(2), bottom-left(3)
      const brx = rx - f.up.x * deckThickness - f.right.x * 0.7;
      const bry = ry - f.up.y * deckThickness - f.right.y * 0.7;
      const brz = rz - f.up.z * deckThickness - f.right.z * 0.7;

      const blx = lx - f.up.x * deckThickness + f.right.x * 0.7;
      const bly = ly - f.up.y * deckThickness + f.right.y * 0.7;
      const blz = lz - f.up.z * deckThickness + f.right.z * 0.7;

      hullPositions.push(lx, ly, lz, rx, ry, rz, brx, bry, brz, blx, bly, blz);

      if (i < count - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        topIndices.push(a, b, c, b, d, c);

        const h0 = i * 4;
        const h1 = h0 + 4;
        // Right side wall
        hullIndices.push(h0 + 1, h0 + 2, h1 + 1, h0 + 2, h1 + 2, h1 + 1);
        // Left side wall
        hullIndices.push(h0 + 3, h0 + 0, h1 + 3, h0 + 0, h1 + 0, h1 + 3);
        // Bottom face
        hullIndices.push(h0 + 2, h0 + 3, h1 + 2, h0 + 3, h1 + 3, h1 + 2);
      }
    }

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPositions, 3));
    topGeo.setAttribute('normal', new THREE.Float32BufferAttribute(topNormals, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
    topGeo.setIndex(topIndices);

    const topMat = new THREE.MeshStandardMaterial({
      map: textures.trackDiffuse,
      emissiveMap: textures.trackEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.05,
      roughnessMap: textures.trackRoughness,
      roughness: 0.56,
      metalness: 0.38,
    });
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.receiveShadow = true;
    this.root.add(topMesh);

    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3));
    hullGeo.setIndex(hullIndices);
    hullGeo.computeVertexNormals();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x0e1930,
      metalness: 0.78,
      roughness: 0.4,
    });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    this.root.add(hullMesh);

    // Glowing plasma chasm energy overlay (624m - 662m)
    const chasmPositions: number[] = [];
    const chasmIndices: number[] = [];
    let cIdx = 0;
    for (let d = 625; d <= 662; d += 2) {
      const f = spline.getFrameAtDistance(d);
      const hw = f.width * 0.44;
      chasmPositions.push(
        f.position.x - f.right.x * hw + f.up.x * 0.08,
        f.position.y - f.right.y * hw + f.up.y * 0.08,
        f.position.z - f.right.z * hw + f.up.z * 0.08,
        f.position.x + f.right.x * hw + f.up.x * 0.08,
        f.position.y + f.right.y * hw + f.up.y * 0.08,
        f.position.z + f.right.z * hw + f.up.z * 0.08
      );
      if (cIdx > 0) {
        const a = (cIdx - 1) * 2;
        chasmIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      cIdx++;
    }
    const chasmGeo = new THREE.BufferGeometry();
    chasmGeo.setAttribute('position', new THREE.Float32BufferAttribute(chasmPositions, 3));
    chasmGeo.setIndex(chasmIndices);
    this.root.add(new THREE.Mesh(chasmGeo, this.chasmMat));
  }

  private buildSafetyRailsAndStanchions(spline: TrackSpline): void {
    const samples = spline.getAllSamples();
    const railMat = new THREE.MeshStandardMaterial({
      color: PALETTE.electricCyan,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 1.8,
      metalness: 0.5,
      roughness: 0.25,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x1c2f54,
      metalness: 0.85,
      roughness: 0.28,
    });

    // Continuous glowing edge rail strips along railed segments
    const railPositions: number[] = [];
    const railIndices: number[] = [];
    let vertCursor = 0;

    for (const side of [-1, 1]) {
      let runOpen = false;
      for (let i = 0; i < samples.length; i += 2) {
        const f = samples[i];
        if (!f.hasRails) {
          runOpen = false;
          continue;
        }
        const edgeOffset = side * (f.width * 0.5 - 0.12);
        const bx = f.position.x + f.right.x * edgeOffset;
        const by = f.position.y + f.right.y * edgeOffset;
        const bz = f.position.z + f.right.z * edgeOffset;

        // Low curb ribbon (height 0.14m -> 0.52m)
        railPositions.push(
          bx + f.up.x * 0.18,
          by + f.up.y * 0.18,
          bz + f.up.z * 0.18,
          bx + f.up.x * 0.46,
          by + f.up.y * 0.46,
          bz + f.up.z * 0.46
        );

        if (runOpen) {
          const prev = vertCursor - 2;
          railIndices.push(prev, prev + 1, vertCursor, prev + 1, vertCursor + 1, vertCursor);
        }
        vertCursor += 2;
        runOpen = true;
      }
    }

    const railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
    railGeo.setIndex(railIndices);
    railGeo.computeVertexNormals();
    const railMesh = new THREE.Mesh(railGeo, new THREE.MeshStandardMaterial({
      color: PALETTE.electricCyan,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 1.8,
      side: THREE.DoubleSide,
      roughness: 0.25,
    }));
    this.root.add(railMesh);

    // Instanced futuristic light stanchions flanking the highway every 22m
    const postPositions: Array<{ frame: TrackFrame; side: number }> = [];
    for (let d = 18; d <= TRACK_CONFIG.totalLength; d += 22) {
      const f = spline.getFrameAtDistance(d);
      if (!f.hasRails) continue;
      postPositions.push({ frame: f, side: -1 }, { frame: f, side: 1 });
    }

    const postGeo = new THREE.BoxGeometry(0.28, 1.35, 0.46);
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
    const capGeo = new THREE.BoxGeometry(0.32, 0.24, 0.52);
    const capInst = new THREE.InstancedMesh(capGeo, railMat, postPositions.length);

    const dummy = new THREE.Object3D();
    postPositions.forEach(({ frame, side }, idx) => {
      const offset = side * (frame.width * 0.5 + 0.05);
      dummy.position.set(
        frame.position.x + frame.right.x * offset + frame.up.x * 0.55,
        frame.position.y + frame.right.y * offset + frame.up.y * 0.55,
        frame.position.z + frame.right.z * offset + frame.up.z * 0.55
      );
      dummy.setRotationFromMatrix(matrixFromFrame(frame));
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.addScaledVector(new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z), 0.72);
      dummy.updateMatrix();
      capInst.setMatrixAt(idx, dummy.matrix);
    });

    postInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    this.root.add(postInst);
    this.root.add(capInst);
  }

  private buildRampChevronOverlays(spline: TrackSpline): void {
    const ranges: Array<[number, number]> = [
      [560, 622],
      [1020, 1046],
    ];

    for (const [start, end] of ranges) {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let count = 0;

      for (let d = start; d <= end; d += 2) {
        const f = spline.getFrameAtDistance(d);
        const hw = f.width * 0.36;
        positions.push(
          f.position.x - f.right.x * hw + f.up.x * 0.06,
          f.position.y - f.right.y * hw + f.up.y * 0.06,
          f.position.z - f.right.z * hw + f.up.z * 0.06,
          f.position.x + f.right.x * hw + f.up.x * 0.06,
          f.position.y + f.right.y * hw + f.up.y * 0.06,
          f.position.z + f.right.z * hw + f.up.z * 0.06
        );
        const v = (d - start) / 7.5;
        uvs.push(0, v, 1, v);
        if (count > 0) {
          const a = (count - 1) * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        count++;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      this.root.add(new THREE.Mesh(geo, this.rampOverlayMat));
    }
  }

  private buildObstacles(spline: TrackSpline): void {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x1b243b,
      metalness: 0.8,
      roughness: 0.3,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: PALETTE.warmOrange,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const energyShieldMat = new THREE.MeshBasicMaterial({
      color: PALETTE.magentaAccent,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    for (const obs of LEVEL_OBSTACLES) {
      const group = this.createObstacleGroup(obs, armorMat, hazardMat, energyShieldMat);
      const f = spline.getFrameAtDistance(obs.distance);
      const pos = spline.toWorldPosition(obs.distance, obs.lateralOffset, 0);
      group.position.set(pos.x, pos.y, pos.z);
      group.setRotationFromMatrix(matrixFromFrame(f));
      this.root.add(group);
      this.obstacleMeshes.set(obs.id, group);
    }
  }

  private createObstacleGroup(
    obs: ObstacleDef,
    armorMat: THREE.Material,
    hazardMat: THREE.Material,
    energyShieldMat: THREE.Material
  ): THREE.Group {
    const g = new THREE.Group();
    const fullW = obs.halfWidth * 2;

    if (obs.kind === 'pylon') {
      // Armored sci-fi hazard monolith pylon
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.45, 6), armorMat);
      base.position.y = 0.22;
      base.castShadow = true;
      g.add(base);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, obs.height, 6), armorMat);
      core.position.y = obs.height * 0.5;
      core.castShadow = true;
      g.add(core);

      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 8, 16), hazardMat);
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = obs.height * 0.45;
      g.add(ring1);

      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 16), hazardMat);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = obs.height * 0.82;
      g.add(ring2);
    } else {
      // Holographic plasma road barrier between two heavy emitter posts
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, obs.height, 0.65),
          armorMat
        );
        post.position.set(side * (obs.halfWidth - 0.18), obs.height * 0.5, 0);
        post.castShadow = true;
        g.add(post);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.7), hazardMat);
        cap.position.set(side * (obs.halfWidth - 0.18), obs.height + 0.06, 0);
        g.add(cap);
      }

      const shield = new THREE.Mesh(
        new THREE.PlaneGeometry(fullW - 0.4, obs.height * 0.72),
        energyShieldMat
      );
      shield.position.y = obs.height * 0.54;
      g.add(shield);

      const crossbar = new THREE.Mesh(
        new THREE.BoxGeometry(fullW - 0.25, 0.16, 0.18),
        hazardMat
      );
      crossbar.position.y = obs.height * 0.54;
      g.add(crossbar);
    }

    return g;
  }

  private buildSpeedGates(spline: TrackSpline): void {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x162947,
      metalness: 0.85,
      roughness: 0.25,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.vibrantTurquoise,
      emissive: PALETTE.vibrantTurquoise,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    });
    const curtainMat = new THREE.MeshBasicMaterial({
      color: PALETTE.vibrantTurquoise,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const gate of LEVEL_SPEED_GATES) {
      const g = new THREE.Group();
      const f = spline.getFrameAtDistance(gate.distance);
      const pos = spline.toWorldPosition(gate.distance, gate.lateralOffset, 0);
      g.position.set(pos.x, pos.y, pos.z);
      g.setRotationFromMatrix(matrixFromFrame(f));

      const w = gate.halfWidth;
      const h = 3.8;

      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, h, 0.6), frameMat);
        leg.position.set(side * w, h * 0.5, 0);
        g.add(leg);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, h * 0.86, 0.68), glowMat);
        strip.position.set(side * (w - 0.16), h * 0.5, 0);
        g.add(strip);
      }

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.5, 0.36, 0.62), frameMat);
      topBar.position.set(0, h, 0);
      g.add(topBar);

      const topGlow = new THREE.Mesh(new THREE.BoxGeometry(w * 1.9, 0.14, 0.68), glowMat);
      topGlow.position.set(0, h - 0.18, 0);
      g.add(topGlow);

      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.9, h * 0.88), curtainMat);
      curtain.position.set(0, h * 0.48, 0);
      g.add(curtain);
      this.speedGateCurtains.push(curtain);

      this.root.add(g);
    }
  }

  private buildCoins(spline: TrackSpline): void {
    const coinMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.95,
      metalness: 0.92,
      roughness: 0.18,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: PALETTE.goldenYellow,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    });

    const outerGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 8);
    outerGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.OctahedronGeometry(0.26, 0);

    for (const coin of LEVEL_COINS) {
      const g = new THREE.Group();
      const disk = new THREE.Mesh(outerGeo, coinMat);
      const core = new THREE.Mesh(coreGeo, coreMat);
      g.add(disk, core);

      const pos = spline.toWorldPosition(coin.distance, coin.lateralOffset, coin.heightOffset);
      g.position.set(pos.x, pos.y, pos.z);
      g.userData.baseY = pos.y;
      g.userData.phase = coin.distance * 0.15;

      this.root.add(g);
      this.coinMeshes.set(coin.id, g);
    }
  }

  private buildEnergyOrbs(spline: TrackSpline): void {
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 3.0,
      roughness: 0.1,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: PALETTE.magentaAccent,
      emissive: PALETTE.magentaAccent,
      emissiveIntensity: 2.3,
      roughness: 0.15,
    });

    const coreGeo = new THREE.OctahedronGeometry(0.46, 0);
    const ringGeo = new THREE.TorusGeometry(0.76, 0.065, 8, 22);

    for (const orb of LEVEL_ENERGY_ORBS) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(coreGeo, coreMat);
      const ringA = new THREE.Mesh(ringGeo, ringMat);
      const ringB = new THREE.Mesh(ringGeo, ringMat);
      ringB.rotation.x = Math.PI / 2;
      g.add(core, ringA, ringB);

      const pos = spline.toWorldPosition(orb.distance, orb.lateralOffset, orb.heightOffset);
      g.position.set(pos.x, pos.y, pos.z);
      g.userData.baseY = pos.y;
      g.userData.phase = orb.distance * 0.11;

      this.root.add(g);
      this.orbMeshes.set(orb.id, g);
    }
  }

  private buildFinishPortal(spline: TrackSpline): void {
    const f = spline.getFrameAtDistance(TRACK_CONFIG.totalLength);
    const portalGroup = new THREE.Group();
    portalGroup.position.set(f.position.x, f.position.y, f.position.z);
    portalGroup.setRotationFromMatrix(matrixFromFrame(f));

    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x152544,
      metalness: 0.88,
      roughness: 0.22,
    });
    const goldGlow = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.goldenYellow,
      emissiveIntensity: 2.8,
    });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: PALETTE.vibrantTurquoise,
      emissive: PALETTE.vibrantTurquoise,
      emissiveIntensity: 2.8,
    });

    // Twin towering illuminated finish spires
    for (const side of [-1, 1]) {
      const spire = new THREE.Mesh(new THREE.BoxGeometry(1.5, 13.5, 2.2), towerMat);
      spire.position.set(side * 6.5, 6.75, 0);
      portalGroup.add(spire);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 12.2, 2.4), cyanGlow);
      strip.position.set(side * 5.7, 6.5, 0);
      portalGroup.add(strip);

      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldGlow);
      beacon.position.set(side * 6.5, 14.4, 0);
      portalGroup.add(beacon);
    }

    // Overhead victory arch & rotating energy halo
    const arch = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.4, 2.0), towerMat);
    arch.position.set(0, 12.6, 0);
    portalGroup.add(arch);

    const archGlow = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.35, 2.2), goldGlow);
    archGlow.position.set(0, 11.9, 0);
    portalGroup.add(archGlow);

    this.finishHaloGroup.position.set(0, 6.4, 0);
    const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.24, 10, 42), cyanGlow);
    const haloInner = new THREE.Mesh(new THREE.TorusGeometry(4.9, 0.16, 10, 36), goldGlow);
    this.finishHaloGroup.add(haloOuter, haloInner);
    portalGroup.add(this.finishHaloGroup);

    // Translucent holographic finish curtain
    const curtain = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 11.4),
      new THREE.MeshBasicMaterial({
        color: PALETTE.vibrantTurquoise,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    curtain.position.set(0, 5.8, 0);
    portalGroup.add(curtain);

    this.root.add(portalGroup);
  }

  hideCoin(id: string): void {
    const mesh = this.coinMeshes.get(id);
    if (mesh) mesh.visible = false;
  }

  hideOrb(id: string): void {
    const mesh = this.orbMeshes.get(id);
    if (mesh) mesh.visible = false;
  }

  markObstacleHit(id: string): void {
    const mesh = this.obstacleMeshes.get(id);
    if (mesh) {
      mesh.scale.set(1, 0.25, 1);
      mesh.rotation.x = 0.4;
    }
  }

  resetRunEntities(): void {
    for (const mesh of this.coinMeshes.values()) {
      mesh.visible = true;
    }
    for (const mesh of this.orbMeshes.values()) {
      mesh.visible = true;
    }
    for (const mesh of this.obstacleMeshes.values()) {
      mesh.scale.set(1, 1, 1);
      mesh.rotation.x = 0;
    }
  }

  update(time: number, dt: number): void {
    // Scroll ramp launch chevrons forward
    if (this.rampOverlayMat.map) {
      this.rampOverlayMat.map.offset.y = -(time * 2.2) % 1;
    }

    // Pulse chasm energy deck
    this.chasmMat.opacity = 0.26 + 0.12 * Math.sin(time * 4.2);

    // Spin & bob coins
    for (const coin of this.coinMeshes.values()) {
      if (!coin.visible) continue;
      coin.rotation.y += dt * 3.0;
      const baseY = coin.userData.baseY as number;
      const phase = coin.userData.phase as number;
      coin.position.y = baseY + Math.sin(time * 3.4 + phase) * 0.18;
    }

    // Spin gyroscope energy orbs
    for (const orb of this.orbMeshes.values()) {
      if (!orb.visible) continue;
      orb.rotation.y += dt * 2.4;
      orb.rotation.x += dt * 1.4;
      const baseY = orb.userData.baseY as number;
      const phase = orb.userData.phase as number;
      orb.position.y = baseY + Math.sin(time * 4.2 + phase) * 0.22;
    }

    // Pulse speed gate curtains
    for (let i = 0; i < this.speedGateCurtains.length; i++) {
      const mat = this.speedGateCurtains[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.2 + 0.12 * Math.sin(time * 6.0 + i);
    }

    // Rotate Finish Portal halo
    this.finishHaloGroup.rotation.z = time * 0.9;
  }
}

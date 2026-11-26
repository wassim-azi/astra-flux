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
  const m = new THREE.Matrix4();
  m.makeBasis(
    new THREE.Vector3(frame.right.x, frame.right.y, frame.right.z),
    new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z),
    new THREE.Vector3(-frame.tangent.x, -frame.tangent.y, -frame.tangent.z)
  );
  return m;
}

/**
 * Constructs the sunlit 1,200m SUNLIT HIGHLANDS scenic viaduct highway, warm wooden/cream
 * safety rails, roadside greenery, sunny ramp chevrons, barriers, festival speed gates,
 * golden coins, sky boost orbs, and Festival Finish Arch.
 */
export class LevelBuilder {
  public readonly root = new THREE.Group();

  private readonly coinMeshes = new Map<string, THREE.Object3D>();
  private readonly orbMeshes = new Map<string, THREE.Object3D>();
  private readonly obstacleMeshes = new Map<string, THREE.Object3D>();
  private readonly speedGateCurtains: THREE.Mesh[] = [];
  private readonly finishHaloGroup = new THREE.Group();
  private readonly rampOverlayMat: THREE.MeshBasicMaterial;
  private readonly chasmMat: THREE.MeshStandardMaterial;

  constructor(spline: TrackSpline, textures: ProceduralTexturePack) {
    this.rampOverlayMat = new THREE.MeshBasicMaterial({
      map: textures.rampDiffuse,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });

    this.chasmMat = new THREE.MeshStandardMaterial({
      color: 0x5fd0f5,
      emissive: 0x2aa8d8,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.68,
      roughness: 0.35,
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

    const topPositions: number[] = [];
    const topNormals: number[] = [];
    const topUvs: number[] = [];
    const topIndices: number[] = [];

    const hullPositions: number[] = [];
    const hullIndices: number[] = [];
    const deckThickness = 1.25;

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
      const vCoord = f.distance / 12.0;
      topUvs.push(0, vCoord, 1, vCoord);

      const brx = rx - f.up.x * deckThickness - f.right.x * 0.65;
      const bry = ry - f.up.y * deckThickness - f.right.y * 0.65;
      const brz = rz - f.up.z * deckThickness - f.right.z * 0.65;

      const blx = lx - f.up.x * deckThickness + f.right.x * 0.65;
      const bly = ly - f.up.y * deckThickness + f.right.y * 0.65;
      const blz = lz - f.up.z * deckThickness + f.right.z * 0.65;

      hullPositions.push(lx, ly, lz, rx, ry, rz, brx, bry, brz, blx, bly, blz);

      if (i < count - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        topIndices.push(a, b, c, b, d, c);

        const h0 = i * 4;
        const h1 = h0 + 4;
        hullIndices.push(h0 + 1, h0 + 2, h1 + 1, h0 + 2, h1 + 2, h1 + 1);
        hullIndices.push(h0 + 3, h0 + 0, h1 + 3, h0 + 0, h1 + 0, h1 + 3);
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
      emissive: new THREE.Color(0xfff0c0),
      emissiveIntensity: 0.25,
      roughnessMap: textures.trackRoughness,
      roughness: 0.82,
      metalness: 0.05,
    });
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.receiveShadow = true;
    this.root.add(topMesh);

    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3));
    hullGeo.setIndex(hullIndices);
    hullGeo.computeVertexNormals();

    // Warm sunlit sandstone/cream viaduct girder underside
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xd8cbb2,
      roughness: 0.85,
      metalness: 0.05,
    });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    this.root.add(hullMesh);

    // Sunlit sky-bridge deck beneath the Mega Ramp jump (624m - 662m)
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
    chasmGeo.computeVertexNormals();
    this.root.add(new THREE.Mesh(chasmGeo, this.chasmMat));

    // Scenic viaduct stone support pillars connecting the elevated highway into the green valley below
    const pillarSpots: TrackFrame[] = [];
    for (let d = 25; d <= TRACK_CONFIG.totalLength; d += 48) {
      pillarSpots.push(spline.getFrameAtDistance(d));
    }
    const pillarGeo = new THREE.CylinderGeometry(1.15, 1.65, 36, 8);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xcabca0,
      roughness: 0.9,
    });
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarSpots.length);
    const dummy = new THREE.Object3D();
    pillarSpots.forEach((f, idx) => {
      dummy.position.set(f.position.x, f.position.y - 19, f.position.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(idx, dummy.matrix);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    this.root.add(pillarInst);
  }

  private buildSafetyRailsAndStanchions(spline: TrackSpline): void {
    const samples = spline.getAllSamples();
    const woodPostMat = new THREE.MeshStandardMaterial({
      color: 0x9c6644,
      roughness: 0.85,
    });
    const lanternCapMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const hedgeMat = new THREE.MeshStandardMaterial({
      color: 0x4db848,
      roughness: 0.88,
      flatShading: true,
    });

    // Warm cream-white scenic guardrail beam along railed segments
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

        railPositions.push(
          bx + f.up.x * 0.24,
          by + f.up.y * 0.24,
          bz + f.up.z * 0.24,
          bx + f.up.x * 0.58,
          by + f.up.y * 0.58,
          bz + f.up.z * 0.58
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
    const railMesh = new THREE.Mesh(
      railGeo,
      new THREE.MeshStandardMaterial({
        color: 0xfff8eb,
        roughness: 0.55,
        side: THREE.DoubleSide,
      })
    );
    this.root.add(railMesh);

    // Warm wooden posts, golden lantern caps, and lush leafy shrubs along the roadside!
    const postPositions: Array<{ frame: TrackFrame; side: number }> = [];
    for (let d = 16; d <= TRACK_CONFIG.totalLength; d += 20) {
      const f = spline.getFrameAtDistance(d);
      if (!f.hasRails) continue;
      postPositions.push({ frame: f, side: -1 }, { frame: f, side: 1 });
    }

    const postGeo = new THREE.BoxGeometry(0.28, 1.05, 0.32);
    const postInst = new THREE.InstancedMesh(postGeo, woodPostMat, postPositions.length);
    const capGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const capInst = new THREE.InstancedMesh(capGeo, lanternCapMat, postPositions.length);
    const bushGeo = new THREE.IcosahedronGeometry(0.68, 1);
    const bushInst = new THREE.InstancedMesh(bushGeo, hedgeMat, postPositions.length);

    const dummy = new THREE.Object3D();
    postPositions.forEach(({ frame, side }, idx) => {
      const offset = side * (frame.width * 0.5 + 0.04);
      dummy.position.set(
        frame.position.x + frame.right.x * offset + frame.up.x * 0.45,
        frame.position.y + frame.right.y * offset + frame.up.y * 0.45,
        frame.position.z + frame.right.z * offset + frame.up.z * 0.45
      );
      dummy.setRotationFromMatrix(matrixFromFrame(frame));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.addScaledVector(new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z), 0.58);
      dummy.updateMatrix();
      capInst.setMatrixAt(idx, dummy.matrix);

      // Cute sunlit leafy bush nestled right outside the railing
      const bushOffset = side * (frame.width * 0.5 + 0.52);
      dummy.position.set(
        frame.position.x + frame.right.x * bushOffset + frame.up.x * 0.15,
        frame.position.y + frame.right.y * bushOffset + frame.up.y * 0.15,
        frame.position.z + frame.right.z * bushOffset + frame.up.z * 0.15
      );
      dummy.scale.set(1.0, 0.85, 1.25);
      dummy.updateMatrix();
      bushInst.setMatrixAt(idx, dummy.matrix);
    });

    postInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    bushInst.instanceMatrix.needsUpdate = true;
    this.root.add(postInst, capInst, bushInst);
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
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x8f5b3a,
      roughness: 0.82,
    });
    const coralHazardMat = new THREE.MeshStandardMaterial({
      color: 0xf04848,
      roughness: 0.4,
    });
    const creamStripeMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e8,
      roughness: 0.45,
    });
    const amberBeaconMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    for (const obs of LEVEL_OBSTACLES) {
      const group = this.createObstacleGroup(
        obs,
        woodMat,
        coralHazardMat,
        creamStripeMat,
        amberBeaconMat
      );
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
    woodMat: THREE.Material,
    coralMat: THREE.Material,
    creamMat: THREE.Material,
    amberMat: THREE.Material
  ): THREE.Group {
    const g = new THREE.Group();
    const fullW = obs.halfWidth * 2;

    if (obs.kind === 'pylon') {
      // Friendly giant striped highway cone / hazard barrel bollard
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.35, 10), woodMat);
      base.position.y = 0.18;
      base.castShadow = true;
      g.add(base);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, obs.height * 0.86, 12), coralMat);
      barrel.position.y = obs.height * 0.48;
      barrel.castShadow = true;
      g.add(barrel);

      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.74, 0.38, 12), creamMat);
      stripe.position.y = obs.height * 0.5;
      g.add(stripe);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), amberMat);
      beacon.position.y = obs.height * 0.96;
      g.add(beacon);
    } else {
      // Crisp coral-red & cream wooden roadblock sawhorse barrier
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, obs.height, 0.45), woodMat);
        post.position.set(side * (obs.halfWidth - 0.18), obs.height * 0.5, 0);
        post.castShadow = true;
        g.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), amberMat);
        cap.position.set(side * (obs.halfWidth - 0.18), obs.height + 0.12, 0);
        g.add(cap);
      }

      const upperPlank = new THREE.Mesh(new THREE.BoxGeometry(fullW, 0.38, 0.2), coralMat);
      upperPlank.position.y = obs.height * 0.74;
      upperPlank.castShadow = true;
      g.add(upperPlank);

      const creamBand = new THREE.Mesh(new THREE.BoxGeometry(fullW * 0.52, 0.39, 0.22), creamMat);
      creamBand.position.y = obs.height * 0.74;
      g.add(creamBand);

      const lowerPlank = new THREE.Mesh(new THREE.BoxGeometry(fullW, 0.28, 0.18), creamMat);
      lowerPlank.position.y = obs.height * 0.34;
      g.add(lowerPlank);
    }

    return g;
  }

  private buildSpeedGates(spline: TrackSpline): void {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      roughness: 0.45,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: PALETTE.vibrantTurquoise,
      emissive: 0x16a34a,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const curtainMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.22,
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
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, h, 8), woodMat);
        leg.position.set(side * w, h * 0.5, 0);
        g.add(leg);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, h * 0.8, 0.34), leafMat);
        strip.position.set(side * (w - 0.14), h * 0.5, 0);
        g.add(strip);
      }

      const topBanner = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.5, 0.46, 0.36), leafMat);
      topBanner.position.set(0, h, 0);
      g.add(topBanner);

      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.9, h * 0.88), curtainMat);
      curtain.position.set(0, h * 0.48, 0);
      g.add(curtain);
      this.speedGateCurtains.push(curtain);

      this.root.add(g);
    }
  }

  private buildCoins(spline: TrackSpline): void {
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffca28,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.22,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffc93c,
      emissiveIntensity: 0.75,
      roughness: 0.18,
    });

    const outerGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.15, 12);
    outerGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.OctahedronGeometry(0.24, 0);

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
      color: 0xfff9e6,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
      roughness: 0.15,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: PALETTE.warmOrange,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.8,
      roughness: 0.25,
    });

    const coreGeo = new THREE.OctahedronGeometry(0.46, 0);
    const ringGeo = new THREE.TorusGeometry(0.74, 0.07, 8, 22);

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

    const timberMat = new THREE.MeshStandardMaterial({
      color: 0xfff7e6,
      roughness: 0.5,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      metalness: 0.7,
      roughness: 0.25,
    });
    const coralMat = new THREE.MeshStandardMaterial({
      color: 0xf04848,
      roughness: 0.45,
    });
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.vibrantTurquoise,
      roughness: 0.45,
    });

    // Twin cheerful Festival Finish Arch towers
    for (const side of [-1, 1]) {
      const spire = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13.0, 1.8), timberMat);
      spire.position.set(side * 6.5, 6.5, 0);
      spire.castShadow = true;
      portalGroup.add(spire);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 11.8, 1.9), coralMat);
      stripe.position.set(side * 5.75, 6.4, 0);
      portalGroup.add(stripe);

      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), goldMat);
      finial.position.set(side * 6.5, 14.0, 0);
      portalGroup.add(finial);
    }

    const arch = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.6, 1.8), emeraldMat);
    arch.position.set(0, 12.4, 0);
    portalGroup.add(arch);

    const archGold = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.38, 1.95), goldMat);
    archGold.position.set(0, 11.6, 0);
    portalGroup.add(archGold);

    this.finishHaloGroup.position.set(0, 6.8, 0);
    const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.22, 10, 40), goldMat);
    const haloInner = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 10, 36), coralMat);
    this.finishHaloGroup.add(haloOuter, haloInner);
    portalGroup.add(this.finishHaloGroup);

    const curtain = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 11.0),
      new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    curtain.position.set(0, 5.6, 0);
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
      mesh.rotation.x = 0.45;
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
    if (this.rampOverlayMat.map) {
      this.rampOverlayMat.map.offset.y = -(time * 2.2) % 1;
    }

    this.chasmMat.opacity = 0.58 + 0.1 * Math.sin(time * 3.2);

    for (const coin of this.coinMeshes.values()) {
      if (!coin.visible) continue;
      coin.rotation.y += dt * 3.0;
      const baseY = coin.userData.baseY as number;
      const phase = coin.userData.phase as number;
      coin.position.y = baseY + Math.sin(time * 3.4 + phase) * 0.18;
    }

    for (const orb of this.orbMeshes.values()) {
      if (!orb.visible) continue;
      orb.rotation.y += dt * 2.4;
      orb.rotation.x += dt * 1.4;
      const baseY = orb.userData.baseY as number;
      const phase = orb.userData.phase as number;
      orb.position.y = baseY + Math.sin(time * 4.2 + phase) * 0.22;
    }

    for (let i = 0; i < this.speedGateCurtains.length; i++) {
      const mat = this.speedGateCurtains[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.16 + 0.08 * Math.sin(time * 5.0 + i);
    }

    this.finishHaloGroup.rotation.z = time * 0.8;
  }
}

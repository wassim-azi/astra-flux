import * as THREE from 'three';
import type { ProceduralTexturePack } from './ProceduralTextures';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.7, -1.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Linear-space warm daylight sky: crisp cerulean zenith -> sunny sky blue -> warm peach-gold horizon
    vec3 zenith = vec3(0.06, 0.28, 0.68);
    vec3 midSky = vec3(0.22, 0.54, 0.86);
    vec3 horizon = vec3(0.76, 0.72, 0.62);
    vec3 warmHorizon = vec3(0.95, 0.74, 0.46);
    vec3 meadowBounce = vec3(0.30, 0.52, 0.42);

    vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.34, max(0.0, y)));
    col = mix(col, zenith, smoothstep(0.28, 0.85, max(0.0, y)));
    col = mix(col, meadowBounce, smoothstep(0.0, -0.35, y));

    // Warm golden sun positioned welcomingly in the upper-right forward sky
    vec3 sunDir = normalize(vec3(0.34, 0.30, -0.89));
    float sunDot = max(0.0, dot(dir, sunDir));

    // Golden-hour horizon warmth near the sun
    float horizonBand = exp(-pow(max(0.0, y) * 4.8, 2.0));
    col = mix(col, warmHorizon, horizonBand * (0.35 + 0.45 * pow(sunDot, 2.0)));

    // Soft distant high-altitude cloud wisps painted into the sky
    if (y > 0.02) {
      vec2 cloudUv = dir.xz / (y + 0.18) * 0.9 + vec2(uTime * 0.008, -uTime * 0.005);
      float c = fbm(cloudUv);
      float wisp = smoothstep(0.52, 0.84, c) * smoothstep(0.02, 0.22, y) * smoothstep(0.85, 0.35, y);
      vec3 cloudColor = mix(vec3(0.92, 0.94, 0.96), vec3(1.0, 0.92, 0.78), pow(sunDot, 2.0));
      col = mix(col, cloudColor, wisp * 0.52);
    }

    // Radiant golden sun disc + soft halo
    col += vec3(1.0, 0.86, 0.52) * pow(sunDot, 10.0) * 0.32;
    col += vec3(1.0, 0.96, 0.82) * smoothstep(0.9965, 0.9992, sunDot) * 1.15;

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface CloudDrift {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  speed: number;
  phase: number;
}

interface BalloonFloat {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

/**
 * Warm, sunlit stylized nature world: golden daylight sky dome, rolling lush green meadows,
 * sparkling valley water, fluffy 3D drifting clouds, stylized pine & meadow forests,
 * alpine peaks, and welcoming festival hot-air balloons.
 */
export class EnvironmentBuilder {
  public readonly root = new THREE.Group();
  private readonly skyMesh: THREE.Mesh;
  private readonly skyUniforms = { uTime: { value: 0 } };
  private readonly clouds: CloudDrift[] = [];
  private readonly balloons: BalloonFloat[] = [];

  constructor(textures: ProceduralTexturePack) {
    // 1. Warm Daylight Sky Dome
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(850, 32, 20), skyMat);
    this.skyMesh.renderOrder = -10;
    this.root.add(this.skyMesh);

    // 2. Lush Rolling Green Valley & Sparkling Turquoise Lake
    this.buildRollingMeadowTerrain(textures.grassDiffuse);

    // 3. Charming Floating Grassy Meadow Terraces & Stylized Trees Flanking the Track
    this.buildMeadowForestsAndHills(textures.grassDiffuse);

    // 4. Distant Sunlit Alpine Peaks Framing the Valley
    this.buildDistantMountains();

    // 5. Fluffy Stylized 3D Clouds Drifting Through the Sky & Around the Mega Ramp
    this.buildFluffyClouds();

    // 6. Welcoming Colorful Hot-Air Balloons Floating Over the Valley
    this.buildHotAirBalloons();
  }

  /**
   * Sculpted lush green rolling terrain below and beside the elevated scenic highway.
   */
  private buildRollingMeadowTerrain(grassTexture: THREE.Texture): void {
    const width = 920;
    const length = 1900;
    const geo = new THREE.PlaneGeometry(width, length, 72, 128);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const lushLight = new THREE.Color(0x7fd456);
    const lushMid = new THREE.Color(0x4ea844);
    const lushDeep = new THREE.Color(0x3a8c40);
    const sunnyHill = new THREE.Color(0xa6dc5e);
    const warmSand = new THREE.Color(0xdcc48b);
    const tempCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i) - 620; // center along the 1,200m track (-1570..+330)
      pos.setZ(i, vz);

      // Distance from track center (x ~ 0): keep a gentle valley beneath the elevated highway
      // and rise into sweeping sunlit rolling hills on both sides!
      const absX = Math.abs(vx);
      const valleyFloor = -22;
      const sideRise = Math.pow(Math.max(0, (absX - 24) / 220), 1.45) * 76;

      const rollingHills =
        Math.sin(vx * 0.018 + vz * 0.011) * 10.5 +
        Math.cos(vx * 0.035 - vz * 0.022) * 5.2 +
        Math.sin(vz * 0.008) * 6.5;

      // Ensure terrain never clips above the highway road deck near x=0
      const centerClearance = Math.min(1, Math.max(0, (absX - 18) / 28));
      const h = valleyFloor + sideRise + rollingHills * (0.28 + 0.72 * centerClearance);
      pos.setY(i, h);

      // Warm sunlit meadow vertex tinting
      if (h < -22.5) {
        tempCol.copy(warmSand);
      } else if (h > 22) {
        tempCol.copy(lushMid).lerp(sunnyHill, Math.min(1, (h - 22) / 38));
      } else if (h > -8) {
        tempCol.copy(lushDeep).lerp(lushLight, (h + 8) / 30);
      } else {
        tempCol.copy(lushDeep).lerp(lushMid, Math.max(0, (h + 22) / 14));
      }

      colors[i * 3] = tempCol.r;
      colors[i * 3 + 1] = tempCol.g;
      colors[i * 3 + 2] = tempCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: grassTexture,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.root.add(terrain);

    // Sparkling sunlit turquoise lake / river along the valley floor
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x3ec2db,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 1750), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -23.5, -620);
    this.root.add(water);
  }

  /**
   * Instanced stylized pine & sunny broadleaf trees + grassy roadside meadow mounds
   * so lush greenery and nature are richly visible right beside the track!
   */
  private buildMeadowForestsAndHills(grassTexture: THREE.Texture): void {
    // 1. Grassy sunlit knolls / meadow islands flanking the elevated highway
    const moundGeo = new THREE.SphereGeometry(1, 14, 10);
    const moundMat = new THREE.MeshStandardMaterial({
      color: 0x6ac44e,
      map: grassTexture,
      roughness: 0.88,
      metalness: 0.0,
    });

    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xb9aa96,
      roughness: 0.92,
      flatShading: true,
    });

    let seed = 7331;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const knollSpots: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number }> = [];
    for (let i = 0; i < 44; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 15 + i * 28 + rand() * 14;
      const x = side * (17 + rand() * 16);
      const y = -5.5 + rand() * 4.5;
      knollSpots.push({
        x,
        y,
        z: -dist,
        rx: 7.5 + rand() * 7.5,
        ry: 4.0 + rand() * 4.5,
        rz: 9.0 + rand() * 8.0,
      });
    }

    const moundInst = new THREE.InstancedMesh(moundGeo, moundMat, knollSpots.length);
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, 36);
    const dummy = new THREE.Object3D();

    knollSpots.forEach((k, idx) => {
      dummy.position.set(k.x, k.y, k.z);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(k.rx, k.ry, k.rz);
      dummy.updateMatrix();
      moundInst.setMatrixAt(idx, dummy.matrix);
    });
    moundInst.instanceMatrix.needsUpdate = true;
    this.root.add(moundInst);

    for (let i = 0; i < 36; i++) {
      const k = knollSpots[i % knollSpots.length];
      dummy.position.set(
        k.x + (rand() - 0.5) * k.rx * 0.9,
        k.y + k.ry * 0.65,
        k.z + (rand() - 0.5) * k.rz * 0.8
      );
      dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      const s = 1.1 + rand() * 1.9;
      dummy.scale.set(s * 1.2, s * 0.85, s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    this.root.add(rockInst);

    // 2. Stylized Pine Trees & Round Sunlit Broadleaf Trees (Instanced for 60fps mobile perf)
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a3c,
      roughness: 0.92,
    });
    const pineMat = new THREE.MeshStandardMaterial({
      color: 0x2f8f4e,
      roughness: 0.82,
      flatShading: true,
    });
    const pineTopMat = new THREE.MeshStandardMaterial({
      color: 0x45ad55,
      roughness: 0.8,
      flatShading: true,
    });
    const oakMat = new THREE.MeshStandardMaterial({
      color: 0x73c946,
      roughness: 0.82,
    });

    const pineCount = 140;
    const oakCount = 95;

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 3.0, 6);
    const pineLowerGeo = new THREE.ConeGeometry(2.3, 4.4, 7);
    const pineUpperGeo = new THREE.ConeGeometry(1.7, 3.6, 7);
    const oakCanopyGeo = new THREE.IcosahedronGeometry(2.2, 1);

    const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
    const pineLowers = new THREE.InstancedMesh(pineLowerGeo, pineMat, pineCount);
    const pineUppers = new THREE.InstancedMesh(pineUpperGeo, pineTopMat, pineCount);

    const oakTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, oakCount);
    const oakCanopies = new THREE.InstancedMesh(oakCanopyGeo, oakMat, oakCount);

    // Place pines on meadow knolls & rolling valley hills
    for (let i = 0; i < pineCount; i++) {
      let x: number;
      let y: number;
      let z: number;
      if (i < 60) {
        // Right on the lush grassy knolls framing the highway!
        const k = knollSpots[i % knollSpots.length];
        const ox = (rand() - 0.5) * k.rx * 0.9;
        const oz = (rand() - 0.5) * k.rz * 0.9;
        x = k.x + ox;
        z = k.z + oz;
        y = k.y + k.ry * 0.72;
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        x = side * (32 + rand() * 140);
        z = 40 - rand() * 1340;
        const sideRise = Math.pow(Math.max(0, (Math.abs(x) - 24) / 220), 1.45) * 76;
        y = -20 + sideRise * 0.92;
      }
      const scale = 0.85 + rand() * 0.95;

      dummy.position.set(x, y + 1.2 * scale, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      pineTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 3.6 * scale, z);
      dummy.updateMatrix();
      pineLowers.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 5.7 * scale, z);
      dummy.updateMatrix();
      pineUppers.setMatrixAt(i, dummy.matrix);
    }

    // Place sunlit round meadow trees alongside the Launch Deck & valley hillsides
    for (let i = 0; i < oakCount; i++) {
      const k = knollSpots[(i * 3) % knollSpots.length];
      const ox = (rand() - 0.5) * k.rx * 1.1;
      const oz = (rand() - 0.5) * k.rz * 1.1;
      const x = k.x + ox;
      const z = k.z + oz;
      const y = k.y + k.ry * 0.68;
      const scale = 0.75 + rand() * 0.85;

      dummy.position.set(x, y + 1.3 * scale, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      oakTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 3.8 * scale, z);
      dummy.scale.set(scale * 1.15, scale * 0.95, scale * 1.15);
      dummy.updateMatrix();
      oakCanopies.setMatrixAt(i, dummy.matrix);
    }

    pineTrunks.instanceMatrix.needsUpdate = true;
    pineLowers.instanceMatrix.needsUpdate = true;
    pineUppers.instanceMatrix.needsUpdate = true;
    oakTrunks.instanceMatrix.needsUpdate = true;
    oakCanopies.instanceMatrix.needsUpdate = true;

    this.root.add(pineTrunks, pineLowers, pineUppers, oakTrunks, oakCanopies);
  }

  private buildDistantMountains(): void {
    const peakGeo = new THREE.ConeGeometry(1, 1, 6);
    const mountainMat = new THREE.MeshStandardMaterial({
      color: 0x5c8f7a,
      roughness: 0.92,
      flatShading: true,
    });
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      roughness: 0.85,
      flatShading: true,
    });

    const peaks = [
      { x: -240, z: -260, r: 120, h: 165 },
      { x: 250, z: -380, r: 135, h: 185 },
      { x: -265, z: -690, r: 145, h: 210 },
      { x: 260, z: -850, r: 140, h: 195 },
      { x: -210, z: -1240, r: 155, h: 220 },
      { x: 180, z: -1360, r: 165, h: 235 },
      { x: -10, z: -1520, r: 195, h: 250 },
    ];

    for (const p of peaks) {
      const m = new THREE.Mesh(peakGeo, mountainMat);
      m.position.set(p.x, p.h * 0.5 - 32, p.z);
      m.scale.set(p.r, p.h, p.r);
      m.rotation.y = p.x * 0.02;
      this.root.add(m);

      // Sunlit snow/cream ridge cap
      const cap = new THREE.Mesh(peakGeo, snowCapMat);
      cap.position.set(p.x, p.h * 0.84 - 32, p.z);
      cap.scale.set(p.r * 0.34, p.h * 0.34, p.r * 0.34);
      cap.rotation.y = p.x * 0.02;
      this.root.add(cap);
    }
  }

  /**
   * Fluffy stylized multi-puff 3D clouds drifting lazily through the sunlit sky
   * and framing the Cloud Mega Ramp!
   */
  private buildFluffyClouds(): void {
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf8,
      emissive: 0xfff0d8,
      emissiveIntensity: 0.16,
      roughness: 0.95,
      metalness: 0.0,
    });

    let seed = 9182;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 48; i++) {
      const g = new THREE.Group();
      const puffCount = 4 + (i % 3);
      const baseScale = 4.2 + rand() * 6.5;

      for (let p = 0; p < puffCount; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const angle = (p / puffCount) * Math.PI * 2;
        const spread = p === 0 ? 0 : baseScale * 0.65;
        const s = p === 0 ? baseScale * 1.15 : baseScale * (0.65 + rand() * 0.35);
        puff.position.set(
          Math.cos(angle) * spread * 1.35,
          p === 0 ? baseScale * 0.2 : (rand() - 0.3) * baseScale * 0.35,
          Math.sin(angle) * spread * 0.85
        );
        puff.scale.set(s * 1.25, s * 0.72, s);
        g.add(puff);
      }

      const side = i % 2 === 0 ? -1 : 1;
      const dist = -40 + i * 31;
      // Place clouds both high in the sky AND playfully hugging the sides of the Mega Ramp (~620m)!
      const isRampCloud = dist > 560 && dist < 740;
      const baseX = isRampCloud ? side * (22 + rand() * 34) : (rand() - 0.5) * 320;
      const baseY = isRampCloud ? 12 + rand() * 24 : 34 + rand() * 65;

      g.position.set(baseX, baseY, -dist);
      this.root.add(g);

      this.clouds.push({
        group: g,
        baseX,
        baseY,
        speed: 0.4 + rand() * 0.7,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  private buildHotAirBalloons(): void {
    const colors = [0xff6b57, 0xffc93c, 0x38bdf8, 0x2ec476, 0xff8c42];
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.9 });
    const balloonGeo = new THREE.SphereGeometry(5.5, 16, 14);
    const neckGeo = new THREE.ConeGeometry(3.2, 4.5, 12);
    const basketGeo = new THREE.BoxGeometry(2.2, 1.8, 2.2);

    const spots = [
      { x: -58, y: 38, z: -180 },
      { x: 64, y: 46, z: -390 },
      { x: -46, y: 48, z: -660 },
      { x: 56, y: 42, z: -920 },
      { x: -62, y: 50, z: -1160 },
    ];

    spots.forEach((s, idx) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: colors[idx % colors.length],
        roughness: 0.55,
      });
      const bulb = new THREE.Mesh(balloonGeo, mat);
      bulb.scale.set(1, 1.18, 1);
      bulb.position.y = 4;
      const neck = new THREE.Mesh(neckGeo, mat);
      neck.rotation.x = Math.PI;
      neck.position.y = -1.6;
      const basket = new THREE.Mesh(basketGeo, basketMat);
      basket.position.y = -5.5;
      g.add(bulb, neck, basket);

      g.position.set(s.x, s.y, s.z);
      this.root.add(g);
      this.balloons.push({ group: g, baseY: s.y, phase: idx * 1.3 });
    });
  }

  /**
   * Keep sky dome centered on camera and gently animate drifting clouds and bobbing balloons.
   */
  update(time: number, _dt: number, cameraPos: THREE.Vector3): void {
    this.skyUniforms.uTime.value = time;
    this.skyMesh.position.copy(cameraPos);

    for (const cloud of this.clouds) {
      cloud.group.position.x = cloud.baseX + Math.sin(time * 0.08 * cloud.speed + cloud.phase) * 14;
      cloud.group.position.y = cloud.baseY + Math.sin(time * 0.35 + cloud.phase) * 1.1;
    }

    for (const b of this.balloons) {
      b.group.position.y = b.baseY + Math.sin(time * 0.65 + b.phase) * 2.4;
      b.group.rotation.y = Math.sin(time * 0.3 + b.phase) * 0.25;
    }
  }
}

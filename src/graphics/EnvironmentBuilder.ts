import * as THREE from 'three';
import { PALETTE } from '../config/gameplay';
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

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec3(0.4, -0.3, 0.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Linear-space deep cosmic navy zenith -> luminous sapphire horizon -> rich abyss below
    vec3 zenith = vec3(0.0025, 0.006, 0.022);
    vec3 midSky = vec3(0.006, 0.017, 0.052);
    vec3 horizon = vec3(0.014, 0.042, 0.095);
    vec3 abyss = vec3(0.002, 0.004, 0.014);

    vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.35, max(0.0, y)));
    col = mix(col, zenith, smoothstep(0.28, 0.85, max(0.0, y)));
    col = mix(col, abyss, smoothstep(0.0, -0.45, y));

    // Layered colorful nebula clouds concentrated toward the forward (-Z) gameplay horizon
    vec3 nebSample = dir * 2.8 + vec3(0.0, uTime * 0.008, uTime * 0.01);
    float n1 = fbm(nebSample);
    float n2 = fbm(nebSample * 1.9 + vec3(2.4, -1.2, 3.1));

    float forwardMask = smoothstep(-0.2, 0.95, -dir.z);
    float bandMask = exp(-pow((y - 0.16) * 2.6, 2.0));

    vec3 cyanNeb = vec3(0.0, 0.24, 0.34);
    vec3 magentaNeb = vec3(0.36, 0.03, 0.19);
    vec3 warmNeb = vec3(0.45, 0.14, 0.03);

    col += cyanNeb * smoothstep(0.46, 0.84, n1) * (0.28 + 0.42 * forwardMask) * (0.35 + 0.65 * bandMask);
    col += magentaNeb * smoothstep(0.50, 0.88, n2) * 0.38 * bandMask;
    col += warmNeb * smoothstep(0.58, 0.92, n1 * n2 * 1.65) * 0.36 * forwardMask * exp(-pow((y - 0.05) * 4.0, 2.0));

    // Subtle distant solar flare glow on upper-right horizon
    vec3 sunDir = normalize(vec3(0.42, 0.26, -0.86));
    float sunDot = max(0.0, dot(dir, sunDir));
    col += vec3(0.65, 0.34, 0.10) * pow(sunDot, 22.0) * 0.35;
    col += vec3(0.06, 0.28, 0.42) * pow(sunDot, 5.0) * 0.12;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float rim = 1.0 - max(0.0, dot(vNormal, vViewDir));
    float glow = pow(rim, 3.0);
    vec3 color = mix(vec3(0.0, 0.85, 1.0), vec3(1.0, 0.30, 0.68), rim * 0.45);
    gl_FragColor = vec4(color * 1.15, glow * 0.72);
  }
`;

interface AsteroidAnim {
  mesh: THREE.Mesh;
  rotSpeedX: number;
  rotSpeedY: number;
  bobAmp: number;
  bobPhase: number;
  baseY: number;
}

/**
 * Outer-space sci-fi cosmos: custom nebula sky dome, giant alien ringed planet,
 * orbiting moon, layered starfield, floating asteroids, and monumental orbital architecture.
 */
export class EnvironmentBuilder {
  public readonly root = new THREE.Group();
  private readonly skyMesh: THREE.Mesh;
  private readonly skyUniforms = { uTime: { value: 0 } };
  private readonly planetGroup = new THREE.Group();
  private readonly planetMesh: THREE.Mesh;
  private readonly moonPivot = new THREE.Group();
  private readonly asteroids: AsteroidAnim[] = [];
  private readonly orbitalRings: THREE.Mesh[] = [];

  constructor(textures: ProceduralTexturePack) {
    // 1. Custom Nebula Sky Dome (centered on camera every frame)
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(750, 32, 20), skyMat);
    this.skyMesh.renderOrder = -10;
    this.root.add(this.skyMesh);

    // 2. Massive Alien Ringed Planet with Fresnel Atmospheric Glow
    this.planetGroup.position.set(-105, 76, -450);
    this.root.add(this.planetGroup);

    const planetMat = new THREE.MeshStandardMaterial({
      map: textures.planetDiffuse,
      roughness: 0.76,
      metalness: 0.08,
      emissive: 0x0a2540,
      emissiveIntensity: 0.32,
      fog: false,
    });
    this.planetMesh = new THREE.Mesh(new THREE.SphereGeometry(76, 40, 32), planetMat);
    this.planetMesh.rotation.z = 0.24;
    this.planetGroup.add(this.planetMesh);

    // Atmospheric halo shell
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      fog: false,
    });
    const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(80.5, 36, 28), atmoMat);
    this.planetGroup.add(atmoMesh);

    // Translucent concentric planetary rings
    const ringGeo = new THREE.RingGeometry(96, 162, 72);
    // Map radial UVs so the 1D ring texture stretches cleanly across inner -> outer radius
    const posAttr = ringGeo.attributes.position;
    const uvAttr = ringGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const dist = Math.hypot(vx, vy);
      const u = (dist - 96) / (162 - 96);
      uvAttr.setXY(i, Math.max(0, Math.min(1, u)), 0.5);
    }
    const ringMat = new THREE.MeshBasicMaterial({
      map: textures.planetRing,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.42;
    ringMesh.rotation.y = 0.28;
    this.planetGroup.add(ringMesh);

    // Orbiting moon
    this.planetGroup.add(this.moonPivot);
    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xb8d4f0,
      emissive: 0x162d4d,
      emissiveIntensity: 0.28,
      roughness: 0.82,
      fog: false,
    });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 16), moonMat);
    moon.position.set(132, 24, 42);
    this.moonPivot.add(moon);

    // 3. Layered 3D Starfield (using crisp circular glow sprite)
    this.buildStarfield(textures.glowSprite);

    // 4. Sculpted Floating Asteroids around the corridor
    this.buildAsteroids();

    // 5. Monumental Sci-Fi Orbital Structures & Floating Monolith Platforms
    this.buildOrbitalArchitecture();
  }

  private buildStarfield(glowSprite: THREE.Texture): void {
    const count = 950;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0x9ff5ff),
      new THREE.Color(0xffdf9e),
      new THREE.Color(0xff9ad0),
    ];

    for (let i = 0; i < count; i++) {
      // Distribute across a wide volume encompassing the 1,200m track
      const x = (Math.random() - 0.5) * 900;
      const y = -120 + Math.random() * 520;
      const z = 120 - Math.random() * 1750;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.55 + Math.random() * 0.45;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 4.0,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      fog: false,
    });
    const stars = new THREE.Points(geo, mat);
    this.root.add(stars);
  }

  private buildAsteroids(): void {
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    // Deterministic rocky vertex displacement so asteroids look sculpted, never spherical
    const pos = rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n =
        1.0 +
        0.22 * Math.sin(vx * 3.7 + vy * 2.3) +
        0.16 * Math.cos(vz * 4.1 - vx * 1.9);
      pos.setXYZ(i, vx * n, vy * n * 0.84, vz * n);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x2a3552,
      roughness: 0.88,
      metalness: 0.22,
      flatShading: true,
    });

    // Deterministic pseudo-random placement flanking the track so every run looks consistent
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(rockGeo, rockMat);
      const side = i % 2 === 0 ? -1 : 1;
      const distAlong = 40 + (i / 42) * 1240;
      const lateral = side * (26 + rand() * 88);
      const baseY = -28 + rand() * 85;
      const scale = 2.6 + rand() * 7.8;

      mesh.position.set(lateral, baseY, -distAlong);
      mesh.scale.set(scale * (0.85 + rand() * 0.35), scale * 0.8, scale * (0.85 + rand() * 0.35));
      mesh.rotation.set(rand() * 6, rand() * 6, rand() * 6);
      this.root.add(mesh);

      this.asteroids.push({
        mesh,
        rotSpeedX: (rand() - 0.5) * 0.32,
        rotSpeedY: (rand() - 0.5) * 0.42,
        bobAmp: 0.8 + rand() * 1.8,
        bobPhase: rand() * Math.PI * 2,
        baseY,
      });
    }
  }

  private buildOrbitalArchitecture(): void {
    const structureMat = new THREE.MeshStandardMaterial({
      color: 0x162440,
      metalness: 0.78,
      roughness: 0.32,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.electricCyan,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const magentaGlowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.magentaAccent,
      emissive: PALETTE.magentaAccent,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const goldGlowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    });

    // 1. Massive Orbital Ring Gates framing the sky at key sections
    const ringDistances = [185, 455, 650, 865, 1085];
    ringDistances.forEach((d, idx) => {
      const radius = idx === 2 ? 48 : 34;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 1.35, 10, 48),
        structureMat
      );
      ring.position.set(idx === 2 ? 0 : idx % 2 === 0 ? -5 : 5, idx === 2 ? 18 : 10, -d);
      ring.rotation.z = idx * 0.22;
      this.root.add(ring);

      const glowStrip = new THREE.Mesh(
        new THREE.TorusGeometry(radius - 1.5, 0.32, 8, 48),
        idx === 2 ? magentaGlowMat : idx % 2 === 0 ? cyanGlowMat : goldGlowMat
      );
      ring.add(glowStrip);
      this.orbitalRings.push(ring);
    });

    // 2. Instanced Floating Sci-Fi Monolith Pylons & Platforms flanking the entire 1,200m corridor
    const pylonCount = 48;
    const pylonGeo = new THREE.CylinderGeometry(1.1, 2.2, 26, 6);
    const pylonInst = new THREE.InstancedMesh(pylonGeo, structureMat, pylonCount);

    const beaconGeo = new THREE.OctahedronGeometry(1.35, 0);
    const beaconInst = new THREE.InstancedMesh(beaconGeo, cyanGlowMat, pylonCount);

    const platformGeo = new THREE.CylinderGeometry(6.5, 4.2, 1.8, 6);
    const platformInst = new THREE.InstancedMesh(platformGeo, structureMat, 22);

    const dummy = new THREE.Object3D();

    for (let i = 0; i < pylonCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 28 + Math.floor(i / 2) * 50;
      const x = side * (18 + ((i * 7) % 14));
      const y = -8 + ((i * 11) % 16);

      dummy.position.set(x, y, -dist);
      dummy.rotation.set(0, (i * 0.6) % Math.PI, side * 0.08);
      dummy.scale.set(1, 0.75 + ((i * 3) % 5) * 0.22, 1);
      dummy.updateMatrix();
      pylonInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x - side * 1.1, y + 12.5 * dummy.scale.y, -dist);
      dummy.rotation.set(0, i * 0.5, 0);
      dummy.scale.set(1, 1.35, 1);
      dummy.updateMatrix();
      beaconInst.setMatrixAt(i, dummy.matrix);
    }
    pylonInst.instanceMatrix.needsUpdate = true;
    beaconInst.instanceMatrix.needsUpdate = true;
    this.root.add(pylonInst);
    this.root.add(beaconInst);

    // Floating sci-fi architectural platforms flanking lower sky
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 70 + i * 54;
      dummy.position.set(side * (24 + (i % 3) * 11), -6 + (i % 4) * 5, -dist);
      dummy.rotation.set(0, i * 0.4, 0);
      dummy.scale.set(1 + (i % 3) * 0.4, 1, 1 + (i % 3) * 0.4);
      dummy.updateMatrix();
      platformInst.setMatrixAt(i, dummy.matrix);
    }
    platformInst.instanceMatrix.needsUpdate = true;
    this.root.add(platformInst);
  }

  /**
   * Update sky position, subtle planet parallax, rotating rings, and drifting asteroids.
   */
  update(time: number, dt: number, cameraPos: THREE.Vector3): void {
    this.skyUniforms.uTime.value = time;
    this.skyMesh.position.copy(cameraPos);

    // Subtle parallax keeps the giant alien planet dramatically framed through the whole 1,200m track!
    this.planetGroup.position.set(
      cameraPos.x * 0.85 - 125,
      cameraPos.y * 0.6 + 86,
      cameraPos.z - 430
    );
    this.planetMesh.rotation.y = time * 0.018;
    this.moonPivot.rotation.y = time * 0.085;

    for (let i = 0; i < this.orbitalRings.length; i++) {
      this.orbitalRings[i].rotation.z += dt * (i % 2 === 0 ? 0.08 : -0.06);
    }

    for (const ast of this.asteroids) {
      ast.mesh.rotation.x += ast.rotSpeedX * dt;
      ast.mesh.rotation.y += ast.rotSpeedY * dt;
      ast.mesh.position.y = ast.baseY + Math.sin(time * 0.7 + ast.bobPhase) * ast.bobAmp;
    }
  }
}

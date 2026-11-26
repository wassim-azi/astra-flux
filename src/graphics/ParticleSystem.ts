import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
  size: number;
}

/**
 * High-performance pooled GPU particle system (single draw call) for rocket plumes,
 * launch shockwaves, coin/orb pickups, impacts, and finish portal celebrations.
 */
export class ParticleSystem {
  public readonly points: THREE.Points;
  private readonly maxParticles: number;
  private readonly slots: ParticleSlot[];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private cursor = 0;
  private densityScale = 1.0;

  constructor(glowTexture: THREE.Texture, maxParticles = 420) {
    this.maxParticles = maxParticles;
    this.positions = new Float32Array(maxParticles * 3);
    this.colors = new Float32Array(maxParticles * 3);
    this.slots = [];

    for (let i = 0; i < maxParticles; i++) {
      this.slots.push({
        active: false,
        age: 0,
        life: 0.5,
        vx: 0,
        vy: 0,
        vz: 0,
        drag: 1,
        gravity: 0,
        r: 1,
        g: 1,
        b: 1,
        size: 1,
      });
      this.positions[i * 3 + 1] = -9999;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.PointsMaterial({
      size: 1.05,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  setDensityScale(scale: number): void {
    this.densityScale = Math.max(0.25, Math.min(1, scale));
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hexColor: number,
    life = 0.45,
    gravity = 0,
    drag = 0.96
  ): void {
    if (this.densityScale < 0.99 && Math.random() > this.densityScale) {
      return;
    }

    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;

    const slot = this.slots[idx];
    slot.active = true;
    slot.age = 0;
    slot.life = life;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.gravity = gravity;
    slot.drag = drag;
    slot.r = ((hexColor >> 16) & 0xff) / 255;
    slot.g = ((hexColor >> 8) & 0xff) / 255;
    slot.b = (hexColor & 0xff) / 255;

    const p3 = idx * 3;
    this.positions[p3] = x;
    this.positions[p3 + 1] = y;
    this.positions[p3 + 2] = z;
    this.colors[p3] = slot.r;
    this.colors[p3 + 1] = slot.g;
    this.colors[p3 + 2] = slot.b;
  }

  emitBurst(
    pos: { x: number; y: number; z: number },
    count: number,
    hexColor: number,
    speed = 8,
    life = 0.55,
    gravity = -10
  ): void {
    const actual = Math.max(2, Math.round(count * this.densityScale));
    for (let i = 0; i < actual; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const mag = speed * (0.45 + Math.random() * 0.75);
      this.spawn(
        pos.x,
        pos.y,
        pos.z,
        Math.sin(phi) * Math.cos(theta) * mag,
        Math.abs(Math.cos(phi)) * mag * 0.9 + 1.5,
        Math.sin(phi) * Math.sin(theta) * mag,
        hexColor,
        life * (0.7 + Math.random() * 0.6),
        gravity,
        0.95
      );
    }
  }

  emitExhaust(
    origin: THREE.Vector3,
    backwardDir: THREE.Vector3,
    boosting: boolean
  ): void {
    const count = boosting ? 3 : 1;
    const baseSpeed = boosting ? 14 : 6;
    const colors = boosting
      ? [0xffe066, 0xff8c32, 0xf25244, 0xfff6d6]
      : [0xffd166, 0xff9f43, 0xfff3d1];

    for (let i = 0; i < count; i++) {
      const spread = boosting ? 1.8 : 0.75;
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.spawn(
        origin.x + (Math.random() - 0.5) * 0.16,
        origin.y + (Math.random() - 0.5) * 0.16,
        origin.z + (Math.random() - 0.5) * 0.16,
        backwardDir.x * baseSpeed + (Math.random() - 0.5) * spread,
        backwardDir.y * baseSpeed + (Math.random() - 0.5) * spread + 0.3,
        backwardDir.z * baseSpeed + (Math.random() - 0.5) * spread,
        color,
        boosting ? 0.32 + Math.random() * 0.18 : 0.18 + Math.random() * 0.12,
        0.5,
        0.93
      );
    }
  }

  update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;

      dirty = true;
      slot.age += dt;
      const p3 = i * 3;
      if (slot.age >= slot.life) {
        slot.active = false;
        this.positions[p3 + 1] = -9999;
        this.colors[p3] = 0;
        this.colors[p3 + 1] = 0;
        this.colors[p3 + 2] = 0;
        continue;
      }

      slot.vy += slot.gravity * dt;
      const dragPow = Math.pow(slot.drag, dt * 60);
      slot.vx *= dragPow;
      slot.vy *= dragPow;
      slot.vz *= dragPow;

      this.positions[p3] += slot.vx * dt;
      this.positions[p3 + 1] += slot.vy * dt;
      this.positions[p3 + 2] += slot.vz * dt;

      const fade = 1 - slot.age / slot.life;
      const intensity = fade * fade;
      this.colors[p3] = slot.r * intensity;
      this.colors[p3 + 1] = slot.g * intensity;
      this.colors[p3 + 2] = slot.b * intensity;
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }

  clear(): void {
    for (let i = 0; i < this.maxParticles; i++) {
      this.slots[i].active = false;
      this.positions[i * 3 + 1] = -9999;
      this.colors[i * 3] = 0;
      this.colors[i * 3 + 1] = 0;
      this.colors[i * 3 + 2] = 0;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

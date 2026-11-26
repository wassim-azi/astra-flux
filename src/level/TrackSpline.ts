import { TRACK_CONFIG } from '../config/gameplay';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackFrame {
  distance: number;
  position: Vec3;
  tangent: Vec3;
  right: Vec3;
  up: Vec3;
  slope: number; // dy/ds
  bankAngle: number; // radians
  width: number;
  hasRails: boolean;
  isRampSurface: boolean;
  isChasmDeck: boolean;
}

interface ControlPoint {
  s: number;
  x: number;
  y: number;
  width?: number;
  hasRails?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * Authored control waypoints for NEBULA CORRIDOR (0m .. 1260m).
 * Sections:
 *  1. 0..150m    Launch Deck (straight, slight downhill into acceleration)
 *  2. 150..350m  Acceleration Straight (broad straightway, gentle swoop)
 *  3. 350..550m  First Obstacle Zone (sweeping S-curve with gentle roll)
 *  4. 550..750m  Mega Ramp (dramatic climb to 622m lip -> glowing chasm deck -> wide landing deck)
 *  5. 750..950m  Rocket Boost Zone (fast straightway climbing subtly)
 *  6. 950..1100m Final Acceleration (elevated dramatic curve + final kicker ramp at 1045m)
 *  7. 1100..1200m Finish Portal & illuminated celebration runway (+60m runoff)
 */
const CONTROL_POINTS: readonly ControlPoint[] = [
  { s: 0, x: 0, y: 4.0, width: 11.5, hasRails: true },
  { s: 60, x: 0, y: 3.6, width: 10.5, hasRails: true },
  { s: 150, x: 0, y: 0.5, width: 10.0, hasRails: true },
  { s: 250, x: 0, y: 0.0, width: 10.0, hasRails: true },
  { s: 350, x: 0, y: 0.5, width: 10.0, hasRails: true },
  { s: 410, x: 11.0, y: 2.2, width: 10.0, hasRails: true },
  { s: 485, x: -9.5, y: 1.5, width: 10.0, hasRails: true },
  { s: 550, x: 0, y: 0.5, width: 10.0, hasRails: true },
  // Mega Ramp ascent (550m -> 622m)
  { s: 585, x: 0, y: 4.2, width: 10.2, hasRails: true },
  { s: 622, x: 0, y: 15.2, width: 10.4, hasRails: false },
  // Recessed glowing chasm bridge beneath the jump (628m -> 660m)
  { s: 632, x: 0, y: 3.2, width: 10.8, hasRails: false },
  { s: 660, x: 0, y: 2.2, width: 11.4, hasRails: false },
  // Wide cushioned landing platform (665m -> 750m)
  { s: 695, x: 0, y: 2.0, width: 11.4, hasRails: true },
  { s: 750, x: 0, y: 2.0, width: 10.2, hasRails: true },
  // Rocket Boost Zone (750m -> 950m)
  { s: 850, x: 0, y: 3.5, width: 10.0, hasRails: true },
  { s: 950, x: 0, y: 6.0, width: 10.0, hasRails: true },
  // Final Acceleration curved elevated road + kicker (950m -> 1100m)
  { s: 1005, x: 13.5, y: 8.5, width: 10.0, hasRails: true },
  { s: 1046, x: 8.0, y: 14.2, width: 10.2, hasRails: false },
  { s: 1066, x: 3.5, y: 9.2, width: 10.8, hasRails: true },
  { s: 1100, x: 0, y: 9.0, width: 10.8, hasRails: true },
  // Finish straight & portal (1100m -> 1260m)
  { s: 1160, x: 0, y: 9.0, width: 11.2, hasRails: true },
  { s: 1200, x: 0, y: 9.0, width: 12.0, hasRails: true },
  { s: 1260, x: 0, y: 9.0, width: 12.0, hasRails: true },
];

/**
 * Catmull-Rom scalar interpolation with tension clamping for smooth non-overshooting curves.
 */
function sampleCatmullRom(s: number, getter: (cp: ControlPoint) => number): number {
  const pts = CONTROL_POINTS;
  if (s <= pts[0].s) return getter(pts[0]);
  if (s >= pts[pts.length - 1].s) return getter(pts[pts.length - 1]);

  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1].s) {
    i++;
  }

  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(pts.length - 1, i + 1)];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];

  const span = Math.max(0.0001, p2.s - p1.s);
  const t = clamp((s - p1.s) / span, 0, 1);

  const y0 = getter(p0);
  const y1 = getter(p1);
  const y2 = getter(p2);
  const y3 = getter(p3);

  // Use smoothstep across the dramatic ramp lip drop (622m -> 632m) so there is zero Catmull-Rom overshoot.
  if ((p1.s === 622 && p2.s === 632) || (p1.s === 1046 && p2.s === 1066)) {
    return y1 + (y2 - y1) * smoothstep(0, 1, t);
  }

  // Monotone-friendly cubic Hermite tangent calculation to prevent dips before ramps.
  const m1 =
    i === 0
      ? (y2 - y1) / span
      : 0.5 * ((y2 - y1) / span + (y1 - y0) / Math.max(0.0001, p1.s - p0.s));
  const m2 =
    i >= pts.length - 2
      ? (y2 - y1) / span
      : 0.5 * ((y3 - y2) / Math.max(0.0001, p3.s - p2.s) + (y2 - y1) / span);

  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * y1 + h10 * span * m1 + h01 * y2 + h11 * span * m2;
}

/**
 * Deterministic pre-sampled 3D spline for NEBULA CORRIDOR.
 * Pre-computes exact frames every 1 meter for O(1) runtime lookup in both physics and rendering.
 */
export class TrackSpline {
  readonly maxDistance: number;
  private readonly step = 1.0;
  private readonly samples: TrackFrame[] = [];

  constructor() {
    this.maxDistance = TRACK_CONFIG.totalLength + TRACK_CONFIG.runoffLength;
    this.buildSamples();
  }

  private sampleRawPosition(s: number): Vec3 {
    const x = sampleCatmullRom(s, (cp) => cp.x);
    const y = sampleCatmullRom(s, (cp) => cp.y);
    // Track advances cleanly along -Z so forward speed maps directly to track distance.
    const z = -s;
    return { x, y, z };
  }

  private sampleWidth(s: number): number {
    return sampleCatmullRom(s, (cp) => cp.width ?? TRACK_CONFIG.trackWidth);
  }

  private buildSamples(): void {
    const count = Math.ceil(this.maxDistance / this.step) + 1;
    const rawPositions: Vec3[] = [];
    for (let i = 0; i < count; i++) {
      rawPositions.push(this.sampleRawPosition(i * this.step));
    }

    const worldUp: Vec3 = { x: 0, y: 1, z: 0 };

    for (let i = 0; i < count; i++) {
      const s = i * this.step;
      const prev = rawPositions[Math.max(0, i - 1)];
      const curr = rawPositions[i];
      const next = rawPositions[Math.min(count - 1, i + 1)];

      const tangent = normalize({
        x: next.x - prev.x,
        y: next.y - prev.y,
        z: next.z - prev.z,
      });

      // Estimate lateral curvature for subtle banking into curves
      const d2x = next.x - 2 * curr.x + prev.x;
      const bankAngle = clamp(-d2x * 1.4, -0.14, 0.14);

      const baseRight = normalize(cross(tangent, worldUp));
      const baseUp = normalize(cross(baseRight, tangent));

      const cosB = Math.cos(bankAngle);
      const sinB = Math.sin(bankAngle);

      const right = normalize({
        x: baseRight.x * cosB + baseUp.x * sinB,
        y: baseRight.y * cosB + baseUp.y * sinB,
        z: baseRight.z * cosB + baseUp.z * sinB,
      });

      const up = normalize(cross(right, tangent));

      const slope = (next.y - prev.y) / Math.max(0.001, (Math.min(count - 1, i + 1) - Math.max(0, i - 1)) * this.step);

      const isRampSurface = (s >= 560 && s <= 624) || (s >= 1020 && s <= 1048);
      const isChasmDeck = s > 624 && s < 662;
      const hasRails = !(s >= 618 && s <= 665) && !(s >= 1040 && s <= 1064);

      this.samples.push({
        distance: s,
        position: curr,
        tangent,
        right,
        up,
        slope,
        bankAngle,
        width: this.sampleWidth(s),
        hasRails,
        isRampSurface,
        isChasmDeck,
      });
    }
  }

  /**
   * Smoothly interpolated orthonormal track frame at any distance s (meters).
   */
  getFrameAtDistance(distance: number): TrackFrame {
    const clamped = clamp(distance, 0, this.maxDistance);
    const exactIndex = clamped / this.step;
    const i0 = Math.floor(exactIndex);
    const i1 = Math.min(this.samples.length - 1, i0 + 1);
    const t = exactIndex - i0;

    const a = this.samples[i0];
    const b = this.samples[i1];

    if (t <= 0.0001 || i0 === i1) {
      return a;
    }

    const lerp = (u: number, v: number) => u + (v - u) * t;
    const position: Vec3 = {
      x: lerp(a.position.x, b.position.x),
      y: lerp(a.position.y, b.position.y),
      z: lerp(a.position.z, b.position.z),
    };
    const tangent = normalize({
      x: lerp(a.tangent.x, b.tangent.x),
      y: lerp(a.tangent.y, b.tangent.y),
      z: lerp(a.tangent.z, b.tangent.z),
    });
    const right = normalize({
      x: lerp(a.right.x, b.right.x),
      y: lerp(a.right.y, b.right.y),
      z: lerp(a.right.z, b.right.z),
    });
    const up = normalize(cross(right, tangent));

    return {
      distance: clamped,
      position,
      tangent,
      right,
      up,
      slope: lerp(a.slope, b.slope),
      bankAngle: lerp(a.bankAngle, b.bankAngle),
      width: lerp(a.width, b.width),
      hasRails: t < 0.5 ? a.hasRails : b.hasRails,
      isRampSurface: t < 0.5 ? a.isRampSurface : b.isRampSurface,
      isChasmDeck: t < 0.5 ? a.isChasmDeck : b.isChasmDeck,
    };
  }

  /**
   * Convert track coordinates (distance, lateralOffset, verticalOffset) into 3D world position.
   */
  toWorldPosition(distance: number, lateralOffset: number, verticalOffset = 0): Vec3 {
    const frame = this.getFrameAtDistance(distance);
    return {
      x: frame.position.x + frame.right.x * lateralOffset + frame.up.x * verticalOffset,
      y: frame.position.y + frame.right.y * lateralOffset + frame.up.y * verticalOffset,
      z: frame.position.z + frame.right.z * lateralOffset + frame.up.z * verticalOffset,
    };
  }

  getAllSamples(): readonly TrackFrame[] {
    return this.samples;
  }
}

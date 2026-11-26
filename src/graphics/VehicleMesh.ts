import * as THREE from 'three';
import { PALETTE } from '../config/gameplay';

const FLAME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying float vNoise;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Tip of cone is at +Y (local cone flipped so base at 0, tip extends toward +Z after rotation)
    float along = clamp(1.0 - uv.y, 0.0, 1.0);
    float wave = sin(pos.y * 14.0 - uTime * 36.0 + pos.x * 8.0) * 0.08 * along * (0.6 + uIntensity);
    float pulse = cos(uTime * 48.0 + pos.y * 9.0) * 0.05 * along;
    pos.x *= 1.0 + wave + pulse;
    pos.z *= 1.0 + wave - pulse;
    vNoise = 0.5 + 0.5 * sin(uTime * 32.0 - along * 12.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uBoost;
  varying vec2 vUv;
  varying float vNoise;

  void main() {
    // uv.y = 1 near nozzle base, 0 at tail tip
    float core = smoothstep(0.05, 0.95, vUv.y);
    float flicker = 0.85 + 0.15 * sin(uTime * 55.0 + vUv.y * 18.0);

    vec3 whiteHot = vec3(1.0, 0.98, 0.92);
    vec3 warmOrange = vec3(1.0, 0.48, 0.10);
    vec3 electricCyan = vec3(0.0, 0.90, 1.0);
    vec3 magentaTip = vec3(1.0, 0.16, 0.52);

    vec3 baseCol = mix(warmOrange, whiteHot, pow(core, 1.6));
    vec3 boostCol = mix(magentaTip, electricCyan, smoothstep(0.1, 0.72, core));
    boostCol = mix(boostCol, whiteHot, pow(core, 2.2));

    vec3 finalCol = mix(baseCol, boostCol, clamp(uBoost, 0.0, 1.0)) * (1.35 + uIntensity * 0.9) * flicker;
    float alpha = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.02, 0.82, vUv.y) * clamp(uIntensity, 0.0, 1.0);
    gl_FragColor = vec4(finalCol, alpha * 0.92);
  }
`;

export interface VehicleAnimationInput {
  speedMps: number;
  wheelRotation: number;
  steerAngle: number;
  pitchAngle: number;
  rollAngle: number;
  suspensionCompression: number;
  boostActive: boolean;
  boostIntensity: number; // 0..1
  brakeLightIntensity: number;
  impactShake: number;
  time: number;
}

/**
 * Original high-detail stylized futuristic sports car ("ASTRAFLUX V-01")
 * oriented along -Z forward, +Y up, +X right.
 */
export class VehicleMesh {
  public readonly root = new THREE.Group();
  private readonly chassisPivot = new THREE.Group();
  private readonly wheelSpinners: THREE.Group[] = [];
  private readonly frontSteerPivots: THREE.Group[] = [];
  private readonly boosterPivots: THREE.Group[] = [];
  private readonly flameMeshes: THREE.Mesh[] = [];
  private readonly flameUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
    uBoost: { value: number };
  };
  private readonly nozzleAnchors: THREE.Object3D[] = [];

  private readonly brakeLightMat: THREE.MeshStandardMaterial;
  private readonly accentTrimMat: THREE.MeshStandardMaterial;
  private readonly rimGlowMat: THREE.MeshStandardMaterial;
  private readonly underglowMesh: THREE.Mesh;
  private readonly underglowMat: THREE.MeshBasicMaterial;
  private readonly boostPointLight: THREE.PointLight;

  // Visual upgrade milestone groups
  private readonly tier2Group = new THREE.Group();
  private readonly tier3Group = new THREE.Group();
  private readonly tier4Group = new THREE.Group();

  private currentTier: 1 | 2 | 3 | 4 = 1;
  private readonly tempVec = new THREE.Vector3();

  constructor(glowTexture: THREE.Texture) {
    this.root.add(this.chassisPivot);

    this.flameUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0.3 },
      uBoost: { value: 0.0 },
    };

    // Shared PBR Materials
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: 0x134a9e,
      metalness: 0.78,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.95,
    });

    const secondaryBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x121d33,
      metalness: 0.62,
      roughness: 0.34,
      clearcoat: 0.45,
    });

    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x0d1320,
      metalness: 0.42,
      roughness: 0.52,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x041022,
      metalness: 0.18,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.9,
    });

    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xe8fdff,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 1.9,
      roughness: 0.1,
    });

    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0xff4a78,
      emissive: PALETTE.magentaAccent,
      emissiveIntensity: 1.15,
      roughness: 0.15,
    });

    this.accentTrimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.electricCyan,
      emissive: PALETTE.electricCyan,
      emissiveIntensity: 1.25,
      metalness: 0.5,
      roughness: 0.25,
    });

    this.rimGlowMat = new THREE.MeshStandardMaterial({
      color: PALETTE.vibrantTurquoise,
      emissive: PALETTE.vibrantTurquoise,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });

    // 1. Sculpted Aerodynamic Main Chassis (Extruded Wedge Profile)
    const bodyShape = new THREE.Shape();
    // Profile in (z_length, y_height): front nose at -2.25, rear deck at +2.1
    bodyShape.moveTo(-2.22, 0.32);
    bodyShape.lineTo(-1.88, 0.58);
    bodyShape.quadraticCurveTo(-1.25, 0.72, -0.78, 0.76);
    bodyShape.lineTo(-0.15, 1.14); // windshield slope
    bodyShape.quadraticCurveTo(0.45, 1.22, 1.15, 1.06); // sleek fastback roofline
    bodyShape.lineTo(1.98, 0.84); // rear deck
    bodyShape.lineTo(2.14, 0.58);
    bodyShape.lineTo(2.04, 0.28);
    bodyShape.lineTo(-2.06, 0.24);
    bodyShape.closePath();

    const mainExtrude = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.66,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.1,
      bevelSegments: 3,
      curveSegments: 10,
    });
    // Rotate so profile X -> local Z, extrusion depth -> local X centered at 0
    mainExtrude.rotateY(-Math.PI / 2);
    mainExtrude.translate(0.83, 0, 0);
    mainExtrude.computeVertexNormals();

    const mainBody = new THREE.Mesh(mainExtrude, paintMat);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.chassisPivot.add(mainBody);

    // 2. Muscular Sculpted Fender Haunches (Left & Right)
    const fenderShape = new THREE.Shape();
    fenderShape.moveTo(-2.05, 0.34);
    fenderShape.quadraticCurveTo(-1.35, 0.84, -0.72, 0.72);
    fenderShape.lineTo(0.75, 0.74);
    fenderShape.quadraticCurveTo(1.42, 0.94, 2.02, 0.68);
    fenderShape.lineTo(1.95, 0.32);
    fenderShape.lineTo(-1.95, 0.28);
    fenderShape.closePath();

    const fenderGeo = new THREE.ExtrudeGeometry(fenderShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    fenderGeo.rotateY(-Math.PI / 2);

    for (const side of [-1, 1]) {
      const fender = new THREE.Mesh(fenderGeo, paintMat);
      fender.position.set(side * 0.84 + 0.13, 0.02, 0);
      fender.castShadow = true;
      this.chassisPivot.add(fender);

      // Side aerodynamic air intake duct & door accent blade
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 1.35), carbonMat);
      intake.position.set(side * 0.96, 0.46, 0.18);
      this.chassisPivot.add(intake);

      const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 1.55), this.accentTrimMat);
      sideStrip.position.set(side * 1.04, 0.34, 0.08);
      this.chassisPivot.add(sideStrip);

      // Sleek sculpted wing mirror
      const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.08), carbonMat);
      mirrorStem.position.set(side * 0.96, 0.84, -0.52);
      this.chassisPivot.add(mirrorStem);

      const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.18), paintMat);
      mirrorCap.position.set(side * 1.07, 0.88, -0.49);
      mirrorCap.rotation.y = side * -0.22;
      this.chassisPivot.add(mirrorCap);
    }

    // 3. Wrap-around Dark Tinted Cockpit Canopy
    const canopyShape = new THREE.Shape();
    canopyShape.moveTo(-0.82, 0.72);
    canopyShape.quadraticCurveTo(-0.24, 1.24, 0.42, 1.23);
    canopyShape.quadraticCurveTo(1.06, 1.18, 1.48, 0.88);
    canopyShape.lineTo(1.22, 0.72);
    canopyShape.closePath();

    const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
      depth: 1.24,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    canopyGeo.rotateY(-Math.PI / 2);
    canopyGeo.translate(0.62, 0.02, 0);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    this.chassisPivot.add(canopy);

    // Sculpted Hood Center Spine & Vent
    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.92), secondaryBodyMat);
    hoodVent.position.set(0, 0.67, -1.35);
    hoodVent.rotation.x = 0.14;
    this.chassisPivot.add(hoodVent);

    // 4. Front Splitter, Grille & Twin Angular LED Headlights
    const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 0.48), carbonMat);
    frontSplitter.position.set(0, 0.24, -2.14);
    this.chassisPivot.add(frontSplitter);

    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.04, 0.08), this.accentTrimMat);
    frontTrim.position.set(0, 0.27, -2.36);
    this.chassisPivot.add(frontTrim);

    for (const side of [-1, 1]) {
      const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.085, 0.24), headlightMat);
      headlight.position.set(side * 0.68, 0.52, -2.12);
      headlight.rotation.y = side * 0.28;
      headlight.rotation.z = side * -0.14;
      this.chassisPivot.add(headlight);
    }

    // 5. Rear Bumper, Aggressive Diffuser Fins & Full-Width LED Taillight Bar
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.34, 0.32), secondaryBodyMat);
    rearBumper.position.set(0, 0.42, 2.08);
    this.chassisPivot.add(rearBumper);

    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.36), carbonMat);
      fin.position.set(i * 0.34, 0.27, 2.12);
      this.chassisPivot.add(fin);
    }

    const tailLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 0.09), this.brakeLightMat);
    tailLightBar.position.set(0, 0.68, 2.18);
    this.chassisPivot.add(tailLightBar);

    for (const side of [-1, 1]) {
      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.12), this.brakeLightMat);
      tailWing.position.set(side * 0.82, 0.68, 2.15);
      tailWing.rotation.z = side * 0.3;
      this.chassisPivot.add(tailWing);
    }

    // Base low-profile lip spoiler
    const baseSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.34), carbonMat);
    baseSpoiler.position.set(0, 0.94, 1.98);
    baseSpoiler.rotation.x = 0.12;
    this.chassisPivot.add(baseSpoiler);

    // 6. Four Detailed Wheels (Rubber Tire + 5-Spoke Alloy Rim + Glowing Ring + Brake Caliper)
    this.buildWheels(carbonMat);

    // 7. Twin Articulated Rear Rocket Boosters + Custom Shader Flame Plumes
    this.buildRocketBoosters(secondaryBodyMat, carbonMat);

    // 8. Neon Underglow Plane (soft radial sprite illuminating road beneath car)
    this.underglowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.electricCyan,
      map: glowTexture,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.underglowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.4), this.underglowMat);
    this.underglowMesh.rotation.x = -Math.PI / 2;
    this.underglowMesh.position.set(0, 0.05, 0);
    this.root.add(this.underglowMesh);

    // Dynamic rear booster glow light illuminating the track behind the car
    this.boostPointLight = new THREE.PointLight(PALETTE.electricCyan, 3.2, 16, 1.6);
    this.boostPointLight.position.set(0, 1.05, 3.0);
    this.chassisPivot.add(this.boostPointLight);

    // 9. Visual Upgrade Milestone Attachments (Tiers 2, 3, 4)
    this.buildUpgradeMilestones(paintMat, carbonMat);
    this.applyVisualTier(1);
  }

  private buildWheels(carbonMat: THREE.Material): void {
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x10131a,
      roughness: 0.84,
      metalness: 0.08,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xd0dced,
      metalness: 0.9,
      roughness: 0.2,
    });
    const caliperMat = new THREE.MeshStandardMaterial({
      color: PALETTE.warmOrange,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.35,
    });

    const wheelPositions: Array<{ x: number; y: number; z: number; front: boolean; side: number }> = [
      { x: -0.98, y: 0.4, z: -1.36, front: true, side: -1 },
      { x: 0.98, y: 0.4, z: -1.36, front: true, side: 1 },
      { x: -1.01, y: 0.43, z: 1.32, front: false, side: -1 },
      { x: 1.01, y: 0.43, z: 1.32, front: false, side: 1 },
    ];

    for (const wp of wheelPositions) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wp.x, wp.y, wp.z);
      this.root.add(steerPivot);
      if (wp.front) {
        this.frontSteerPivots.push(steerPivot);
      }

      // Non-spinning brake caliper
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), caliperMat);
      caliper.position.set(-wp.side * 0.04, 0.08, 0.14);
      steerPivot.add(caliper);

      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);
      this.wheelSpinners.push(spinGroup);

      const radius = wp.front ? 0.39 : 0.43;
      const width = wp.front ? 0.32 : 0.38;

      // Rubber tire cylinder + outer chamfered torus shoulder
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      spinGroup.add(tire);

      // Metallic rim barrel
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.02, 16),
        carbonMat
      );
      rim.rotation.z = Math.PI / 2;
      spinGroup.add(rim);

      // 5 metallic alloy spokes
      for (let s = 0; s < 5; s++) {
        const angle = (s / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, radius * 0.64, 0.07),
          alloyMat
        );
        spoke.position.set(wp.side * (width * 0.47), Math.cos(angle) * radius * 0.32, Math.sin(angle) * radius * 0.32);
        spoke.rotation.x = angle;
        spinGroup.add(spoke);
      }

      // Center hub cap
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, width + 0.05, 12), alloyMat);
      hub.rotation.z = Math.PI / 2;
      spinGroup.add(hub);

      // Glowing turquoise rim accent ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.66, 0.026, 8, 24),
        this.rimGlowMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.x = wp.side * (width * 0.49);
      spinGroup.add(ring);
    }
  }

  private buildRocketBoosters(bodyMat: THREE.Material, carbonMat: THREE.Material): void {
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x263859,
      metalness: 0.85,
      roughness: 0.25,
    });
    const nozzleMat = new THREE.MeshStandardMaterial({
      color: 0x181f2e,
      metalness: 0.92,
      roughness: 0.32,
    });
    const coreGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    });

    const flameMat = new THREE.ShaderMaterial({
      uniforms: this.flameUniforms,
      vertexShader: FLAME_VERTEX_SHADER,
      fragmentShader: FLAME_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.56, 0.95, 1.52);
      this.chassisPivot.add(pivot);
      this.boosterPivots.push(pivot);

      // Mounting pylon strut
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.55), carbonMat);
      strut.position.set(-side * 0.08, -0.16, 0.0);
      strut.rotation.z = side * 0.35;
      pivot.add(strut);

      // Cylindrical thruster main pod
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 1.18, 16), housingMat);
      pod.rotation.x = Math.PI / 2;
      pod.castShadow = true;
      pivot.add(pod);

      // Aerodynamic front intake cone
      const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.32, 16), bodyMat);
      intake.rotation.x = Math.PI / 2;
      intake.position.z = -0.74;
      pivot.add(intake);

      // Glowing plasma intake collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 8, 20), this.accentTrimMat);
      collar.position.z = -0.25;
      pivot.add(collar);

      // Flared exhaust nozzle bell
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.34, 16, 1, true), nozzleMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.z = 0.72;
      pivot.add(nozzle);

      // Glowing interior burner disc
      const burner = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), coreGlowMat);
      burner.position.z = 0.64;
      pivot.add(burner);

      // Nozzle exhaust particle anchor
      const anchor = new THREE.Object3D();
      anchor.position.set(0, 0, 0.88);
      pivot.add(anchor);
      this.nozzleAnchors.push(anchor);

      // Custom GLSL Flame Plume Cone (base at nozzle, tip pointing +Z backward)
      const flameGeo = new THREE.ConeGeometry(0.24, 1.65, 16, 10, true);
      flameGeo.translate(0, -0.825, 0); // Base at y=0, tip at y=-1.65
      flameGeo.rotateX(-Math.PI / 2); // Base at z=0, tip extends toward +Z
      const flameMesh = new THREE.Mesh(flameGeo, flameMat);
      flameMesh.position.z = 0.75;
      pivot.add(flameMesh);
      this.flameMeshes.push(flameMesh);
    }
  }

  private buildUpgradeMilestones(paintMat: THREE.Material, carbonMat: THREE.Material): void {
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldenYellow,
      emissive: PALETTE.warmOrange,
      emissiveIntensity: 0.75,
      metalness: 0.92,
      roughness: 0.18,
    });

    // TIER 2 (Car Lv 3+): Front aero canards + twin booster heat vents
    for (const side of [-1, 1]) {
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.42), this.accentTrimMat);
      canard.position.set(side * 1.06, 0.36, -1.94);
      canard.rotation.y = side * 0.25;
      canard.rotation.z = side * 0.2;
      this.tier2Group.add(canard);

      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 8, 18), this.accentTrimMat);
      shroud.position.set(side * 0.56, 0.95, 1.98);
      this.tier2Group.add(shroud);
    }
    this.chassisPivot.add(this.tier2Group);

    // TIER 3 (Car Lv 5+): Aggressive dual-plane GT wing + glowing hood flux vents
    for (const side of [-1, 1]) {
      const wingPylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.32), carbonMat);
      wingPylon.position.set(side * 0.72, 1.15, 1.88);
      this.tier3Group.add(wingPylon);

      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.56), paintMat);
      endplate.position.set(side * 1.12, 1.38, 1.96);
      this.tier3Group.add(endplate);

      const endGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.52), this.accentTrimMat);
      endGlow.position.set(side * 1.13, 1.5, 1.96);
      this.tier3Group.add(endGlow);
    }
    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.06, 0.42), carbonMat);
    upperBlade.position.set(0, 1.42, 1.96);
    upperBlade.rotation.x = 0.14;
    this.tier3Group.add(upperBlade);

    const hoodFlux = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.72), this.accentTrimMat);
    hoodFlux.position.set(0, 0.71, -1.32);
    hoodFlux.rotation.x = 0.14;
    this.tier3Group.add(hoodFlux);
    this.chassisPivot.add(this.tier3Group);

    // TIER 4 (Car Lv 7+): Golden anodized aero fins + plasma overdrive dorsal halo
    for (const side of [-1, 1]) {
      const sideFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.15), goldTrimMat);
      sideFin.position.set(side * 1.09, 0.56, 0.95);
      sideFin.rotation.z = side * -0.25;
      this.tier4Group.add(sideFin);

      const overdriveRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.032, 8, 22), goldTrimMat);
      overdriveRing.position.set(side * 0.56, 0.95, 1.42);
      this.tier4Group.add(overdriveRing);
    }
    const dorsalBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.05), goldTrimMat);
    dorsalBlade.position.set(0, 1.24, 1.15);
    this.tier4Group.add(dorsalBlade);
    this.chassisPivot.add(this.tier4Group);
  }

  /**
   * Apply visual upgrade milestones cleanly (only visible changes at milestone tiers).
   */
  applyVisualTier(tier: 1 | 2 | 3 | 4): void {
    this.currentTier = tier;
    this.tier2Group.visible = tier >= 2;
    this.tier3Group.visible = tier >= 3;
    this.tier4Group.visible = tier >= 4;

    if (tier >= 4) {
      this.accentTrimMat.color.setHex(PALETTE.goldenYellow);
      this.accentTrimMat.emissive.setHex(PALETTE.warmOrange);
      this.accentTrimMat.emissiveIntensity = 2.4;
      this.rimGlowMat.color.setHex(PALETTE.goldenYellow);
      this.rimGlowMat.emissive.setHex(PALETTE.goldenYellow);
      this.underglowMat.color.setHex(PALETTE.goldenYellow);
      this.underglowMat.opacity = 0.22;
    } else if (tier >= 3) {
      this.accentTrimMat.color.setHex(PALETTE.magentaAccent);
      this.accentTrimMat.emissive.setHex(PALETTE.magentaAccent);
      this.accentTrimMat.emissiveIntensity = 1.5;
      this.rimGlowMat.color.setHex(PALETTE.electricCyan);
      this.rimGlowMat.emissive.setHex(PALETTE.electricCyan);
      this.underglowMat.color.setHex(PALETTE.magentaAccent);
      this.underglowMat.opacity = 0.18;
    } else if (tier >= 2) {
      this.accentTrimMat.color.setHex(PALETTE.vibrantTurquoise);
      this.accentTrimMat.emissive.setHex(PALETTE.vibrantTurquoise);
      this.accentTrimMat.emissiveIntensity = 1.4;
      this.rimGlowMat.color.setHex(PALETTE.vibrantTurquoise);
      this.rimGlowMat.emissive.setHex(PALETTE.vibrantTurquoise);
      this.underglowMat.color.setHex(PALETTE.vibrantTurquoise);
      this.underglowMat.opacity = 0.16;
    } else {
      this.accentTrimMat.color.setHex(PALETTE.electricCyan);
      this.accentTrimMat.emissive.setHex(PALETTE.electricCyan);
      this.accentTrimMat.emissiveIntensity = 1.25;
      this.rimGlowMat.color.setHex(PALETTE.vibrantTurquoise);
      this.rimGlowMat.emissive.setHex(PALETTE.vibrantTurquoise);
      this.underglowMat.color.setHex(PALETTE.electricCyan);
      this.underglowMat.opacity = 0.13;
    }
  }

  /**
   * Update wheel spin, steering, suspension, chassis pitch/roll, lights, and rocket flames.
   */
  updateAnimation(anim: VehicleAnimationInput): void {
    // 1. Wheel spin & front steering
    for (const spinner of this.wheelSpinners) {
      spinner.rotation.x = -anim.wheelRotation;
    }
    for (const steerPivot of this.frontSteerPivots) {
      steerPivot.rotation.y = -anim.steerAngle * 0.42;
    }

    // 2. Suspension bob + landing compression + impact jitter
    const idleFloat = Math.sin(anim.time * 5.2) * 0.015;
    const speedVibration =
      anim.speedMps > 2 ? Math.sin(anim.time * 28.0) * 0.012 * Math.min(1, anim.speedMps / 35) : 0;
    const shakeX = anim.impactShake > 0.01 ? (Math.random() - 0.5) * 0.14 * anim.impactShake : 0;
    const shakeY = anim.impactShake > 0.01 ? (Math.random() - 0.5) * 0.1 * anim.impactShake : 0;

    this.chassisPivot.position.set(
      shakeX,
      idleFloat + speedVibration - anim.suspensionCompression * 0.16 + shakeY,
      0
    );
    this.chassisPivot.rotation.set(anim.pitchAngle, 0, anim.rollAngle);

    // 3. Articulated rocket boosters tilt outward slightly when firing
    const boosterSpread = anim.boostActive ? 0.09 : 0.0;
    this.boosterPivots[0].rotation.y = -boosterSpread;
    this.boosterPivots[1].rotation.y = boosterSpread;

    // 4. Brake lights & booster dynamic glow
    this.brakeLightMat.emissiveIntensity = 0.95 + anim.brakeLightIntensity * 1.9;

    const baseFlame = anim.speedMps > 1 ? 0.35 + Math.min(0.45, anim.speedMps / 55) : 0.22;
    const intensity = anim.boostActive ? 1.0 + this.currentTier * 0.12 : baseFlame;
    this.flameUniforms.uTime.value = anim.time;
    this.flameUniforms.uIntensity.value = intensity;
    this.flameUniforms.uBoost.value = anim.boostActive ? 1.0 : anim.boostIntensity;

    const flameLength = anim.boostActive
      ? 1.85 + Math.sin(anim.time * 44) * 0.18 + this.currentTier * 0.12
      : anim.speedMps > 1
        ? 0.58 + Math.min(0.45, anim.speedMps / 45)
        : 0.32;
    const flameRadius = anim.boostActive ? 1.28 : 0.78;

    for (const flame of this.flameMeshes) {
      flame.scale.set(flameRadius, flameRadius, flameLength);
    }

    this.boostPointLight.intensity = anim.boostActive ? 5.2 : 0.7 + Math.min(1.1, anim.speedMps / 24);
    this.boostPointLight.color.setHex(
      anim.boostActive ? PALETTE.warmOrange : PALETTE.electricCyan
    );
  }

  getNozzleWorldPositions(): THREE.Vector3[] {
    return this.nozzleAnchors.map((anchor) => {
      const out = new THREE.Vector3();
      anchor.getWorldPosition(out);
      return out;
    });
  }

  getBackwardWorldDirection(target = this.tempVec): THREE.Vector3 {
    target.set(0, 0, 1).applyQuaternion(this.root.quaternion).normalize();
    return target;
  }
}

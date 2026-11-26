import * as THREE from 'three';

export interface ProceduralTexturePack {
  trackDiffuse: THREE.CanvasTexture;
  trackEmissive: THREE.CanvasTexture;
  trackRoughness: THREE.CanvasTexture;
  rampEmissive: THREE.CanvasTexture;
  planetDiffuse: THREE.CanvasTexture;
  planetRing: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for procedural textures');
  }
  return [canvas, ctx];
}

function createTrackTextures(): {
  diffuse: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;

  // 1. Track Albedo (brushed metallic navy/slate deck with lane markings)
  const [diffCanvas, dCtx] = makeCanvas(w, h);
  const grad = dCtx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#0a162c');
  grad.addColorStop(0.08, '#142646');
  grad.addColorStop(0.5, '#192a4a');
  grad.addColorStop(0.92, '#142646');
  grad.addColorStop(1, '#0a162c');
  dCtx.fillStyle = grad;
  dCtx.fillRect(0, 0, w, h);

  // Subtle metallic panel seams & micro brushed lines
  dCtx.strokeStyle = 'rgba(130, 195, 255, 0.11)';
  dCtx.lineWidth = 2;
  for (let y = 0; y < h; y += 64) {
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.lineTo(w, y);
    dCtx.stroke();
  }
  dCtx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  dCtx.lineWidth = 3;
  dCtx.beginPath();
  dCtx.moveTo(w * 0.22, 0);
  dCtx.lineTo(w * 0.22, h);
  dCtx.moveTo(w * 0.78, 0);
  dCtx.lineTo(w * 0.78, h);
  dCtx.stroke();

  // Center brushed carbon weave texture
  dCtx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 0; y < h; y += 16) {
    for (let x = 64; x < w - 64; x += 16) {
      if (((x + y) / 16) % 2 === 0) {
        dCtx.fillRect(x, y, 8, 8);
      }
    }
  }

  // Edge shoulder trim bands
  dCtx.fillStyle = '#0e8fb8';
  dCtx.fillRect(14, 0, 14, h);
  dCtx.fillRect(w - 28, 0, 14, h);

  // Subtle center lane paint
  dCtx.fillStyle = 'rgba(20, 241, 198, 0.65)';
  for (let y = 24; y < h; y += 128) {
    dCtx.fillRect(w * 0.5 - 5, y, 10, 66);
  }

  // Subtle forward chevrons down the center
  dCtx.strokeStyle = 'rgba(0, 229, 255, 0.26)';
  dCtx.lineWidth = 6;
  for (let y = 96; y < h; y += 256) {
    dCtx.beginPath();
    dCtx.moveTo(w * 0.34, y + 36);
    dCtx.lineTo(w * 0.5, y);
    dCtx.lineTo(w * 0.66, y + 36);
    dCtx.stroke();
  }

  // 2. Track Emissive (glowing cyan edges + dashed center + faint lane strips)
  const [emCanvas, eCtx] = makeCanvas(w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Bright cyan edge light rails
  const leftGlow = eCtx.createLinearGradient(0, 0, 44, 0);
  leftGlow.addColorStop(0, '#000000');
  leftGlow.addColorStop(0.45, '#00e5ff');
  leftGlow.addColorStop(0.65, '#9ff7ff');
  leftGlow.addColorStop(1, '#000000');
  eCtx.fillStyle = leftGlow;
  eCtx.fillRect(0, 0, 44, h);

  const rightGlow = eCtx.createLinearGradient(w - 44, 0, w, 0);
  rightGlow.addColorStop(0, '#000000');
  rightGlow.addColorStop(0.35, '#9ff7ff');
  rightGlow.addColorStop(0.55, '#00e5ff');
  rightGlow.addColorStop(1, '#000000');
  eCtx.fillStyle = rightGlow;
  eCtx.fillRect(w - 44, 0, 44, h);

  // Dashed turquoise centerline glow
  eCtx.fillStyle = '#14f1c6';
  for (let y = 24; y < h; y += 128) {
    eCtx.fillRect(w * 0.5 - 4, y, 8, 66);
  }

  // Secondary warm amber accents on outer dividers
  eCtx.fillStyle = '#ff9d2e';
  for (let y = 0; y < h; y += 128) {
    eCtx.fillRect(w * 0.22 - 2, y + 12, 4, 22);
    eCtx.fillRect(w * 0.78 - 2, y + 12, 4, 22);
  }

  // 3. Track Roughness (polished reflective metallic panels, rougher edges)
  const [roughCanvas, rCtx] = makeCanvas(w, h);
  rCtx.fillStyle = '#555555';
  rCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#363636';
  rCtx.fillRect(56, 0, w - 112, h);
  rCtx.strokeStyle = '#888888';
  rCtx.lineWidth = 3;
  for (let y = 0; y < h; y += 64) {
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(w, y);
    rCtx.stroke();
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  };

  return {
    diffuse: configure(diffCanvas, true),
    emissive: configure(emCanvas, true),
    roughness: configure(roughCanvas, false),
  };
}

function createRampEmissiveTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#090313';
  ctx.fillRect(0, 0, 256, 256);

  // Vibrant magenta/orange boost chevrons pointing forward
  for (let y = 16; y < 256; y += 84) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 54);
    grad.addColorStop(0, '#ffcf33');
    grad.addColorStop(0.5, '#ff7a1a');
    grad.addColorStop(1, '#ff2a85');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(34, y + 52);
    ctx.lineTo(128, y + 6);
    ctx.lineTo(222, y + 52);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);

  // Layered alien gas/ocean giant atmospheric bands
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#0a1d4a');
  baseGrad.addColorStop(0.18, '#133d73');
  baseGrad.addColorStop(0.34, '#14879e');
  baseGrad.addColorStop(0.48, '#0c2c5e');
  baseGrad.addColorStop(0.62, '#23768f');
  baseGrad.addColorStop(0.78, '#662869');
  baseGrad.addColorStop(0.92, '#1d1c4d');
  baseGrad.addColorStop(1, '#090e29');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Swirling atmospheric streaks & luminous turquoise/amber bands
  const bands = [
    { y: 55, amp: 10, color: 'rgba(20, 241, 198, 0.28)', width: 16 },
    { y: 92, amp: 14, color: 'rgba(255, 138, 51, 0.25)', width: 12 },
    { y: 128, amp: 9, color: 'rgba(0, 229, 255, 0.30)', width: 18 },
    { y: 165, amp: 13, color: 'rgba(255, 42, 133, 0.26)', width: 14 },
    { y: 205, amp: 8, color: 'rgba(255, 207, 51, 0.22)', width: 10 },
  ];

  for (const band of bands) {
    ctx.strokeStyle = band.color;
    ctx.lineWidth = band.width;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y =
        band.y +
        Math.sin((x / w) * Math.PI * 4) * band.amp +
        Math.cos((x / w) * Math.PI * 8) * (band.amp * 0.35);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Luminous cyclone eye
  const eyeGrad = ctx.createRadialGradient(210, 118, 4, 210, 118, 34);
  eyeGrad.addColorStop(0, 'rgba(255, 232, 160, 0.72)');
  eyeGrad.addColorStop(0.45, 'rgba(255, 122, 26, 0.45)');
  eyeGrad.addColorStop(1, 'rgba(255, 122, 26, 0)');
  ctx.fillStyle = eyeGrad;
  ctx.beginPath();
  ctx.ellipse(210, 118, 42, 20, -0.15, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 32);
  ctx.clearRect(0, 0, 512, 32);

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, 'rgba(0, 229, 255, 0)');
  grad.addColorStop(0.14, 'rgba(0, 229, 255, 0.42)');
  grad.addColorStop(0.28, 'rgba(20, 241, 198, 0.65)');
  grad.addColorStop(0.42, 'rgba(255, 207, 51, 0.16)');
  grad.addColorStop(0.52, 'rgba(255, 207, 51, 0.55)');
  grad.addColorStop(0.65, 'rgba(255, 122, 26, 0.40)');
  grad.addColorStop(0.78, 'rgba(255, 42, 133, 0.35)');
  grad.addColorStop(0.92, 'rgba(0, 229, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(0, 229, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 32);

  // Fine dark orbital gaps
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillRect(195, 0, 12, 32);
  ctx.fillRect(348, 0, 8, 32);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.25, 'rgba(210, 250, 255, 0.85)');
  grad.addColorStop(0.58, 'rgba(80, 220, 255, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTexturePack(): ProceduralTexturePack {
  const track = createTrackTextures();
  const rampEmissive = createRampEmissiveTexture();
  const planetDiffuse = createPlanetTexture();
  const planetRing = createPlanetRingTexture();
  const glowSprite = createGlowSpriteTexture();

  return {
    trackDiffuse: track.diffuse,
    trackEmissive: track.emissive,
    trackRoughness: track.roughness,
    rampEmissive,
    planetDiffuse,
    planetRing,
    glowSprite,
    dispose() {
      track.diffuse.dispose();
      track.emissive.dispose();
      track.roughness.dispose();
      rampEmissive.dispose();
      planetDiffuse.dispose();
      planetRing.dispose();
      glowSprite.dispose();
    },
  };
}

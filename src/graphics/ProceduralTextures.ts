import * as THREE from 'three';

export interface ProceduralTexturePack {
  trackDiffuse: THREE.CanvasTexture;
  trackEmissive: THREE.CanvasTexture;
  trackRoughness: THREE.CanvasTexture;
  rampDiffuse: THREE.CanvasTexture;
  grassDiffuse: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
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

  // 1. Sunlit scenic highway asphalt with cheerful red/white racing curbs & lush grass shoulders
  const [diffCanvas, dCtx] = makeCanvas(w, h);
  const roadGrad = dCtx.createLinearGradient(0, 0, w, 0);
  roadGrad.addColorStop(0.0, '#4caf50');
  roadGrad.addColorStop(0.06, '#5ec458');
  roadGrad.addColorStop(0.08, '#454c57');
  roadGrad.addColorStop(0.5, '#4f5764');
  roadGrad.addColorStop(0.92, '#454c57');
  roadGrad.addColorStop(0.94, '#5ec458');
  roadGrad.addColorStop(1.0, '#4caf50');
  dCtx.fillStyle = roadGrad;
  dCtx.fillRect(0, 0, w, h);

  // Subtle warm sunlit asphalt micro-grain
  for (let i = 0; i < 1600; i++) {
    const gx = 44 + ((i * 73) % (w - 88));
    const gy = (i * 137) % h;
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 235, 0.045)' : 'rgba(20, 24, 32, 0.06)';
    dCtx.fillRect(gx, gy, 4, 4);
  }

  // Cheerful coral-red & warm-cream alternating racing rumble curbs on both edges
  const curbWidth = 20;
  const segmentH = 64;
  for (let y = 0; y < h; y += segmentH) {
    const isRed = (y / segmentH) % 2 === 0;
    dCtx.fillStyle = isRed ? '#ef5350' : '#fff8e7';
    dCtx.fillRect(30, y, curbWidth, segmentH);
    dCtx.fillRect(w - 30 - curbWidth, y, curbWidth, segmentH);
  }

  // Crisp warm-cream solid inner shoulder lines
  dCtx.fillStyle = '#fff9ec';
  dCtx.fillRect(58, 0, 8, h);
  dCtx.fillRect(w - 66, 0, 8, h);

  // Warm sunlit golden-amber dashed center stripe
  dCtx.fillStyle = '#ffd152';
  for (let y = 24; y < h; y += 128) {
    dCtx.fillRect(w * 0.5 - 6, y, 12, 68);
  }

  // Subtle cream lane guide dashes
  dCtx.fillStyle = 'rgba(255, 250, 236, 0.35)';
  for (let y = 40; y < h; y += 128) {
    dCtx.fillRect(w * 0.28 - 3, y, 6, 44);
    dCtx.fillRect(w * 0.72 - 3, y, 6, 44);
  }

  // 2. Very subtle warm road-stud emissive (keeps daylight natural & glare-free)
  const [emCanvas, eCtx] = makeCanvas(w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#554116';
  for (let y = 24; y < h; y += 128) {
    eCtx.fillRect(w * 0.5 - 4, y + 26, 8, 16);
  }

  // 3. Natural matte asphalt roughness
  const [roughCanvas, rCtx] = makeCanvas(w, h);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(58, 0, w - 116, h);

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

function createRampDiffuseTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Sunny warm gold & coral-orange boost chevrons
  for (let y = 16; y < 256; y += 84) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 56);
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(0.55, '#ff8f32');
    grad.addColorStop(1, '#f25244');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(32, y + 54);
    ctx.lineTo(128, y + 8);
    ctx.lineTo(224, y + 54);
    ctx.stroke();

    // Crisp cream inner highlight
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.65)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(52, y + 48);
    ctx.lineTo(128, y + 14);
    ctx.lineTo(204, y + 48);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5bb849';
  ctx.fillRect(0, 0, 256, 256);

  // Sun-dappled stylized meadow grass patches
  for (let i = 0; i < 380; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const r = 6 + (i % 14);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(134, 214, 78, 0.24)'
        : i % 3 === 1
          ? 'rgba(56, 148, 56, 0.20)'
          : 'rgba(176, 228, 92, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny cheerful sunlit wildflowers scattered across the meadow
  const flowerColors = ['#fff5cc', '#ffd152', '#ff8c7a', '#ffffff'];
  for (let i = 0; i < 42; i++) {
    const x = (i * 89 + 13) % 256;
    const y = (i * 131 + 29) % 256;
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 96);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 253, 240, 1)');
  grad.addColorStop(0.3, 'rgba(255, 224, 140, 0.85)');
  grad.addColorStop(0.65, 'rgba(255, 162, 72, 0.28)');
  grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowBlobTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(18, 28, 24, 0.62)');
  grad.addColorStop(0.55, 'rgba(18, 28, 24, 0.30)');
  grad.addColorStop(1, 'rgba(18, 28, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTexturePack(): ProceduralTexturePack {
  const track = createTrackTextures();
  const rampDiffuse = createRampDiffuseTexture();
  const grassDiffuse = createGrassTexture();
  const glowSprite = createGlowSpriteTexture();
  const shadowBlob = createShadowBlobTexture();

  return {
    trackDiffuse: track.diffuse,
    trackEmissive: track.emissive,
    trackRoughness: track.roughness,
    rampDiffuse,
    grassDiffuse,
    glowSprite,
    shadowBlob,
    dispose() {
      track.diffuse.dispose();
      track.emissive.dispose();
      track.roughness.dispose();
      rampDiffuse.dispose();
      grassDiffuse.dispose();
      glowSprite.dispose();
      shadowBlob.dispose();
    },
  };
}

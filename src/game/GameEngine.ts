import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioEngine } from '../audio/AudioEngine';
import {
  calculateRunRewards,
  calculateUpgradeCost,
  computeVehicleStats,
  UPGRADE_CONFIGS,
  type UpgradeId,
  type VehicleStats,
} from '../config/economy';
import {
  GRAPHICS_PRESETS,
  PALETTE,
  PHYSICS_CONFIG,
  type GraphicsQuality,
} from '../config/gameplay';
import { EnvironmentBuilder } from '../graphics/EnvironmentBuilder';
import { LevelBuilder } from '../graphics/LevelBuilder';
import { ParticleSystem } from '../graphics/ParticleSystem';
import {
  createProceduralTexturePack,
  type ProceduralTexturePack,
} from '../graphics/ProceduralTextures';
import { SlingshotMesh } from '../graphics/SlingshotMesh';
import { VehicleMesh } from '../graphics/VehicleMesh';
import { TrackSpline } from '../level/TrackSpline';
import type { GameUIStore } from '../state/gameStore';
import { LocalStorageSaveAdapter, type SaveAdapter } from '../state/saveSystem';
import { CameraController } from './CameraController';
import { RunSimulation, type SimEvent } from './Simulation';
import {
  VALID_STATE_TRANSITIONS,
  type GameState,
  type RunEndReason,
  type SaveDataV1,
} from './types';

/**
 * Master runtime engine orchestrating WebGL 2 rendering, post-processing,
 * explicit state machine transitions, deterministic physics, audio, and persistence.
 */
export class GameEngine {
  private readonly container: HTMLElement;
  private readonly store: GameUIStore;
  private readonly saveAdapter: SaveAdapter;
  private readonly audio = new AudioEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private keyLight!: THREE.DirectionalLight;
  private pmremEnvTex: THREE.Texture | null = null;
  private textures!: ProceduralTexturePack;

  private spline!: TrackSpline;
  private cameraController!: CameraController;
  private environment!: EnvironmentBuilder;
  private levelBuilder!: LevelBuilder;
  private vehicle!: VehicleMesh;
  private slingshot!: SlingshotMesh;
  private particles!: ParticleSystem;
  private simulation!: RunSimulation;

  private state: GameState = 'BOOT';
  private saveData: SaveDataV1;
  private stats: VehicleStats;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private accumulator = 0;
  private hudPublishTimer = 0;
  private preRunTimer = 0;
  private lastCountdownStep = -1;
  private launchTimer = 0;
  private launchStartDistance = 12;
  private finishCelebrationTimer = 0;

  // Explicit guards preventing duplicate runs or double-awarding rewards
  private runActiveGuard = false;
  private rewardAwardedForRun = false;

  // Input channels (combining touch buttons, touch drag, and keyboard cleanly)
  private keyLeft = false;
  private keyRight = false;
  private btnLeft = false;
  private btnRight = false;
  private dragSteer = 0;
  private disposed = false;

  private readonly basisMatrix = new THREE.Matrix4();
  private readonly carWorldPos = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    store: GameUIStore,
    saveAdapter: SaveAdapter = new LocalStorageSaveAdapter()
  ) {
    this.container = container;
    this.store = store;
    this.saveAdapter = saveAdapter;
    this.saveData = this.saveAdapter.load();
    this.stats = computeVehicleStats(
      this.saveData.slingshotLevel,
      this.saveData.carLevel,
      this.saveData.incomeLevel
    );
  }

  /**
   * BOOT state initialization sequence.
   */
  public boot(): void {
    try {
      this.store.setBootProgress(0.15, 'Initializing WebGL 2 Pipeline...');
      this.initRendererAndScene();

      this.store.setBootProgress(0.42, 'Generating PBR Textures & Cosmos...');
      this.textures = createProceduralTexturePack();
      this.spline = new TrackSpline();
      this.environment = new EnvironmentBuilder(this.textures);
      this.scene.add(this.environment.root);

      this.store.setBootProgress(0.7, 'Constructing Nebula Corridor...');
      this.levelBuilder = new LevelBuilder(this.spline, this.textures);
      this.scene.add(this.levelBuilder.root);

      this.slingshot = new SlingshotMesh(this.spline);
      this.scene.add(this.slingshot.root);

      this.vehicle = new VehicleMesh(this.textures.glowSprite);
      this.scene.add(this.vehicle.root);

      this.particles = new ParticleSystem(this.textures.glowSprite);
      this.scene.add(this.particles.points);

      this.store.setBootProgress(0.92, 'Loading Vehicle Telemetry...');
      this.simulation = new RunSimulation(this.spline, this.stats);

      this.audio.setMuted(this.saveData.settings.muted);
      this.applyGraphicsQuality(this.saveData.settings.graphicsQuality, false);
      this.syncVisualUpgrades();
      this.positionVehicleFromSimulation();

      this.store.setSave(this.saveData);
      this.store.setHud(this.simulation.toHudSnapshot());
      this.store.setBootProgress(1.0, 'Systems Ready');

      this.attachEvents();
      this.transitionTo('MAIN_MENU');

      this.lastFrameTime = performance.now();
      this.loop(this.lastFrameTime);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to initialize 3D WebGL 2 graphics context.';
      this.store.setError(msg);
    }
  }

  private initRendererAndScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.deepNavy);
    this.scene.fog = new THREE.FogExp2(0x060d22, 0.00145);

    // Subtle studio metallic environment reflections for clearcoated car paint & chrome
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.pmremEnvTex = envTarget.texture;
    this.scene.environment = this.pmremEnvTex;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();

    // Cinematic 3-point sci-fi lighting
    const hemiLight = new THREE.HemisphereLight(0x66c4ff, 0x10142e, 0.68);
    this.scene.add(hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
    this.keyLight.position.set(28, 42, 22);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 140;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(PALETTE.electricCyan, 0.95);
    rimLight.position.set(-25, 18, -32);
    this.scene.add(rimLight);

    this.cameraController = new CameraController(width / height);

    // Precision HDR bloom: threshold 1.18 ensures only glowing emissives bloom without hazing the sky/road
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.cameraController.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.36, 1.18);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  private transitionTo(next: GameState): boolean {
    if (this.state === next) return false;
    const allowed = VALID_STATE_TRANSITIONS[this.state];
    if (!allowed.includes(next)) {
      return false;
    }
    this.state = next;
    this.store.setState(next);
    return true;
  }

  // ==================== PUBLIC PLAYER ACTIONS ====================

  public startRun(): void {
    this.audio.unlock();
    // Prevent duplicate simultaneous runs
    if (
      this.runActiveGuard &&
      (this.state === 'PRE_RUN' || this.state === 'LAUNCHING' || this.state === 'RUNNING')
    ) {
      return;
    }
    if (
      this.state !== 'MAIN_MENU' &&
      this.state !== 'UPGRADING' &&
      this.state !== 'FINISHED' &&
      this.state !== 'PAUSED'
    ) {
      return;
    }

    this.runActiveGuard = true;
    this.rewardAwardedForRun = false;
    this.clearInputs();

    this.stats = computeVehicleStats(
      this.saveData.slingshotLevel,
      this.saveData.carLevel,
      this.saveData.incomeLevel
    );
    this.simulation.reset(this.stats);
    this.levelBuilder.resetRunEntities();
    this.particles.clear();
    this.positionVehicleFromSimulation();

    this.preRunTimer = 0;
    this.lastCountdownStep = -1;
    this.launchTimer = 0;
    this.launchStartDistance = this.simulation.state.distance;

    this.store.setLastRunSummary(null);
    this.store.setHud(this.simulation.toHudSnapshot(0, 0));
    this.transitionTo('PRE_RUN');
  }

  public openUpgradeGarage(focus: UpgradeId | null = null): void {
    this.audio.unlock();
    if (this.state === 'MAIN_MENU' || this.state === 'FINISHED') {
      if (this.state === 'FINISHED') {
        this.resetToLaunchDeckPreview();
      }
      this.transitionTo('UPGRADING');
      this.store.setFocusedUpgrade(focus);
    } else if (this.state === 'UPGRADING') {
      this.store.setFocusedUpgrade(focus);
    }
  }

  public returnToMainMenu(): void {
    this.audio.unlock();
    this.runActiveGuard = false;
    this.clearInputs();
    this.audio.updateContinuous(false, 0, false);
    this.resetToLaunchDeckPreview();
    this.transitionTo('MAIN_MENU');
  }

  public pauseRun(): void {
    if (this.state !== 'RUNNING') return;
    this.audio.updateContinuous(false, 0, false);
    this.clearInputs();
    this.transitionTo('PAUSED');
  }

  public resumeRun(): void {
    if (this.state !== 'PAUSED') return;
    this.audio.unlock();
    this.lastFrameTime = performance.now();
    this.transitionTo('RUNNING');
  }

  /**
   * Purchase an upgrade with strict atomic validation, zero negative balance risk,
   * immediate stat recalculation, live 3D visual milestone refresh, and save persistence.
   */
  public purchaseUpgrade(id: UpgradeId): boolean {
    this.audio.unlock();
    if (
      this.state !== 'MAIN_MENU' &&
      this.state !== 'UPGRADING' &&
      this.state !== 'FINISHED'
    ) {
      return false;
    }

    const cfg = UPGRADE_CONFIGS[id];
    const currentLevel = this.getUpgradeLevel(id);
    if (currentLevel >= cfg.maxLevel) {
      this.store.showToast(`${cfg.name} is at MAX level!`);
      return false;
    }

    const price = calculateUpgradeCost(id, currentLevel);
    if (this.saveData.cash < price) {
      return false;
    }

    // Deduct cash cleanly (never negative) and increment level by exactly 1
    const updated: SaveDataV1 = {
      ...this.saveData,
      cash: Math.max(0, this.saveData.cash - price),
      slingshotLevel: id === 'slingshot' ? currentLevel + 1 : this.saveData.slingshotLevel,
      carLevel: id === 'car' ? currentLevel + 1 : this.saveData.carLevel,
      incomeLevel: id === 'income' ? currentLevel + 1 : this.saveData.incomeLevel,
      updatedAt: Date.now(),
    };

    const prevCarTier = this.stats.carVisualTier;
    const prevSlingTier = this.stats.slingshotVisualTier;

    this.saveData = updated;
    this.stats = computeVehicleStats(
      updated.slingshotLevel,
      updated.carLevel,
      updated.incomeLevel
    );
    this.saveAdapter.save(updated);
    this.store.setSave(updated);

    // Focus camera on upgraded element if in garage
    if (this.state === 'UPGRADING') {
      this.store.setFocusedUpgrade(id);
    }

    // Refresh 3D car & slingshot visual upgrades + celebrate with particles & audio
    this.syncVisualUpgrades();
    this.audio.playUpgrade();

    const burstTarget =
      id === 'slingshot'
        ? {
            x: this.slingshot.root.position.x,
            y: this.slingshot.root.position.y + 3.0,
            z: this.slingshot.root.position.z,
          }
        : {
            x: this.carWorldPos.x,
            y: this.carWorldPos.y + 1.0,
            z: this.carWorldPos.z,
          };

    const burstColor =
      id === 'slingshot'
        ? PALETTE.electricCyan
        : id === 'car'
          ? PALETTE.warmOrange
          : PALETTE.goldenYellow;
    this.particles.emitBurst(burstTarget, 28, burstColor, 7.5, 0.75, -5);

    if (id === 'car' && this.stats.carVisualTier > prevCarTier) {
      this.store.showToast(`CAR TIER ${this.stats.carVisualTier} UNLOCKED!`, 2600);
    } else if (id === 'slingshot' && this.stats.slingshotVisualTier > prevSlingTier) {
      this.store.showToast(`SLINGSHOT TIER ${this.stats.slingshotVisualTier} UNLOCKED!`, 2600);
    }

    return true;
  }

  public toggleMute(): void {
    this.audio.unlock();
    const muted = !this.saveData.settings.muted;
    this.audio.setMuted(muted);
    this.saveData = {
      ...this.saveData,
      settings: { ...this.saveData.settings, muted },
      updatedAt: Date.now(),
    };
    this.saveAdapter.save(this.saveData);
    this.store.setSave(this.saveData);
  }

  public toggleGraphicsQuality(): void {
    const next: GraphicsQuality =
      this.saveData.settings.graphicsQuality === 'high' ? 'performance' : 'high';
    this.applyGraphicsQuality(next, true);
  }

  // ==================== INPUT HANDLERS ====================

  public setLeftButton(pressed: boolean): void {
    this.audio.unlock();
    this.btnLeft = pressed;
    this.syncSteerInput();
  }

  public setRightButton(pressed: boolean): void {
    this.audio.unlock();
    this.btnRight = pressed;
    this.syncSteerInput();
  }

  public setDragSteer(normalized: number): void {
    this.audio.unlock();
    this.dragSteer = Math.max(-1, Math.min(1, normalized));
    this.syncSteerInput();
  }

  public setBoostButton(pressed: boolean): void {
    this.audio.unlock();
    if (this.state === 'RUNNING') {
      this.simulation.setBoostInput(pressed);
    }
  }

  private syncSteerInput(): void {
    if (!this.simulation) return;
    let digital = 0;
    if (this.keyLeft || this.btnLeft) digital -= 1;
    if (this.keyRight || this.btnRight) digital += 1;
    const combined = digital !== 0 ? digital : this.dragSteer;
    this.simulation.setSteerInput(combined);
  }

  private clearInputs(): void {
    this.keyLeft = false;
    this.keyRight = false;
    this.btnLeft = false;
    this.btnRight = false;
    this.dragSteer = 0;
    if (this.simulation) {
      this.simulation.setSteerInput(0);
      this.simulation.setBoostInput(false);
    }
  }

  // ==================== INTERNAL GAME LOOP ====================

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(PHYSICS_CONFIG.maxFrameDt, Math.max(0.0001, rawDt));
    this.elapsedTime += dt;

    this.updateState(dt);
    this.renderFrame(dt);
  };

  private updateState(dt: number): void {
    if (this.state === 'PRE_RUN') {
      this.preRunTimer += dt;
      const progress = Math.min(1, this.preRunTimer / PHYSICS_CONFIG.preRunDuration);

      const step = Math.floor(progress * 3); // 0, 1, 2
      if (step !== this.lastCountdownStep && step < 3) {
        this.lastCountdownStep = step;
        this.audio.playCountdownTick(false);
      }

      // Pull the car slightly backward into the slingshot tension coils
      const pullback = Math.sin(progress * Math.PI * 0.5) * 4.5;
      this.simulation.state.distance = 12 - pullback;
      this.simulation.state.impactShake = progress * 0.25;
      this.positionVehicleFromSimulation();

      this.hudPublishTimer += dt;
      if (this.hudPublishTimer >= 0.04) {
        this.hudPublishTimer = 0;
        this.store.setHud(this.simulation.toHudSnapshot(progress, 0));
      }

      if (this.preRunTimer >= PHYSICS_CONFIG.preRunDuration) {
        this.launchStartDistance = this.simulation.state.distance;
        this.launchTimer = 0;
        this.audio.playCountdownTick(true);
        this.audio.playSlingshotLaunch();
        this.cameraController.addShake(0.65);
        this.particles.emitBurst(
          { x: this.carWorldPos.x, y: this.carWorldPos.y + 0.8, z: this.carWorldPos.z + 1.5 },
          36,
          PALETTE.electricCyan,
          12,
          0.6,
          -4
        );
        this.transitionTo('LAUNCHING');
      }
      return;
    }

    if (this.state === 'LAUNCHING') {
      this.launchTimer += dt;
      const t = Math.min(1, this.launchTimer / PHYSICS_CONFIG.launchDuration);
      // Explosive cubic ease-out launch down the slingshot rail
      const eased = 1 - Math.pow(1 - t, 3);
      this.simulation.state.distance =
        this.launchStartDistance + (24 - this.launchStartDistance) * eased;
      this.simulation.state.speed = this.stats.initialSpeed * (0.4 + 0.6 * eased);
      this.simulation.state.wheelRotation += (this.simulation.state.speed * dt) / 0.42;
      this.simulation.state.pitchAngle = -0.09 * (1 - t);
      this.positionVehicleFromSimulation();

      // Emit launch exhaust sparks
      const backDir = this.vehicle.getBackwardWorldDirection();
      for (const nozzlePos of this.vehicle.getNozzleWorldPositions()) {
        this.particles.emitExhaust(nozzlePos, backDir, true);
      }

      this.hudPublishTimer += dt;
      if (this.hudPublishTimer >= 0.04) {
        this.hudPublishTimer = 0;
        this.store.setHud(this.simulation.toHudSnapshot(1, t));
      }

      if (t >= 1) {
        this.simulation.applyLaunchImpulse();
        this.accumulator = 0;
        this.transitionTo('RUNNING');
      }
      return;
    }

    if (this.state === 'RUNNING') {
      this.accumulator += dt;
      let latestEvents: SimEvent[] = [];

      while (this.accumulator >= PHYSICS_CONFIG.fixedDt) {
        const stepEvents = this.simulation.step(PHYSICS_CONFIG.fixedDt);
        if (stepEvents.length > 0) {
          latestEvents = latestEvents.concat(stepEvents);
        }
        this.accumulator -= PHYSICS_CONFIG.fixedDt;
        if (this.simulation.state.endReason !== 'NONE') {
          break;
        }
      }

      this.positionVehicleFromSimulation();

      // Handle discrete simulation events
      for (const ev of latestEvents) {
        this.handleSimEvent(ev);
      }

      // Emit continuous thruster exhaust trail
      if (this.simulation.state.speed > 3) {
        const backDir = this.vehicle.getBackwardWorldDirection();
        for (const nozzlePos of this.vehicle.getNozzleWorldPositions()) {
          this.particles.emitExhaust(nozzlePos, backDir, this.simulation.state.boostActive);
        }
      }

      // Modulate continuous turbine & booster audio
      this.audio.updateContinuous(
        true,
        this.simulation.state.speed / Math.max(1, this.stats.maximumSpeed),
        this.simulation.state.boostActive
      );

      // Throttled HUD publication (~18 Hz) to avoid React per-frame overhead
      this.hudPublishTimer += dt;
      if (this.hudPublishTimer >= 0.055 || latestEvents.length > 0) {
        this.hudPublishTimer = 0;
        this.store.setHud(this.simulation.toHudSnapshot(1, 1));
      }
      return;
    }

    if (this.state === 'FINISHED') {
      this.audio.updateContinuous(false, 0, false);
      // Celebratory fireworks at Finish Portal
      if (this.simulation.state.endReason === 'FINISH_PORTAL') {
        this.finishCelebrationTimer += dt;
        if (this.finishCelebrationTimer > 0.35) {
          this.finishCelebrationTimer = 0;
          const colors = [
            PALETTE.goldenYellow,
            PALETTE.electricCyan,
            PALETTE.magentaAccent,
            PALETTE.vibrantTurquoise,
          ];
          const c = colors[Math.floor(Math.random() * colors.length)];
          this.particles.emitBurst(
            {
              x: this.carWorldPos.x + (Math.random() - 0.5) * 10,
              y: this.carWorldPos.y + 5 + Math.random() * 6,
              z: this.carWorldPos.z + (Math.random() - 0.5) * 6,
            },
            24,
            c,
            11,
            0.95,
            -7
          );
        }
      }
      return;
    }

    // MAIN_MENU / UPGRADING / PAUSED
    this.audio.updateContinuous(false, 0, false);
  }

  private handleSimEvent(ev: SimEvent): void {
    switch (ev.type) {
      case 'coin':
        if (ev.entityId) this.levelBuilder.hideCoin(ev.entityId);
        this.audio.playCoin(ev.combo ?? 1);
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 10, PALETTE.goldenYellow, 6.5, 0.42, -5);
        }
        break;

      case 'orb':
        if (ev.entityId) this.levelBuilder.hideOrb(ev.entityId);
        this.audio.playEnergyOrb();
        this.store.showToast('ROCKET CHARGE +50%', 1300);
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 20, PALETTE.electricCyan, 9, 0.55, -2);
        }
        break;

      case 'speedGate':
        this.audio.playSpeedGate();
        this.cameraController.addShake(0.32);
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 22, PALETTE.vibrantTurquoise, 11, 0.5, 0);
        }
        break;

      case 'rampLaunch':
        this.audio.playRampLaunch();
        this.cameraController.addShake(0.4);
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 24, PALETTE.magentaAccent, 10, 0.55, -4);
        }
        break;

      case 'landed':
        this.audio.playLanding(ev.intensity ?? 0.6);
        this.cameraController.addShake((ev.intensity ?? 0.6) * 0.72);
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 18, PALETTE.electricCyan, 8, 0.45, -10);
        }
        break;

      case 'obstacleHit':
        if (ev.entityId) this.levelBuilder.markObstacleHit(ev.entityId);
        this.audio.playObstacleHit();
        this.cameraController.addShake(0.95);
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 28, PALETTE.warmOrange, 12, 0.65, -12);
        }
        break;

      case 'railScrape':
        if (ev.worldPos) {
          this.particles.emitBurst(ev.worldPos, 6, PALETTE.goldenYellow, 6, 0.3, -8);
        }
        break;

      case 'sectionChanged':
        if (ev.sectionName) {
          this.store.showToast(ev.sectionName, 1750);
        }
        break;

      case 'runEnded':
        this.concludeRun(ev.endReason ?? 'FLUX_DEPLETED');
        break;
    }
  }

  /**
   * Conclude a run cleanly, calculating and awarding cash strictly ONCE.
   */
  private concludeRun(reason: RunEndReason): void {
    if (this.rewardAwardedForRun) return;
    this.rewardAwardedForRun = true;
    this.runActiveGuard = false;
    this.clearInputs();
    this.audio.updateContinuous(false, 0, false);

    const simState = this.simulation.state;
    const completedLevel = reason === 'FINISH_PORTAL';
    const distanceReached = Math.round(simState.distance);
    const previousBest = this.saveData.bestDistance;
    const isNewBest = distanceReached > previousBest;

    const rewards = calculateRunRewards(
      distanceReached,
      simState.coinsCollected,
      completedLevel,
      this.saveData.incomeLevel
    );

    const updatedSave: SaveDataV1 = {
      ...this.saveData,
      cash: this.saveData.cash + rewards.totalCash,
      bestDistance: Math.max(previousBest, distanceReached),
      totalRuns: this.saveData.totalRuns + 1,
      totalCoins: this.saveData.totalCoins + simState.coinsCollected,
      levelCompletedCount:
        this.saveData.levelCompletedCount + (completedLevel ? 1 : 0),
      updatedAt: Date.now(),
    };

    this.saveData = updatedSave;
    this.saveAdapter.save(updatedSave);
    this.store.setSave(updatedSave);
    this.store.setHud(this.simulation.toHudSnapshot(1, 1));
    this.store.setLastRunSummary({
      endReason: reason,
      isNewBest,
      previousBestDistance: previousBest,
      maxSpeedKmh: Math.round(simState.maxReachedSpeed * 3.6),
      orbsCollected: simState.orbsCollected,
      gatesPassed: simState.gatesPassed,
      runTime: simState.runTime,
      rewards,
    });

    if (completedLevel) {
      this.audio.playFinishVictory();
      this.finishCelebrationTimer = 0.25;
    } else if (reason === 'HULL_DESTROYED') {
      this.audio.playObstacleHit();
    }

    this.transitionTo('FINISHED');
  }

  private renderFrame(dt: number): void {
    const simState = this.simulation.state;
    const frame = this.spline.getFrameAtDistance(simState.distance);

    // Update vehicle visual animations
    this.vehicle.updateAnimation({
      speedMps: this.state === 'RUNNING' || this.state === 'LAUNCHING' ? simState.speed : 0,
      wheelRotation: simState.wheelRotation,
      steerAngle: simState.smoothedSteer,
      pitchAngle: simState.pitchAngle,
      rollAngle: simState.rollAngle,
      suspensionCompression: simState.suspensionCompression,
      boostActive:
        (this.state === 'RUNNING' && simState.boostActive) || this.state === 'LAUNCHING',
      boostIntensity: this.state === 'PRE_RUN' ? 0.55 : simState.boostActive ? 1.0 : 0.0,
      brakeLightIntensity: simState.brakeLightIntensity,
      impactShake: simState.impactShake,
      time: this.elapsedTime,
    });

    // Update Slingshot catapult tethers & charge rings
    const tetherActive =
      this.state === 'MAIN_MENU' ||
      this.state === 'UPGRADING' ||
      this.state === 'PRE_RUN' ||
      (this.state === 'LAUNCHING' && this.launchTimer < PHYSICS_CONFIG.launchDuration * 0.45);
    const chargeIntensity =
      this.state === 'PRE_RUN'
        ? Math.min(1, this.preRunTimer / PHYSICS_CONFIG.preRunDuration)
        : this.state === 'LAUNCHING'
          ? 1.0
          : 0.25;
    this.slingshot.update(this.elapsedTime, this.carWorldPos, tetherActive, chargeIntensity);

    // Update camera
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.cameraController.update({
      state: this.state,
      dt,
      time: this.elapsedTime,
      carPos: this.carWorldPos,
      frame,
      speedMps: simState.speed,
      maxSpeedMps: this.stats.maximumSpeed,
      boostActive: simState.boostActive,
      airborne: simState.airborne,
      lateralOffset: simState.lateralOffset,
      impactShake: simState.impactShake,
      launchProgress:
        this.state === 'LAUNCHING'
          ? Math.min(1, this.launchTimer / PHYSICS_CONFIG.launchDuration)
          : 0,
      focusedUpgrade: this.store.getSnapshot().focusedUpgrade,
      aspect: width / height,
    });

    // Keep directional shadow frustum tightly centered on the vehicle for crisp shadows across all 1,200m
    this.keyLight.position.set(
      this.carWorldPos.x + 22,
      this.carWorldPos.y + 36,
      this.carWorldPos.z + 18
    );
    this.keyLight.target.position.copy(this.carWorldPos);
    this.keyLight.target.updateMatrixWorld();

    // Update world animations & particles
    this.environment.update(this.elapsedTime, dt, this.cameraController.camera.position);
    this.levelBuilder.update(this.elapsedTime, dt);
    this.particles.update(dt);

    // Render with or without post-processing bloom depending on graphics preset
    const quality = GRAPHICS_PRESETS[this.saveData.settings.graphicsQuality];
    if (quality.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.cameraController.camera);
    }
  }

  private positionVehicleFromSimulation(): void {
    const s = this.simulation.state;
    const frame = this.spline.getFrameAtDistance(s.distance);
    const wp = this.spline.toWorldPosition(s.distance, s.lateralOffset, s.verticalOffset);
    this.carWorldPos.set(wp.x, wp.y, wp.z);
    this.vehicle.root.position.copy(this.carWorldPos);

    this.basisMatrix.makeBasis(
      new THREE.Vector3(frame.right.x, frame.right.y, frame.right.z),
      new THREE.Vector3(frame.up.x, frame.up.y, frame.up.z),
      new THREE.Vector3(-frame.tangent.x, -frame.tangent.y, -frame.tangent.z)
    );
    this.vehicle.root.setRotationFromMatrix(this.basisMatrix);
  }

  private resetToLaunchDeckPreview(): void {
    this.simulation.reset(this.stats);
    this.levelBuilder.resetRunEntities();
    this.particles.clear();
    this.positionVehicleFromSimulation();
    this.store.setHud(this.simulation.toHudSnapshot(0, 0));
  }

  private syncVisualUpgrades(): void {
    this.vehicle.applyVisualTier(this.stats.carVisualTier);
    this.slingshot.applyVisualTier(this.stats.slingshotVisualTier);
  }

  private applyGraphicsQuality(quality: GraphicsQuality, persist: boolean): void {
    const preset = GRAPHICS_PRESETS[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.shadowMap.enabled = preset.shadowsEnabled;
    this.keyLight.castShadow = preset.shadowsEnabled;
    if (this.particles) {
      this.particles.setDensityScale(preset.particleDensity);
    }
    this.handleResize();

    if (persist) {
      this.saveData = {
        ...this.saveData,
        settings: { ...this.saveData.settings, graphicsQuality: quality },
        updatedAt: Date.now(),
      };
      this.saveAdapter.save(this.saveData);
      this.store.setSave(this.saveData);
    }
  }

  private getUpgradeLevel(id: UpgradeId): number {
    if (id === 'slingshot') return this.saveData.slingshotLevel;
    if (id === 'car') return this.saveData.carLevel;
    return this.saveData.incomeLevel;
  }

  // ==================== WINDOW & KEYBOARD EVENTS ====================

  private handleResize = (): void => {
    if (!this.renderer || !this.cameraController) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.cameraController.resize(width / height);
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
    this.bloomPass?.resolution.set(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) return;
    this.audio.unlock();

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keyLeft = true;
      this.syncSteerInput();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keyRight = true;
      this.syncSteerInput();
    } else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.state === 'RUNNING') {
        e.preventDefault();
        this.simulation.setBoostInput(true);
      } else if (this.state === 'MAIN_MENU') {
        e.preventDefault();
        this.startRun();
      }
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.state === 'RUNNING') this.pauseRun();
      else if (this.state === 'PAUSED') this.resumeRun();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keyLeft = false;
      this.syncSteerInput();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keyRight = false;
      this.syncSteerInput();
    } else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.state === 'RUNNING') {
        this.simulation.setBoostInput(false);
      }
    }
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden && this.state === 'RUNNING') {
      this.pauseRun();
    }
  };

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.audio.dispose();
    this.textures?.dispose();
    this.particles?.dispose();
    this.pmremEnvTex?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

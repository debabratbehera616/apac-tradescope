import * as THREE from 'three';
import earthVertexShader from '@/webgl/earth/shaders/earth.vert.glsl?raw';
import earthFragmentShader from '@/webgl/earth/shaders/earth.frag.glsl?raw';
import atmosphereVertexShader from '@/webgl/earth/shaders/atmosphere.vert.glsl?raw';
import atmosphereFragmentShader from '@/webgl/earth/shaders/atmosphere.frag.glsl?raw';
import {
  QUALITY_PRESETS,
  loadEarthParticleGeometry,
  selectQualityPreset,
} from '@/webgl/earth/earthGeometry';
import {
  EarthInteractionController,
  IMPULSE_SLOTS,
} from '@/webgl/earth/interactionController';
import type {
  EarthFallbackCallback,
  EarthRecoveryCallback,
  EarthRuntimeStats,
  EarthScrollState,
  EarthStatusCallback,
  PointerFieldMode,
  QualityPreset,
  QualityTier,
} from '@/webgl/earth/types';

export interface ParticleEarthSceneOptions {
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  initialLonDeg?: number;
  initialLatDeg?: number;
  onStatus?: EarthStatusCallback;
  onFallback?: EarthFallbackCallback;
  onRecovery?: EarthRecoveryCallback;
  onModeChange?: (mode: PointerFieldMode) => void;
}

const GLOBE_RADIUS = 1.0;

export class ParticleEarthScene {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly onStatus: EarthStatusCallback | undefined;
  private readonly onFallback: EarthFallbackCallback | undefined;
  private readonly onRecovery: EarthRecoveryCallback | undefined;
  private readonly abortController = new AbortController();

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private scrollPivotGroup: THREE.Group | null = null;
  private globeGroup: THREE.Group | null = null;
  private earthPoints: THREE.Points | null = null;
  private earthGeometry: THREE.BufferGeometry | null = null;
  private earthMaterial: THREE.ShaderMaterial | null = null;
  private atmosphereGeometry: THREE.SphereGeometry | null = null;
  private atmosphereMaterial: THREE.ShaderMaterial | null = null;
  private interaction: EarthInteractionController | null = null;

  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private reducedMotionQuery: MediaQueryList | null = null;

  private preset: QualityPreset;
  private totalParticles = 0;
  private activeParticles = 0;
  private reducedMotion = false;
  private isVisibleInViewport = true;
  private isTabVisible = true;
  private isPageSuspended = false;
  private isContextLost = false;
  private isDisposed = false;
  private rafId: number | null = null;

  private lastTimestampMs = 0;
  private elapsedSeconds = 0;
  private frameCounter = 0;
  private frameAccumMs = 0;
  private currentFps = 0;
  private currentAvgFrameMs = 0;
  private baseCameraZ = 3.46;
  private scrollState: EarthScrollState = {
    progress: 0,
    cameraZOffset: 0,
    yawOffsetRad: 0,
    pitchOffsetRad: 0,
    dispersion: 0,
  };

  private readonly cameraPosLocal = new THREE.Vector3();
  private readonly invGlobeMatrix = new THREE.Matrix4();
  private readonly initialLonDeg: number;
  private readonly initialLatDeg: number;

  constructor(options: ParticleEarthSceneOptions) {
    this.container = options.container;
    this.canvas = options.canvas;
    this.onStatus = options.onStatus;
    this.onFallback = options.onFallback;
    this.onRecovery = options.onRecovery;
    this.initialLonDeg = options.initialLonDeg ?? 118.0;
    this.initialLatDeg = options.initialLatDeg ?? 14.0;
    this.preset = selectQualityPreset();
    this.interaction = new EarthInteractionController({
      canvas: this.canvas,
      globeRadius: GLOBE_RADIUS,
      ...(options.onModeChange ? { onModeChange: options.onModeChange } : {}),
    });
  }

  public async init(): Promise<void> {
    if (this.isDisposed) return;

    // Detect reduced motion preference
    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.reducedMotionQuery.matches;
    this.reducedMotionQuery.addEventListener('change', this.handleReducedMotionChange);

    // Probe WebGL availability cleanly before initializing Three.js
    if (!this.hasWebGLSupport()) {
      this.onFallback?.('WebGL rendering context is unavailable in this browser.');
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to initialize WebGLRenderer';
      this.onFallback?.(msg);
      return;
    }

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.canvas.addEventListener('pointerdown', this.handleCanvasPointerWake);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    this.camera.position.set(0, 0, this.baseCameraZ);

    this.scrollPivotGroup = new THREE.Group();
    this.scene.add(this.scrollPivotGroup);

    this.globeGroup = new THREE.Group();
    this.orientTowardCoordinates(this.initialLonDeg, this.initialLatDeg);
    this.scrollPivotGroup.add(this.globeGroup);
    this.interaction?.attachGlobe(this.globeGroup);

    // Load pre-baked Natural Earth 50m binary point cloud
    let loaded;
    try {
      loaded = await loadEarthParticleGeometry(this.abortController.signal);
    } catch (error) {
      if (this.isDisposed) return;
      const msg = error instanceof Error ? error.message : 'Failed to load Earth geometry';
      this.onFallback?.(msg);
      return;
    }

    if (this.isDisposed) {
      loaded.geometry.dispose();
      return;
    }

    this.earthGeometry = loaded.geometry;
    this.totalParticles = loaded.totalParticles;
    this.applyQualityPreset(this.preset);

    const impulsePosUniform = this.interaction?.impulsePositions ?? [];
    const impulseDirUniform = this.interaction?.impulseDirs ?? [];

    this.earthMaterial = new THREE.ShaderMaterial({
      vertexShader: earthVertexShader,
      fragmentShader: earthFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.getCappedDpr() },
        uBasePointSize: { value: 2.35 * this.preset.pointSizeScale },
        uRadius: { value: GLOBE_RADIUS },
        uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
        uCameraPosLocal: { value: new THREE.Vector3(0, 0, 3.35) },
        uHoverPoint: { value: new THREE.Vector3(0, 0, 1) },
        uHoverActive: { value: 0 },
        uHoverMode: { value: -1.0 },
        uImpulses: { value: impulsePosUniform.slice(0, IMPULSE_SLOTS) },
        uImpulseDirs: { value: impulseDirUniform.slice(0, IMPULSE_SLOTS) },
        uHighlightRegionId: { value: -1.0 },
        uScrollDispersion: { value: 0.0 },
      },
    });

    this.earthPoints = new THREE.Points(this.earthGeometry, this.earthMaterial);
    this.globeGroup.add(this.earthPoints);

    // Restrained Fresnel atmospheric rim shell
    this.atmosphereGeometry = new THREE.SphereGeometry(GLOBE_RADIUS * 1.018, 48, 48);
    this.atmosphereMaterial = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    });
    const atmosphereMesh = new THREE.Mesh(this.atmosphereGeometry, this.atmosphereMaterial);
    this.globeGroup.add(atmosphereMesh);

    this.setupObservers();
    this.handleResize();
    if (!this.isContextLost) {
      this.emitStatus();
      this.renderSingleFrame();
      this.startLoopIfActive();
    }
  }

  public setFieldMode(mode: PointerFieldMode): void {
    this.interaction?.setFieldMode(mode);
    if (this.earthMaterial) {
      this.earthMaterial.uniforms.uHoverMode!.value = mode === 'attract' ? 1.0 : -1.0;
    }
    this.emitStatus();
  }

  public setQualityTier(tier: QualityTier): void {
    this.preset = QUALITY_PRESETS[tier];
    this.applyQualityPreset(this.preset);
    this.handleResize();
    this.renderSingleFrame();
    this.emitStatus();
  }

  public setParticleCap(count: number): void {
    if (!this.earthGeometry) return;
    const clamped = Math.max(1000, Math.min(count, this.totalParticles));
    this.activeParticles = clamped;
    this.earthGeometry.setDrawRange(0, clamped);
    this.renderSingleFrame();
    this.emitStatus();
  }

  public setHighlightCountry(m49NumericCode: number | null): void {
    if (!this.earthMaterial) return;
    this.earthMaterial.uniforms.uHighlightRegionId!.value =
      m49NumericCode && m49NumericCode > 0 ? m49NumericCode : -1.0;
    this.renderSingleFrame();
  }

  public setScrollState(next: Partial<EarthScrollState>): void {
    this.scrollState = {
      progress: next.progress ?? this.scrollState.progress,
      cameraZOffset: next.cameraZOffset ?? this.scrollState.cameraZOffset,
      yawOffsetRad: next.yawOffsetRad ?? this.scrollState.yawOffsetRad,
      pitchOffsetRad: next.pitchOffsetRad ?? this.scrollState.pitchOffsetRad,
      dispersion: next.dispersion ?? this.scrollState.dispersion,
    };
    this.applyScrollTransforms();
    if (this.reducedMotion) {
      this.renderSingleFrame();
    }
  }

  public pause(): void {
    this.isPageSuspended = true;
    this.stopLoop();
  }

  public resume(reducedMotionOverride?: boolean): void {
    if (this.isDisposed) return;
    this.isPageSuspended = false;

    const currentReducedMotion =
      reducedMotionOverride ??
      this.reducedMotionQuery?.matches ??
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (currentReducedMotion !== this.reducedMotion) {
      this.reducedMotion = currentReducedMotion;
      if (this.earthMaterial) {
        this.earthMaterial.uniforms.uReducedMotion!.value = this.reducedMotion ? 1.0 : 0.0;
      }
      this.applyScrollTransforms();
    }

    if (!this.renderer || this.isContextLost) {
      return;
    }

    this.handleResize();
    this.emitStatus();
    this.renderSingleFrame();
    if (!this.reducedMotion) {
      this.startLoopIfActive();
    }
  }

  public get disposed(): boolean {
    return this.isDisposed;
  }

  private applyScrollTransforms(): void {
    if (this.scrollPivotGroup) {
      this.scrollPivotGroup.rotation.set(
        this.reducedMotion ? 0 : this.scrollState.pitchOffsetRad,
        this.reducedMotion ? 0 : this.scrollState.yawOffsetRad,
        0,
        'YXZ'
      );
    }
    if (this.camera) {
      this.camera.position.z =
        this.baseCameraZ + (this.reducedMotion ? 0 : this.scrollState.cameraZOffset);
    }
    if (this.earthMaterial) {
      this.earthMaterial.uniforms.uScrollDispersion!.value = this.reducedMotion
        ? 0
        : this.scrollState.dispersion;
    }
  }

  public resetOrientation(): void {
    if (!this.globeGroup) return;
    this.orientTowardCoordinates(this.initialLonDeg, this.initialLatDeg);
    this.renderSingleFrame();
  }

  public nudgeRotation(deltaYaw: number, deltaPitch: number): void {
    if (!this.globeGroup || !this.interaction) return;
    this.interaction.nudgeRotation(this.globeGroup, deltaYaw, deltaPitch);
    this.renderSingleFrame();
  }

  public getStats(): EarthRuntimeStats {
    return {
      tier: this.preset.tier,
      activeParticles: this.activeParticles,
      totalParticles: this.totalParticles,
      dpr: this.getCappedDpr(),
      fps: this.currentFps,
      avgFrameMs: this.currentAvgFrameMs,
      reducedMotion: this.reducedMotion,
      fieldMode: this.interaction?.getFieldMode() ?? 'repel',
    };
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.abortController.abort();
    this.stopLoop();

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.reducedMotionQuery?.removeEventListener('change', this.handleReducedMotionChange);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.canvas.removeEventListener('pointerdown', this.handleCanvasPointerWake);

    this.interaction?.dispose();
    this.earthGeometry?.dispose();
    this.earthMaterial?.dispose();
    this.atmosphereGeometry?.dispose();
    this.atmosphereMaterial?.dispose();
    this.renderer?.dispose();

    this.interaction = null;
    this.earthGeometry = null;
    this.earthMaterial = null;
    this.atmosphereGeometry = null;
    this.atmosphereMaterial = null;
    this.renderer = null;
  }

  private hasWebGLSupport(): boolean {
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        testCanvas.getContext('webgl2') ||
        testCanvas.getContext('webgl') ||
        testCanvas.getContext('experimental-webgl');
      return Boolean(gl);
    } catch {
      return false;
    }
  }

  private orientTowardCoordinates(lonDeg: number, latDeg: number): void {
    if (!this.globeGroup) return;
    const lonRad = THREE.MathUtils.degToRad(lonDeg);
    const latRad = THREE.MathUtils.degToRad(latDeg);

    const qYaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      -Math.PI / 2 - lonRad
    );
    const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), latRad);
    this.globeGroup.quaternion.copy(qPitch).multiply(qYaw).normalize();
  }

  private getCappedDpr(): number {
    return Math.min(window.devicePixelRatio || 1, this.preset.maxDpr);
  }

  private applyQualityPreset(preset: QualityPreset): void {
    if (this.earthGeometry && this.totalParticles > 0) {
      this.activeParticles = Math.min(preset.maxParticles, this.totalParticles);
      this.earthGeometry.setDrawRange(0, this.activeParticles);
    }
    if (this.earthMaterial) {
      this.earthMaterial.uniforms.uBasePointSize!.value = 2.35 * preset.pointSizeScale;
      this.earthMaterial.uniforms.uPixelRatio!.value = this.getCappedDpr();
    }
  }

  private setupObservers(): void {
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        this.isVisibleInViewport = entry ? entry.isIntersecting : true;
        if (this.isVisibleInViewport && this.isTabVisible) {
          this.startLoopIfActive();
        } else {
          this.stopLoop();
        }
      },
      { threshold: 0.02 }
    );
    this.intersectionObserver.observe(this.container);

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private readonly handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    const dpr = this.getCappedDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    this.camera.aspect = aspect;
    // Leave clean breathing room inside viewport frame on both landscape desktop and portrait mobile
    this.baseCameraZ = aspect < 1.0 ? 3.92 : 3.46;
    this.camera.position.z =
      this.baseCameraZ + (this.reducedMotion ? 0 : this.scrollState.cameraZOffset);
    this.camera.updateProjectionMatrix();

    if (this.earthMaterial) {
      this.earthMaterial.uniforms.uPixelRatio!.value = dpr;
    }
  };

  private readonly handleVisibilityChange = (): void => {
    this.isTabVisible = document.visibilityState === 'visible';
    if (this.isTabVisible && this.isVisibleInViewport) {
      this.lastTimestampMs = performance.now();
      this.startLoopIfActive();
    } else {
      this.stopLoop();
    }
  };

  private readonly handleReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    if (this.earthMaterial) {
      this.earthMaterial.uniforms.uReducedMotion!.value = this.reducedMotion ? 1.0 : 0.0;
    }
    this.applyScrollTransforms();
    this.emitStatus();
    this.renderSingleFrame();
    if (!this.reducedMotion) {
      this.startLoopIfActive();
    }
  };

  private readonly handleCanvasPointerWake = (): void => {
    if (this.reducedMotion) {
      this.startLoopIfActive();
    }
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.isContextLost = true;
    this.stopLoop();
    this.onFallback?.('WebGL graphics context was interrupted.');
  };

  private readonly handleContextRestored = (): void => {
    if (this.isDisposed) return;
    this.isContextLost = false;
    this.onRecovery?.();
    this.applyQualityPreset(this.preset);
    this.handleResize();
    this.emitStatus();
    this.renderSingleFrame();
    this.startLoopIfActive();
  };

  private startLoopIfActive(): void {
    if (this.isDisposed || this.isContextLost || this.isPageSuspended || this.rafId !== null) return;
    if (!this.isVisibleInViewport || !this.isTabVisible) return;
    this.lastTimestampMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly tick = (nowMs: number): void => {
    if (
      this.isDisposed ||
      this.isContextLost ||
      this.isPageSuspended ||
      !this.isVisibleInViewport ||
      !this.isTabVisible
    ) {
      this.rafId = null;
      return;
    }

    const dt = Math.max(0.001, (nowMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = nowMs;

    if (!this.reducedMotion) {
      this.elapsedSeconds += dt;
    }

    if (this.globeGroup && this.camera && this.interaction) {
      this.interaction.update(
        dt,
        this.elapsedSeconds,
        this.globeGroup,
        this.camera,
        this.reducedMotion
      );
    }

    this.renderSingleFrame();

    // Rolling 0.75s frame-time telemetry
    this.frameCounter++;
    this.frameAccumMs += dt * 1000;
    if (this.frameAccumMs >= 750) {
      this.currentAvgFrameMs = Number((this.frameAccumMs / this.frameCounter).toFixed(2));
      this.currentFps = Math.round((this.frameCounter * 1000) / this.frameAccumMs);
      this.frameCounter = 0;
      this.frameAccumMs = 0;
      this.emitStatus();
    }

    if (
      this.reducedMotion &&
      !this.interaction?.isUserDragging() &&
      !this.interaction?.hasActiveInertia()
    ) {
      this.rafId = null;
      return;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private renderSingleFrame(): void {
    if (
      this.isContextLost ||
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.globeGroup ||
      !this.earthMaterial
    ) {
      return;
    }

    this.globeGroup.updateMatrixWorld();
    this.invGlobeMatrix.copy(this.globeGroup.matrixWorld).invert();
    this.cameraPosLocal.copy(this.camera.position).applyMatrix4(this.invGlobeMatrix);

    const uniforms = this.earthMaterial.uniforms;
    uniforms.uTime!.value = this.elapsedSeconds;
    uniforms.uCameraPosLocal!.value.copy(this.cameraPosLocal);

    if (this.interaction) {
      uniforms.uHoverPoint!.value.copy(this.interaction.hoverPointLocal);
      uniforms.uHoverActive!.value = this.interaction.getHoverStrength();
      uniforms.uHoverMode!.value = this.interaction.getHoverModeSign();
    }

    this.renderer.render(this.scene, this.camera);
  }

  private emitStatus(): void {
    this.onStatus?.(this.getStats());
  }
}

import * as THREE from 'three';
import type { PointerFieldMode } from '@/webgl/earth/types';

export const IMPULSE_SLOTS = 12;

export interface InteractionControllerOptions {
  canvas: HTMLCanvasElement;
  globeRadius: number;
  onModeChange?: (mode: PointerFieldMode) => void;
}

export class EarthInteractionController {
  private readonly canvas: HTMLCanvasElement;
  private readonly globeRadius: number;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly unitSphere: THREE.Sphere;
  private readonly hitWorld = new THREE.Vector3();
  private readonly hitLocal = new THREE.Vector3();
  private readonly prevLocalHit = new THREE.Vector3();
  private readonly invMatrix = new THREE.Matrix4();
  private readonly axisY = new THREE.Vector3(0, 1, 0);
  private readonly axisX = new THREE.Vector3(1, 0, 0);
  private readonly deltaQuat = new THREE.Quaternion();
  private readonly onModeChange: ((mode: PointerFieldMode) => void) | undefined;

  private isDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private velYaw = 0;
  private velPitch = 0;

  private hoverTarget = 0;
  private hoverStrength = 0;
  private hasPrevLocalHit = false;
  private lastImpulseStamp = -10;
  private impulseWriteIndex = 0;

  private fieldMode: PointerFieldMode = 'repel';
  private altOverrideActive = false;

  public readonly hoverPointLocal = new THREE.Vector3(0, 0, 1);
  public readonly impulsePositions: THREE.Vector4[] = Array.from(
    { length: IMPULSE_SLOTS },
    () => new THREE.Vector4(0, 0, 1, -999)
  );
  public readonly impulseDirs: THREE.Vector4[] = Array.from(
    { length: IMPULSE_SLOTS },
    () => new THREE.Vector4(0, 0, 0, -1)
  );

  constructor(options: InteractionControllerOptions) {
    this.canvas = options.canvas;
    this.globeRadius = options.globeRadius;
    this.onModeChange = options.onModeChange;
    this.unitSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), options.globeRadius);
    this.bindEvents();
  }

  public setFieldMode(mode: PointerFieldMode): void {
    this.fieldMode = mode;
    this.onModeChange?.(mode);
  }

  public getFieldMode(): PointerFieldMode {
    return this.fieldMode;
  }

  public getHoverStrength(): number {
    return this.hoverStrength;
  }

  public getHoverModeSign(): number {
    const effective = this.altOverrideActive ? 'attract' : this.fieldMode;
    return effective === 'attract' ? 1.0 : -1.0;
  }

  public isUserDragging(): boolean {
    return this.isDragging;
  }

  public hasActiveInertia(): boolean {
    return this.velYaw * this.velYaw + this.velPitch * this.velPitch > 1e-7;
  }

  /**
   * Updates quaternion rotation (user drag + damped inertia + calm ambient spin)
   * and maps pointer coordinates into the globe's rotated local frame.
   */
  public update(
    dt: number,
    elapsedTime: number,
    globe: THREE.Object3D,
    camera: THREE.Camera,
    reducedMotion: boolean
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    if (!this.isDragging) {
      // Apply damped rotational inertia
      const speedSq = this.velYaw * this.velYaw + this.velPitch * this.velPitch;
      if (speedSq > 1e-7) {
        this.applyWorldRotation(globe, this.velYaw * clampedDt * 60, this.velPitch * clampedDt * 60);
        const decay = Math.exp(-3.6 * clampedDt);
        this.velYaw *= decay;
        this.velPitch *= decay;
      } else if (!reducedMotion) {
        // Subtle West-to-East Earth rotation
        this.deltaQuat.setFromAxisAngle(this.axisY, 0.042 * clampedDt);
        globe.quaternion.premultiply(this.deltaQuat);
        globe.quaternion.normalize();
      }
    }

    // Smooth pointer field ease-in / ease-out
    const hoverRate = this.hoverTarget > this.hoverStrength ? 10.0 : 5.5;
    this.hoverStrength += (this.hoverTarget - this.hoverStrength) * Math.min(1, hoverRate * clampedDt);

    if (this.hoverTarget > 0) {
      this.projectPointerToLocalGlobe(globe, camera, elapsedTime);
    }
  }

  public nudgeRotation(globe: THREE.Object3D, deltaYaw: number, deltaPitch: number): void {
    this.applyWorldRotation(globe, deltaYaw, deltaPitch);
  }

  public dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private applyWorldRotation(globe: THREE.Object3D, dYaw: number, dPitch: number): void {
    this.deltaQuat.setFromAxisAngle(this.axisY, dYaw);
    globe.quaternion.premultiply(this.deltaQuat);

    this.deltaQuat.setFromAxisAngle(this.axisX, dPitch);
    globe.quaternion.premultiply(this.deltaQuat);
    globe.quaternion.normalize();
  }

  private projectPointerToLocalGlobe(
    globe: THREE.Object3D,
    camera: THREE.Camera,
    elapsedTime: number
  ): void {
    globe.updateMatrixWorld();
    this.unitSphere.center.setFromMatrixPosition(globe.matrixWorld);
    this.unitSphere.radius = this.globeRadius;

    this.raycaster.setFromCamera(this.pointerNdc, camera);
    const hit = this.raycaster.ray.intersectSphere(this.unitSphere, this.hitWorld);

    if (!hit) {
      this.hoverTarget = 0;
      this.hasPrevLocalHit = false;
      return;
    }

    this.invMatrix.copy(globe.matrixWorld).invert();
    this.hitLocal.copy(hit).applyMatrix4(this.invMatrix).normalize();
    this.hoverPointLocal.copy(this.hitLocal);

    // Deposit damped harmonic spring impulse when pointer travels noticeably across surface
    if (this.hasPrevLocalHit) {
      const distMoved = this.hitLocal.distanceTo(this.prevLocalHit);
      if (distMoved > 0.022 && elapsedTime - this.lastImpulseStamp > 0.032) {
        const tangent = this.hitLocal.clone().sub(this.prevLocalHit).normalize();
        const slot = this.impulseWriteIndex;
        const impulsePos = this.impulsePositions[slot];
        const impulseDir = this.impulseDirs[slot];
        if (impulsePos && impulseDir) {
          impulsePos.set(this.hitLocal.x, this.hitLocal.y, this.hitLocal.z, elapsedTime);
          impulseDir.set(tangent.x, tangent.y, tangent.z, this.getHoverModeSign());
        }
        this.impulseWriteIndex = (slot + 1) % IMPULSE_SLOTS;
        this.lastImpulseStamp = elapsedTime;
        this.prevLocalHit.copy(this.hitLocal);
      }
    } else {
      this.prevLocalHit.copy(this.hitLocal);
      this.hasPrevLocalHit = true;
    }
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    this.isDragging = true;
    this.activePointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.velYaw = 0;
    this.velPitch = 0;
    this.updatePointerNdc(event.clientX, event.clientY);
    this.hoverTarget = 0;

    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    this.canvas.style.cursor = 'grabbing';
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.updatePointerNdc(event.clientX, event.clientY);
    this.hoverTarget = this.isDragging ? 0 : 1;
    this.altOverrideActive = event.altKey;

    if (!this.isDragging || this.activePointerId !== event.pointerId) {
      return;
    }

    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;

    const sensitivity = event.pointerType === 'touch' ? 0.0068 : 0.0046;
    const dYaw = dx * sensitivity;
    // Keep vertical scroll natural on touch devices while preserving full pitch on mouse/trackpad
    const dPitch = event.pointerType === 'touch' ? dy * sensitivity * 0.45 : dy * sensitivity;

    this.velYaw = this.velYaw * 0.45 + dYaw * 0.55;
    this.velPitch = this.velPitch * 0.45 + dPitch * 0.55;
    this.applyWorldRotation(this.pendingGlobeRef ?? new THREE.Object3D(), dYaw, dPitch);
  };

  private pendingGlobeRef: THREE.Object3D | null = null;

  public attachGlobe(globe: THREE.Object3D): void {
    this.pendingGlobeRef = globe;
  }

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
    this.hoverTarget = event.pointerType === 'mouse' ? 1 : 0;
    this.canvas.style.cursor = 'grab';

    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // No-op
    }
  };

  private readonly handlePointerLeave = (): void => {
    if (!this.isDragging) {
      this.hoverTarget = 0;
      this.hasPrevLocalHit = false;
    }
  };
}

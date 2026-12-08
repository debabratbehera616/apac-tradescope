import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { ParticleEarthScene } from '@/webgl/earth/ParticleEarthScene';
import type { EarthScrollState } from '@/webgl/earth/types';

export interface ScrollCoordinatorOptions {
  scene: ParticleEarthScene;
  stageTriggerEl: HTMLElement;
  searchSectionEl?: HTMLElement | null;
  pulseSectionEl?: HTMLElement | null;
  onPhaseChange?: (phaseLabel: string) => void;
}

export function initEarthScrollCoordinator(options: ScrollCoordinatorOptions): () => void {
  gsap.registerPlugin(ScrollTrigger);

  const { scene, stageTriggerEl, searchSectionEl, pulseSectionEl, onPhaseChange } = options;

  const state: EarthScrollState = {
    progress: 0,
    cameraZOffset: 0,
    yawOffsetRad: 0,
    pitchOffsetRad: 0,
    dispersion: 0,
  };

  const applyState = () => {
    scene.setScrollState(state);
    if (onPhaseChange) {
      if (state.progress < 0.2) {
        onPhaseChange('Western Pacific / Maritime Southeast Asia');
      } else if (state.progress < 0.72) {
        onPhaseChange('East & Southeast Asian Trade Rim');
      } else {
        onPhaseChange('Broader Indo-Pacific Overview');
      }
    }
  };

  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: stageTriggerEl,
        start: 'top top',
        end: () => {
          const anchor = pulseSectionEl ?? searchSectionEl ?? stageTriggerEl;
          const dist =
            anchor === stageTriggerEl
              ? stageTriggerEl.offsetHeight * 0.85
              : anchor.offsetTop - stageTriggerEl.offsetTop;
          return `+=${Math.max(480, dist)}`;
        },
        scrub: 0.55,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          state.progress = self.progress;
          applyState();
        },
      },
    });

    // Phase 1 (Hero -> Trade Search): gently tighten focal zoom and shift toward East/SE Asia rim
    tl.to(state, {
      cameraZOffset: -0.26,
      yawOffsetRad: 0.24,
      pitchOffsetRad: 0.08,
      dispersion: 0.25,
      duration: 0.55,
      onUpdate: applyState,
    });

    // Phase 2 (Trade Search -> Regional Pulse): widen toward Pacific rim with crisp strata lift
    tl.to(state, {
      cameraZOffset: 0.22,
      yawOffsetRad: -0.18,
      pitchOffsetRad: -0.05,
      dispersion: 0.85,
      duration: 0.45,
      onUpdate: applyState,
    });

    return () => {
      tl.kill();
    };
  });

  mm.add('(prefers-reduced-motion: reduce)', () => {
    scene.setScrollState({
      progress: 0,
      cameraZOffset: 0,
      yawOffsetRad: 0,
      pitchOffsetRad: 0,
      dispersion: 0,
    });
  });

  return () => {
    mm.revert();
  };
}

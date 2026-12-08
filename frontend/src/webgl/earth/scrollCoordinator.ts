import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { ParticleEarthScene } from '@/webgl/earth/ParticleEarthScene';
import type { EarthScrollState } from '@/webgl/earth/types';

export interface ScrollCoordinatorOptions {
  scene: ParticleEarthScene;
  stageTriggerEl: HTMLElement;
  earthStageEl?: HTMLElement | null;
  searchSectionEl?: HTMLElement | null;
  pulseSectionEl?: HTMLElement | null;
  onPhaseChange?: (phaseLabel: string) => void;
}

export interface EarthScrollCoordinatorHandle {
  destroy: () => void;
  reconcileReducedMotion: (reducedMotion: boolean) => boolean;
}

const INITIAL_PHASE_LABEL = 'Western Pacific / Maritime Southeast Asia';

export function initEarthScrollCoordinator(
  options: ScrollCoordinatorOptions
): EarthScrollCoordinatorHandle {
  gsap.registerPlugin(ScrollTrigger);

  const { scene, stageTriggerEl, earthStageEl, searchSectionEl, pulseSectionEl, onPhaseChange } =
    options;

  const state: EarthScrollState = {
    progress: 0,
    cameraZOffset: 0,
    yawOffsetRad: 0,
    pitchOffsetRad: 0,
    dispersion: 0,
  };

  let lastPhaseLabel = '';

  const applyState = () => {
    scene.setScrollState({
      progress: state.progress,
      cameraZOffset: state.cameraZOffset,
      yawOffsetRad: state.yawOffsetRad,
      pitchOffsetRad: state.pitchOffsetRad,
      dispersion: state.dispersion,
    });
    if (onPhaseChange) {
      let phaseLabel = 'Broader Indo-Pacific Overview';
      if (state.progress < 0.2) {
        phaseLabel = INITIAL_PHASE_LABEL;
      } else if (state.progress < 0.72) {
        phaseLabel = 'East & Southeast Asian Trade Rim';
      }
      if (phaseLabel !== lastPhaseLabel) {
        lastPhaseLabel = phaseLabel;
        onPhaseChange(phaseLabel);
      }
    }
  };

  const getTrackContext = () => {
    const stageEl = earthStageEl ?? document.getElementById('earth-stage');
    const stickyWrapper = stageEl?.parentElement ?? null;
    const trackEl = stickyWrapper?.parentElement ?? stageTriggerEl;
    return { stageEl, stickyWrapper, trackEl };
  };

  const computeScrollDistance = (): number => {
    const { stageEl, stickyWrapper, trackEl } = getTrackContext();

    if (stageEl && stickyWrapper && getComputedStyle(stickyWrapper).position === 'sticky') {
      const stickyTopPx = Number.parseFloat(getComputedStyle(stickyWrapper).top) || 0;
      const trackBottomOffset =
        trackEl === stageTriggerEl
          ? stageTriggerEl.offsetHeight
          : trackEl.offsetTop - stageTriggerEl.offsetTop + trackEl.offsetHeight;
      const unstickDist = trackBottomOffset - stickyTopPx - stageEl.offsetHeight;
      return Math.max(240, unstickDist - 32);
    }

    const anchor = pulseSectionEl ?? searchSectionEl ?? stageTriggerEl;
    const dist =
      anchor === stageTriggerEl
        ? stageTriggerEl.offsetHeight * 0.85
        : anchor.offsetTop - stageTriggerEl.offsetTop;
    return Math.max(240, dist);
  };

  const mm = gsap.matchMedia();
  let activeBranchReducedMotion: boolean | null = null;

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    activeBranchReducedMotion = false;
    const syncFromTimeline = () => {
      state.progress = tl.progress();
      applyState();
    };

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate: syncFromTimeline,
      scrollTrigger: {
        trigger: stageTriggerEl,
        start: 'top top',
        end: () => `+=${computeScrollDistance()}`,
        scrub: 0.55,
        invalidateOnRefresh: true,
        onRefresh: syncFromTimeline,
      },
    });

    // Phase 1 (Hero -> Trade Search): gently tighten focal zoom and shift toward East/SE Asia rim
    tl.to(state, {
      cameraZOffset: -0.26,
      yawOffsetRad: 0.24,
      pitchOffsetRad: 0.08,
      dispersion: 0.25,
      duration: 0.55,
    });

    // Phase 2 (Trade Search -> Regional Pulse): widen toward Pacific rim with crisp strata lift
    tl.to(state, {
      cameraZOffset: 0.22,
      yawOffsetRad: -0.18,
      pitchOffsetRad: -0.05,
      dispersion: 0.85,
      duration: 0.45,
    });

    const { trackEl, stageEl } = getTrackContext();
    let lastTrackHeight = trackEl.offsetHeight;
    let lastStageHeight = stageEl?.offsetHeight ?? 0;
    let refreshRafId: number | null = null;

    const resizeObserver = new ResizeObserver(() => {
      const nextTrackHeight = trackEl.offsetHeight;
      const nextStageHeight = stageEl?.offsetHeight ?? 0;
      if (
        Math.abs(nextTrackHeight - lastTrackHeight) <= 1 &&
        Math.abs(nextStageHeight - lastStageHeight) <= 1
      ) {
        return;
      }
      lastTrackHeight = nextTrackHeight;
      lastStageHeight = nextStageHeight;

      if (refreshRafId !== null) return;
      refreshRafId = requestAnimationFrame(() => {
        refreshRafId = null;
        ScrollTrigger.refresh();
      });
    });

    resizeObserver.observe(trackEl);
    if (stageEl && stageEl !== trackEl) {
      resizeObserver.observe(stageEl);
    }

    return () => {
      resizeObserver.disconnect();
      if (refreshRafId !== null) {
        cancelAnimationFrame(refreshRafId);
        refreshRafId = null;
      }
      tl.kill();
    };
  });

  mm.add('(prefers-reduced-motion: reduce)', () => {
    activeBranchReducedMotion = true;
    state.progress = 0;
    state.cameraZOffset = 0;
    state.yawOffsetRad = 0;
    state.pitchOffsetRad = 0;
    state.dispersion = 0;
    lastPhaseLabel = INITIAL_PHASE_LABEL;
    scene.setScrollState({
      progress: 0,
      cameraZOffset: 0,
      yawOffsetRad: 0,
      pitchOffsetRad: 0,
      dispersion: 0,
    });
    onPhaseChange?.(INITIAL_PHASE_LABEL);
  });

  return {
    destroy: () => {
      mm.revert();
    },
    reconcileReducedMotion: (currentReducedMotion: boolean): boolean => {
      if (activeBranchReducedMotion === currentReducedMotion) {
        return false;
      }
      gsap.matchMediaRefresh();
      ScrollTrigger.refresh();
      return true;
    },
  };
}

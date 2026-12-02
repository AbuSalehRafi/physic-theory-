import {
  SLIDES,
  SUMMARY_CARDS,
  SlideDefinition,
  TEAM_MEMBERS,
} from '../data/slides';
import {
  applyWorkToVelocity,
  calculateImpulseScenario,
  calculateKineticEnergy,
  calculateMomentum,
  calculateWork,
} from '../physics/mechanics';
import { AmbientLabSynth } from '../audio/ambientSynth';
import { PhysicsLabEngine } from '../scenes/labEngine';
import { SimulationState } from '../scenes/slideBuildersA';
import { renderImpulseGraph } from './impulseGraph';
import { VideoStudioController, mountVideoStudio } from './videoStudio';

const FLOATING_SYMBOLS = [
  { sym: 'F', top: '12%', left: '8%', delay: '0s', size: '1.5rem' },
  { sym: 'W', top: '22%', left: '88%', delay: '1.4s', size: '1.75rem' },
  { sym: 'KE', top: '68%', left: '92%', delay: '2.2s', size: '1.35rem' },
  { sym: 'p', top: '76%', left: '6%', delay: '0.8s', size: '1.6rem' },
  { sym: 'J', top: '15%', left: '54%', delay: '3.1s', size: '1.4rem' },
  { sym: 'Δp', top: '52%', left: '94%', delay: '1.9s', size: '1.3rem' },
  { sym: '∫', top: '34%', left: '4%', delay: '2.7s', size: '1.9rem' },
];

const ATOM_SVG = `
  <svg class="atom-spin w-9 h-9" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <ellipse cx="32" cy="32" rx="26" ry="10" stroke="currentColor" stroke-width="2" transform="rotate(0 32 32)" opacity="0.9"/>
    <ellipse cx="32" cy="32" rx="26" ry="10" stroke="currentColor" stroke-width="2" transform="rotate(60 32 32)" opacity="0.8"/>
    <ellipse cx="32" cy="32" rx="26" ry="10" stroke="currentColor" stroke-width="2" transform="rotate(120 32 32)" opacity="0.8"/>
    <circle cx="32" cy="32" r="4.5" fill="currentColor"/>
  </svg>
`;

export class PresentationApp {
  private root: HTMLElement;
  private engine: PhysicsLabEngine;
  private synth: AmbientLabSynth;
  private videoStudio: VideoStudioController;
  private currentSlide = 1;
  private hudCollapsed = false;

  // DOM mounts
  private stageOverlay!: HTMLElement;
  private controlsSlot!: HTMLElement;
  private slideCounterEl!: HTMLElement;
  private dotsContainer!: HTMLElement;
  private prevBtn!: HTMLButtonElement;
  private nextBtn!: HTMLButtonElement;
  private dockBody!: HTMLElement;
  private collapseBtn!: HTMLButtonElement;
  private audioBtn!: HTMLButtonElement;
  private fullscreenBtn!: HTMLButtonElement;

  // Touch swipe tracking
  private touchStartX = 0;
  private touchStartY = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.synth = new AmbientLabSynth();

    // Build stable DOM shell (3D canvas mount is completely isolated from UI overlays)
    this.root.innerHTML = `
      <div class="relative w-screen h-screen overflow-hidden lab-backdrop text-slate-100 select-none">
        <!-- Isolated full-screen Three.js WebGL viewport -->
        <div id="webgl-mount" class="fixed inset-0 z-0"></div>

        <!-- Subtle blueprint grid & floating math symbols overlay (pointer-events-none) -->
        <div class="pointer-events-none fixed inset-0 z-[1] blueprint-overlay" aria-hidden="true"></div>
        <div class="pointer-events-none fixed inset-0 z-[2] overflow-hidden" aria-hidden="true">
          ${FLOATING_SYMBOLS.map(
            (s) => `
              <span
                class="floating-math-symbol font-mono"
                style="top:${s.top};left:${s.left};animation-delay:${s.delay};font-size:${s.size};"
              >${s.sym}</span>
            `,
          ).join('')}
        </div>

        <!-- Clean 3-Zone Top Navigation Bar -->
        <header class="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-2.5 sm:py-3 bg-[#050918]/88 border-b border-cyan-400/15">
          <a
            href="#slide-1"
            id="brand-home-link"
            class="font-display text-sm sm:text-base font-bold tracking-wider text-cyan-200 whitespace-nowrap shrink-0"
          >
            PhysicsLab 3D
          </a>

          <nav aria-label="Laboratory tools" class="flex items-center gap-3 sm:gap-6 text-xs font-medium text-slate-300">
            <button type="button" id="btn-reset-view" class="hidden sm:inline-block hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Reset View
            </button>
            <button type="button" id="btn-audio-toggle" aria-pressed="false" class="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Audio: Off
            </button>
            <button type="button" id="btn-fullscreen" class="hidden sm:inline-block hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0">
              Fullscreen
            </button>
          </nav>

          <div class="shrink-0">
            <button
              type="button"
              id="btn-open-video-studio"
              class="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25 transition-colors whitespace-nowrap shrink-0"
            >
              Photo to Video
            </button>
          </div>
        </header>

        <!-- Main Slide Overlay Area (safe scroll alignment prevents top clipping on mobile) -->
        <main
          id="slide-stage-overlay"
          aria-live="polite"
          class="pointer-events-none fixed inset-x-0 top-[54px] bottom-[96px] z-10 flex flex-col px-3 sm:px-6 py-2 overflow-y-auto"
        ></main>

        <!-- Unified Collapsible Bottom Control & Navigation Dock -->
        <footer class="fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] flex flex-col items-center pointer-events-none">
          <button
            type="button"
            id="btn-toggle-hud"
            aria-expanded="true"
            class="pointer-events-auto mb-1 rounded-t-lg border border-b-0 border-cyan-400/30 bg-[#071028]/92 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-cyan-200 hover:text-white transition-colors whitespace-nowrap"
          >
            Hide Controls
          </button>

          <div
            id="bottom-dock-body"
            class="pointer-events-auto w-full rounded-xl border border-cyan-400/25 bg-[#070f26]/92 shadow-2xl transition-transform duration-200"
          >
            <!-- Dynamic Interactive Physics Controls for active concept slide -->
            <div id="slide-controls-slot" class="hidden border-b border-slate-700/60 px-3 sm:px-4 py-2 sm:py-2.5"></div>

            <!-- Slide Navigation Row (always single-line on mobile & desktop) -->
            <div class="flex items-center justify-between gap-2 px-3 sm:px-4 py-2">
              <button
                type="button"
                id="btn-prev-slide"
                aria-label="Previous slide"
                class="rounded-lg border border-slate-600/80 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-200 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                ← Prev
              </button>

              <div class="flex items-center gap-3 min-w-0">
                <div id="slide-dots" role="tablist" aria-label="Slide navigation" class="hidden sm:flex items-center gap-1.5"></div>
                <span
                  id="slide-counter"
                  data-testid="slide-counter"
                  class="font-mono tabular-nums text-xs font-semibold text-cyan-200 whitespace-nowrap shrink-0"
                >1 / 11</span>
              </div>

              <button
                type="button"
                id="btn-next-slide"
                aria-label="Next slide"
                class="rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                Next →
              </button>
            </div>
          </div>
        </footer>
      </div>
    `;

    const webglMount = this.root.querySelector('#webgl-mount') as HTMLElement;
    this.stageOverlay = this.root.querySelector('#slide-stage-overlay') as HTMLElement;
    this.controlsSlot = this.root.querySelector('#slide-controls-slot') as HTMLElement;
    this.slideCounterEl = this.root.querySelector('#slide-counter') as HTMLElement;
    this.dotsContainer = this.root.querySelector('#slide-dots') as HTMLElement;
    this.prevBtn = this.root.querySelector('#btn-prev-slide') as HTMLButtonElement;
    this.nextBtn = this.root.querySelector('#btn-next-slide') as HTMLButtonElement;
    this.dockBody = this.root.querySelector('#bottom-dock-body') as HTMLElement;
    this.collapseBtn = this.root.querySelector('#btn-toggle-hud') as HTMLButtonElement;
    this.audioBtn = this.root.querySelector('#btn-audio-toggle') as HTMLButtonElement;
    this.fullscreenBtn = this.root.querySelector('#btn-fullscreen') as HTMLButtonElement;

    this.videoStudio = mountVideoStudio(this.root);

    this.engine = new PhysicsLabEngine(webglMount, (state, slideIndex) => {
      this.syncLiveTelemetry(state, slideIndex);
    });

    this.renderDots();
    this.bindGlobalEvents();

    // Respect optional ?slide=N query parameter
    const params = new URLSearchParams(window.location.search);
    const reqSlide = Number(params.get('slide'));
    const initialSlide =
      Number.isInteger(reqSlide) && reqSlide >= 1 && reqSlide <= SLIDES.length
        ? reqSlide
        : 1;
    this.goToSlide(initialSlide, true);
  }

  private renderDots(): void {
    this.dotsContainer.innerHTML = SLIDES.map(
      (s) => `
        <button
          type="button"
          role="tab"
          data-slide-dot="${s.index}"
          aria-label="Go to slide ${s.index}: ${s.title}"
          aria-selected="${s.index === 1 ? 'true' : 'false'}"
          class="h-2.5 w-2.5 rounded-full transition-all duration-150 ${
            s.index === 1
              ? 'bg-cyan-400 w-6'
              : 'bg-slate-600 hover:bg-slate-400'
          }"
        ></button>
      `,
    ).join('');

    this.dotsContainer.querySelectorAll<HTMLButtonElement>('[data-slide-dot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.slideDot);
        if (idx) this.goToSlide(idx);
      });
    });
  }

  private bindGlobalEvents(): void {
    this.prevBtn.addEventListener('click', () => this.goToSlide(this.currentSlide - 1));
    this.nextBtn.addEventListener('click', () => this.goToSlide(this.currentSlide + 1));

    const brandHome = this.root.querySelector('#brand-home-link') as HTMLAnchorElement;
    brandHome.addEventListener('click', (e) => {
      e.preventDefault();
      this.goToSlide(1);
    });

    const resetViewBtn = this.root.querySelector('#btn-reset-view') as HTMLButtonElement;
    resetViewBtn.addEventListener('click', () => this.engine.resetCamera());

    const openVideoBtn = this.root.querySelector('#btn-open-video-studio') as HTMLButtonElement;
    openVideoBtn.addEventListener('click', () => this.videoStudio.open());

    this.audioBtn.addEventListener('click', () => {
      const on = this.synth.toggle();
      this.audioBtn.textContent = on ? 'Audio: On' : 'Audio: Off';
      this.audioBtn.setAttribute('aria-pressed', String(on));
      this.audioBtn.classList.toggle('text-cyan-300', on);
    });

    this.fullscreenBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    document.addEventListener('fullscreenchange', () => {
      this.fullscreenBtn.textContent = document.fullscreenElement
        ? 'Exit Fullscreen'
        : 'Fullscreen';
    });

    this.collapseBtn.addEventListener('click', () => this.toggleHud());

    // Keyboard navigation (Arrow keys, H for HUD, Escape closes video modal)
    window.addEventListener('keydown', (e) => {
      if (this.videoStudio.isOpen()) {
        if (e.key === 'Escape') this.videoStudio.close();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        this.goToSlide(this.currentSlide + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        this.goToSlide(this.currentSlide - 1);
      } else if (e.key === 'h' || e.key === 'H') {
        this.toggleHud();
      }
    });

    // Touch swipe navigation on mobile
    window.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
      },
      { passive: true },
    );

    window.addEventListener(
      'touchend',
      (e) => {
        if (this.videoStudio.isOpen()) return;
        const target = e.target as HTMLElement | null;
        if (target?.tagName === 'INPUT' || target?.closest('#webgl-mount')) return;
        const touch = e.changedTouches[0];
        if (!touch) return;
        const dx = touch.clientX - this.touchStartX;
        const dy = touch.clientY - this.touchStartY;
        if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) this.goToSlide(this.currentSlide + 1);
          else this.goToSlide(this.currentSlide - 1);
        }
      },
      { passive: true },
    );
  }

  private toggleHud(): void {
    this.hudCollapsed = !this.hudCollapsed;
    this.collapseBtn.setAttribute('aria-expanded', String(!this.hudCollapsed));
    this.collapseBtn.textContent = this.hudCollapsed ? 'Show Controls' : 'Hide Controls';
    this.dockBody.classList.toggle('hidden', this.hudCollapsed);
    this.stageOverlay.classList.toggle('opacity-0', this.hudCollapsed);
    this.stageOverlay.classList.toggle('pointer-events-none', true);
  }

  goToSlide(targetIndex: number, immediateCamera = false): void {
    const clamped = Math.max(1, Math.min(SLIDES.length, targetIndex));
    this.currentSlide = clamped;
    document.body.dataset.slide = String(clamped);

    this.engine.loadSlide(clamped, immediateCamera);
    this.synth.playSlideChime(clamped);

    const slide = SLIDES[clamped - 1];
    this.slideCounterEl.textContent = `${clamped} / ${SLIDES.length}`;
    this.prevBtn.disabled = clamped === 1;
    this.nextBtn.disabled = clamped === SLIDES.length;

    // Update dot indicators
    this.dotsContainer.querySelectorAll<HTMLButtonElement>('[data-slide-dot]').forEach((dot) => {
      const idx = Number(dot.dataset.slideDot);
      const active = idx === clamped;
      dot.setAttribute('aria-selected', String(active));
      dot.className = active
        ? 'h-2.5 w-6 rounded-full bg-cyan-400 transition-all duration-150'
        : 'h-2.5 w-2.5 rounded-full bg-slate-600 hover:bg-slate-400 transition-all duration-150';
    });

    this.renderSlideOverlay(slide);
    this.renderSlideControls(slide);
    this.syncLiveTelemetry(this.engine.state, clamped);
  }

  private renderSlideOverlay(slide: SlideDefinition): void {
    if (slide.index === 1) {
      this.stageOverlay.innerHTML = `
        <section class="slide-enter mx-auto flex h-full w-full max-w-5xl flex-col justify-between py-2 sm:py-4 text-center">
          <div class="pointer-events-auto mx-auto max-w-4xl rounded-xl border border-cyan-400/25 bg-[#060d24]/82 px-6 py-5 shadow-xl">
            <p class="text-xs font-semibold tracking-widest text-cyan-300">
              ${slide.category}
            </p>
            <h1 class="mt-2 font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-extrabold leading-tight text-balance title-shimmer">
              ${slide.title}
            </h1>
            <p class="mt-2.5 text-sm sm:text-base text-slate-300">
              ${slide.subtitle}
            </p>
          </div>

          <div class="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              id="btn-start-presentation"
              class="rounded-lg bg-cyan-400 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-300 transition-colors shadow-lg whitespace-nowrap"
            >
              Start Presentation →
            </button>
            <span class="rounded-lg border border-slate-700/80 bg-[#060d24]/82 px-3.5 py-2 text-xs text-slate-300">
              Drag 3D scene to orbit · Scroll to zoom
            </span>
          </div>
        </section>
      `;

      const startBtn = this.stageOverlay.querySelector(
        '#btn-start-presentation',
      ) as HTMLButtonElement | null;
      startBtn?.addEventListener('click', () => this.goToSlide(2));
      return;
    }

    if (slide.index === 2) {
      this.stageOverlay.innerHTML = `
        <section class="slide-enter mx-auto my-auto w-full max-w-6xl space-y-4 py-1 pb-4">
          <div class="pointer-events-auto mx-auto max-w-xl text-center rounded-xl border border-cyan-400/20 bg-[#060d24]/82 px-6 py-3">
            <p class="text-xs font-semibold tracking-widest text-amber-300">${slide.category}</p>
            <h1 class="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-white">${slide.title}</h1>
            <p class="mt-1 text-xs sm:text-sm text-slate-300">${slide.subtitle}</p>
          </div>

          <div class="pointer-events-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            ${TEAM_MEMBERS.map(
              (m, idx) => `
                <article
                  class="team-tilt-card rounded-2xl border border-cyan-400/30 bg-[#071029]/90 p-4 shadow-2xl flex flex-col items-center text-center"
                  style="--member-accent:${m.accent};"
                  data-tilt-card="${idx}"
                >
                  <div class="team-card-depth-low flex w-full items-center justify-between">
                    <div style="color:${m.accent}">${ATOM_SVG}</div>
                    <span class="font-mono text-xs font-semibold text-slate-400">0${idx + 1}</span>
                  </div>

                  <div class="team-photo-stage mt-1">
                    <div class="photo-orbit-ring-1" aria-hidden="true"></div>
                    <div class="photo-orbit-ring-2" aria-hidden="true"></div>
                    <div class="photo-3d-frame">
                      <span class="photo-3d-corner photo-3d-corner-tl" aria-hidden="true"></span>
                      <span class="photo-3d-corner photo-3d-corner-br" aria-hidden="true"></span>
                      <div class="photo-3d-viewport">
                        <img
                          src="${m.photo}"
                          alt="${m.name}"
                          referrerpolicy="no-referrer"
                          loading="eager"
                          decoding="async"
                          class="block w-full h-full object-cover"
                          style="object-position:${m.photoPos};"
                        />
                        <div class="photo-3d-sheen" aria-hidden="true"></div>
                      </div>
                    </div>
                  </div>

                  <div class="team-card-depth-mid mt-3 w-full">
                    <h2 class="font-display text-[15px] font-bold text-white leading-snug">
                      ${m.name}
                    </h2>
                    <p class="mt-1 font-mono tabular-nums text-xs sm:text-sm font-semibold" style="color:${m.accent}">
                      ID: ${m.id}
                    </p>
                    <p class="mt-1.5 text-[11px] text-slate-400">${m.role}</p>
                  </div>
                </article>
              `,
            ).join('')}
          </div>
        </section>
      `;
      this.attachTiltEffects();
      return;
    }

    if (slide.index === 10) {
      const accentClasses: Record<string, string> = {
        cyan: 'border-cyan-400/40 text-cyan-300',
        blue: 'border-blue-400/40 text-blue-300',
        gold: 'border-amber-400/40 text-amber-300',
        emerald: 'border-emerald-400/40 text-emerald-300',
        rose: 'border-rose-400/40 text-rose-300',
      };
      this.stageOverlay.innerHTML = `
        <section class="slide-enter mx-auto w-full max-w-6xl flex flex-col justify-between h-full py-2 gap-4">
          <div class="pointer-events-auto mx-auto max-w-xl text-center rounded-xl border border-cyan-400/20 bg-[#060d24]/82 px-6 py-3">
            <p class="text-xs font-semibold tracking-widest text-cyan-300">${slide.category}</p>
            <h1 class="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-white">${slide.title}</h1>
            <p class="mt-1 text-xs sm:text-sm text-slate-300">${slide.subtitle}</p>
          </div>

          <div class="pointer-events-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            ${SUMMARY_CARDS.map(
              (c) => `
                <article class="rounded-xl border ${accentClasses[c.accent]} bg-[#071029]/88 p-4 shadow-xl flex flex-col justify-between">
                  <div>
                    <h2 class="font-display text-sm font-bold text-white">${c.title}</h2>
                    <div class="mt-2.5 rounded-lg border border-slate-700/80 bg-[#04091a] px-2.5 py-2 font-mono tabular-nums text-xs font-bold ${accentClasses[c.accent]}">
                      ${c.formula}
                    </div>
                  </div>
                  <p class="mt-3 text-xs leading-relaxed text-slate-300">${c.meaning}</p>
                </article>
              `,
            ).join('')}
          </div>
        </section>
      `;
      return;
    }

    if (slide.index === 11) {
      this.stageOverlay.innerHTML = `
        <section class="slide-enter mx-auto flex h-full w-full max-w-5xl flex-col items-center justify-between py-4 text-center">
          <div class="pointer-events-auto rounded-xl border border-cyan-400/30 bg-[#060d24]/80 px-8 py-6 shadow-2xl">
            <h1 class="font-display text-4xl sm:text-6xl font-extrabold tracking-widest title-shimmer">
              ${slide.title}
            </h1>
            <p class="mt-3 text-lg sm:text-2xl font-medium text-amber-300">
              ${slide.subtitle}
            </p>
            <div class="mt-5 flex justify-center gap-3">
              <button
                type="button"
                id="btn-restart-slides"
                class="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-5 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25 whitespace-nowrap"
              >
                Replay from Slide 1
              </button>
            </div>
          </div>

          <div class="pointer-events-auto w-full rounded-xl border border-slate-700/70 bg-[#060d24]/86 px-4 py-3">
            <div class="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-slate-300">
              ${TEAM_MEMBERS.map(
                (m) => `
                  <span class="whitespace-nowrap">
                    <strong class="text-white font-semibold">${m.name}</strong>
                    <span class="font-mono text-cyan-300 ml-1">(${m.id})</span>
                  </span>
                `,
              ).join('<span class="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>')}
            </div>
          </div>
        </section>
      `;
      this.stageOverlay
        .querySelector('#btn-restart-slides')
        ?.addEventListener('click', () => this.goToSlide(1));
      return;
    }

    // Concept Slides 3 through 9: Compact left-aligned laboratory card leaving right 65% open for 3D scene
    this.stageOverlay.innerHTML = `
      <div class="flex h-full w-full items-start lg:items-center justify-start py-1">
        <article class="slide-enter pointer-events-auto w-full max-w-[395px] rounded-xl border border-cyan-400/25 bg-[#070f26]/86 p-4 sm:p-5 shadow-2xl space-y-3.5 max-h-full overflow-y-auto">
          <div>
            <p class="text-[11px] font-semibold tracking-wider text-cyan-300">
              ${slide.category} · Interactive 3D Lab
            </p>
            <h1 class="mt-1 font-display text-xl sm:text-2xl font-bold text-white leading-snug">
              ${slide.title}
            </h1>
            <p class="mt-1.5 text-sm leading-relaxed text-slate-200">
              ${slide.definition}
            </p>
          </div>

          <!-- Highlighted Glowing Formula Box -->
          <div class="rounded-lg border border-cyan-400/45 bg-[#040a1d] px-3.5 py-2.5 shadow-inner">
            <div class="font-mono tabular-nums text-base sm:text-lg font-bold text-cyan-200 tracking-wide">
              ${slide.formula}
            </div>
            <div class="mt-0.5 text-[11px] text-amber-300/95">
              ${slide.formulaUnit}
            </div>
          </div>

          <!-- Real-life Example -->
          <div class="text-xs leading-relaxed text-slate-300">
            <span class="font-semibold text-white">Real-life example:</span>
            ${slide.example}
          </div>

          <!-- Key Points -->
          <ul class="space-y-1.5 text-xs leading-relaxed text-slate-300">
            ${(slide.keyPoints || [])
              .map(
                (pt) => `
                  <li class="flex items-start gap-2">
                    <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" aria-hidden="true"></span>
                    <span>${pt}</span>
                  </li>
                `,
              )
              .join('')}
          </ul>

          <!-- Live Physics Readout Strip inside card -->
          <div id="live-readout-panel" class="rounded-lg border border-slate-700/80 bg-[#050a1c] p-3"></div>

          <!-- Quick Tip / Fun Fact -->
          <div class="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-100">
            <strong class="font-semibold text-amber-300">${slide.tipLabel || 'Quick Tip'}:</strong>
            ${slide.quickTip}
          </div>
        </article>
      </div>
    `;
  }

  private renderSlideControls(slide: SlideDefinition): void {
    const s = this.engine.state;

    if (slide.index < 3 || slide.index > 9) {
      this.controlsSlot.classList.add('hidden');
      this.controlsSlot.innerHTML = '';
      return;
    }

    this.controlsSlot.classList.remove('hidden');

    if (slide.index === 3) {
      this.controlsSlot.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-xs">
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300">
              <span>Force (F)</span>
              <strong id="val-work-f" class="font-mono tabular-nums text-cyan-300">${s.workForce} N</strong>
            </span>
            <input id="inp-work-f" type="range" min="10" max="200" step="5" value="${s.workForce}" class="lab-slider" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300">
              <span>Distance (d)</span>
              <strong id="val-work-d" class="font-mono tabular-nums text-cyan-300">${s.workDistance} m</strong>
            </span>
            <input id="inp-work-d" type="range" min="1" max="10" step="0.5" value="${s.workDistance}" class="lab-slider" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300">
              <span>Incline Angle (θ)</span>
              <strong id="val-work-a" class="font-mono tabular-nums text-amber-300">${s.workAngle}°</strong>
            </span>
            <input id="inp-work-a" type="range" min="0" max="60" step="1" value="${s.workAngle}" class="lab-slider" />
          </label>
        </div>
      `;
      (this.controlsSlot.querySelector('#inp-work-f') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.workForce = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-work-f') as HTMLElement).textContent =
            `${s.workForce} N`;
          this.syncLiveTelemetry(s, 3);
        },
      );
      (this.controlsSlot.querySelector('#inp-work-d') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.workDistance = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-work-d') as HTMLElement).textContent =
            `${s.workDistance} m`;
          this.syncLiveTelemetry(s, 3);
        },
      );
      (this.controlsSlot.querySelector('#inp-work-a') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.workAngle = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-work-a') as HTMLElement).textContent =
            `${s.workAngle}°`;
          this.syncLiveTelemetry(s, 3);
        },
      );
      return;
    }

    if (slide.index === 4) {
      this.controlsSlot.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300">
              <span>Pendulum Mass (m)</span>
              <strong id="val-e-mass" class="font-mono tabular-nums text-cyan-300">${s.energyMass} kg</strong>
            </span>
            <input id="inp-e-mass" type="range" min="1" max="20" step="1" value="${s.energyMass}" class="lab-slider" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300">
              <span>Release Height (h)</span>
              <strong id="val-e-height" class="font-mono tabular-nums text-amber-300">${s.energyHeight} m</strong>
            </span>
            <input id="inp-e-height" type="range" min="1" max="10" step="0.5" value="${s.energyHeight}" class="lab-slider" />
          </label>
        </div>
      `;
      (this.controlsSlot.querySelector('#inp-e-mass') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.energyMass = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-e-mass') as HTMLElement).textContent =
            `${s.energyMass} kg`;
        },
      );
      (this.controlsSlot.querySelector('#inp-e-height') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.energyHeight = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-e-height') as HTMLElement).textContent =
            `${s.energyHeight} m`;
        },
      );
      return;
    }

    if (slide.index === 5) {
      this.controlsSlot.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-2">
            <button
              type="button"
              id="btn-push-car"
              class="rounded-lg bg-amber-400 px-4 py-1.5 font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
            >
              Push Car (+60 kJ Work)
            </button>
            <button
              type="button"
              id="btn-brake-car"
              class="rounded-lg border border-rose-400/50 bg-rose-500/15 px-3.5 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
            >
              Brake (−40 kJ)
            </button>
            <button
              type="button"
              id="btn-reset-car"
              class="rounded-lg border border-slate-600 px-3 py-1.5 font-semibold text-slate-300 hover:border-cyan-400 whitespace-nowrap"
            >
              Reset
            </button>
          </div>
          <label class="flex items-center gap-3 min-w-[210px]">
            <span class="text-slate-300 whitespace-nowrap">Car Mass: <strong id="val-car-m" class="font-mono text-cyan-300">${s.carMass} kg</strong></span>
            <input id="inp-car-m" type="range" min="800" max="2000" step="100" value="${s.carMass}" class="lab-slider flex-1" />
          </label>
        </div>
      `;
      (this.controlsSlot.querySelector('#btn-push-car') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          const res = applyWorkToVelocity(s.carMass, s.carSpeed, 60000);
          s.carSpeed = Math.min(55, res.finalVelocity);
          s.carWorkTotal += 60000;
          s.carThrustFlash = 1.0;
          this.syncLiveTelemetry(s, 5);
        },
      );
      (this.controlsSlot.querySelector('#btn-brake-car') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          const res = applyWorkToVelocity(s.carMass, s.carSpeed, -40000);
          s.carSpeed = res.finalVelocity;
          s.carWorkTotal = Math.max(-calculateKineticEnergy(s.carMass, s.carInitialSpeed), s.carWorkTotal - 40000);
          this.syncLiveTelemetry(s, 5);
        },
      );
      (this.controlsSlot.querySelector('#btn-reset-car') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.carSpeed = 8;
          s.carInitialSpeed = 8;
          s.carWorkTotal = 0;
          this.syncLiveTelemetry(s, 5);
        },
      );
      (this.controlsSlot.querySelector('#inp-car-m') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.carMass = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-car-m') as HTMLElement).textContent =
            `${s.carMass} kg`;
          this.syncLiveTelemetry(s, 5);
        },
      );
      return;
    }

    if (slide.index === 6) {
      this.controlsSlot.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-2">
            <button
              type="button"
              id="btn-toggle-friction"
              aria-pressed="${s.skateFriction}"
              class="rounded-lg border px-4 py-1.5 font-semibold whitespace-nowrap ${
                s.skateFriction
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
              }"
            >
              Friction: ${s.skateFriction ? 'ON (Converts to Heat)' : 'OFF (Ideal Lossless)'}
            </button>
            <button
              type="button"
              id="btn-drop-skate"
              class="rounded-lg border border-slate-600 px-3 py-1.5 font-semibold text-slate-200 hover:border-cyan-400 whitespace-nowrap"
            >
              Re-Drop Skateboard
            </button>
          </div>
          <label class="flex items-center gap-3 min-w-[200px]">
            <span class="text-slate-300 whitespace-nowrap">Rider Mass: <strong id="val-sk-m" class="font-mono text-cyan-300">${s.skateMass} kg</strong></span>
            <input id="inp-sk-m" type="range" min="40" max="100" step="5" value="${s.skateMass}" class="lab-slider flex-1" />
          </label>
        </div>
      `;
      const fricBtn = this.controlsSlot.querySelector(
        '#btn-toggle-friction',
      ) as HTMLButtonElement;
      fricBtn.addEventListener('click', () => {
        s.skateFriction = !s.skateFriction;
        if (!s.skateFriction) {
          s.skateAmplitude = 1.0;
          s.skateThermalLoss = 0;
        }
        this.renderSlideControls(slide);
      });
      (this.controlsSlot.querySelector('#btn-drop-skate') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.skateAmplitude = 1.0;
          s.skatePhase = Math.PI / 2;
          s.skateThermalLoss = 0;
        },
      );
      (this.controlsSlot.querySelector('#inp-sk-m') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.skateMass = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-sk-m') as HTMLElement).textContent =
            `${s.skateMass} kg`;
        },
      );
      return;
    }

    if (slide.index === 7) {
      this.controlsSlot.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300"><span>Truck Mass</span><strong id="val-tm" class="font-mono text-cyan-300">${s.truckMass} kg</strong></span>
            <input id="inp-tm" type="range" min="1000" max="5000" step="200" value="${s.truckMass}" class="lab-slider" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300"><span>Truck Speed</span><strong id="val-tv" class="font-mono text-cyan-300">${s.truckVel} m/s</strong></span>
            <input id="inp-tv" type="range" min="0" max="30" step="1" value="${s.truckVel}" class="lab-slider" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300"><span>Bike Mass</span><strong id="val-bm" class="font-mono text-amber-300">${s.bikeMass} kg</strong></span>
            <input id="inp-bm" type="range" min="15" max="100" step="5" value="${s.bikeMass}" class="lab-slider" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="flex justify-between text-slate-300"><span>Bike Speed</span><strong id="val-bv" class="font-mono text-amber-300">${s.bikeVel} m/s</strong></span>
            <input id="inp-bv" type="range" min="0" max="30" step="1" value="${s.bikeVel}" class="lab-slider" />
          </label>
        </div>
      `;
      const wire = (id: string, valId: string, unit: string, apply: (n: number) => void) => {
        (this.controlsSlot.querySelector(id) as HTMLInputElement).addEventListener('input', (e) => {
          const val = Number((e.target as HTMLInputElement).value);
          apply(val);
          (this.controlsSlot.querySelector(valId) as HTMLElement).textContent = `${val} ${unit}`;
          this.syncLiveTelemetry(s, 7);
        });
      };
      wire('#inp-tm', '#val-tm', 'kg', (n) => (s.truckMass = n));
      wire('#inp-tv', '#val-tv', 'm/s', (n) => (s.truckVel = n));
      wire('#inp-bm', '#val-bm', 'kg', (n) => (s.bikeMass = n));
      wire('#inp-bv', '#val-bv', 'm/s', (n) => (s.bikeVel = n));
      return;
    }

    if (slide.index === 8) {
      this.controlsSlot.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-2" role="group" aria-label="Airbag safety comparison">
            <button
              type="button"
              id="btn-airbag-on"
              aria-pressed="${s.impulseWithAirbag}"
              class="rounded-lg border px-3.5 py-1.5 font-semibold whitespace-nowrap ${
                s.impulseWithAirbag
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }"
            >
              With Airbag
            </button>
            <button
              type="button"
              id="btn-airbag-off"
              aria-pressed="${!s.impulseWithAirbag}"
              class="rounded-lg border px-3.5 py-1.5 font-semibold whitespace-nowrap ${
                !s.impulseWithAirbag
                  ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }"
            >
              Without Airbag
            </button>
            <button
              type="button"
              id="btn-launch-crash"
              class="rounded-lg bg-amber-400 px-3.5 py-1.5 font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
            >
              Replay Impact
            </button>
          </div>
          <label class="flex items-center gap-3 min-w-[200px]">
            <span class="text-slate-300 whitespace-nowrap">Impact Speed: <strong id="val-imp-v" class="font-mono text-cyan-300">${s.impulseSpeed} m/s</strong></span>
            <input id="inp-imp-v" type="range" min="10" max="35" step="1" value="${s.impulseSpeed}" class="lab-slider flex-1" />
          </label>
        </div>
      `;
      (this.controlsSlot.querySelector('#btn-airbag-on') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.impulseWithAirbag = true;
          s.impulseTime = 0;
          this.renderSlideControls(slide);
          this.syncLiveTelemetry(s, 8);
        },
      );
      (this.controlsSlot.querySelector('#btn-airbag-off') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.impulseWithAirbag = false;
          s.impulseTime = 0;
          this.renderSlideControls(slide);
          this.syncLiveTelemetry(s, 8);
        },
      );
      (this.controlsSlot.querySelector('#btn-launch-crash') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.impulseTime = 0;
          s.impulseRunning = true;
        },
      );
      (this.controlsSlot.querySelector('#inp-imp-v') as HTMLInputElement).addEventListener(
        'input',
        (e) => {
          s.impulseSpeed = Number((e.target as HTMLInputElement).value);
          (this.controlsSlot.querySelector('#val-imp-v') as HTMLElement).textContent =
            `${s.impulseSpeed} m/s`;
          this.syncLiveTelemetry(s, 8);
        },
      );
      return;
    }

    if (slide.index === 9) {
      this.controlsSlot.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-2" role="group" aria-label="Collision type">
            <button
              type="button"
              id="btn-col-elastic"
              aria-pressed="${s.collisionElastic}"
              class="rounded-lg border px-3.5 py-1.5 font-semibold whitespace-nowrap ${
                s.collisionElastic
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }"
            >
              Elastic Collision
            </button>
            <button
              type="button"
              id="btn-col-inelastic"
              aria-pressed="${!s.collisionElastic}"
              class="rounded-lg border px-3.5 py-1.5 font-semibold whitespace-nowrap ${
                !s.collisionElastic
                  ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }"
            >
              Inelastic Collision
            </button>
            <button
              type="button"
              id="btn-col-replay"
              class="rounded-lg border border-slate-600 px-3 py-1.5 font-semibold text-slate-200 hover:border-cyan-400 whitespace-nowrap"
            >
              Replay
            </button>
          </div>

          <div class="flex items-center gap-4">
            <label class="flex items-center gap-2">
              <span class="text-cyan-300 whitespace-nowrap">m₁: <strong id="val-m1" class="font-mono">${s.ball1Mass}kg</strong></span>
              <input id="inp-m1" type="range" min="1" max="8" step="1" value="${s.ball1Mass}" class="lab-slider w-20" />
            </label>
            <label class="flex items-center gap-2">
              <span class="text-amber-300 whitespace-nowrap">m₂: <strong id="val-m2" class="font-mono">${s.ball2Mass}kg</strong></span>
              <input id="inp-m2" type="range" min="1" max="8" step="1" value="${s.ball2Mass}" class="lab-slider w-20" />
            </label>
          </div>
        </div>
      `;
      (this.controlsSlot.querySelector('#btn-col-elastic') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.collisionElastic = true;
          s.collisionTime = 0;
          this.renderSlideControls(slide);
          this.syncLiveTelemetry(s, 9);
        },
      );
      (this.controlsSlot.querySelector('#btn-col-inelastic') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.collisionElastic = false;
          s.collisionTime = 0;
          this.renderSlideControls(slide);
          this.syncLiveTelemetry(s, 9);
        },
      );
      (this.controlsSlot.querySelector('#btn-col-replay') as HTMLButtonElement).addEventListener(
        'click',
        () => {
          s.collisionTime = 0;
        },
      );
      (this.controlsSlot.querySelector('#inp-m1') as HTMLInputElement).addEventListener('input', (e) => {
        s.ball1Mass = Number((e.target as HTMLInputElement).value);
        (this.controlsSlot.querySelector('#val-m1') as HTMLElement).textContent = `${s.ball1Mass}kg`;
        s.collisionTime = 0;
      });
      (this.controlsSlot.querySelector('#inp-m2') as HTMLInputElement).addEventListener('input', (e) => {
        s.ball2Mass = Number((e.target as HTMLInputElement).value);
        (this.controlsSlot.querySelector('#val-m2') as HTMLElement).textContent = `${s.ball2Mass}kg`;
        s.collisionTime = 0;
      });
    }
  }

  private syncLiveTelemetry(s: SimulationState, slideIndex: number): void {
    const panel = this.stageOverlay.querySelector('#live-readout-panel') as HTMLElement | null;
    if (!panel) return;

    if (slideIndex === 3) {
      const { workJoules, cosTheta } = calculateWork(s.workForce, s.workDistance, s.workAngle);
      panel.innerHTML = `
        <div class="flex items-center justify-between text-xs">
          <span class="text-slate-400">Live Work Done (W)</span>
          <span class="font-mono tabular-nums text-base font-bold text-cyan-300" data-testid="work-readout">
            ${workJoules.toFixed(1)} J
          </span>
        </div>
        <div class="mt-1 font-mono tabular-nums text-[11px] text-slate-400">
          ${s.workForce} N × ${s.workDistance} m × cos(${s.workAngle}°) [cos θ = ${cosTheta.toFixed(2)}]
        </div>
      `;
      return;
    }

    if (slideIndex === 4) {
      const total = Math.max(1, s.energyLiveKE + s.energyLivePE);
      const kePct = Math.round((s.energyLiveKE / total) * 100);
      const pePct = 100 - kePct;
      panel.innerHTML = `
        <div class="space-y-2 text-xs">
          <div>
            <div class="flex justify-between font-mono tabular-nums">
              <span class="text-rose-300">Kinetic (KE)</span>
              <span class="text-white">${s.energyLiveKE.toFixed(1)} J (${kePct}%)</span>
            </div>
            <div class="mt-1 h-2 w-full rounded bg-slate-800 overflow-hidden">
              <div class="h-full bg-rose-500 transition-all duration-75" style="width:${kePct}%"></div>
            </div>
          </div>
          <div>
            <div class="flex justify-between font-mono tabular-nums">
              <span class="text-sky-300">Potential (PE)</span>
              <span class="text-white">${s.energyLivePE.toFixed(1)} J (${pePct}%)</span>
            </div>
            <div class="mt-1 h-2 w-full rounded bg-slate-800 overflow-hidden">
              <div class="h-full bg-sky-400 transition-all duration-75" style="width:${pePct}%"></div>
            </div>
          </div>
          <div class="flex justify-between font-mono tabular-nums text-[11px] text-slate-400 pt-0.5">
            <span>Speed: ${s.energyLiveSpeed.toFixed(1)} m/s</span>
            <span>Total: ${total.toFixed(1)} J</span>
          </div>
        </div>
      `;
      return;
    }

    if (slideIndex === 5) {
      const ke = calculateKineticEnergy(s.carMass, s.carSpeed);
      const keInitial = calculateKineticEnergy(s.carMass, s.carInitialSpeed);
      const deltaKe = ke - keInitial;
      const speedKmh = s.carSpeed * 3.6;
      const meterPct = Math.min(100, Math.round((s.carSpeed / 55) * 100));
      panel.innerHTML = `
        <div class="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
          <div>
            <div class="text-[11px] text-slate-400">Speedometer</div>
            <div class="text-base font-bold text-cyan-300" data-testid="car-speed-readout">${s.carSpeed.toFixed(1)} m/s</div>
            <div class="text-[10px] text-slate-400">${speedKmh.toFixed(0)} km/h</div>
          </div>
          <div>
            <div class="text-[11px] text-slate-400">Kinetic Energy</div>
            <div class="text-base font-bold text-amber-300">${(ke / 1000).toFixed(1)} kJ</div>
            <div class="text-[10px] text-emerald-300">ΔKE = ${(deltaKe / 1000).toFixed(1)} kJ</div>
          </div>
        </div>
        <div class="mt-2 h-2 w-full rounded bg-slate-800 overflow-hidden">
          <div class="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all duration-100" style="width:${meterPct}%"></div>
        </div>
      `;
      return;
    }

    if (slideIndex === 6) {
      const total = Math.max(1, s.skateLiveTotal);
      const kePct = Math.round((s.skateLiveKE / total) * 100);
      const pePct = Math.round((s.skateLivePE / total) * 100);
      const heatPct = Math.max(0, 100 - kePct - pePct);
      panel.innerHTML = `
        <div class="space-y-1.5 text-xs font-mono tabular-nums">
          <div class="flex justify-between">
            <span class="text-rose-300">KE: ${s.skateLiveKE.toFixed(0)} J</span>
            <span class="text-sky-300">PE: ${s.skateLivePE.toFixed(0)} J</span>
            <span class="text-amber-300">Heat: ${s.skateThermalLoss.toFixed(0)} J</span>
          </div>
          <div class="flex h-3 w-full rounded bg-slate-800 overflow-hidden">
            <div class="h-full bg-rose-500" style="width:${kePct}%"></div>
            <div class="h-full bg-sky-400" style="width:${pePct}%"></div>
            <div class="h-full bg-amber-400" style="width:${heatPct}%"></div>
          </div>
          <div class="flex justify-between text-[11px] text-slate-400">
            <span>Sum: ${(s.skateLiveKE + s.skateLivePE + s.skateThermalLoss).toFixed(0)} J</span>
            <span class="text-emerald-300">Total Constant: ${total.toFixed(0)} J</span>
          </div>
        </div>
      `;
      return;
    }

    if (slideIndex === 7) {
      const pTruck = calculateMomentum(s.truckMass, s.truckVel);
      const pBike = calculateMomentum(s.bikeMass, s.bikeVel);
      const ratio = pBike > 0 ? (pTruck / pBike).toFixed(1) : '∞';
      panel.innerHTML = `
        <div class="space-y-1.5 text-xs font-mono tabular-nums">
          <div class="flex justify-between">
            <span class="text-cyan-300">Truck Momentum</span>
            <strong class="text-white" data-testid="truck-p-readout">${pTruck.toLocaleString()} kg·m/s</strong>
          </div>
          <div class="flex justify-between">
            <span class="text-amber-300">Bicycle Momentum</span>
            <strong class="text-white">${pBike.toLocaleString()} kg·m/s</strong>
          </div>
          <div class="pt-1 border-t border-slate-800 text-[11px] text-slate-400">
            Truck has <strong class="text-cyan-200">${ratio}×</strong> the momentum of the bicycle.
          </div>
        </div>
      `;
      return;
    }

    if (slideIndex === 8) {
      const scen = calculateImpulseScenario(70, s.impulseSpeed, s.impulseWithAirbag);
      let canvas = panel.querySelector('#impulse-ft-canvas') as HTMLCanvasElement | null;
      if (!canvas) {
        panel.innerHTML = `
          <div class="space-y-2">
            <div class="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span id="imp-mode-label" class="font-semibold"></span>
              <span id="imp-dt-label" class="text-slate-300"></span>
            </div>
            <canvas id="impulse-ft-canvas" class="w-full h-[112px] rounded border border-slate-800"></canvas>
          </div>
        `;
        canvas = panel.querySelector('#impulse-ft-canvas') as HTMLCanvasElement;
      }
      const modeLabel = panel.querySelector('#imp-mode-label') as HTMLElement;
      const dtLabel = panel.querySelector('#imp-dt-label') as HTMLElement;
      modeLabel.textContent = s.impulseWithAirbag
        ? 'WITH AIRBAG (Safe Deceleration)'
        : 'WITHOUT AIRBAG (High-G Impact)';
      modeLabel.className = s.impulseWithAirbag
        ? 'font-semibold text-cyan-300'
        : 'font-semibold text-rose-400';
      dtLabel.textContent = `Δt = ${scen.durationSec.toFixed(3)}s · Peak ${(scen.peakForceN / 1000).toFixed(1)} kN`;
      renderImpulseGraph(canvas, s.impulseSpeed, s.impulseWithAirbag, s.impulseTime);
      return;
    }

    if (slideIndex === 9) {
      panel.innerHTML = `
        <div class="space-y-1.5 text-xs font-mono tabular-nums">
          <div class="flex justify-between">
            <span class="text-slate-400">Mode</span>
            <span class="font-semibold ${s.collisionElastic ? 'text-cyan-300' : 'text-amber-300'}">
              ${s.collisionElastic ? 'Elastic (Bounces)' : 'Inelastic (Sticks)'}
            </span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-300">Total Momentum Before</span>
            <strong class="text-cyan-200" data-testid="p-before">${s.collisionPBefore.toFixed(1)} kg·m/s</strong>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-300">Total Momentum After</span>
            <strong class="text-emerald-300" data-testid="p-after">${s.collisionPAfter.toFixed(1)} kg·m/s</strong>
          </div>
          <div class="pt-1 border-t border-slate-800 flex justify-between text-[11px] text-slate-400">
            <span>v₁′ = ${s.collisionV1.toFixed(1)} m/s</span>
            <span>v₂′ = ${s.collisionV2.toFixed(1)} m/s</span>
          </div>
        </div>
      `;
    }
  }

  private attachTiltEffects(): void {
    const cards = this.stageOverlay.querySelectorAll<HTMLElement>('[data-tilt-card]');
    cards.forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const nx = px - 0.5;
        const ny = py - 0.5;
        card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        card.style.transform = `perspective(950px) rotateX(${(-ny * 14).toFixed(1)}deg) rotateY(${(nx * 14).toFixed(1)}deg) translateY(-6px)`;
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translateY(0px)';
      });
    });
  }
}

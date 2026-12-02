/**
 * Accessible Photo-to-Video Animation Studio modal using server-side
 * POST /api/animate-video (Gemini Interactions API: gemini-omni-1.2-flash).
 * Supports 16:9 (landscape) and 9:16 (portrait) aspect ratios.
 */

export interface VideoStudioController {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
}

export function mountVideoStudio(parent: HTMLElement): VideoStudioController {
  let openState = false;
  let selectedImageBase64: string | null = null;
  let selectedMimeType = 'image/png';
  let aspectRatio: '16:9' | '9:16' = '16:9';
  let isGenerating = false;
  let currentVideoUrl: string | null = null;

  const backdrop = document.createElement('div');
  backdrop.className =
    'fixed inset-0 z-50 hidden items-center justify-center bg-[#030612]/85 p-4';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'video-studio-title');

  backdrop.innerHTML = `
    <div class="w-full max-w-2xl rounded-xl border border-cyan-400/30 bg-[#081028] text-slate-100 shadow-2xl overflow-hidden">
      <div class="flex items-center justify-between border-b border-slate-700/70 px-6 py-4">
        <div>
          <h2 id="video-studio-title" class="font-display text-lg font-bold tracking-wide text-cyan-200">
            Photo-to-Video Lab Studio
          </h2>
          <p class="mt-0.5 text-xs text-slate-400">
            Upload a physics diagram or photo and animate it into video (16:9 or 9:16) via Gemini Omni Flash.
          </p>
        </div>
        <button
          type="button"
          id="vs-close-btn"
          aria-label="Close Photo-to-Video Studio"
          class="rounded-lg border border-slate-600/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-200 whitespace-nowrap shrink-0"
        >
          Close
        </button>
      </div>

      <div class="max-h-[78vh] overflow-y-auto px-6 py-5 space-y-5">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Photo upload slot -->
          <div class="space-y-2">
            <label for="vs-file-input" class="block text-xs font-semibold text-slate-300">
              1. Upload Starting Photo
            </label>
            <div
              id="vs-dropzone"
              class="relative flex flex-col items-center justify-center rounded-lg border border-dashed border-cyan-500/40 bg-[#050a1c] p-4 text-center min-h-[176px]"
            >
              <img
                id="vs-preview-img"
                alt="Uploaded physics preview"
                class="hidden max-h-40 w-full rounded object-contain"
              />
              <div id="vs-upload-empty" class="space-y-2">
                <p class="text-sm font-medium text-slate-200">Choose a photo (PNG, JPG, WebP)</p>
                <p class="text-xs text-slate-400">Works great with lab equipment, graphs, or slide snapshots</p>
              </div>
              <input
                id="vs-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload photo to animate into video"
                class="mt-3 block w-full text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-cyan-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-cyan-200 hover:file:bg-cyan-500/30 cursor-pointer"
              />
            </div>
          </div>

          <!-- Aspect ratio & motion prompt -->
          <div class="space-y-4">
            <div class="space-y-2">
              <span class="block text-xs font-semibold text-slate-300">2. Video Aspect Ratio</span>
              <div class="grid grid-cols-2 gap-2" role="group" aria-label="Video aspect ratio">
                <button
                  type="button"
                  id="vs-ar-16-9"
                  aria-pressed="true"
                  class="rounded-lg border border-cyan-400 bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-100 whitespace-nowrap"
                >
                  16:9 Landscape
                </button>
                <button
                  type="button"
                  id="vs-ar-9-16"
                  aria-pressed="false"
                  class="rounded-lg border border-slate-700 bg-[#050a1c] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500 whitespace-nowrap"
                >
                  9:16 Portrait
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <label for="vs-prompt-input" class="block text-xs font-semibold text-slate-300">
                3. Motion Prompt
              </label>
              <textarea
                id="vs-prompt-input"
                rows="3"
                placeholder="Example: Animate glowing energy vectors flowing across this physics apparatus with slow cinematic camera movement."
                class="w-full rounded-lg border border-slate-700 bg-[#050a1c] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              ></textarea>
            </div>
          </div>
        </div>

        <!-- Status / Error banner -->
        <div
          id="vs-feedback"
          role="status"
          aria-live="polite"
          class="hidden rounded-lg border px-4 py-3 text-xs leading-relaxed"
        ></div>

        <!-- Generated video player -->
        <div id="vs-result-wrap" class="hidden space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-cyan-300">Generated Video Output</span>
            <a
              id="vs-download-link"
              download="physics-lab-animation.mp4"
              class="text-xs font-semibold text-amber-300 underline hover:text-amber-200"
            >
              Download MP4
            </a>
          </div>
          <video
            id="vs-video-player"
            controls
            playsinline
            class="w-full max-h-72 rounded-lg border border-slate-700 bg-black"
          ></video>
        </div>

        <!-- Action bar -->
        <div class="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            id="vs-capture-canvas-btn"
            class="rounded-lg border border-slate-600/90 bg-slate-800/70 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-200 whitespace-nowrap shrink-0"
          >
            Use Current 3D Slide Snapshot
          </button>

          <button
            type="button"
            id="vs-generate-btn"
            class="rounded-lg bg-cyan-400 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            Generate Video
          </button>
        </div>
      </div>
    </div>
  `;

  parent.appendChild(backdrop);

  const closeBtn = backdrop.querySelector('#vs-close-btn') as HTMLButtonElement;
  const fileInput = backdrop.querySelector('#vs-file-input') as HTMLInputElement;
  const previewImg = backdrop.querySelector('#vs-preview-img') as HTMLImageElement;
  const emptyHint = backdrop.querySelector('#vs-upload-empty') as HTMLDivElement;
  const ar16Btn = backdrop.querySelector('#vs-ar-16-9') as HTMLButtonElement;
  const ar9Btn = backdrop.querySelector('#vs-ar-9-16') as HTMLButtonElement;
  const promptInput = backdrop.querySelector('#vs-prompt-input') as HTMLTextAreaElement;
  const feedbackEl = backdrop.querySelector('#vs-feedback') as HTMLDivElement;
  const resultWrap = backdrop.querySelector('#vs-result-wrap') as HTMLDivElement;
  const videoPlayer = backdrop.querySelector('#vs-video-player') as HTMLVideoElement;
  const downloadLink = backdrop.querySelector('#vs-download-link') as HTMLAnchorElement;
  const captureBtn = backdrop.querySelector('#vs-capture-canvas-btn') as HTMLButtonElement;
  const generateBtn = backdrop.querySelector('#vs-generate-btn') as HTMLButtonElement;

  const setFeedback = (kind: 'info' | 'error' | 'success' | 'clear', msg = '') => {
    if (kind === 'clear') {
      feedbackEl.classList.add('hidden');
      feedbackEl.textContent = '';
      return;
    }
    feedbackEl.classList.remove(
      'hidden',
      'border-rose-500/50',
      'bg-rose-950/50',
      'text-rose-200',
      'border-cyan-500/40',
      'bg-cyan-950/40',
      'text-cyan-100',
      'border-emerald-500/40',
      'bg-emerald-950/40',
      'text-emerald-100',
    );
    if (kind === 'error') {
      feedbackEl.classList.add('border-rose-500/50', 'bg-rose-950/50', 'text-rose-200');
    } else if (kind === 'success') {
      feedbackEl.classList.add('border-emerald-500/40', 'bg-emerald-950/40', 'text-emerald-100');
    } else {
      feedbackEl.classList.add('border-cyan-500/40', 'bg-cyan-950/40', 'text-cyan-100');
    }
    feedbackEl.textContent = msg;
  };

  const setAspectRatio = (ratio: '16:9' | '9:16') => {
    aspectRatio = ratio;
    const is16 = ratio === '16:9';
    ar16Btn.setAttribute('aria-pressed', String(is16));
    ar9Btn.setAttribute('aria-pressed', String(!is16));

    ar16Btn.className = is16
      ? 'rounded-lg border border-cyan-400 bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-100 whitespace-nowrap'
      : 'rounded-lg border border-slate-700 bg-[#050a1c] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500 whitespace-nowrap';
    ar9Btn.className = !is16
      ? 'rounded-lg border border-cyan-400 bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-100 whitespace-nowrap'
      : 'rounded-lg border border-slate-700 bg-[#050a1c] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500 whitespace-nowrap';
  };

  const setPreviewDataUrl = (dataUrl: string, mimeType: string) => {
    selectedImageBase64 = dataUrl;
    selectedMimeType = mimeType;
    previewImg.src = dataUrl;
    previewImg.classList.remove('hidden');
    emptyHint.classList.add('hidden');
    setFeedback('clear');
  };

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewDataUrl(reader.result, file.type || 'image/png');
      }
    };
    reader.readAsDataURL(file);
  });

  captureBtn.addEventListener('click', () => {
    const canvas = document.querySelector(
      '[data-testid="physics-3d-canvas"]',
    ) as HTMLCanvasElement | null;
    if (!canvas) {
      setFeedback('error', '3D viewport canvas is not ready yet.');
      return;
    }
    try {
      const dataUrl = canvas.toDataURL('image/png');
      setPreviewDataUrl(dataUrl, 'image/png');
      if (!promptInput.value.trim()) {
        promptInput.value =
          'Animate this 3D physics laboratory scene with smooth orbital motion and glowing energy particles.';
      }
    } catch {
      setFeedback(
        'error',
        'Could not capture the WebGL frame. Please upload a PNG or JPG photo directly.',
      );
    }
  });

  ar16Btn.addEventListener('click', () => setAspectRatio('16:9'));
  ar9Btn.addEventListener('click', () => setAspectRatio('9:16'));

  generateBtn.addEventListener('click', async () => {
    if (isGenerating) return;
    if (!selectedImageBase64) {
      setFeedback(
        'error',
        'Please upload a photo (or capture the current 3D slide snapshot) first.',
      );
      return;
    }

    isGenerating = true;
    generateBtn.disabled = true;
    generateBtn.textContent = 'Generating Video...';
    resultWrap.classList.add('hidden');
    setFeedback(
      'info',
      `Sending image to gemini-omni-1.2-flash (${aspectRatio}). Video generation may take 30–90 seconds...`,
    );

    try {
      const resp = await fetch('/api/animate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: selectedImageBase64,
          mimeType: selectedMimeType,
          prompt: promptInput.value.trim(),
          aspectRatio,
          duration: '5s',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback('error', data?.error || `Server error (${resp.status}).`);
        return;
      }

      if (currentVideoUrl) {
        URL.revokeObjectURL(currentVideoUrl);
        currentVideoUrl = null;
      }

      if (data.videoBase64) {
        const binary = atob(data.videoBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || 'video/mp4' });
        currentVideoUrl = URL.createObjectURL(blob);
        videoPlayer.src = currentVideoUrl;
        downloadLink.href = currentVideoUrl;
        resultWrap.classList.remove('hidden');
        setFeedback('success', `Video ready (${aspectRatio}).`);
      } else if (data.videoUri) {
        videoPlayer.src = data.videoUri;
        downloadLink.href = data.videoUri;
        resultWrap.classList.remove('hidden');
        setFeedback('success', `Video ready (${aspectRatio}).`);
      } else {
        setFeedback('error', 'No video payload was returned by the server.');
      }
    } catch (err: unknown) {
      setFeedback(
        'error',
        err instanceof Error
          ? err.message
          : 'Network error while requesting video generation.',
      );
    } finally {
      isGenerating = false;
      generateBtn.disabled = false;
      generateBtn.textContent = 'Generate Video';
    }
  });

  const open = () => {
    openState = true;
    backdrop.classList.remove('hidden');
    backdrop.classList.add('flex');
  };

  const close = () => {
    openState = false;
    backdrop.classList.add('hidden');
    backdrop.classList.remove('flex');
  };

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  return {
    open,
    close,
    isOpen: () => openState,
  };
}

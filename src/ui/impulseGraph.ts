import {
  calculateImpulseScenario,
  sampleForceCurve,
} from '../physics/mechanics';

/**
 * Draws a crisp live Force-vs-Time (F-t) graph on a 2D canvas comparing
 * "With Airbag" (wide, lower peak) vs "Without Airbag" (narrow, extreme peak).
 * The shaded area under the curve equals the exact Impulse J = F * dt.
 */
export function renderImpulseGraph(
  canvas: HTMLCanvasElement,
  speedMs: number,
  withAirbag: boolean,
  simTimeSec: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 320;
  const h = canvas.clientHeight || 116;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // Dark lab plot background
  ctx.fillStyle = '#070e24';
  ctx.fillRect(0, 0, w, h);

  const padL = 36;
  const padR = 12;
  const padT = 16;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const bagScenario = calculateImpulseScenario(70, speedMs, true);
  const noBagScenario = calculateImpulseScenario(70, speedMs, false);
  const activeScenario = withAirbag ? bagScenario : noBagScenario;

  const maxTime = 0.28; // seconds
  const maxForce = Math.max(noBagScenario.peakForceN * 1.12, 1000);

  // Subtle coordinate grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const gy = padT + (plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(padL, gy);
    ctx.lineTo(w - padR, gy);
    ctx.stroke();
  }

  // Axes
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(w - padR, padT + plotH);
  ctx.stroke();

  // Ghost reference curve of the opposite mode for direct comparison
  const ghostScenario = withAirbag ? noBagScenario : bagScenario;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = (i / 80) * maxTime;
    const f = sampleForceCurve(t, ghostScenario.durationSec, ghostScenario.peakForceN);
    const x = padL + (t / maxTime) * plotW;
    const y = padT + plotH - (f / maxForce) * plotH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);

  // Active shaded Impulse area (J = integral F dt)
  const activeColor = withAirbag ? '#22d3ee' : '#f43f5e';
  const fillStyle = withAirbag
    ? 'rgba(34, 211, 238, 0.26)'
    : 'rgba(244, 63, 94, 0.28)';

  ctx.beginPath();
  ctx.moveTo(padL, padT + plotH);
  for (let i = 0; i <= 100; i++) {
    const t = (i / 100) * activeScenario.durationSec;
    const f = sampleForceCurve(t, activeScenario.durationSec, activeScenario.peakForceN);
    const x = padL + (t / maxTime) * plotW;
    const y = padT + plotH - (f / maxForce) * plotH;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(padL + (activeScenario.durationSec / maxTime) * plotW, padT + plotH);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();

  // Active curve stroke
  ctx.beginPath();
  for (let i = 0; i <= 100; i++) {
    const t = (i / 100) * activeScenario.durationSec;
    const f = sampleForceCurve(t, activeScenario.durationSec, activeScenario.peakForceN);
    const x = padL + (t / maxTime) * plotW;
    const y = padT + plotH - (f / maxForce) * plotH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = activeColor;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Live impact playhead dot synced with crash-test sled (impact starts at 0.85s)
  const impactElapsed = simTimeSec - 0.85;
  if (impactElapsed >= 0 && impactElapsed <= activeScenario.durationSec * 2.2) {
    const cursorT = Math.min(activeScenario.durationSec, impactElapsed * 0.45);
    const fNow = sampleForceCurve(
      cursorT,
      activeScenario.durationSec,
      activeScenario.peakForceN,
    );
    const cx = padL + (cursorT / maxTime) * plotW;
    const cy = padT + plotH - (fNow / maxForce) * plotH;

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Labels (cleanly spaced with zero overlap)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillText('F(t)', 4, 12);
  ctx.fillText('0s', padL - 2, h - 5);
  ctx.fillText('Time (s)', padL + plotW * 0.42, h - 5);

  const endX = padL + (activeScenario.durationSec / maxTime) * plotW;
  ctx.fillStyle = activeColor;
  ctx.fillText(
    `Δt=${activeScenario.durationSec.toFixed(2)}s`,
    Math.min(w - 58, Math.max(padL + 22, endX - 24)),
    h - 5,
  );

  // Peak & Area annotation
  ctx.fillText(
    `Peak: ${(activeScenario.peakForceN / 1000).toFixed(1)} kN  ·  J = ${activeScenario.impulseNs.toFixed(0)} N·s`,
    padL + 4,
    12,
  );

  ctx.restore();
}

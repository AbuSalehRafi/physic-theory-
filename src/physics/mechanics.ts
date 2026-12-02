/**
 * Pure, deterministic classical mechanics calculations for the 11-slide
 * interactive physics presentation.
 */

export const GRAVITY = 9.81; // m/s^2

export interface WorkResult {
  workJoules: number;
  effectiveForce: number;
  cosTheta: number;
}

/**
 * W = F * d * cos(theta)
 */
export function calculateWork(
  forceNewtons: number,
  distanceMeters: number,
  angleDegrees: number,
): WorkResult {
  const rad = (angleDegrees * Math.PI) / 180;
  const cosTheta = Math.cos(rad);
  const effectiveForce = forceNewtons * cosTheta;
  const workJoules = effectiveForce * distanceMeters;
  return {
    workJoules,
    effectiveForce,
    cosTheta,
  };
}

/**
 * Kinetic Energy: KE = 0.5 * m * v^2
 */
export function calculateKineticEnergy(massKg: number, velocityMs: number): number {
  return 0.5 * Math.max(0, massKg) * velocityMs * velocityMs;
}

/**
 * Gravitational Potential Energy: PE = m * g * h
 */
export function calculatePotentialEnergy(
  massKg: number,
  heightMeters: number,
  g = GRAVITY,
): number {
  return Math.max(0, massKg) * g * Math.max(0, heightMeters);
}

export interface EnergyPartition {
  kinetic: number;
  potential: number;
  thermal: number;
  total: number;
  speed: number;
}

/**
 * Given total mechanical energy, current height, and accumulated thermal loss,
 * computes exact KE, PE, thermal, and speed so KE + PE + thermal === total.
 */
export function calculateConservationPartition(
  massKg: number,
  maxHeightMeters: number,
  currentHeightMeters: number,
  thermalLossJoules = 0,
  g = GRAVITY,
): EnergyPartition {
  const m = Math.max(0.01, massKg);
  const total = calculatePotentialEnergy(m, maxHeightMeters, g);
  const clampedThermal = Math.min(total, Math.max(0, thermalLossJoules));
  const mechanicalRemaining = Math.max(0, total - clampedThermal);
  const potential = Math.min(
    mechanicalRemaining,
    calculatePotentialEnergy(m, Math.max(0, currentHeightMeters), g),
  );
  const kinetic = Math.max(0, mechanicalRemaining - potential);
  const speed = Math.sqrt((2 * kinetic) / m);
  return {
    kinetic,
    potential,
    thermal: clampedThermal,
    total,
    speed,
  };
}

export interface WorkEnergyResult {
  initialKE: number;
  finalKE: number;
  deltaKE: number;
  finalVelocity: number;
}

/**
 * Work-Energy Theorem: W = Delta KE = 0.5*m*v^2 - 0.5*m*u^2
 * Solves for the new velocity after applying net work W.
 */
export function applyWorkToVelocity(
  massKg: number,
  initialVelocityMs: number,
  workAddedJoules: number,
): WorkEnergyResult {
  const m = Math.max(0.01, massKg);
  const initialKE = calculateKineticEnergy(m, initialVelocityMs);
  const finalKE = Math.max(0, initialKE + workAddedJoules);
  const finalVelocity = Math.sqrt((2 * finalKE) / m);
  return {
    initialKE,
    finalKE,
    deltaKE: finalKE - initialKE,
    finalVelocity,
  };
}

/**
 * Momentum: p = m * v
 */
export function calculateMomentum(massKg: number, velocityMs: number): number {
  return Math.max(0, massKg) * velocityMs;
}

export interface ImpulseComparison {
  impulseNs: number;
  durationSec: number;
  averageForceN: number;
  peakForceN: number;
  safetyFactor: number;
}

/**
 * Impulse J = Delta p = m * (v - u) = F_avg * Delta t.
 * Compares crash-test stopping with an airbag (longer Delta t, much lower peak force)
 * versus without an airbag (short Delta t, extreme peak force).
 */
export function calculateImpulseScenario(
  massKg: number,
  initialSpeedMs: number,
  withAirbag: boolean,
): ImpulseComparison {
  const impulseNs = Math.abs(massKg * initialSpeedMs);
  // Airbag stretches deceleration from ~0.045s to ~0.24s (~5.3x longer)
  const durationSec = withAirbag ? 0.24 : 0.045;
  const averageForceN = impulseNs / durationSec;
  // Bell-curve (half-sine) impact pulse: F_peak = (pi / 2) * F_avg
  const peakForceN = averageForceN * (Math.PI / 2);
  const baselinePeak = (impulseNs / 0.045) * (Math.PI / 2);
  const safetyFactor = baselinePeak / Math.max(1e-6, peakForceN);
  return {
    impulseNs,
    durationSec,
    averageForceN,
    peakForceN,
    safetyFactor,
  };
}

/**
 * Evaluates a smooth half-sine force pulse F(t) whose integral from 0 to duration
 * equals the exact impulse J.
 */
export function sampleForceCurve(
  timeSec: number,
  durationSec: number,
  peakForceN: number,
): number {
  if (timeSec <= 0 || timeSec >= durationSec || durationSec <= 0) {
    return 0;
  }
  return peakForceN * Math.sin((Math.PI * timeSec) / durationSec);
}

export interface CollisionOutcome {
  v1: number;
  v2: number;
  momentumBefore: number;
  momentumAfter: number;
  keBefore: number;
  keAfter: number;
  keLost: number;
}

/**
 * 1D Collision Solver (Elastic or Perfectly Inelastic).
 * Always satisfies m1*u1 + m2*u2 === m1*v1 + m2*v2.
 */
export function solveCollision1D(
  m1: number,
  u1: number,
  m2: number,
  u2: number,
  elastic: boolean,
): CollisionOutcome {
  const mass1 = Math.max(0.01, m1);
  const mass2 = Math.max(0.01, m2);
  const totalMass = mass1 + mass2;
  const momentumBefore = mass1 * u1 + mass2 * u2;
  const keBefore =
    calculateKineticEnergy(mass1, u1) + calculateKineticEnergy(mass2, u2);

  let v1: number;
  let v2: number;

  if (elastic) {
    v1 = ((mass1 - mass2) * u1 + 2 * mass2 * u2) / totalMass;
    v2 = ((mass2 - mass1) * u2 + 2 * mass1 * u1) / totalMass;
  } else {
    const combinedV = momentumBefore / totalMass;
    v1 = combinedV;
    v2 = combinedV;
  }

  const momentumAfter = mass1 * v1 + mass2 * v2;
  const keAfter =
    calculateKineticEnergy(mass1, v1) + calculateKineticEnergy(mass2, v2);

  return {
    v1,
    v2,
    momentumBefore,
    momentumAfter,
    keBefore,
    keAfter,
    keLost: Math.max(0, keBefore - keAfter),
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAVITY,
  applyWorkToVelocity,
  calculateConservationPartition,
  calculateImpulseScenario,
  calculateKineticEnergy,
  calculateMomentum,
  calculatePotentialEnergy,
  calculateWork,
  sampleForceCurve,
  solveCollision1D,
} from './mechanics';

test('calculateWork follows W = F * d * cos(theta)', () => {
  const flat = calculateWork(50, 4, 0);
  assert.ok(Math.abs(flat.workJoules - 200) < 1e-9);

  const perpendicular = calculateWork(100, 10, 90);
  assert.ok(Math.abs(perpendicular.workJoules) < 1e-9);

  const angled = calculateWork(40, 5, 60);
  assert.ok(Math.abs(angled.workJoules - 100) < 1e-9);
});

test('KE and PE formulas match university physics definitions', () => {
  assert.equal(calculateKineticEnergy(2, 5), 25);
  assert.ok(Math.abs(calculatePotentialEnergy(3, 10) - 3 * GRAVITY * 10) < 1e-9);
});

test('Work-Energy theorem adds work directly into kinetic energy', () => {
  const res = applyWorkToVelocity(1000, 10, 150000);
  assert.equal(res.initialKE, 50000);
  assert.equal(res.finalKE, 200000);
  assert.equal(res.deltaKE, 150000);
  assert.ok(Math.abs(res.finalVelocity - 20) < 1e-9);
});

test('Conservation of Energy keeps KE + PE + thermal equal to total energy', () => {
  const lossless = calculateConservationPartition(4, 5, 2, 0);
  assert.ok(
    Math.abs(lossless.kinetic + lossless.potential - lossless.total) < 1e-9,
  );
  assert.equal(lossless.thermal, 0);

  const withFriction = calculateConservationPartition(4, 5, 1.5, 45);
  assert.ok(
    Math.abs(
      withFriction.kinetic + withFriction.potential + withFriction.thermal -
        withFriction.total,
    ) < 1e-9,
  );
});

test('Momentum and Impulse airbag comparison keeps impulse constant while reducing peak force', () => {
  assert.equal(calculateMomentum(2000, 15), 30000);

  const noBag = calculateImpulseScenario(70, 20, false);
  const withBag = calculateImpulseScenario(70, 20, true);

  // Same momentum change => identical impulse
  assert.equal(noBag.impulseNs, withBag.impulseNs);
  assert.equal(noBag.impulseNs, 1400);
  // Airbag stretches duration and drops peak force dramatically
  assert.ok(withBag.durationSec > noBag.durationSec * 4);
  assert.ok(withBag.peakForceN < noBag.peakForceN / 4);

  // Numerical integration of half-sine force pulse equals impulse J
  const steps = 1000;
  const dt = withBag.durationSec / steps;
  let area = 0;
  for (let i = 0; i < steps; i++) {
    area +=
      sampleForceCurve((i + 0.5) * dt, withBag.durationSec, withBag.peakForceN) *
      dt;
  }
  assert.ok(Math.abs(area - withBag.impulseNs) < 0.05);
});

test('1D Collisions conserve total momentum for both elastic and inelastic modes', () => {
  const elastic = solveCollision1D(2, 6, 4, -3, true);
  assert.ok(Math.abs(elastic.momentumBefore - elastic.momentumAfter) < 1e-9);
  assert.ok(Math.abs(elastic.keBefore - elastic.keAfter) < 1e-9);
  assert.ok(elastic.keLost < 1e-9);

  const inelastic = solveCollision1D(2, 6, 4, -3, false);
  assert.ok(Math.abs(inelastic.momentumBefore - inelastic.momentumAfter) < 1e-9);
  assert.equal(inelastic.v1, inelastic.v2);
  assert.ok(inelastic.keLost > 0);
});

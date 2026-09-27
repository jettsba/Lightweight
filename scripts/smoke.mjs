// End-to-end smoke test: drives a whole workout through the API the way the app does,
// then checks what the database gives back. Run it after a deploy, against any origin.
//
//   node scripts/smoke.mjs [base-url] [access-key]
//
// It creates two workouts and leaves them in the log, so point it at a local server
// (npm run dev, or vite preview) rather than the one holding real training data.
const BASE = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '');
const KEY = process.argv[3] ?? process.env.API_TOKEN ?? null;
const headers = { 'content-type': 'application/json', ...(KEY ? { authorization: `Bearer ${KEY}` } : {}) };

let failed = 0;
const ok = (cond, msg) => {
  if (!cond) failed++;
  console.log(`${cond ? 'pass' : 'FAIL'}  ${msg}`);
};
async function call(method, path, body) {
  const r = await fetch(`${BASE}/api${path}`, { method, headers, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(d)}`);
  return d;
}

const boot = await call('GET', '/bootstrap');
ok(boot.plan.exercises.length === 43, `plan carries 43 exercises (got ${boot.plan.exercises.length})`);
ok(boot.plan.days.length === 3, `plan has 3 days (got ${boot.plan.days.length})`);
if (boot.active) await call('DELETE', `/workouts/${boot.active.id}`);

// ---- a full day A, everything at the top of its range
const d1 = await call('POST', '/workouts', { dayCode: 'A', week: 1 });
const id1 = d1.workout.id;
ok(d1.exercises.length === 9, `day A week 1 has 9 exercises (got ${d1.exercises.length})`);
ok(!d1.deload, 'week 1 is not a deload');

const expectedSets = d1.exercises.reduce((n, e) => n + e.sets, 0);
for (const e of d1.exercises) {
  const w = e.initialWeight;
  await call('PUT', `/workouts/${id1}/exercises/${e.id}`, {
    weight: w,
    feeling: null,
    dropWeight: null,
    dropReps: e.hasDrop ? 10 : null,
    sets: Array.from({ length: e.sets }, (_, i) => ({
      idx: i,
      weight: e.scheme === 'rpt' && w !== null ? Math.round(w * (1 - 0.1 * i) * 4) / 4 : w,
      reps: e.scheme === 'distance' ? null : (e.ranges[i] ?? e.ranges[0])[1],
      distance: e.scheme === 'distance' ? e.targetDistance : null,
    })),
  });
}
const saved = await call('GET', `/workouts/${id1}`);
ok(Object.keys(saved.logs).length === 9, `all 9 exercises stored (got ${Object.keys(saved.logs).length})`);

const sum1 = await call('POST', `/workouts/${id1}/finish`);
ok(sum1.workout.status === 'done', 'workout finishes');
ok(sum1.verification.exercises === 9, `verification reads back 9 exercises (got ${sum1.verification.exercises})`);
ok(sum1.verification.sets === expectedSets, `verification reads back ${expectedSets} sets (got ${sum1.verification.sets})`);

// ---- the next session must see that history and act on it
const d2 = await call('POST', '/workouts', { dayCode: 'A', week: 2 });
const id2 = d2.workout.id;
ok(d2.exercises.every((e) => d2.last[e.id]), 'every exercise carries its previous log');
const benchLast = d2.last['batumi.a1'];
ok(benchLast.weight === 75, `bench history reads 75 kg (got ${benchLast.weight})`);

await call('PUT', `/workouts/${id2}/exercises/batumi.a1`, {
  weight: 77.5,
  feeling: null,
  dropWeight: null,
  dropReps: null,
  sets: [
    { idx: 0, weight: 77.5, reps: 6, distance: null },
    { idx: 1, weight: 70, reps: 8, distance: null },
    { idx: 2, weight: 62.5, reps: 10, distance: null },
  ],
});
const sum2 = await call('POST', `/workouts/${id2}/finish`);
const bench = sum2.achievements.find((a) => a.exerciseId === 'batumi.a1');
// 'pr' on a clean database, 'new_weight' when an earlier run already lifted more.
ok(bench && (bench.kind === 'pr' || bench.kind === 'new_weight'), `bench earns a weight badge (got ${bench?.kind ?? 'none'})`);
ok(bench?.detail === '75 → 77.5 kg', `badge reads the real step (got "${bench?.detail}")`);
ok(
  sum2.changes.some((c) => c.exerciseId === 'batumi.a1' && c.from === 75 && c.to === 77.5),
  'the weight change is in the log',
);

// ---- deload weeks thin the session out
const d3 = await call('POST', '/workouts', { dayCode: 'A', week: 6 });
ok(d3.deload, 'week 6 is a deload');
await call('DELETE', `/workouts/${d3.workout.id}`);

// ---- block 2 swaps the secondary lifts and keeps the anchors
const d4 = await call('POST', '/workouts', { dayCode: 'A', week: 8 });
const ids = d4.exercises.map((e) => e.id);
ok(ids.includes('batumi.a1'), 'block 2 keeps the bench anchor');
ok(ids.includes('batumi.a3b') && !ids.includes('batumi.a3'), 'block 2 swaps the chest-supported row');
ok(d4.exercises.length === 9, `block 2 still has 9 exercises (got ${d4.exercises.length})`);
await call('DELETE', `/workouts/${d4.workout.id}`);

// ---- history and the shapes the logs screen reads
const hist = await call('GET', '/history');
ok(hist.workouts.length >= 2, `history lists ${hist.workouts.length} finished workouts`);
ok(hist.workouts.every((w) => w.finishedAt), 'every listed workout is finished');
ok(hist.exercises.length === 43, `history carries the whole program (got ${hist.exercises.length})`);

// ---- the refusals the app depends on
const finished = await fetch(`${BASE}/api/workouts/${id1}/exercises/batumi.a1`, {
  method: 'PUT',
  headers,
  body: JSON.stringify({ weight: 10, sets: [{ idx: 0, reps: 5 }] }),
});
ok(finished.status === 409, `writing into a finished workout is refused (got ${finished.status})`);
const unknown = await fetch(`${BASE}/api/workouts/does-not-exist`, { headers });
ok(unknown.status === 404, `unknown workout is 404 (got ${unknown.status})`);
const badWeight = await fetch(`${BASE}/api/workouts/${id2}/exercises/batumi.a1`, {
  method: 'PUT',
  headers,
  body: JSON.stringify({ weight: -5, sets: [] }),
});
ok(badWeight.status === 409 || badWeight.status === 422, `a negative weight is refused (got ${badWeight.status})`);

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed === 0 ? 0 : 1);

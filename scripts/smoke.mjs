// End-to-end smoke test: signs in, drives a whole workout through the API the way the app
// does, then checks what the database gives back. Run it after a deploy, against any origin.
//
//   node scripts/smoke.mjs [base-url] [dev-code]
//
// Signing in needs the server to be running with AUTH_DEV_CODE set — `npm run dev` does that
// for you, and claims the Batumi owner account as OWNER_EMAIL (owner@example.com) for the smoke
// run to train on. It creates two workouts and leaves them in the log, so point it at a local server
// rather than the one holding real training data.
const BASE = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '');
const DEV_CODE = process.argv[3] ?? process.env.AUTH_DEV_CODE ?? '000000';
// The account that owns Batumi; `npm run dev` claims it under this address.
const OWNER = process.env.OWNER_EMAIL ?? 'owner@example.com';

let cookie = '';
const headers = () => ({ 'content-type': 'application/json', ...(cookie ? { cookie } : {}) });

let failed = 0;
const ok = (cond, msg) => {
  if (!cond) failed++;
  console.log(`${cond ? 'pass' : 'FAIL'}  ${msg}`);
};
async function call(method, path, body) {
  const r = await fetch(`${BASE}/api${path}`, { method, headers: headers(), body: body && JSON.stringify(body) });
  const d = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(d)}`);
  return d;
}

/** The real sign-in flow, with the dev code standing in for the email. `fetch` does not keep
 *  cookies, so the session is carried by hand. */
async function signIn(email) {
  await fetch(`${BASE}/api/auth/code`, { method: 'POST', headers: headers(), body: JSON.stringify({ email }) });
  const r = await fetch(`${BASE}/api/auth/session`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, code: DEV_CODE }),
  });
  if (!r.ok) throw new Error(`sign-in failed (${r.status}). Is AUTH_DEV_CODE set on the server?`);
  cookie = (r.headers.getSetCookie?.() ?? [r.headers.get('set-cookie')]).filter(Boolean).map((c) => c.split(';')[0]).join('; ');
  if (!cookie) throw new Error('sign-in returned no session cookie');
}

// ---- nothing is readable until you are signed in
const locked = await fetch(`${BASE}/api/bootstrap`, { headers: headers() });
ok(locked.status === 401, `bootstrap is locked when signed out (got ${locked.status})`);
const openHealth = await fetch(`${BASE}/api/health`);
ok(openHealth.ok, 'health answers without a session');

// ---- a new account has no plan: a welcome screen, not an error, and nothing to start
await signIn('fresh@example.com');
const fresh = await call('GET', '/bootstrap');
ok(fresh.plan === null, `a new account has no plan (got ${fresh.plan?.name})`);
ok(Array.isArray(fresh.plans) && fresh.plans.length === 0, 'and no plans listed');
const noPlan = await fetch(`${BASE}/api/workouts`, { method: 'POST', headers: headers(), body: JSON.stringify({ dayCode: 'A', week: 1 }) });
ok(noPlan.status === 409, `starting without a plan is refused (got ${noPlan.status})`);

// ---- the editor's round trip: make a plan, train-ready at once, rename it, delete it
const smokePlan = { name: 'Smoke plan', description: '', weeks: null, days: [{ title: 'Full body', items: [
  { name: 'Goblet squat', subtitle: '', scheme: 'double', measure: 'reps', role: 'base', sets: 3, ranges: [[8, 12]], initialWeight: 20,
    load: 'total', equipment: null, step: 2, rpt: null, hasDrop: false, tips: '', group: null },
  { name: 'Plank', subtitle: '', scheme: 'double', measure: 's', role: 'finisher', sets: 2, ranges: [[30, 60]], initialWeight: null,
    load: 'bodyweight', equipment: null, step: 0, rpt: null, hasDrop: false, tips: '', group: null },
] }] };
// A photo: the server only stores what starts like a JPEG or WebP, and serves it back as such.
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
const up = await fetch(`${BASE}/api/media`, { method: 'POST', headers: { ...headers(), 'content-type': 'image/jpeg' }, body: jpeg });
const photo = await up.json();
ok(up.status === 201 && /^[0-9a-f]{64}$/.test(photo.id), `a photo uploads (got ${up.status})`);
const notImage = await fetch(`${BASE}/api/media`, { method: 'POST', headers: { ...headers(), 'content-type': 'image/jpeg' }, body: '<svg/>' });
ok(notImage.status === 415, `anything that is not a JPEG or WebP is refused (got ${notImage.status})`);
smokePlan.days[0].items[0].photoId = photo.id;
smokePlan.days[0].items[1].photoId = 'f'.repeat(64); // never uploaded: dropped, not an error
const created = await call('POST', '/plans', smokePlan);
const back = await call('GET', `/plans/${created.id}`);
ok(back.days[0].items[0].photoId === photo.id && back.days[0].items[1].photoId === null, 'the plan keeps its photo and drops an unknown one');
const served = await fetch(`${BASE}/api/media/${photo.id}`, { headers: headers() });
ok(served.ok && served.headers.get('content-type') === 'image/jpeg' && served.headers.get('x-content-type-options') === 'nosniff', 'the photo is served as a JPEG, sniff-proof');
const withPlan = await call('GET', '/bootstrap');
ok(withPlan.plan?.id === created.id && withPlan.plan.exercises.length === 2, 'a new plan is created and becomes the active one');
const asDoc = await call('GET', `/plans/${created.id}`);
asDoc.name = 'Smoke plan, renamed';
await call('PUT', `/plans/${created.id}`, asDoc);
ok((await call('GET', '/bootstrap')).plans[0]?.name === 'Smoke plan, renamed', 'the plan saves an edit');
const broken = await fetch(`${BASE}/api/plans/${created.id}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ ...asDoc, days: [] }) });
ok(broken.status === 422, `a plan without days is refused (got ${broken.status})`);
await call('DELETE', `/plans/${created.id}`);
ok((await call('GET', '/bootstrap')).plan === null, 'deleting the only plan leaves the welcome screen');

// ---- the owner trains Batumi, split into two static plans
await signIn(OWNER);
const after = await fetch(`${BASE}/api/bootstrap`, { headers: headers() });
ok(after.ok, `bootstrap opens once signed in (got ${after.status})`);

const boot = await call('GET', '/bootstrap');
if (!boot.plan) {
  // The server was started without OWNER_EMAIL, so nobody owns Batumi under this address.
  console.log(`FAIL  ${OWNER} has no plan — start the server with OWNER_EMAIL=${OWNER}`);
  process.exit(1);
}
ok(boot.plan?.name === 'Batumi · Block 1', `the active plan is Block 1 (got ${boot.plan?.name})`);
ok(boot.plan.exercises.length === 28, `Block 1 carries 28 exercises (got ${boot.plan.exercises.length})`);
ok(boot.plan.days.length === 3, `plan has 3 days (got ${boot.plan.days.length})`);
ok(['Batumi · Block 1', 'Batumi · Block 2'].every((n) => boot.plans.some((p) => p.name === n)), `both blocks are listed (got ${boot.plans.map((p) => p.name).join(' | ')})`);
if (boot.active) await call('DELETE', `/workouts/${boot.active.id}`);

// ---- a full day A, everything at the top of its range
const d1 = await call('POST', '/workouts', { dayCode: 'A', week: 1, date: '2026-10-05' });
const id1 = d1.workout.id;
ok(d1.exercises.length === 9, `day A has 9 exercises (got ${d1.exercises.length})`);
ok(d1.workout.planName === 'Batumi · Block 1' && d1.workout.dayTitle === 'Press + quads', 'the workout keeps the plan and day names');
const walk = d1.exercises.find((e) => e.measure === 'm');
ok(walk && walk.ranges[0][1] === 40, 'the farmer\'s walk counts metres against 40');

const expectedSets = d1.exercises.reduce((n, e) => n + e.sets, 0);
for (const e of d1.exercises) {
  const w = e.initialWeight;
  const top = (i) => (e.ranges[i] ?? e.ranges[0])[1];
  await call('PUT', `/workouts/${id1}/exercises/${e.id}`, {
    weight: w,
    feeling: null,
    dropWeight: null,
    dropReps: e.hasDrop ? 10 : null,
    sets: Array.from({ length: e.sets }, (_, i) => ({
      idx: i,
      weight: e.scheme === 'rpt' && w !== null ? Math.round(w * (1 - 0.1 * i) * 4) / 4 : w,
      reps: e.measure === 'reps' ? top(i) : null,
      distance: e.measure === 'm' ? top(i) : null,
      seconds: e.measure === 's' ? top(i) : null,
    })),
  });
}
const saved = await call('GET', `/workouts/${id1}`);
ok(Object.keys(saved.logs).length === 9, `all 9 exercises stored (got ${Object.keys(saved.logs).length})`);
// Sent with no mark (null, as cached app versions do): stored as 'normal', never left empty.
ok(Object.values(saved.logs).every((l) => l.feeling === 'normal'), 'no feeling marked is logged as normal');
ok(Object.values(saved.logs).every((l) => l.snap && l.snap.name && l.snap.nameKey), 'every log carries a snapshot of the exercise');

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

// ---- history and the shapes the logs screen reads
const hist = await call('GET', '/history');
ok(hist.workouts.length >= 2, `history lists ${hist.workouts.length} finished workouts`);
ok(hist.workouts.every((w) => w.finishedAt), 'every listed workout is finished');
const loggedIds = new Set(hist.workouts.flatMap((w) => w.logs.map((l) => l.exerciseId)));
ok([...loggedIds].every((id) => hist.exercises.some((e) => e.id === id)), 'history carries every exercise its logs point at');

// ---- switching plans: Block 2 starts clean, with none of Block 1's weights
const block2 = boot.plans.find((p) => p.name === 'Batumi · Block 2');
await call('POST', `/plans/${block2.id}/activate`);
const b2 = await call('GET', '/bootstrap');
ok(b2.plan.id === block2.id && b2.plans.find((p) => p.id === block2.id).active, 'Block 2 becomes the active plan');
const d5 = await call('POST', '/workouts', { dayCode: 'A', week: 7 });
const b2bench = d5.exercises.find((e) => e.name === 'Bench press');
ok(d5.last[b2bench.id] === null, `Block 2 bench starts clean, not on Block 1's 77.5 (got ${JSON.stringify(d5.last[b2bench.id]?.weight ?? null)})`);
const busySwitch = await fetch(`${BASE}/api/plans/${boot.plan.id}/activate`, { method: 'POST', headers: headers() });
ok(busySwitch.status === 409, `switching plans mid-workout is refused (got ${busySwitch.status})`);
await call('DELETE', `/workouts/${d5.workout.id}`);
await call('POST', `/plans/${boot.plan.id}/activate`);
ok((await call('GET', '/bootstrap')).plan.id === boot.plan.id, 'and back to Block 1');

// ---- sharing: a public plan opens for anyone by code, a private one for no one
const { code } = await call('POST', `/plans/${boot.plan.id}/publish`, { weights: false });
ok(/^\d{7}$/.test(code), `publishing gives a 7-digit code (got ${code})`);
const anon = await fetch(`${BASE}/api/shared/${code}`);
const anonBody = await anon.json();
ok(anon.ok && anonBody.doc.days.length === 3, `a signed-out browser can read the shared plan (got ${anon.status})`);
ok(anonBody.doc.days.every((d) => d.items.every((e) => e.initialWeight === null && !e.id)), 'the preview carries no ids and no start weights');
const ownImport = await fetch(`${BASE}/api/shared/${code}/import`, { method: 'POST', headers: headers(), body: '{}' });
ok(ownImport.status === 409, `importing your own plan is refused (got ${ownImport.status})`);
const ownerCookie = cookie;
await signIn('importer@example.com');
const imported = await fetch(`${BASE}/api/shared/${code}/import`, { method: 'POST', headers: headers(), body: '{}' });
const importedBody = await imported.json();
ok(imported.status === 201 || imported.status === 409, `another account adds it (got ${imported.status})`);
const twice = await fetch(`${BASE}/api/shared/${code}/import`, { method: 'POST', headers: headers(), body: '{}' });
ok(twice.status === 409 && (await twice.json()).planId, 'adding it twice offers the existing copy');
ok(importedBody.id || importedBody.planId, 'the copy is on the importer\'s account');
cookie = ownerCookie;
await call('POST', `/plans/${boot.plan.id}/unpublish`);
const gone = await fetch(`${BASE}/api/shared/${code}`);
ok(gone.status === 404, `an unpublished plan is not found (got ${gone.status})`);

// ---- the refusals the app depends on
const finished = await fetch(`${BASE}/api/workouts/${id1}/exercises/batumi.a1`, {
  method: 'PUT',
  headers: headers(),
  body: JSON.stringify({ weight: 10, sets: [{ idx: 0, reps: 5 }] }),
});
ok(finished.status === 409, `writing into a finished workout is refused (got ${finished.status})`);
const unknown = await fetch(`${BASE}/api/workouts/does-not-exist`, { headers: headers() });
ok(unknown.status === 404, `unknown workout is 404 (got ${unknown.status})`);
const badWeight = await fetch(`${BASE}/api/workouts/${id2}/exercises/batumi.a1`, {
  method: 'PUT',
  headers: headers(),
  body: JSON.stringify({ weight: -5, sets: [] }),
});
ok(badWeight.status === 409 || badWeight.status === 422, `a negative weight is refused (got ${badWeight.status})`);

// ---- the whole point of accounts: someone else's workout is not merely forbidden, it is absent
const mine = cookie;
await signIn('other@example.com');
const theirs = await fetch(`${BASE}/api/workouts/${id1}`, { headers: headers() });
ok(theirs.status === 404, `another account cannot read this workout (got ${theirs.status})`);
const theirSwitch = await fetch(`${BASE}/api/plans/${boot.plan.id}/activate`, { method: 'POST', headers: headers() });
ok(theirSwitch.status === 404, `another account cannot take this plan (got ${theirSwitch.status})`);
const theirBoot = await call('GET', '/bootstrap');
ok(theirBoot.doneCount === 0, `a fresh account starts with an empty log (got ${theirBoot.doneCount})`);
cookie = mine;

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed === 0 ? 0 : 1);

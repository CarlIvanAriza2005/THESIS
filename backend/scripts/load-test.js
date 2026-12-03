// Simulates a class using the site at the same time, and reports the response times measured.
//   node --env-file=.env scripts/load-test.js --url https://BACKEND [--students 50] [--ramp 60]
//        [--rounds 5] [--think 5] [--ai]
// Signs in as e2e-test-s1@logic-lab.local .. (PARTICIPANT_PASSWORD), so every account it uses is
// already excluded from the study statistics. It saves practice attempts for those accounts.
// --ramp: seconds over which sign-ins are spread. --think: average seconds between questions.
// --ai: also request the explanation after a wrong answer (uses the OpenAI key, costs money).
const args = process.argv.slice(2);
const value = (name, fallback) => { const i = args.indexOf(name); return i === -1 ? fallback : args[i + 1]; };
const base = value('--url'), students = Number(value('--students', 50)), ramp = Number(value('--ramp', 60));
const rounds = Number(value('--rounds', 5)), think = Number(value('--think', 5)), ai = args.includes('--ai');
const password = process.env.PARTICIPANT_PASSWORD;
if (!/^https?:\/\//.test(base ?? '') || !password || ![students, ramp, rounds, think].every(Number.isFinite)) throw new Error('Give --url, and set PARTICIPANT_PASSWORD.');

const times = {}, failures = {};
const sleep = seconds => new Promise(r => setTimeout(r, seconds * 1000));
async function call(label, method, path, { token, body, limit = 15 } = {}) {
  const started = performance.now();
  let status = 'timeout', data = null;
  try {   // the same deadlines as the browser: 60 s for sign-in, 15 s for the rest
    const r = await fetch(`${base.replace(/\/$/, '')}/api/v1${path}`, { method, signal: AbortSignal.timeout(limit * 1000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    data = await r.json(); status = r.ok ? 'ok' : `${r.status} ${data?.error?.code ?? ''}`;
  } catch (error) { if (error.name !== 'TimeoutError') status = `network ${error.cause?.code ?? error.name}`; }
  (times[label] ??= []).push(performance.now() - started);
  if (status !== 'ok') failures[`${label}: ${status}`] = (failures[`${label}: ${status}`] ?? 0) + 1;
  return status === 'ok' ? data : null;
}
async function student(n) {
  await sleep(ramp * (n - 1) / students);
  const signedIn = await call('sign in', 'POST', '/auth/login', { body: { email: `e2e-test-s${n}@logic-lab.local`, password }, limit: 60 });
  const token = signedIn?.accessToken ?? signedIn?.token;
  if (!token) return false;
  await Promise.all([call('session', 'GET', '/session', { token }), call('consent status', 'GET', '/research/consent', { token }), call('home', 'GET', '/dashboard', { token })]);
  const list = await call('question list', 'GET', '/exercises', { token });
  const exercises = list?.exercises ?? [];
  if (!exercises.length) return false;
  for (let i = 0; i < rounds; i++) {
    await sleep(think * (0.5 + Math.random()));
    const id = exercises[Math.floor(Math.random() * exercises.length)].exerciseId;
    const exercise = await call('open question', 'GET', `/exercises/${id}`, { token });
    if (!exercise) continue;
    await sleep(think * (0.5 + Math.random()));
    const pick = () => (Math.random() < 0.5 ? 'true' : 'false');
    const result = await call('check answer', 'POST', `/exercises/${id}/attempts`, { token, body: { response: { finalValue: pick(),
      intermediateValues: (exercise.intermediateSteps ?? []).map(s => ({ operationPath: s.operationPath, value: pick() })) } } });
    if (!result) continue;
    const diagnostic = await call('feedback', 'GET', `/attempts/${result.attemptId}/diagnostics`, { token });
    if (ai && diagnostic?.violations?.length) await call('AI explanation', 'POST', `/attempts/${result.attemptId}/explanation`, { token, body: {} });
  }
  await call('progress', 'GET', '/progress', { token });
  return true;
}
const started = performance.now();
const finished = (await Promise.all(Array.from({ length: students }, (_, i) => student(i + 1)))).filter(Boolean).length;
console.log(`${finished} of ${students} students got through; ${Math.round((performance.now() - started) / 1000)} s in total (sign-ins over ${ramp} s)`);
console.table(Object.fromEntries(Object.entries(times).map(([label, list]) => {
  const s = list.sort((a, b) => a - b), at = q => `${(s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] / 1000).toFixed(2)} s`;
  return [label, { requests: s.length, median: at(0.5), '95%': at(0.95), slowest: at(1) }];
})));
console.log(Object.keys(failures).length ? failures : 'No failed requests.');
if (Object.keys(failures).length) process.exitCode = 1;

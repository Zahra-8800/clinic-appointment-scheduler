/* ---------- helpers ---------- */
const mulberry32 = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const $ = id => document.getElementById(id);
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/* ---------- demand generation (shared by both strategies => fair comparison) ---------- */
function makeDay(cfg, rng) {
  const perDoc = [];
  const slots = (CLOSE - OPEN) / SLOT;
  for (let d = 0; d < cfg.doctors; d++) {
    const n = Math.round(slots * cfg.load / 100 / 1.3); // requests; avg length ~1.3 slots
    const reqs = [];
    for (let i = 0; i < n; i++) {
      reqs.push({
        pref: OPEN + Math.floor(rng() * slots) * SLOT,
        dur: rng() < 0.3 ? 30 : 15,
        ns: rng() < cfg.noshow / 100,
        act: rng(), host: rng()
      });
    }
    let u = Math.floor(cfg.urgent) + (rng() < cfg.urgent % 1 ? 1 : 0);
    const walk = [];
    while (u--) walk.push({ arr: OPEN + Math.floor(rng() * ((CLOSE - OPEN - 30))), dur: rng() < 0.5 ? 15 : 30, act: rng() });
    perDoc.push({ reqs, walk });
  }
  return perDoc;
}

/* ---------- one doctor-day: book with interval tree, then run the queue ---------- */
function runDoctorDay(day, cfg, overbook) {
  const tree = new IntervalTree(), appts = [];
  const maxOver = overbook ? Math.floor(((CLOSE - OPEN) / SLOT) * cfg.noshow / 100 * cfg.factor) : 0;
  let over = 0, rejected = 0;

  for (const r of day.reqs) {
    let t = tree.firstFree(r.pref, r.dur, CLOSE, SLOT);
    if (t < 0) t = tree.firstFree(OPEN, r.dur, CLOSE, SLOT);
    if (t >= 0) { tree.insert(t, t + r.dur); appts.push({ ...r, start: t, kind: 'sched' }); }
    else if (over < maxOver && appts.length) {
      const host = appts.filter(a => a.kind === 'sched')[Math.floor(r.host * appts.length) % appts.filter(a => a.kind === 'sched').length];
      appts.push({ ...r, start: host.start, kind: 'over' }); over++;
    } else rejected++;
  }

  // arrivals: patients who show up
  const ev = [];
  const real = (dur, act) => Math.max(8, Math.round(dur * (0.7 + 0.7 * act)));
  const log = [];
  for (const a of appts) {
    if (a.ns) log.push({ start: a.start, dur: a.dur, kind: a.kind, noshow: true });
    else ev.push({ arr: a.start, urgent: false, dur: real(a.dur, a.act), kind: a.kind });
  }
  for (const w of day.walk) ev.push({ arr: w.arr, urgent: true, dur: real(w.dur, w.act), kind: 'urgent' });
  ev.sort((a, b) => a.arr - b.arr);

  let t = OPEN, i = 0, busy = 0, idle = 0, queue = [];
  const waits = [], urgentWaits = [];
  while (i < ev.length || queue.length) {
    if (!queue.length && t < ev[i].arr) { idle += ev[i].arr - t; t = ev[i].arr; }
    while (i < ev.length && ev[i].arr <= t) queue.push(ev[i++]);
    queue.sort((a, b) => (b.urgent - a.urgent) || (a.arr - b.arr)); // urgent first, then FIFO
    const p = queue.shift(), w = t - p.arr;
    waits.push(w); if (p.urgent) urgentWaits.push(w);
    log.push({ start: t, dur: p.dur, kind: p.kind, wait: w });
    t += p.dur; busy += p.dur;
  }
  if (t < CLOSE) idle += CLOSE - t;
  return { waits, urgentWaits, busy, idle, overtime: Math.max(0, t - CLOSE), rejected, over,
    noshows: appts.filter(a => a.ns).length, booked: appts.length, log };
}

/* ---------- full simulation ---------- */
function simulate(cfg, overbook) {
  const rng = mulberry32(cfg.seed);
  const S = { waits: [], urgent: [], daily: [], busy: 0, overtime: 0, rejected: 0, over: 0, noshows: 0, booked: 0, logs: [] };
  for (let d = 0; d < cfg.days; d++) {
    const demand = makeDay(cfg, rng), dayWaits = [], dayLog = [];
    for (const dd of demand) {
      const r = runDoctorDay(dd, cfg, overbook);
      S.waits.push(...r.waits); S.urgent.push(...r.urgentWaits); dayWaits.push(...r.waits);
      S.busy += r.busy; S.overtime += r.overtime; S.rejected += r.rejected; S.over += r.over;
      S.noshows += r.noshows; S.booked += r.booked; dayLog.push(r.log);
    }
    S.daily.push(avg(dayWaits)); S.logs.push(dayLog);
  }
  S.served = S.waits.length;
  S.util = S.busy / (cfg.days * cfg.doctors * (CLOSE - OPEN)) * 100;
  S.overtimeAvg = S.overtime / (cfg.days * cfg.doctors);
  return S;
}

/* ---------- UI ---------- */
let results = null, cfgG = null;
const sliders = { doctors: '', days: '', load: '%', noshow: '%', urgent: '', factor: '' };
for (const k in sliders) {
  const el = $(k), out = $('v' + k[0].toUpperCase() + k.slice(1));
  const up = () => out.textContent = el.value + sliders[k]; el.oninput = up; up();
}

function readCfg() {
  return { doctors: +$('doctors').value, days: +$('days').value, load: +$('load').value, noshow: +$('noshow').value,
    urgent: +$('urgent').value, factor: +$('factor').value, seed: +$('seed').value || 1 };
}

function card(title, S, best) {
  const rows = [
    ['90th percentile wait', pct(S.waits, .9).toFixed(0) + ' min'],
    ['Longest wait', Math.max(0, ...S.waits).toFixed(0) + ' min'],
    ['Urgent patients\u2019 avg wait', avg(S.urgent).toFixed(1) + ' min'],
    ['Patients served', S.served],
    ['No-shows', S.noshows],
    ['Turned away (fully booked)', S.rejected],
    ['Overbooked appointments', S.over],
    ['Doctor utilization', S.util.toFixed(1) + '%'],
    ['Avg overtime / doctor-day', S.overtimeAvg.toFixed(1) + ' min']
  ].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  return `<div class="card ${best ? 'best' : ''}"><h3>${title}</h3><div class="big">${avg(S.waits).toFixed(1)} <small>min average wait</small></div><table>${rows}</table></div>`;
}

function render(A, B, cfg) {
  const dWait = avg(B.waits) - avg(A.waits), dServed = B.served - A.served, dRej = B.rejected - A.rejected, dUtil = B.util - A.util;
  const sign = n => (n > 0 ? '+' : '') + n;
  $('cards').innerHTML = card('Without overbooking', A, avg(A.waits) <= avg(B.waits)) + card('With overbooking', B, avg(B.waits) < avg(A.waits)) +
    `<div class="card" style="grid-column:1/-1"><h3>Trade-off</h3><div class="delta ${dWait > 0 ? 'bad' : ''}">
    Overbooking changes average wait by ${sign(dWait.toFixed(1))} min, patients served by ${sign(dServed)}, turned-away patients by ${sign(dRej)}, utilization by ${sign(dUtil.toFixed(1))} pts.</div>
    <p class="hint" style="margin-top:10px">Overbooking helps when no-shows leave idle gaps; it hurts when too many patients actually show up. Try changing the no-show rate and aggressiveness above.</p></div>`;
  drawChart(A.daily, B.daily);
  $('dayPick').max = cfg.days; $('dayPick').value = Math.min($('dayPick').value, cfg.days) || 1;
  drawDay(); $('results').hidden = false;
}

function drawChart(a, b) {
  const W = 800, H = 260, L = 46, R = 14, T = 14, Bm = 34, n = a.length;
  const max = Math.max(5, ...a, ...b) * 1.1;
  const x = i => L + (n === 1 ? 0 : i * (W - L - R) / (n - 1)), y = v => H - Bm - v / max * (H - T - Bm);
  let s = '';
  for (let k = 0; k <= 4; k++) { const v = max * k / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#eee"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#888">${v.toFixed(0)}</text>`; }
  for (let i = 0; i < n; i += Math.ceil(n / 12)) s += `<text x="${x(i)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#888">${i + 1}</text>`;
  s += `<text x="${(W + L) / 2}" y="${H - 1}" font-size="11" text-anchor="middle" fill="#888">working day</text><text x="12" y="${T + 8}" font-size="11" fill="#888">min</text>`;
  const line = (d, c) => `<polyline fill="none" stroke="${c}" stroke-width="2.5" points="${d.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`;
  $('chart').innerHTML = s + line(a, '#3b82c4') + line(b, '#a5c421');
}

function drawDay() {
  if (!results) return;
  const S = results[+$('strategy').value], day = Math.max(1, Math.min(cfgG.days, +$('dayPick').value || 1)) - 1;
  const span = CLOSE - OPEN;
  let h = '';
  S.logs[day].forEach((log, d) => {
    const blocks = log.map(b => {
      const cls = b.noshow ? 'noshow' : b.kind === 'over' ? 'over' : b.kind === 'urgent' ? 'urgent' : 'sched';
      const left = (b.start - OPEN) / span * 100, w = Math.max(1.2, b.dur / span * 100);
      const tip = `${hhmm(b.start)}–${hhmm(b.start + b.dur)}${b.noshow ? ' no-show' : ' wait ' + b.wait + ' min'}`;
      return `<div class="blk ${cls}" style="left:${left}%;width:${w}%" title="${tip}">${b.noshow ? '✕' : b.wait}</div>`;
    }).join('');
    h += `<div class="dr"><span>Doctor ${d + 1} · ${log.filter(b => !b.noshow).length} seen, ${log.filter(b => b.noshow).length} no-show</span><div class="tl">${blocks}</div></div>`;
  });
  $('timeline').innerHTML = h + `<div class="axis"><span>09:00</span><span>11:00</span><span>13:00</span><span>15:00</span><span>17:00</span></div><p class="hint">Number inside a block = minutes that patient waited.</p>`;
}

function runSim(fromUser) {
  cfgG = readCfg();
  results = [simulate(cfgG, false), simulate(cfgG, true)];
  render(results[0], results[1], cfgG);
  if (fromUser) {
    const b = $('run'); b.textContent = '✓ Updated';
    setTimeout(() => b.textContent = '▶ Run simulation', 1200);
    $('results').scrollIntoView({ behavior: 'smooth' });
  }
}
$('run').onclick = () => runSim(true);
$('rnd').onclick = () => { $('seed').value = Math.floor(Math.random() * 100000); runSim(true); };
$('strategy').onchange = $('dayPick').oninput = drawDay;

// Kaggle "Medical Appointment No Shows": column "No-show" holds Yes/No
$('csv').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const lines = (await f.text()).split(/\r?\n/).filter(Boolean);
  const head = lines.shift().split(',').map(s => s.trim().replace(/"/g, '').toLowerCase());
  const idx = head.findIndex(h => h.replace(/[-_ ]/g, '') === 'noshow');
  if (idx < 0) { $('note').textContent = 'Could not find a "No-show" column in that file.'; return; }
  let yes = 0, total = 0;
  for (const l of lines) { const v = (l.split(',')[idx] || '').replace(/"/g, '').trim().toLowerCase(); if (v === 'yes' || v === 'no') { total++; if (v === 'yes') yes++; } }
  if (!total) { $('note').textContent = 'No Yes/No values found in the No-show column.'; return; }
  const rate = Math.round(yes / total * 100);
  $('noshow').value = Math.min(40, +(yes / total * 100).toFixed(1)); $('noshow').oninput();
  $('note').textContent = `Loaded ${total.toLocaleString()} appointments: no-show rate ${(yes / total * 100).toFixed(1)}%.`;
};


/* ---------- live bookings made through the website form ---------- */
const today = new Date().toISOString().slice(0, 10);
$('liveDate').value = today;
function drawLive() {
  const date = $('liveDate').value; let data = [];
  try { data = JSON.parse(localStorage.getItem('appointments')) || []; } catch (e) {}
  let rows = '';
  for (const dept in DEPARTMENTS) {
    const free = freeSlots(data, dept, date), n = data.filter(a => a.department === dept && a.date === date).length;
    rows += `<tr><td>${dept}</td><td>${DEPARTMENTS[dept]}</td><td>${n}</td><td>${free.length}</td><td>${free.length ? fmt(free[0]) : 'fully booked'}</td></tr>`;
  }
  $('liveTable').innerHTML = rows;
  const day = data.filter(a => a.date === date).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  $('liveList').innerHTML = day.length ? day.map(a => `<tr><td>${esc(a.time || '—')}</td><td>${esc(a.department)}</td><td>${esc(a.name)}</td></tr>`).join('') : '<tr><td colspan="3">No bookings for this date yet. Make one on the website form.</td></tr>';
}
$('liveDate').oninput = drawLive; drawLive();
runSim(false);

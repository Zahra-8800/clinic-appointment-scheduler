/* ---------- Interval tree (augmented BST: each node keeps max end of its subtree) ---------- */
class IntervalTree {
  constructor() { this.root = null; this.size = 0; }
  insert(s, e) {
    const node = { s, e, max: e, l: null, r: null };
    this.size++;
    if (!this.root) { this.root = node; return; }
    let n = this.root;
    for (;;) {
      n.max = Math.max(n.max, e);
      const side = s < n.s ? 'l' : 'r';
      if (!n[side]) { n[side] = node; return; }
      n = n[side];
    }
  }
  // any stored interval overlapping [s, e) in O(log n) on average
  findOverlap(s, e) {
    let n = this.root;
    while (n) {
      if (n.s < e && s < n.e) return n;
      n = (n.l && n.l.max > s) ? n.l : n.r;
    }
    return null;
  }
  // earliest start >= from where [t, t+dur) is free and ends by close
  firstFree(from, dur, close, step) {
    let t = from;
    while (t + dur <= close) {
      const o = this.findOverlap(t, t + dur);
      if (!o) return t;
      t = Math.ceil(o.e / step) * step; // jump past the blocking interval
    }
    return -1;
  }
}


/* ---------- shared clinic settings + helpers (used by the website form AND the scheduler) ---------- */
const OPEN = 9 * 60, CLOSE = 17 * 60, SLOT = 15;
const DEPARTMENTS = { 'General health': 'Dr. Nate Baston', 'Cardiology': 'Dr. Miasha Nakahara', 'Dental': 'Dental specialist' };
const toMin = t => { const p = t.split(':'); return +p[0] * 60 + +p[1]; };
const fmt = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function buildTree(appts, dept, date, ignoreId) {
  const t = new IntervalTree();
  for (const a of appts) if (a.department === dept && a.date === date && a.time && a.id !== ignoreId) { const s = toMin(a.time); t.insert(s, s + SLOT); }
  return t;
}
function freeSlots(appts, dept, date, ignoreId) {
  const t = buildTree(appts, dept, date, ignoreId), out = [];
  for (let s = OPEN; s + SLOT <= CLOSE; s += SLOT) if (!t.findOverlap(s, s + SLOT)) out.push(s);
  return out;
}

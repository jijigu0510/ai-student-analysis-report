/* ============================================================
 *  수능 최저 자동 점검 — 판정기
 *  csat_data.js 의 '최저기준' 문장을 읽어 등급과 비교한다.
 *  읽지 못한 조건은 버리지 않고 '조건 확인'으로 남긴다(충족으로 단정하지 않는다).
 * ============================================================ */
(function (root) {
  const SCI = /물리|화학|생명|지구|과학/, SOC = /윤리|지리|세계사|동아시아|경제|정치|법|사회|역사/;
  const kindOf = n => { n = String(n || ''); return /사회|윤리/.test(n) ? '사' : SCI.test(n) ? '과' : SOC.test(n) ? '사' : ''; };
  const mathOf = n => { n = String(n || ''); return /미적|미분|기하/.test(n) ? '미기' : /확률|확통|통계/.test(n) ? '확' : ''; };

  const TOK = '(?:국|수|영|탐|과|사|직|한|택)[12]?(?:\\((?:미\\/기|미|확|탐|절사|직1|일부|\\d)\\)|\\/직)*';
  const POOL = TOK + '(?:\\s*,\\s*' + TOK + ')*';
  const RULE = new RegExp('(?<![가-힣])(' + POOL + ')\\s*(?:중\\s*)?(?:⏎\\s*)?(?:(\\d)개\\s*(?:⏎\\s*)?)?(합|각|평균)?\\s*(\\d+)(?:\\s*~\\s*(\\d+))?(?:등급(?!은))?(?!\\s*(?:개|등급|과목|합))', 'g');
  const LABEL = /((?:\([^()]*\)|[^\s:⏎*()])+)\s*:\s*(?:⏎\s*)?$/;
  const S = '(?:국|수|영|탐|과|사)(?:\\((?:미\\/기|1)\\))?';
  const INC = new RegExp('(?<![가-힣])\\(?(' + S + '(?:\\s*[,/]\\s*' + S + ')*)(?:\\s*1개)?\\s*포함(?!\\s*(?:시|탐|3합|\\)?\\s*필수))\\)?', 'g');

  const splitTop = t => { const o = []; let d = 0, c = ''; for (const ch of t) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o.filter(Boolean); };
  const token = t => ({ t, b: t[0], idx: +(/^[탐과사]([12])/.exec(t) || [])[1] || 0, one: /\(1\)|직1/.test(t), cut: /절사/.test(t), voc: /직/.test(t), mk: /미\/기|\(미\)/.test(t) ? '미기' : /확/.test(t) ? '확' : '', odd: /\(탐\)|일부/.test(t) });

  // 판정에 쓴 조건을 지우고 남은 글 = 사람이 봐야 하는 조건
  function conds(c, gap) {
    let r = gap;
    r = r.replace(/(?<![가-힣])한\s*(\d)(?![\d개])/g, (m, n) => { c.han = +n; return ''; });
    r = r.replace(/(?<![가-힣])영\s*(\d)(?![\d개]|\s*등급)/g, (m, n) => { c.eng = +n; return ''; });
    r = r.replace(INC, (m, list) => { const masked = list.replace(/미\/기/g, '미기'); c.inc.push(...(masked.includes('/') ? [masked.split('/')] : masked.split(',').map(x => [x])).map(a => a.map(x => x.trim()))); return ''; });
    return r;
  }
  const clean = s => s.replace(/⏎/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,/)(·]+|[\s,/(·]+$/g, '').trim();

  function parse(text) {
    const raw = String(text || '').trim();
    if (!raw || /^없음\.?$/.test(raw)) return { none: true, clauses: [], notes: '' };
    let s = raw.replace(/\s*\n\s*/g, ' ⏎ ').replace(/수,\(미\/기\)/g, '수(미/기)').replace(/\(영,탐\)\(1\)/g, '택');
    let engUp = false; s = s.replace(/,?\s*[*※]?\s*영\s*2등급은\s*1등급으로\s*인정/g, () => { engUp = true; return ' '; });
    const ms = []; let m; RULE.lastIndex = 0;
    while ((m = RULE.exec(s))) {
      const single = !m[2] && !m[3];
      const before = s.slice(0, m.index);
      if (single && !(/^수/.test(m[1]) && !m[1].includes(',') && /(?::|또는)\s*$/.test(before))) { RULE.lastIndex = m.index + m[1].length; continue; }
      ms.push({ i: m.index, e: RULE.lastIndex, pool: splitTop(m[1]).map(token), n: m[2] ? +m[2] : 0, how: m[3] || '각', lo: +m[4], hi: m[5] ? +m[5] : +m[4], src: m[0] });
    }
    const clauses = []; let notes = [];
    let head = s.slice(0, ms.length ? ms[0].i : s.length), label = '';
    const takeLabel = g => { const k = LABEL.exec(g); return k ? [g.slice(0, k.index), k[1].replace(/^[,/·]+/, '')] : [g, '']; };
    { const [rest, l] = takeLabel(head); label = l; if (clean(rest)) notes.push(clean(rest)); }
    ms.forEach((x, i) => {
      let gap = s.slice(x.e, i + 1 < ms.length ? ms[i + 1].i : s.length), next = '', or = false;
      if (i + 1 < ms.length) { if (/또는\s*(?:⏎\s*)?$/.test(gap)) { or = true; gap = gap.replace(/또는\s*(?:⏎\s*)?$/, ''); } else [gap, next] = takeLabel(gap); }
      const c = { label, pool: x.pool, n: x.n || x.pool.length, how: x.how, lo: x.how === '평균' ? x.lo * (x.n || x.pool.length) : x.lo, hi: x.how === '평균' ? x.hi * (x.n || x.pool.length) : x.hi, inc: [], han: 0, eng: 0, engUp, rest: '' };
      if (x.how === '평균') c.how = '합';
      const star = gap.search(/[*※]/), own = star < 0 ? gap : gap.slice(0, star), note = star < 0 ? '' : gap.slice(star);
      c.rest = clean(conds(c, own)); if (clean(note)) notes.push(clean(note));
      c.text = clean(s.slice(x.i, x.e).replace('택', '(영,탐)(1)') + (own.trim() ? ' ' + own : ''));
      if (x.pool.some(t => t.odd)) c.rest = clean(c.rest + ' ' + x.pool.filter(t => t.odd).map(t => t.t).join(','));
      const prev = clauses[clauses.length - 1];
      if (prev && prev.open) {   // 앞 기준 '또는' 이 기준
        const a = prev.alts[prev.alts.length - 1]; if (!a.han && !a.eng && !a.inc.length) { a.han = c.han; a.eng = c.eng; a.inc = c.inc; }
        prev.alts.push(c); prev.open = or; prev.text += ' 또는 ' + c.text;
      } else clauses.push({ label, alts: [c], text: c.text, open: or });
      if (!or) label = next;
    });
    return { none: false, clauses, notes: notes.join(' / '), unread: !clauses.length };
  }

  /* 등급: {국,수,영,한, 탐:[{g,name}], 수선택} */
  function values(tok, g, loose) {   // → {v, name} | null(쓸 수 없음)
    if (tok.b === '국') return g.국 ? { v: g.국, name: '국' } : null;
    if (tok.b === '영') return g.영 ? { v: g.영, name: '영' } : null;
    if (tok.b === '한') return g.한 ? { v: g.한, name: '한' } : null;
    if (tok.b === '수') { if (!g.수) return null; const k = mathOf(g.수선택); if (tok.mk && k && k !== tok.mk) return null; return { v: g.수, name: '수' }; }
    let T = (g.탐 || []).filter(x => x && x.g);
    if (tok.b === '과' || tok.b === '사') T = T.filter(x => { const k = kindOf(x.name); return !k || k === tok.b; });
    if (tok.idx) { const x = T[tok.idx - 1]; return x ? { v: x.g, name: '탐' + tok.idx } : null; }
    if (!T.length) return null;
    const best = Math.min(...T.map(x => x.g));
    if (tok.one || loose) return { v: best, name: '탐' };
    if (T.length < 2) return null;
    const a = (T[0].g + T[1].g) / 2; return { v: tok.cut ? Math.floor(a) : a, name: '탐' };
  }
  const combos = (a, k) => k === 0 ? [[]] : a.length < k ? [] : [...combos(a.slice(1), k - 1).map(c => [a[0], ...c]), ...combos(a.slice(1), k)];

  function evalAlt(c, g, loose) {
    const gg = c.engUp && g.영 === 2 ? Object.assign({}, g, { 영: 1 }) : g, why = [];
    const ents = c.pool.map(t => {
      if (t.b === '택') { const a = [values(token('영'), gg), values(token('탐(1)'), gg)].filter(Boolean).sort((x, y) => x.v - y.v)[0]; return a && { b: '택', v: a.v, name: a.name }; }
      const v = values(t, gg, loose); return v && { b: '탐과사직'.includes(t.b) ? '탐' : t.b, v: v.v, name: v.name };
    }).filter(Boolean);
    const okInc = cb => c.inc.every(any => any.some(x => cb.some(e => e.b === ('탐과사'.includes(x[0]) ? '탐' : x[0]))));
    let best = null;
    combos(ents, c.n).filter(okInc).forEach(cb => { const sum = cb.reduce((a, e) => a + e.v, 0), over = m => c.how === '합' ? Math.max(0, sum - m) : cb.reduce((a, e) => a + Math.max(0, e.v - m), 0); const x = { cb, sum, lo: over(c.lo), hi: over(c.hi) }; if (!best || x.lo < best.lo || (x.lo === best.lo && x.sum < best.sum)) best = x; });
    if (!best) {   // 등급은 있는데 지정 과목(과탐·미적분 등)을 보지 않은 경우를 가려낸다
      const bare = { 국: g.국, 수: g.수, 영: g.영, 한: g.한, 수선택: '', 탐: (g.탐 || []).map(x => ({ g: x && x.g, name: '' })) };
      const picked = mathOf(g.수선택) || (g.탐 || []).some(x => x && x.name);
      if (picked && evalAlt(c, bare, loose).st !== 'na') return { st: 'no', why: ['지정한 과목(' + [...new Set(c.pool.filter(t => t.mk || t.b === '과' || t.b === '사').map(t => t.t))].join(', ') + ')을 보지 않음'], short: 99 };
    }
    if (!best) return { st: 'na', why: ['필요한 과목의 등급이 없음'], short: 99 };
    let need = best.lo, extra = false;
    if (c.eng) { if (!g.영) return { st: 'na', why: ['영어 등급이 없음'], short: 99 }; if (g.영 > c.eng) { need += g.영 - c.eng; extra = true; why.push('영어 ' + c.eng + '등급 필요'); } }
    if (c.han) { if (!g.한) why.push('한국사 등급 없음'); else if (g.한 > c.han) { need += g.한 - c.han; extra = true; why.push('한국사 ' + c.han + '등급 필요'); } }
    const used = best.cb.map(e => e.name + e.v).join('+') + (c.how === '합' ? '=' + best.sum : '');
    const chk = c.han && !g.한;
    if (!need) return { st: chk ? 'check' : 'ok', why, short: 0, used };
    if (!best.hi && !extra) return { st: 'check', why: ['학과에 따라 기준이 다름(' + c.lo + '~' + c.hi + ')'], short: 0, used };
    if (best.lo) why.unshift((Math.round((c.hi !== c.lo ? best.hi || best.lo : best.lo) * 10) / 10) + '등급 부족');
    return { st: 'no', why, short: need, used };
  }
  // → {st:'ok'|'check'|'no'|'na', short, used, why:[], cond:'사람이 볼 조건'}
  function judge(clause, g, notes) {
    const rank = { ok: 0, check: 1, no: 2, na: 3 };
    const run = loose => clause.alts.map(a => { const r = evalAlt(a, g, loose); r.alt = a; return r; }).sort((x, y) => rank[x.st] - rank[y.st] || x.short - y.short)[0];
    let r = run(false);
    if (r.st === 'no' || r.st === 'na') { const l = run(true); if (l.st === 'ok') r = Object.assign(l, { st: 'check', why: ['탐구를 1과목만 반영하면 충족'] }); }
    const poolMath = r.alt.pool.some(t => t.mk), cond = [r.alt.rest, notes].filter(Boolean).join(' / ');
    const why = r.why.slice();
    if (poolMath && r.used && /수/.test(r.used) && !mathOf(g.수선택)) { why.push('수학 선택과목 확인'); if (r.st === 'ok') r.st = 'check'; }
    if (r.used && /탐/.test(r.used) && r.alt.pool.some(t => t.b === '과' || t.b === '사') && (g.탐 || []).some(x => x && x.g && !kindOf(x.name))) { why.push('탐구 과목 종류 확인'); if (r.st === 'ok') r.st = 'check'; }
    let st = r.st;   // 가산·감점 조건이 결과를 뒤집을 수 있으면 단정하지 않는다
    if (st === 'ok' && /하향|선택자|상위 1개만|포함 3합/.test(cond)) { st = 'check'; why.push('아래 조건에 따라 달라질 수 있음'); }
    if (st === 'no' && r.short <= 2 && /상향|인정|대체|또는|포함 시|우수등급|상위 1/.test(cond)) { st = 'check'; why.push('아래 조건을 적용하면 충족할 수 있음'); }
    return { st, short: r.short, used: r.used || '', why, cond };
  }

  /* 지원 대학 ↔ 기준표 */
  const base = u => String(u || '').replace(/\(.*?\)/g, '').replace(/\s/g, '').replace(/^국립/, '').replace(/대학교$/, '대');
  const stem = m => String(m || '').replace(/\(.*?\)/g, '').replace(/[\s·]/g, '').replace(/(전공|계열|과|부)$/, '');
  // 의·치·한·약·수의는 일반 학과 기준과 절대 섞지 않는다
  const med = m => { const x = String(m || '').replace(/\(.*?\)/g, '').replace(/\s/g, '').replace(/(학과|학부|대학|과|부|대|학)$/, ''); const k = /^(치|한|수)?의(예|학|과)?$|^(치|한)$/.exec(x); return k ? (k[1] || k[3] || '') + '의' : /^한약(학)?$/.test(x) ? '한약' : /^(제약|약)(학)?$/.test(x) ? '약' : ''; };
  const WIDE = /^(인문|자연|전모집단위|인문사회|자연과학|공학|광역|전모집|자율|사범|사범대)/;
  const parts = l => String(l || '').replace(/\([^)]*\)/g, '').split(/[,·/\s⏎]+/).map(x => x.replace(/대학$/, '대').trim()).filter(Boolean);
  const same = (a, b) => a === b || a + '학' === b || b + '학' === a || (/교육/.test(a) === /교육/.test(b) && Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));
  const hit = (l, major) => { const k = med(major), st = stem(major); return parts(l).some(p => k || med(p) ? k === med(p) : !WIDE.test(p) && stem(p).length >= 2 && same(st, stem(p))); };
  // rows: build() 결과. 지원 한 건에 맞는 기준 줄을 고른다. guess=true 면 학과를 정확히 찾지 못한 것
  function match(rows, univ, major, type) {
    const b = base(univ), isMed = !!med(major);
    let R = rows.filter(r => base(r.univ) === b && (type === '교과' ? r.type === '학생부교과' : type === '종합' ? r.type === '학생부종합' : false));
    if (!R.length) return { rows: [], guess: false };
    const out = []; let guess = false;
    [...new Set(R.map(r => r.name))].forEach(name => {
      const N = R.filter(r => r.name === name);
      let x = N.filter(r => hit(r.label, major)); if (!x.length) x = N.filter(r => !r.label && hit(r.dept, major));
      if (!x.length && !isMed) { const wide = r => parts(r.dept).some(p => WIDE.test(p.replace(/\s/g, ''))) || /전\s*모집단위/.test(r.dept); x = N.filter(r => wide(r) && (!r.label || parts(r.label).some(p => WIDE.test(p)))); if (x.length > 1 || x.some(r => r.label || r.split)) guess = true; }
      out.push(...x);
    });
    return { rows: out, guess };
  }
  // csatData → 기준 한 줄씩(같은 내용은 한 번만)
  function build(data) {
    const seen = new Set(), rows = [];
    data.forEach(d => {
      const g = k => String(d[k] == null ? '' : d[k]).replace(/\s*\n\s*/g, ' ').trim(), key = [g('대학'), g('전형명'), g('학과'), g('최저기준')].join('|');
      if (seen.has(key)) return; seen.add(key);
      const p = parse(d['최저기준']), o = { univ: g('대학'), region: g('지역'), type: g('전형'), name: g('전형명'), dept: g('학과'), raw: String(d['최저기준'] || '').trim(), notes: p.notes };
      if (p.none) rows.push(Object.assign({ none: true, label: '', text: '최저 없음' }, o));
      else if (p.unread) rows.push(Object.assign({ unread: true, label: '', text: o.raw }, o));
      else p.clauses.forEach(c => rows.push(Object.assign({ clause: c, label: c.label, text: c.text, split: p.clauses.length > 1 }, o)));
    });
    return rows;
  }
  function check(row, g) {
    if (row.none) return { st: 'none', short: 0, used: '', why: [], cond: '' };
    if (row.unread) return { st: 'check', short: 0, used: '', why: ['기준 문장을 자동으로 읽지 못함'], cond: '' };
    return judge(row.clause, g, row.notes);
  }
  const api = { parse, judge, build, check, match, med, kindOf, mathOf, base };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CsatCheck = api;
})(typeof window !== 'undefined' ? window : this);

/* ============================================================
 *  수능 최저 자동 점검 — 화면 (진학 › 수능 최저 확인)
 *  등급: 모의고사 성적 시트(app.js __loadMockScores) 또는 정시 지원 관리에 입력한 수능 성적
 *  수능·지원·명렬표 자료는 교무실.html 안에서 열렸을 때만 읽는다(읽기 전용).
 * ============================================================ */
(function () {
  if (typeof document === 'undefined') return;
  const C = window.CsatCheck, $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const AREA = { kor: '국', math: '수', eng: '영', hist: '한' };
  let rows = null, grade = '3', source = '', mode = 'board', selId = '', whole = 'apply', critKey = '', cur = null;
  let mock = null, mockErr = '', kv = {}, kvErr = '', list = [], tick = 0;

  let host = null; try { if (window.parent !== window && window.parent.document && window.parent.fetch) host = window.parent; } catch (e) { }
  const demo = () => { try { return localStorage.getItem('bago_demo') === '1'; } catch (e) { return false; } };
  async function kvGet(key) {
    const r = await host.fetch('/api/calendar?action=kv_get&key=' + encodeURIComponent(key)), j = await r.json();
    if (!r.ok || !j || j.ok === false || !('value' in j)) throw new Error((j && j.error) || ('HTTP ' + r.status));
    return j.value ? JSON.parse(j.value) : null;
  }
  async function loadKv(g) {
    if (!host || kv[g]) return;
    const [roster, apply, js] = await Promise.all(['roster_', 'apply_', 'jeongsi_plan_'].map(k => kvGet(k + g)));
    kv[g] = { roster: (roster && roster.students) || [], apply: apply || {}, js: js || {} };
  }
  // 체험 모드: 실제 성적 시트를 읽지 않고 가상 등급을 만든다
  function demoMock(g) {
    const S = (kv[g] || {}).roster || [], out = [];
    [6, 9].forEach((mo, k) => S.forEach((s, i) => { const v = n => 1 + ((i * 3 + n * 2 + 7 - k) % 6); out.push({ grade: +g, year: new Date().getFullYear(), round: mo + '월', classNum: +s.ban, studentNum: +s.no, name: s.name, '국어': { grade: v(0) }, '수학': { grade: v(1), subjectName: i % 2 ? '미적분' : '확률과 통계' }, '영어': { grade: v(2) }, '한국사': { grade: 1 + i % 4 }, '탐구영역1': { grade: v(3), subjectName: i % 2 ? '생명과학Ⅰ' : '생활과 윤리' }, '탐구영역2': { grade: v(4), subjectName: i % 2 ? '지구과학Ⅰ' : '사회·문화' } }); }));
    return out;
  }
  const gnum = v => { const n = parseFloat(v); return n >= 1 && n <= 9 ? n : 0; };
  const fromMock = m => ({ 국: gnum((m['국어'] || {}).grade), 수: gnum((m['수학'] || {}).grade), 수선택: (m['수학'] || {}).subjectName || '', 영: gnum((m['영어'] || {}).grade), 한: gnum((m['한국사'] || {}).grade), 탐: ['탐구영역1', '탐구영역2'].map(k => ({ g: gnum((m[k] || {}).grade), name: (m[k] || {}).subjectName || '' })) });
  const has = g => !!(g && (g.국 || g.수 || g.영 || g.탐.some(t => t.g)));
  const monthOf = r => parseInt(r, 10) || 0;
  const rounds = g => { const m = new Map(); (mock || []).filter(x => String(x.grade) === g).forEach(x => m.set(x.year + '|' + x.round, [x.year, x.round])); return [...m.entries()].sort((a, b) => b[1][0] - a[1][0] || monthOf(b[1][1]) - monthOf(a[1][1])).map(([k, v]) => ({ k: 'm|' + k, label: v[0] + '년 ' + v[1] + ' 모의고사' })); };
  function sources(g) { const a = rounds(g), K = kv[g]; if (K && Object.values(K.js).some(r => r && r.csat && Object.keys(r.csat).length)) a.push({ k: 'csat', label: '수능 성적(정시 지원 관리에 입력)' }); return a; }
  const key = (b, n, name) => (+b || 0) + '|' + (+n || 0) + '|' + String(name || '').replace(/\s/g, '');

  function students() {
    const K = kv[grade], latest = {};
    if (source === 'csat' && K) {
      rounds(grade).slice().reverse().forEach(r => { const [, y, ro] = r.k.split('|'); mock.filter(x => String(x.grade) === grade && String(x.year) === y && x.round === ro).forEach(x => latest[key(x.classNum, x.studentNum, x.name)] = fromMock(x)); });
      return K.roster.filter(s => (K.js[s.hak] || {}).csat).map(s => {
        const c = K.js[s.hak].csat, p = latest[key(s.ban, s.no, s.name)], g = { 수선택: p ? p.수선택 : '', 탐: ['t1', 't2'].map((t, i) => ({ g: gnum((c[t] || {}).grade), name: p ? p.탐[i].name : '' })) };
        Object.keys(AREA).forEach(a => g[AREA[a]] = gnum((c[a] || {}).grade)); return { ban: s.ban, no: s.no, name: s.name, g };
      }).filter(s => has(s.g));
    }
    const [, y, ro] = source.split('|');
    return (mock || []).filter(x => String(x.grade) === grade && String(x.year) === y && x.round === ro).map(x => ({ ban: x.classNum, no: x.studentNum, name: x.name, g: fromMock(x) })).filter(s => has(s.g));
  }
  const tag = s => (s.ban ? s.ban + '반 ' : '') + (s.no ? s.no + '번 ' : '') + s.name;
  const idOf = s => key(s.ban, s.no, s.name);
  function applyOf(s) { const K = kv[grade]; if (!K) return null; const r = K.roster.find(x => key(x.ban, x.no, x.name) === idOf(s)); return r ? ((K.apply[r.hak] || {}).susi || []).filter(x => x && x.univ) : null; }

  /* ---- 판정 표시 ---- */
  function badge(r) {
    const t = r.st === 'none' ? ['최저 없음', 'n'] : r.st === 'ok' ? ['충족', 'g'] : r.st === 'check' ? ['확인 필요', 'a'] : r.st === 'na' ? ['등급 없음', 'n'] : ['미충족', 'r'];
    return '<span class="cc-b cc-' + t[1] + '">' + t[0] + '</span>';
  }
  const detail = r => [r.used ? '<b>' + esc(r.used) + '</b>' : '', esc(r.why.join(', '))].filter(Boolean).join(' · ') + (r.cond ? '<div class="cc-c">조건: ' + esc(r.cond) + '</div>' : '');
  const target = r => r.label ? r.label : r.split ? r.dept + ' (따로 적힌 학과 제외)' : r.dept;
  const line = (r, v, first) => '<tr>' + (first || '') + '<td class="l"><b>' + esc(r.univ) + '</b><div class="cc-c">' + esc(r.type.replace('학생부', '') + ' · ' + r.name) + '</div></td><td class="l">' + esc(target(r)) + '</td><td class="l">' + esc(r.text) + '</td><td>' + badge(v) + '</td><td class="l">' + detail(v) + '</td></tr>';
  const HEAD = '<th>대학 · 전형</th><th>모집단위</th><th>최저 기준</th><th>판정</th><th>계산 · 확인할 점</th>';
  const table = (head, body) => '<div class="cc-w"><table class="cc-t"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
  // 지원한 대학 한 건 → 표 줄
  function applyLines(x, g, first) {
    const type = x.type || '', none = msg => '<tr>' + (first || '') + '<td class="l"><b>' + esc(x.univ) + '</b><div class="cc-c">' + esc((type || '전형 미입력') + ' · ' + (x.major || '')) + '</div></td><td class="l">' + esc(x.major || '') + '</td><td class="l" colspan="3"><span class="cc-c">' + msg + '</span></td></tr>';
    if (type !== '교과' && type !== '종합') return { html: none(type ? esc(type) + ' 전형은 기준표에 없습니다. 모집요강을 확인하세요.' : '전형(교과·종합)을 입력하면 점검할 수 있습니다.'), v: [] };
    const m = C.match(rows, x.univ, x.major, type);
    if (!m.rows.length) return { html: none('기준표에서 이 대학·학과의 기준을 찾지 못했습니다. 모집요강을 확인하세요.'), v: [] };
    const v = m.rows.map(r => C.check(r, g));
    return { html: m.rows.map((r, i) => line(r, v[i], i ? (first ? first.replace(/<td class="l">.*?<\/td>/, '<td></td>') : '') : first)).join('') + (m.guess ? '<tr>' + (first ? '<td></td>' : '') + '<td colspan="5" class="l cc-c">' + esc(x.univ + ' ' + (x.major || '')) + ': 학과가 정확히 적혀 있지 않아 계열 기준을 모두 보여 줍니다. 해당하는 줄을 확인하세요.</td></tr>' : ''), v };
  }

  /* ---- 학생별 ---- */
  const NUMS = '<option value="">-</option>' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option>' + n + '</option>').join('');
  function studentHTML() {
    return '<div class="cc-bar"><label>학생 <select id="cc-stu"><option value="">직접 입력</option>' + list.map(s => '<option value="' + esc(idOf(s)) + '">' + esc(tag(s)) + '</option>').join('') + '</select></label></div>' +
      '<div class="cc-bar cc-in">' + [['국', '국어'], ['수', '수학'], ['영', '영어'], ['한', '한국사'], ['t0', '탐구1'], ['t1', '탐구2']].map(a => '<label>' + a[1] + ' <select data-g="' + a[0] + '">' + NUMS + '</select></label>' +
        (a[0] === '수' ? '<select data-g="ms" aria-label="수학 선택과목"><option value="">선택과목</option><option value="미적분">미적분·기하</option><option value="확률과 통계">확률과 통계</option></select>' : a[0][0] === 't' ? '<select data-g="k' + a[0][1] + '" aria-label="' + a[1] + ' 종류"><option value="">종류</option><option value="사회">사탐</option><option value="과학">과탐</option></select>' : '')).join('') + '</div>' +
      '<p class="cc-c">등급을 바꿔 보면 "한 등급 올리면 어디까지 되는지"를 바로 볼 수 있습니다. 바꾼 값은 저장되지 않습니다.</p>' +
      '<div id="cc-apply"></div><div class="cc-bar"><label>대학 <input id="cc-q" placeholder="대학명"></label><label>전형 <select id="cc-type"><option value="">전체</option><option>학생부교과</option><option>학생부종합</option></select></label><label>지역 <select id="cc-reg"><option value="">전체</option>' + [...new Set(rows.map(r => r.region))].sort().map(x => '<option>' + esc(x) + '</option>').join('') + '</select></label><label>판정 <select id="cc-st"><option value="">전체(최저 없음 제외)</option><option value="ok">충족</option><option value="near">1등급 부족</option><option value="check">확인 필요</option><option value="no">미충족</option><option value="none">최저 없음</option></select></label></div><div id="cc-res"></div>';
  }
  function setForm(g) {
    const kind = n => { const k = C.kindOf(n); return k === '사' ? '사회' : k === '과' ? '과학' : ''; }, mk = C.mathOf(g.수선택);
    const v = { 국: g.국, 수: g.수, 영: g.영, 한: g.한, t0: g.탐[0].g, t1: g.탐[1].g, ms: mk === '미기' ? '미적분' : mk === '확' ? '확률과 통계' : '', k0: kind(g.탐[0].name), k1: kind(g.탐[1].name) };
    document.querySelectorAll('.cc-in [data-g]').forEach(e => { e.value = v[e.dataset.g] || ''; });
  }
  function readForm() { const o = {}; document.querySelectorAll('.cc-in [data-g]').forEach(e => o[e.dataset.g] = e.value); return { 국: +o.국 || 0, 수: +o.수 || 0, 영: +o.영 || 0, 한: +o.한 || 0, 수선택: o.ms, 탐: [{ g: +o.t0 || 0, name: o.k0 }, { g: +o.t1 || 0, name: o.k1 }] }; }
  function drawStudent() {
    const st = list.find(s => idOf(s) === selId), sel = $('cc-stu'); sel.value = st ? selId : ''; if (!st) selId = '';
    setForm(st ? st.g : cur || { 탐: [{}, {}] });
    sel.onchange = () => { selId = sel.value; cur = null; drawStudent(); };
    document.querySelectorAll('.cc-in [data-g]').forEach(e => e.onchange = result);
    ['cc-q', 'cc-type', 'cc-reg', 'cc-st'].forEach(i => $(i).oninput = result); result();
  }
  function result() {
    const g = readForm(), box = $('cc-res'), ap = $('cc-apply'), st = list.find(s => idOf(s) === selId); if (!st) cur = g;
    ap.innerHTML = '';
    if (!has(g)) { box.innerHTML = '<p class="cc-m">학생을 고르거나 등급을 입력하세요.</p>'; return; }
    const A = st && applyOf(st);
    if (A && A.length) ap.innerHTML = '<h3 class="cc-h">이 학생이 지원한 수시 대학</h3>' + table(HEAD, A.map(x => applyLines(x, g).html).join(''));
    const q = $('cc-q').value.trim(), ty = $('cc-type').value, rg = $('cc-reg').value, f = $('cc-st').value;
    const J = rows.filter(r => (!q || r.univ.includes(q)) && (!ty || r.type === ty) && (!rg || r.region === rg)).map(r => ({ r, v: C.check(r, g) }));
    const near = x => x.v.st === 'no' && x.v.short <= 1, n = t => J.filter(x => x.v.st === t).length;
    const S = J.filter(x => f === 'near' ? near(x) : f ? x.v.st === f : x.v.st !== 'none');
    const ord = { ok: 0, check: 1, no: 2, na: 3, none: 4 }; S.sort((a, b) => ord[a.v.st] - ord[b.v.st] || a.v.short - b.v.short || a.r.univ.localeCompare(b.r.univ, 'ko'));
    box.innerHTML = '<h3 class="cc-h">전체 기준과 견준 결과</h3><div class="cc-s"><span class="cc-b cc-g">충족 ' + n('ok') + '</span><span class="cc-b cc-a">확인 필요 ' + n('check') + '</span><span class="cc-b cc-r">미충족 ' + n('no') + '</span><span class="cc-c">미충족 중 1등급 부족 ' + J.filter(near).length + ' · 최저 없음 ' + n('none') + (n('na') ? ' · 등급 없음 ' + n('na') : '') + '</span></div>' +
      (S.length ? table(HEAD, S.slice(0, 150).map(x => line(x.r, x.v)).join('')) + (S.length > 150 ? '<p class="cc-c">' + S.length + '건 중 150건만 보여 줍니다. 대학·전형·판정으로 좁혀 보세요.</p>' : '') : '<p class="cc-m">조건에 맞는 기준이 없습니다.</p>');
  }

  /* ---- 학년 전체 ---- */
  const ck = r => [r.univ, r.name, r.dept, r.label, r.text].join('|');
  function wholeHTML() {
    return '<div class="cc-bar"><label>보기 <select id="cc-whole"><option value="apply">지원한 수시 대학 점검</option><option value="one">대학 하나를 골라 학년 전체 점검</option></select></label><span id="cc-pick"></span></div><div id="cc-res"></div>';
  }
  function drawWhole() {
    const w = $('cc-whole'); w.value = whole; w.onchange = () => { whole = w.value; drawWhole(); };
    const box = $('cc-res'), pick = $('cc-pick'); pick.innerHTML = '';
    if (!list.length) { box.innerHTML = '<p class="cc-m">이 시험의 등급 자료가 없습니다.</p>'; return; }
    if (whole === 'one') {
      const L = rows.filter(r => !r.none), U = [...new Set(L.map(r => r.univ))].sort((a, b) => a.localeCompare(b, 'ko'));
      let r = L.find(x => ck(x) === critKey); const u0 = r ? r.univ : U[0];
      pick.innerHTML = '<label>대학 <select id="cc-u">' + U.map(u => '<option' + (u === u0 ? ' selected' : '') + '>' + esc(u) + '</option>').join('') + '</select></label> <label>전형·모집단위 <select id="cc-c"></select></label>';
      const fillC = () => { const M = L.filter(x => x.univ === $('cc-u').value); $('cc-c').innerHTML = M.map(x => '<option value="' + esc(ck(x)) + '">' + esc(x.name + ' · ' + target(x) + ' · ' + x.text) + '</option>').join(''); if (M.some(x => ck(x) === critKey)) $('cc-c').value = critKey; critKey = $('cc-c').value; };
      const show = () => {
        r = L.find(x => ck(x) === critKey); const J = list.map(s => ({ s, v: C.check(r, s.g) })), ord = { ok: 0, check: 1, no: 2, na: 3 }, n = t => J.filter(x => x.v.st === t).length;
        J.sort((a, b) => ord[a.v.st] - ord[b.v.st] || a.v.short - b.v.short || a.s.ban - b.s.ban || a.s.no - b.s.no);
        box.innerHTML = '<div class="cc-s"><span class="cc-b cc-g">충족 ' + n('ok') + '명</span><span class="cc-b cc-a">확인 필요 ' + n('check') + '명</span><span class="cc-b cc-r">미충족 ' + n('no') + '명</span></div><p class="cc-c">원문: ' + esc(r.raw) + '</p>' + table('<th>학생</th><th>판정</th><th>계산 · 확인할 점</th>', J.map(x => '<tr><td class="l">' + esc(tag(x.s)) + '</td><td>' + badge(x.v) + '</td><td class="l">' + detail(x.v) + '</td></tr>').join(''));
      };
      fillC(); show(); $('cc-u').onchange = () => { fillC(); show(); }; $('cc-c').onchange = () => { critKey = $('cc-c').value; show(); }; return;
    }
    if (!kv[grade]) { box.innerHTML = '<p class="cc-m">' + (host ? '지원 대학 자료를 불러오지 못했습니다. ' + esc(kvErr) : '지원 대학 자료는 온라인 교무실 안에서 열었을 때만 볼 수 있습니다.') + '</p>'; return; }
    let body = '', n = 0; const cnt = { ok: 0, check: 0, no: 0, x: 0 }, S = list.slice().sort((a, b) => a.ban - b.ban || a.no - b.no);
    S.forEach(s => (applyOf(s) || []).forEach(x => { const r = applyLines(x, s.g, '<td class="l">' + esc(tag(s)) + '</td>'); n++; body += r.html; const o = r.v.map(v => v.st === 'none' ? 'ok' : v.st); if (o.length) { const k = o.every(z => z === 'ok') ? 'ok' : o.every(z => z === 'no') ? 'no' : 'check'; cnt[k]++; } else cnt.x++; }));
    const ids = new Set(list.map(idOf)), miss = kv[grade].roster.filter(r => !ids.has(key(r.ban, r.no, r.name)) && ((kv[grade].apply[r.hak] || {}).susi || []).some(x => x && x.univ));
    box.innerHTML = (n ? '<div class="cc-s"><span class="cc-c">수시 지원 ' + n + '건</span><span class="cc-b cc-g">충족·최저 없음 ' + cnt.ok + '</span><span class="cc-b cc-a">확인 필요 ' + cnt.check + '</span><span class="cc-b cc-r">미충족 ' + cnt.no + '</span>' + (cnt.x ? '<span class="cc-b cc-n">기준표에 없음 ' + cnt.x + '</span>' : '') + '</div>' + table('<th>학생</th>' + HEAD, body) : '<p class="cc-m">점검할 수시 지원이 없습니다. 업무 › 3학년부 › 지원 대학 관리에서 대학과 전형(교과·종합)을 입력하세요.</p>') +
      (miss.length ? '<p class="cc-c">이 시험의 등급이 없어 빠진 지원 학생 ' + miss.length + '명: ' + esc(miss.map(tag).join(', ')) + '</p>' : '');
  }

  /* ---- 틀 ---- */
  function css() {
    if ($('cc-style')) return; const s = document.createElement('style'); s.id = 'cc-style';
    s.textContent = '#view-csat,#view-csat>section{min-width:0}.cc-seg{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:1.2rem}.cc-seg button{padding:8px 16px;border:1px solid var(--panel-border);background:var(--panel-bg);color:var(--text-primary);border-radius:999px;cursor:pointer;font:inherit;font-size:.9rem;font-weight:600}.cc-seg button.on{background:var(--accent-primary);border-color:var(--accent-primary);color:#fff}' +
      '.cc-bar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-bottom:10px}.cc-bar label{display:inline-flex;gap:6px;align-items:center;font-size:.86rem;color:var(--text-secondary);max-width:100%}.cc-bar select,.cc-bar input{padding:7px 9px;border:1px solid var(--input-border);border-radius:8px;background-color:var(--input-bg);color:var(--text-primary);font:inherit;font-size:.88rem;max-width:100%;min-width:0;width:auto}#cc-panel .cc-bar select{padding-right:32px!important;background-position:right 8px center!important;background-size:14px}.cc-bar option{color:#111;background:#fff}#cc-c{width:min(520px,70vw)}' +
      '.cc-h{font-size:1rem;margin:16px 0 8px;color:var(--text-primary)}.cc-s{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}.cc-w{overflow-x:auto}.cc-t{width:100%;border-collapse:collapse;font-size:.86rem;min-width:640px}.cc-t th,.cc-t td{padding:8px 9px;border-bottom:1px solid var(--panel-border);text-align:center;color:var(--text-primary);vertical-align:top}.cc-t th{color:var(--text-secondary);white-space:nowrap}.cc-t .l{text-align:left}' +
      '.cc-c{color:var(--text-secondary);font-size:.8rem;line-height:1.5}.cc-m{color:var(--text-secondary);padding:14px 2px}.cc-b{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.78rem;font-weight:700;white-space:nowrap}.cc-g{background:rgba(47,158,68,.16);color:#2f9e44}.cc-r{background:rgba(229,72,77,.14);color:#e5484d}.cc-a{background:rgba(232,135,11,.16);color:#d97706}.cc-n{background:rgba(127,127,127,.16);color:var(--text-secondary)}';
    document.head.appendChild(s);
  }
  async function open(force) {
    const box = $('cc-panel'), my = ++tick; rows = rows || C.build(csatData);
    box.innerHTML = '<p class="cc-m">등급 자료를 불러오는 중…</p>'; if (force) { mock = null; kv = {}; }
    kvErr = mockErr = ''; const g = grade;
    const a = loadKv(g).catch(e => { kvErr = String((e && e.message) || e); });
    if (demo()) { await a; mock = demoMock(g); }
    else await Promise.all([a, mock ? 0 : window.__loadMockScores(!!force).then(d => { mock = d; }).catch(e => { mockErr = String((e && e.message) || e); })]);
    if (my !== tick) return; draw();
  }
  function draw() {
    const box = $('cc-panel'), so = sources(grade); if (!so.some(s => s.k === source)) source = so.length ? so[0].k : ''; list = source ? students() : [];
    list.sort((a, b) => a.ban - b.ban || a.no - b.no);
    box.innerHTML = '<div class="cc-bar"><label>학년 <select id="cc-gr"><option value="3">3학년</option><option value="2">2학년</option><option value="1">1학년</option></select></label><label>등급 자료 <select id="cc-src">' + (so.length ? so.map(s => '<option value="' + esc(s.k) + '"' + (s.k === source ? ' selected' : '') + '>' + esc(s.label) + '</option>').join('') : '<option value="">자료 없음</option>') + '</select></label><button type="button" class="cc-re" id="cc-re" style="padding:7px 12px;border:1px solid var(--panel-border);border-radius:8px;background:var(--panel-bg);color:var(--text-primary);cursor:pointer;font:inherit;font-size:.86rem">다시 불러오기</button></div>' +
      (mockErr ? '<p class="cc-c">모의고사 등급을 불러오지 못했습니다(' + esc(mockErr) + '). 등급을 직접 입력해 점검할 수는 있습니다.</p>' : '') + (kvErr ? '<p class="cc-c">지원 대학·수능 성적을 불러오지 못했습니다(' + esc(kvErr) + ').</p>' : '') +
      (mode === 'one' ? studentHTML() : wholeHTML()) +
      '<p class="cc-c" style="margin-top:14px">※ 앱에 들어 있는 기준표를 자동으로 읽어 견준 참고 결과입니다. 탐구는 따로 적혀 있지 않으면 두 과목 평균으로 계산합니다. 지원 전에는 반드시 그해 모집요강으로 확인하세요.</p>';
    $('cc-gr').value = grade; $('cc-gr').onchange = e => { grade = e.target.value; source = ''; selId = ''; cur = null; open(); };
    $('cc-src').onchange = e => { source = e.target.value; draw(); }; $('cc-re').onclick = () => open(true);
    if (mode === 'one') drawStudent(); else drawWhole();
  }
  function setMode(m) {
    mode = m; document.querySelectorAll('#cc-seg button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    $('csat-board').style.display = m === 'board' ? '' : 'none'; $('cc-panel').style.display = m === 'board' ? 'none' : '';
    if (m !== 'board') open();
  }
  document.addEventListener('DOMContentLoaded', () => { if (!$('cc-seg')) return; css(); document.querySelectorAll('#cc-seg button').forEach(b => b.onclick = () => setMode(b.dataset.m)); setMode('board'); });
})();

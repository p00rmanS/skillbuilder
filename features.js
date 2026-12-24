// Career features: interview simulator, answer bank, job tracker, call roleplay, listening drills, progress report,
// reminders, backup restore and app install. Loaded before app.js; app.js merges the views and actions below.
(() => {
'use strict';
const X = window.SBX = { views: {}, actions: {}, after: null };
const sb = () => window.SB;
const S = () => sb().S;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => sb().esc(s);
const icon = (n, c) => sb().icon(n, c);
const toast = m => sb().toast(m);
const hero = (h, lead) => `<div class="hero"><h1>${esc(h)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</div>`;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const shuffled = (arr, seed) => { let x = hash(seed) || 1; const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = a => a[Math.floor(Math.random() * a.length)];
const lessonLink = id => { const [c, i] = id.split('.'); const co = sb().courseById(c), l = co && co.lessons[+i]; return l ? `<a href="#/lesson/${id}">${esc(l.t)}</a>` : ''; };

/* ---------- toolbox hub ---------- */
X.views.hub = () => {
  const jobsDue = (S().jobs || []).filter(j => j.follow && j.follow <= sb().dayStr() && ['Applied', 'Screening', 'Interview'].includes(j.stage)).length;
  const t = (href, ic, title, sub) => `<a class="card tool" href="#/${href}">${icon(ic)}<b>${title}</b><span class="muted small">${sub}</span></a>`;
  return `${hero('Everything you need for the job hunt', 'Tools to run your search, prepare your answers and see your progress.')}
  <div class="grid g3 tools" data-nav>
    ${t('toolkit', 'file', 'Toolkit', 'Emails, scripts and answers to copy')}
    ${t('answers', 'edit', 'Answer bank', 'Write and rehearse your best answers')}
    ${t('jobs', 'briefcase', 'Job tracker', jobsDue ? `${jobsDue} follow-up${jobsDue === 1 ? '' : 's'} due` : 'Applications and follow-ups')}
    ${t('sim', 'mic', 'Interview simulator', 'Ten questions and a scored report')}
    ${t('plan', 'check', '30-day challenge', S().plan30 && S().plan30.start ? `Day ${planDay()} of 30` : 'A guided plan to be job-ready')}
    ${t('typing', 'edit', 'Typing test', (S().typing || {}).best ? `Best ${S().typing.best} words a minute` : 'One minute, speed and accuracy')}
    ${t('quiz', 'zap', 'Quick quiz', 'Ten mixed questions from your lessons')}
    ${t('progress', 'chart', 'Progress report', 'Badges, speaking and XP over time')}
    ${t('search', 'search', 'Search', 'Find any lesson or template')}
    ${t('saved', 'bookmark', 'Saved lessons', `${(S().marks || []).length} saved`)}
    ${t('tips', 'zap', 'Tips', 'Short ideas from every lesson')}
  </div>`;
};

/* ---------- recording helper ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
async function recStart() {
  const r = { chunks: [], text: '', url: '', mic: false, live: false, t0: Date.now() };
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
      r.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      r.rec = new MediaRecorder(r.stream); r.rec.ondataavailable = e => e.data.size && r.chunks.push(e.data); r.rec.start(); r.mic = true;
    }
  } catch { toast('Microphone unavailable. Using the timer only.'); }
  if (SR && r.mic) {
    try {
      r.sr = new SR(); r.sr.continuous = true; r.sr.interimResults = false; r.sr.lang = navigator.language || 'en-US';
      r.sr.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) r.text += e.results[i][0].transcript + ' '; };
      r.sr.onend = () => { if (r.live) { try { r.sr.start(); } catch { /* already running */ } } };
      r.live = true; r.sr.start();
    } catch { r.sr = null; }
  }
  r.t0 = Date.now();
  r.stop = () => new Promise(res => {
    r.live = false;
    const done = () => { if (r.chunks.length) r.url = URL.createObjectURL(new Blob(r.chunks, { type: (r.rec && r.rec.mimeType) || 'audio/webm' })); r.secs = Math.max(1, Math.round((Date.now() - r.t0) / 1000)); res(r); };
    try { r.sr && r.sr.stop(); } catch { /* noop */ }
    if (r.stream) r.stream.getTracks().forEach(t => t.stop());
    if (r.rec && r.rec.state !== 'inactive') { r.rec.onstop = done; r.rec.stop(); } else done();
  });
  return r;
}
const FILL = [/\bum+\b/g, /\buh+\b/g, /\ber+m?\b/g, /\blike\b/g, /\byou know\b/g, /\bbasically\b/g, /\bliterally\b/g, /\bactually\b/g, /\bi mean\b/g, /\bkind of\b/g, /\bsort of\b/g];
function speechStats(text, secs) {
  const t = (text || '').trim(), words = t ? t.split(/\s+/).length : 0;
  if (!words) return { words: 0, wpm: null, fillers: null };
  const low = t.toLowerCase();
  return { words, wpm: Math.round(words / (Math.max(secs, 1) / 60)), fillers: FILL.reduce((n, r) => n + (low.match(r) || []).length, 0) };
}
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const pace = w => w == null ? '' : w < 110 ? 'A little slow. Fine if you are pausing on purpose.' : w <= 170 ? 'Good pace.' : 'Fast. Add pauses.';

/* ---------- interview simulator ---------- */
const CHECK = ['Answered the question in my first sentence', 'Gave a specific example or a number', 'Used pauses instead of filler words', 'Stayed under 90 seconds', 'Finished with a clear last line'];
const SIM = { phase: 'setup', set: 'All', n: 10, qs: [], i: 0, rec: null, tick: null, left: 0, res: [], cur: null, saved: false };
const SETS = { All: () => true, 'Support and technical': q => ['Technical', 'Situational', 'Remote'].includes(q.cat), Behavioral: q => ['Behavioral', 'Strengths', 'Introduction'].includes(q.cat), 'Motivation and closing': q => ['Motivation', 'Closing', 'Introduction'].includes(q.cat) };
function simStop() {
  clearInterval(SIM.tick); SIM.tick = null;
  if (SIM.rec && SIM.phase === 'rec') { SIM.rec.stop(); }
  if (SIM.phase === 'rec' || SIM.phase === 'ask' || SIM.phase === 'check') SIM.phase = 'setup';
}
function simRender() {
  const el = $('#simbox'); if (!el) return;
  const q = SIM.qs[SIM.i];
  if (SIM.phase === 'setup') {
    el.innerHTML = `<div class="card sim-setup"><h2 class="h-card">Choose your round</h2>
      <div class="chips" data-nav role="group" aria-label="Question set">${Object.keys(SETS).map(k => `<button class="chip ${k === SIM.set ? 'on' : ''}" data-act="simSet" data-v="${esc(k)}" aria-pressed="${k === SIM.set}">${esc(k)}</button>`).join('')}</div>
      <label class="f" for="simN">Number of questions</label><select id="simN" data-fx="simN" style="width:auto">${[5, 10, 15].map(n => `<option value="${n}" ${n === SIM.n ? 'selected' : ''}>${n} questions</option>`).join('')}</select>
      <p class="muted small note">Answer out loud. Your voice stays in this browser. After each answer you check yourself against five points, then get a report with your pace, filler words and the lessons to review.</p>
      <div class="row end-row"><button class="btn primary lg" data-act="simStart">Start the interview</button></div></div>
      ${(S().sims || []).length ? `<section class="sec tight"><h2 class="h-card">Past rounds</h2><div class="card flat">${S().sims.slice(0, 6).map(s => `<div class="entry"><div class="row between"><b>${esc(s.date)} · ${s.n} questions</b><span class="muted small">${s.wpm != null ? s.wpm + ' wpm · ' : ''}${s.fillers != null ? s.fillers + ' fillers · ' : ''}checklist ${s.score}/5</span></div></div>`).join('')}</div></section>` : ''}`;
  } else if (SIM.phase === 'ask') {
    el.innerHTML = `<div class="card sim-q"><p class="eyebrow">Question ${SIM.i + 1} of ${SIM.qs.length} · ${esc(q.cat)}</p><div class="prompt">${esc(q.q)}</div>
      <details class="hint-box"><summary>Need a hint?</summary><p class="muted">${esc(q.tip)}</p></details>
      <div class="row" style="justify-content:center"><button class="btn primary lg" data-act="simRec">Start answering</button></div></div>`;
  } else if (SIM.phase === 'rec') {
    el.innerHTML = `<div class="card sim-q"><p class="eyebrow">Question ${SIM.i + 1} of ${SIM.qs.length}</p><div class="prompt">${esc(q.q)}</div><div class="timer" id="simT">${fmt(SIM.left)}</div>
      <p><span class="rec-dot"></span><span class="muted">${SIM.rec && SIM.rec.mic ? 'Recording' : 'Timer only (no microphone)'}</span></p>
      <div class="row" style="justify-content:center"><button class="btn primary lg" data-act="simDone">Finish answer</button></div></div>`;
  } else if (SIM.phase === 'check') {
    const c = SIM.cur;
    el.innerHTML = `<div class="card sim-q"><p class="eyebrow">Question ${SIM.i + 1} of ${SIM.qs.length}</p><h2 class="h-card">${esc(q.q)}</h2>
      <div class="metrics"><div class="metric"><b>${c.secs}s</b><span class="muted small">Time</span></div><div class="metric"><b>${c.wpm ?? '–'}</b><span class="muted small">Words / min</span></div><div class="metric"><b>${c.fillers ?? '–'}</b><span class="muted small">Filler words</span></div></div>
      ${c.wpm != null ? `<p>${pace(c.wpm)}</p>` : `<p class="muted small">${SR ? 'No speech detected, so there are no stats for this answer.' : 'Live transcript needs Chrome or Edge, so use the checklist.'}</p>`}
      ${c.url ? `<audio controls src="${c.url}"></audio>` : ''}${c.text ? `<div class="transcript">${esc(c.text)}</div>` : ''}
      <div class="selfcheck"><b>Check yourself</b>${CHECK.map((t, k) => `<label class="check"><input type="checkbox" data-fx="simCheck" data-k="${k}"><span>${t}</span></label>`).join('')}</div>
      <div class="row end-row"><button class="btn primary lg" data-act="simNext">${SIM.i + 1 < SIM.qs.length ? 'Next question' : 'See my report'}</button></div></div>`;
  } else if (SIM.phase === 'report') {
    const r = SIM.res, n = r.length, wp = r.filter(x => x.wpm != null), avgW = wp.length ? Math.round(wp.reduce((a, x) => a + x.wpm, 0) / wp.length) : null;
    const fl = r.some(x => x.fillers != null) ? r.reduce((a, x) => a + (x.fillers || 0), 0) : null, sc = r.reduce((a, x) => a + x.score, 0) / n;
    const tally = CHECK.map((t, k) => [t, r.filter(x => x.checks[k]).length]).sort((a, b) => a[1] - b[1]);
    const weak = r.filter(x => x.score <= 2);
    el.innerHTML = `<div class="card"><h2 class="h-card">Your interview report</h2>
      <div class="metrics"><div class="metric"><b>${n}</b><span class="muted small">Answers</span></div><div class="metric"><b>${avgW ?? '–'}</b><span class="muted small">Avg words / min</span></div><div class="metric"><b>${fl ?? '–'}</b><span class="muted small">Filler words</span></div><div class="metric"><b>${sc.toFixed(1)}/5</b><span class="muted small">Checklist</span></div></div>
      ${avgW != null ? `<p>${pace(avgW)}</p>` : ''}
      <h3>What to work on next</h3><p>Your weakest point: <b>${esc(tally[0][0])}</b> (${tally[0][1]} of ${n} answers). Strongest: <b>${esc(tally[CHECK.length - 1][0])}</b>.</p>
      ${weak.length ? `<h3>Lessons to review</h3><ul class="reviewlist">${weak.map(x => `<li><span>${esc(x.q)}</span><span class="muted small">${lessonLink(x.lesson)}</span></li>`).join('')}</ul>` : '<p>Strong round. Raise the difficulty with a different question set.</p>'}
      <h3>Your answers</h3>${r.map((x, k) => `<div class="entry"><div class="row between"><b>${k + 1}. ${esc(x.q)}</b><span class="muted small">${x.secs}s · ${x.score}/5${x.wpm != null ? ' · ' + x.wpm + ' wpm' : ''}</span></div>${x.url ? `<audio controls src="${x.url}"></audio>` : ''}</div>`).join('')}
      <div class="row end-row"><button class="btn" data-act="simAgain">Run another round</button></div></div>`;
  }
}
Object.assign(X.actions, {
  simSet(el) { SIM.set = el.dataset.v; simRender(); },
  simStart() {
    SIM.n = +($('#simN') && $('#simN').value) || SIM.n;
    const pool = window.SIMQ.filter(SETS[SIM.set]);
    SIM.qs = shuffled(pool, String(Date.now())).slice(0, Math.min(SIM.n, pool.length)); SIM.i = 0; SIM.res = []; SIM.saved = false; SIM.phase = 'ask'; simRender();
  },
  async simRec() {
    const b = $('[data-act="simRec"]'); if (b) { b.disabled = true; b.classList.add('busy'); b.textContent = 'Waiting for microphone'; }
    SIM.rec = await recStart();
    if (location.hash !== '#/sim') { SIM.rec.stop(); return; }
    SIM.phase = 'rec'; SIM.left = 0; simRender();
    clearInterval(SIM.tick); SIM.tick = setInterval(() => { SIM.left++; const t = $('#simT'); if (t) t.textContent = fmt(SIM.left); if (SIM.left >= 120) X.actions.simDone(); }, 1000);
  },
  async simDone() {
    if (SIM.phase !== 'rec') return; clearInterval(SIM.tick); SIM.tick = null;
    const r = await SIM.rec.stop(), st = speechStats(r.text, r.secs);
    SIM.cur = { secs: r.secs, wpm: st.wpm, fillers: st.fillers, text: r.text.trim(), url: r.url, checks: [] }; SIM.phase = 'check'; simRender();
  },
  simNext() {
    const c = SIM.cur, q = SIM.qs[SIM.i]; c.score = c.checks.filter(Boolean).length; SIM.res.push({ q: q.q, lesson: q.lesson, ...c });
    if (SIM.i + 1 < SIM.qs.length) { SIM.i++; SIM.phase = 'ask'; }
    else {
      SIM.phase = 'report';
      if (!SIM.saved) {
        SIM.saved = true; const r = SIM.res, wp = r.filter(x => x.wpm != null);
        S().sims.unshift({ date: sb().dayStr(), n: r.length, wpm: wp.length ? Math.round(wp.reduce((a, x) => a + x.wpm, 0) / wp.length) : null, fillers: r.some(x => x.fillers != null) ? r.reduce((a, x) => a + (x.fillers || 0), 0) : null, score: +(r.reduce((a, x) => a + x.score, 0) / r.length).toFixed(1), secs: r.reduce((a, x) => a + x.secs, 0) });
        S().sims = S().sims.slice(0, 40); sb().touch(40); toast('Round saved +40 XP');
      }
    }
    simRender(); window.scrollTo(0, 0);
  },
  simAgain() { SIM.phase = 'setup'; simRender(); window.scrollTo(0, 0); }
});
X.views.sim = () => `${hero('Run a full interview, then read your report', 'Ten questions, your voice, and a score on pace, filler words and structure.')}<div id="simbox"></div>`;

/* ---------- answer bank ---------- */
const wc = t => (t.trim() ? t.trim().split(/\s+/).length : 0);
const ansMeta = id => { const a = S().answers[id] || { text: '' }, w = wc(a.text); return `${w} word${w === 1 ? '' : 's'} · about ${Math.round(w / 2.2)} seconds spoken${a.practised ? ` · practised ${a.practised}×` : ''}`; };
X.views.answers = () => `${hero('Write your best answers once, then rehearse them', 'Aim for 45 to 90 seconds each. Practise aloud until you can say them without reading.')}
  <div class="grid" id="anslist">${window.ANSWERQ.map(q => { const a = S().answers[q.id] || { text: '' };
    return `<article class="card ans"><div class="row between"><h3>${esc(q.t)}</h3><span class="small muted" id="am-${q.id}">${ansMeta(q.id)}</span></div>
      <p class="muted small">${esc(q.hint)} ${q.lesson ? 'Lesson: ' + lessonLink(q.lesson) : ''}</p>
      <textarea data-fx="ans" data-id="${q.id}" aria-label="${esc(q.t)}" placeholder="Write it the way you would say it.">${esc(a.text)}</textarea>
      <div class="row"><button class="btn tint" data-act="ansPractice" data-id="${q.id}">I practised it aloud</button><button class="btn ghost" data-act="ansCopy" data-id="${q.id}">Copy</button></div></article>`; }).join('')}</div>`;
Object.assign(X.actions, {
  ansPractice(el) {
    const id = el.dataset.id, a = S().answers[id] || (S().answers[id] = { text: '' });
    if (!a.text.trim()) { toast('Write the answer first, then practise it.'); return; }
    a.practised = (a.practised || 0) + 1;
    if (a.xpDay !== sb().dayStr()) { a.xpDay = sb().dayStr(); sb().touch(10); toast('Practice logged +10 XP'); } else { sb().save(); toast('Practice logged'); }
    $('#am-' + id).textContent = ansMeta(id);
  },
  ansCopy(el) { const a = S().answers[el.dataset.id]; if (!a || !a.text) return; (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(a.text) : Promise.reject()).then(() => toast('Copied'), () => toast('Select the text and copy it by hand.')); }
});
let ansT;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.fx === 'ans') { const id = t.dataset.id, a = S().answers[id] || (S().answers[id] = { text: '' }); a.text = t.value; a.ts = Date.now(); $('#am-' + id).textContent = ansMeta(id); clearTimeout(ansT); ansT = setTimeout(sb().save, 400); }
  if (t.dataset.fx === 'jobNotes') { const j = S().jobs.find(x => x.id === t.dataset.id); if (j) { j.notes = t.value; clearTimeout(ansT); ansT = setTimeout(sb().save, 400); } }
});

/* ---------- job tracker ---------- */
const STAGES = ['Saved', 'Applied', 'Screening', 'Interview', 'Offer', 'Rejected', 'Ghosted'];
let jobFilter = 'Active';
const isDue = j => j.follow && j.follow <= sb().dayStr() && ['Applied', 'Screening', 'Interview'].includes(j.stage);
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
function jobsList() {
  const f = jobFilter, all = S().jobs;
  const list = all.filter(j => f === 'All' || (f === 'Active' ? !['Rejected', 'Ghosted'].includes(j.stage) : j.stage === f)).sort((a, b) => (isDue(b) - isDue(a)) || String(b.applied).localeCompare(String(a.applied)));
  return list.length ? list.map(j => `<article class="card job ${isDue(j) ? 'due' : ''}"><div class="row between"><div><h3>${esc(j.co)}</h3><p class="muted">${esc(j.role)}${safeUrl(j.link) ? ` · <a href="${esc(safeUrl(j.link))}" target="_blank" rel="noopener">Posting</a>` : ''}</p></div>
      <select data-fx="jobStage" data-id="${j.id}" aria-label="Stage for ${esc(j.co)}" style="width:auto">${STAGES.map(s => `<option ${s === j.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div class="row"><label class="small muted" for="jf-${j.id}">Follow up on</label><input type="date" id="jf-${j.id}" data-fx="jobFollow" data-id="${j.id}" value="${esc(j.follow || '')}" style="width:auto">${isDue(j) ? '<span class="status due-flag">Follow-up due</span>' : ''}<span class="small muted">Applied ${esc(j.applied)}</span></div>
    <textarea data-fx="jobNotes" data-id="${j.id}" aria-label="Notes for ${esc(j.co)}" placeholder="Contacts, questions they asked, what to say next." style="min-height:72px">${esc(j.notes || '')}</textarea>
    <div class="row"><button class="btn tint" data-act="jobFollowed" data-id="${j.id}">I followed up (+5 days)</button><button class="btn ghost danger" data-act="jobDel" data-id="${j.id}">Delete</button></div></article>`).join('') : '<p class="empty">Nothing here yet. Add your first application above.</p>';
}
X.views.jobs = () => {
  const J = S().jobs, applied = J.filter(j => j.stage !== 'Saved'), replies = applied.filter(j => ['Screening', 'Interview', 'Offer', 'Rejected'].includes(j.stage)), today = sb().dayStr();
  return `${hero('Run your job search like a pipeline', 'Log every application, set a follow-up date, and never lose track of a lead.')}
  <div class="metrics"><div class="metric"><b>${J.length}</b><span class="muted small">Tracked</span></div><div class="metric"><b>${applied.length}</b><span class="muted small">Applied</span></div><div class="metric"><b>${J.filter(j => j.stage === 'Interview').length}</b><span class="muted small">Interviews</span></div><div class="metric"><b>${applied.length ? Math.round(replies.length / applied.length * 100) : 0}%</b><span class="muted small">Heard back</span></div></div>
  <form class="card" data-fform="job"><h2 class="h-card">Add an application</h2><div class="grid g2"><div><label class="f" for="j-co">Company</label><input id="j-co" type="text" required></div><div><label class="f" for="j-role">Role</label><input id="j-role" type="text" required></div></div>
    <div class="grid g2"><div><label class="f" for="j-link">Link to the posting (optional)</label><input id="j-link" type="text" placeholder="https://"></div><div><label class="f" for="j-follow">Follow up on</label><input id="j-follow" type="date" value="${sb().addDays(5)}"></div></div>
    <div class="row end-row"><button class="btn primary">Add application</button></div></form>
  <section class="sec tight"><div class="chips" id="jobChips" data-nav>${['Active', 'All', ...STAGES].map(s => `<button class="chip ${s === jobFilter ? 'on' : ''}" data-act="jobFilter" data-v="${s}">${s}</button>`).join('')}</div></section>
  <div class="grid sec tight" id="joblist">${jobsList()}</div>`;
};
document.addEventListener('submit', e => {
  if (e.target.dataset.fform !== 'job') return; e.preventDefault();
  const co = $('#j-co').value.trim(), role = $('#j-role').value.trim(); if (!co || !role) return;
  S().jobs.unshift({ id: 'j' + Date.now().toString(36), co, role, link: $('#j-link').value.trim(), stage: 'Applied', applied: sb().dayStr(), follow: $('#j-follow').value || sb().addDays(5), notes: '' });
  sb().touch(10); toast('Application added +10 XP'); sb().render();
});
document.addEventListener('change', e => {
  const t = e.target, fx = t.dataset.fx; if (!fx) return;
  if (fx === 'jobStage') { const j = S().jobs.find(x => x.id === t.dataset.id); if (j) { j.stage = t.value; if (t.value === 'Interview') j.follow = sb().addDays(2); sb().save(); $('#joblist').innerHTML = jobsList(); } }
  if (fx === 'jobFollow') { const j = S().jobs.find(x => x.id === t.dataset.id); if (j) { j.follow = t.value; sb().save(); $('#joblist').innerHTML = jobsList(); } }
  if (fx === 'simN') SIM.n = +t.value;
  if (fx === 'planTick') { const P = S().plan30, d = +t.dataset.d, k = +t.dataset.k; P.done[planKey(d, k)] = t.checked; const all = window.PLAN30[d].tasks.every((_, j) => P.done[planKey(d, j)]); if (all && !P.xp[d]) { P.xp[d] = 1; sb().touch(30); toast('Day ' + (d + 1) + ' complete +30 XP'); sb().render(); } else { sb().save(); const sm = t.closest('details').querySelector('.status'); const n = window.PLAN30[d].tasks.filter((_, j) => P.done[planKey(d, j)]).length; if (sm) sm.textContent = n + '/3'; } }
  if (fx === 'simCheck') { SIM.cur.checks[+t.dataset.k] = t.checked; }
  if (fx === 'lsAcc') LS.acc = t.value;
  if (fx === 'lsRate') LS.rate = +t.value;
});
Object.assign(X.actions, {
  jobFilter(el) { jobFilter = el.dataset.v; $$('#jobChips .chip').forEach(c => c.classList.toggle('on', c === el)); $('#joblist').innerHTML = jobsList(); },
  jobFollowed(el) { const j = S().jobs.find(x => x.id === el.dataset.id); if (!j) return; j.follow = sb().addDays(5); sb().touch(5); $('#joblist').innerHTML = jobsList(); toast('Next follow-up in 5 days'); },
  jobDel(el) { if (confirm('Delete this application?')) { S().jobs = S().jobs.filter(x => x.id !== el.dataset.id); sb().save(); sb().render(); } }
});

/* ---------- text to speech ---------- */
const hasTTS = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
function speak(text, lang, rate) {
  if (!hasTTS) return false;
  try {
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang || 'en-US'; u.rate = rate || 1;
    const v = speechSynthesis.getVoices().find(x => x.lang === u.lang) || speechSynthesis.getVoices().find(x => x.lang.startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v; speechSynthesis.speak(u); return true;
  } catch { return false; }
}

/* ---------- call roleplay ---------- */
const RPS = { id: null, node: null, score: 0, max: 0, log: [], picked: null };
function rpRender() {
  const el = $('#rpbox'); if (!el) return;
  if (!RPS.id) {
    el.innerHTML = `<div class="grid g2" data-nav>${window.RP.map(r => { const b = S().rp[r.id]; return `<button class="card tool pick" data-act="rpPick" data-id="${r.id}">${icon('phone')}<b>${esc(r.t)}</b><span class="muted small">${esc(r.who)}</span><span class="small">${esc(r.goal)}</span>${b ? `<span class="status ok">${icon('check')} Best ${b.best}%</span>` : ''}</button>`; }).join('')}</div>`; return;
  }
  const sc = window.RP.find(r => r.id === RPS.id), n = sc.nodes[RPS.node];
  if (n.end) {
    const pct = RPS.max ? Math.round(RPS.score / RPS.max * 100) : 0;
    el.innerHTML = `<div class="card"><h2 class="h-card">${pct >= 85 ? 'Excellent call' : pct >= 60 ? 'Solid call, with room to grow' : 'Rough call. Try again.'}</h2><p class="lead">You scored ${pct}%.</p>
      ${RPS.log.map(l => `<div class="entry"><div class="row between"><b>${esc(l.pick)}</b><span class="status ${l.s === 2 ? 'ok' : l.s === 0 ? 'bad' : ''}">${l.s === 2 ? 'Best' : l.s === 1 ? 'Okay' : 'Weak'}</span></div><p class="muted small">${esc(l.why)}</p></div>`).join('')}
      <div class="row end-row"><button class="btn" data-act="rpBack">All scenarios</button><button class="btn primary" data-act="rpPick" data-id="${sc.id}">Try again</button></div></div>`; return;
  }
  const opts = shuffled(n.o.map((o, k) => ({ o, k })), RPS.id + RPS.node);
  el.innerHTML = `<div class="card"><p class="eyebrow">${esc(sc.t)}</p><p class="muted small">${esc(sc.who)} Goal: ${esc(sc.goal)}</p>
    <div class="bubble cust"><b>Customer</b><p>${esc(n.c)}</p>${hasTTS ? `<button class="btn ghost" data-act="rpHear">${icon('headphones')} Hear it</button>` : ''}</div>
    <p class="muted small">Choose what you would say. Say it out loud first.</p>
    ${opts.map(({ o, k }) => `<button class="opt" data-act="rpAns" data-k="${k}"><span>${esc(o[0])}</span></button>`).join('')}
    <div id="rpfb"></div></div>`;
  if (hasTTS && !RPS.picked) speak(n.c, 'en-US', 1);
}
Object.assign(X.actions, {
  rpPick(el) { Object.assign(RPS, { id: el.dataset.id, node: window.RP.find(r => r.id === el.dataset.id).start, score: 0, max: 0, log: [], picked: null }); rpRender(); window.scrollTo(0, 0); },
  rpBack() { RPS.id = null; rpRender(); },
  rpHear() { const sc = window.RP.find(r => r.id === RPS.id); speak(sc.nodes[RPS.node].c, 'en-US', 1); },
  rpAns(el) {
    if (RPS.picked != null) return;
    const sc = window.RP.find(r => r.id === RPS.id), n = sc.nodes[RPS.node], o = n.o[+el.dataset.k]; RPS.picked = +el.dataset.k;
    $$('#rpbox .opt').forEach(b => { b.disabled = true; }); el.classList.add(o[2] === 2 ? 'right' : o[2] === 0 ? 'wrong' : 'ok');
    RPS.score += o[2]; RPS.max += 2; RPS.log.push({ pick: o[0], s: o[2], why: o[3] });
    $('#rpfb').innerHTML = `<div class="why">${esc(o[3])}</div><div class="row end-row"><button class="btn primary" data-act="rpNext" data-next="${o[1]}">Continue</button></div>`;
  },
  rpNext(el) {
    const sc = window.RP.find(r => r.id === RPS.id); RPS.node = el.dataset.next; RPS.picked = null;
    if (sc.nodes[RPS.node].end) {
      const pct = Math.round(RPS.score / RPS.max * 100), prev = S().rp[sc.id], today = sb().dayStr();
      S().rp[sc.id] = { best: Math.max(pct, prev ? prev.best : 0), day: today };
      if (!prev || prev.day !== today) { sb().touch(25); toast('Call complete +25 XP'); } else sb().save();
    }
    rpRender(); window.scrollTo(0, 0);
  }
});
X.views.roleplay = () => `${hero('Handle a real customer call, one reply at a time', 'Pick what you would say. Say it aloud, then see why it worked or did not.')}<div id="rpbox"></div>`;

/* ---------- listening drills ---------- */
const LS = { mode: 'Numbers', acc: 'en-US', rate: 1, item: null, shown: false };
const dw = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const digitsSay = s => s.split('').map(c => /\d/.test(c) ? dw[+c] : c).join(' ');
function newItem() {
  const m = LS.mode, L = window.LISTEN;
  if (m === 'Numbers') {
    const t = rnd(['teens', 'money', 'time']);
    if (t === 'teens') { const pr = rnd([[13, 30], [14, 40], [15, 50], [16, 60], [17, 70], [18, 80], [19, 90]]), v = rnd(pr); return { say: `The ticket number is ${v}.`, ans: String(v), label: 'Type the number you heard. Listen for thirTEEN versus THIRty.' }; }
    if (t === 'money') { const v = rnd([49, 90, 119, 250, 1250, 3400, 15, 50, 780]); return { say: `The total is ${v} dollars.`, ans: String(v), label: 'Type the amount in digits.' }; }
    const h = rnd([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), mi = rnd(['00', '15', '30', '45']); return { say: `The call is at ${h} ${mi === '00' ? "o'clock" : mi}.`, ans: `${h}:${mi}`, label: 'Type the time, for example 3:30.' };
  }
  if (m === 'Phone numbers') { const d = '555' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0'); return { say: `My number is ${digitsSay(d.slice(0, 3))}, ${digitsSay(d.slice(3, 6))}, ${digitsSay(d.slice(6))}.`, ans: d, label: 'Type the 10 digits.' }; }
  if (m === 'Spelling') { const n = rnd(L.names); return { say: `The customer's last name is ${n}.`, ans: n, label: 'Type the name exactly as spelled.' }; }
  if (m === 'Emails') { const u = `${rnd(['maria', 'carlos', 'anna', 'peter', 'sofia'])}.${rnd(['lopez', 'tan', 'reyes', 'smith', 'cruz'])}`, dg = rnd(['', '', String(10 + Math.floor(Math.random() * 90))]), dom = rnd(['mail.com', 'example.org', 'work.net']); const em = `${u}${dg}@${dom}`; return { say: `My email is ${u.replace('.', ' dot ')} ${dg ? digitsSay(dg) : ''} at ${dom.replace('.', ' dot ')}.`, ans: em, label: 'Type the email address.' }; }
  const s = rnd(L.sentences); return { say: s, ans: s, label: 'Type what you hear.', sentence: true };
}
const norm = s => s.toLowerCase().replace(/[$,]/g, '').replace(/\s+/g, ' ').trim();
const words = s => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
function lsRender() {
  const el = $('#lsbox'); if (!el) return;
  const L = window.LISTEN, D = S().drill;
  if (!hasTTS) { el.innerHTML = `<div class="card"><p>Your browser cannot read text aloud, so the listening drills are not available here. Try Chrome, Edge or Safari.</p></div>`; return; }
  if (!LS.item) LS.item = newItem();
  const it = LS.item;
  el.innerHTML = `<div class="card"><div class="chips" data-nav role="group" aria-label="Drill type">${['Numbers', 'Phone numbers', 'Spelling', 'Emails', 'Sentences'].map(m => `<button class="chip ${m === LS.mode ? 'on' : ''}" data-act="lsMode" data-v="${m}" aria-pressed="${m === LS.mode}">${m}</button>`).join('')}</div>
    <div class="row ls-opts"><label class="small muted" for="lsAcc">Accent</label><select id="lsAcc" data-fx="lsAcc" style="width:auto">${L.accents.map(([c, n]) => `<option value="${c}" ${c === LS.acc ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <label class="small muted" for="lsRate">Speed</label><select id="lsRate" data-fx="lsRate" style="width:auto">${[[.75, 'Slow'], [1, 'Normal'], [1.25, 'Fast']].map(([v, n]) => `<option value="${v}" ${v === LS.rate ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="ls-main"><button class="btn primary lg" data-act="lsPlay">${icon('headphones')} Play</button><p class="muted small">${esc(it.label)} You can replay as often as you like.</p>
    <input type="text" id="lsIn" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer" ${LS.shown ? 'disabled' : ''}>
    <div class="row"><button class="btn" data-act="lsCheck" ${LS.shown ? 'disabled' : ''}>Check</button><button class="btn ghost" data-act="lsNext">${LS.shown ? 'Next' : 'Skip'}</button></div><div id="lsfb" aria-live="polite"></div></div>
    <p class="small muted">Score so far: ${D.right} of ${D.total} correct. Voices come from your device, so some accents may sound alike.</p></div>`;
}
Object.assign(X.actions, {
  lsMode(el) { LS.mode = el.dataset.v; LS.item = null; LS.shown = false; lsRender(); },
  lsPlay() { if (!speak(LS.item.say, LS.acc, LS.rate)) toast('Could not play audio on this device.'); const i = $('#lsIn'); if (i && !LS.shown) i.focus(); },
  lsCheck() {
    const it = LS.item, v = ($('#lsIn').value || '').trim(); if (!v) { toast('Type what you heard first.'); return; }
    let ok, html;
    if (it.sentence) {
      const a = words(it.ans), b = words(v), hit = a.filter((w, i) => b[i] === w || b.includes(w)).length, pct = Math.round(hit / a.length * 100); ok = pct >= 90;
      html = `<div class="why ${ok ? '' : 'bad'}"><b>${pct}% of the words</b><p>${esc(it.ans)}</p></div>`;
    } else { ok = norm(v).replace(/\s/g, '') === norm(it.ans).replace(/\s/g, ''); html = `<div class="why ${ok ? '' : 'bad'}"><b>${ok ? 'Correct' : 'Not quite'}</b><p>The answer: ${esc(it.ans)}</p></div>`; }
    LS.shown = true; const D = S().drill; D.total++; if (ok) { D.right++; sb().touch(2); } else sb().save();
    lsRender(); $('#lsfb').innerHTML = html; $('#lsIn').value = v;
  },
  lsNext() { LS.item = newItem(); LS.shown = false; lsRender(); setTimeout(() => X.actions.lsPlay(), 150); }
});
X.views.listen = () => `${hero('Train your ear on numbers, names and accents', 'Listen, type what you hear, and check. The same skills you need on real calls.')}<div id="lsbox"></div>`;

/* ---------- progress report ---------- */
const svgBars = (vals, labels, goal) => {
  const W = 560, H = 170, pad = 26, max = Math.max(goal || 0, ...vals, 10), bw = (W - pad * 2) / vals.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 24}" role="img" aria-label="Bar chart">${goal ? `<line x1="${pad}" x2="${W - pad}" y1="${H - goal / max * (H - 10)}" y2="${H - goal / max * (H - 10)}" class="goal"/>` : ''}
    ${vals.map((v, i) => `<rect x="${pad + i * bw + 2}" y="${H - v / max * (H - 10)}" width="${Math.max(bw - 4, 2)}" height="${v / max * (H - 10)}" rx="3" class="bar"/>`).join('')}
    ${labels.map((l, i) => l ? `<text x="${pad + i * bw + bw / 2}" y="${H + 16}" text-anchor="middle">${l}</text>` : '').join('')}</svg>`;
};
const svgLine = (pts, lo, hi) => {
  const W = 560, H = 170, pad = 30; if (pts.length < 2) return '<p class="muted small">Do at least two speaking sessions to see a trend.</p>';
  const max = Math.max(hi + 20, ...pts), min = Math.min(lo - 20, ...pts), y = v => H - (v - min) / (max - min) * (H - 10), x = i => pad + i * (W - pad * 2) / (pts.length - 1);
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 12}" role="img" aria-label="Line chart of words per minute"><rect x="${pad}" y="${y(hi)}" width="${W - pad * 2}" height="${y(lo) - y(hi)}" class="band"/>
    <polyline points="${pts.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" class="line"/>${pts.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" class="dot"/>`).join('')}
    <text x="${pad}" y="${y(hi) - 4}">${hi}</text><text x="${pad}" y="${y(lo) + 12}">${lo}</text></svg>`;
};
X.views.progress = () => {
  const s = S(), all = sb().allLessons, done = Object.keys(s.done).length;
  const days = Array.from({ length: 28 }, (_, i) => { const d = sb().dateOff(-(27 - i)); return [sb().dayStr(d), d.getDate()]; });
  const xp = days.map(([k]) => s.days[k] || 0), labels = days.map(([, d], i) => (i % 7 === 0 || i === 27) ? d : '');
  const spoken = Math.round(([...s.sessions, ...(s.sims || [])].reduce((a, x) => a + (x.secs || 0), 0)) / 60);
  const sp = [...s.sessions.map(x => ({ d: x.date, w: x.wpm, f: x.fillers })), ...(s.sims || []).map(x => ({ d: x.date, w: x.wpm, f: x.fillers }))].filter(x => x.w != null).sort((a, b) => a.d.localeCompare(b.d)).slice(-12);
  const cats = [...new Set(sb().courses.map(c => c.cat))].map(cat => { const cs = sb().courses.filter(c => c.cat === cat), t = cs.reduce((a, c) => a + c.lessons.length, 0), d = cs.reduce((a, c) => a + c.lessons.filter((_, i) => s.done[sb().lessonId(c, i)]).length, 0); return [cat, d, t]; });
  const weeks = Array.from({ length: 8 }, (_, i) => { const end = Date.now() - (7 - i) * 6048e5, start = end - 6048e5; return Object.values(s.done).filter(x => x.ts > start && x.ts <= end).length; });
  return `${hero('See what practice has changed', 'Your numbers for the last four weeks, and the skills behind them.')}
  <div class="metrics"><div class="metric"><b>${s.xp}</b><span class="muted small">Total XP · level ${sb().level()}</span></div><div class="metric"><b>${done}</b><span class="muted small">of ${all.length} lessons</span></div><div class="metric"><b>${spoken}</b><span class="muted small">Minutes spoken</span></div><div class="metric"><b>${s.streak.best || 0}</b><span class="muted small">Best streak (days)</span></div></div>
  <section class="card sec tight"><h2 class="h-card">XP per day, last 28 days</h2>${svgBars(xp, labels, s.goal)}<p class="muted small">The line is your daily goal of ${s.goal} XP.</p></section>
  <section class="card sec tight"><h2 class="h-card">Speaking pace over time</h2>${svgLine(sp.map(x => x.w), 110, 170)}<p class="muted small">The shaded band is a clear pace for calls: 110 to 170 words per minute.${sp.length ? ' Fillers in your last session: ' + (sp[sp.length - 1].f ?? '–') + '.' : ''}</p></section>
  <div class="grid g2 sec tight"><section class="card"><h2 class="h-card">Lessons finished per week</h2>${svgBars(weeks, weeks.map((_, i) => i === 7 ? 'now' : ''), 0)}</section>
    <section class="card"><h2 class="h-card">Completion by area</h2>${cats.map(([c, d, t]) => `<div class="prog"><div class="row between"><span>${esc(c)}</span><span class="muted small">${d}/${t}</span></div><div class="bar"><i style="width:${d / t * 100}%"></i></div></div>`).join('')}</section></div>
  <section class="card sec tight"><h2 class="h-card">Badges</h2><div class="badges">${badges().map(([n, on]) => `<div class="badge-item ${on ? 'on' : ''}">${icon(on ? 'check' : 'star')}<span>${esc(n)}</span></div>`).join('')}</div><p class="muted small">${badges().filter(b => b[1]).length} of ${badges().length} earned.</p></section>
  <section class="card sec tight"><h2 class="h-card">Your skill map</h2>${sb().radar()}</section>`;
};


/* ---------- 30-day job-ready challenge ---------- */
const planDay = () => { const P = S().plan30; if (!P || !P.start) return 0; return Math.min(30, Math.floor((Date.parse(sb().dayStr()) - Date.parse(P.start)) / 864e5) + 1); };
const planKey = (d, k) => `${d}.${k}`;
X.views.plan = () => {
  const P = S().plan30 || (S().plan30 = { start: null, done: {}, xp: {} }), PL = window.PLAN30;
  if (!P.start) return `${hero('Become job-ready in 30 days', 'Three small tasks a day, each linked to the right lesson or tool. About 30 to 40 minutes a day.')}
    <div class="card"><ul class="reviewlist">${PL.slice(0, 7).map((d, i) => `<li><span>Day ${i + 1}: ${esc(d.t)}</span></li>`).join('')}<li><span class="muted">...and 23 more days, ending with a full mock interview.</span></li></ul>
    <div class="row end-row"><button class="btn primary lg" data-act="planStart">Start day 1 today</button></div></div>`;
  const cur = planDay(), doneDays = PL.filter((d, i) => d.tasks.every((_, k) => P.done[planKey(i, k)])).length;
  const card = (i, open) => { const d = PL[i], n = d.tasks.filter((_, k) => P.done[planKey(i, k)]).length;
    return `<details class="card plan-day" ${open ? 'open' : ''}><summary><b>Day ${i + 1}: ${esc(d.t)}</b><span class="status ${n === 3 ? 'ok' : ''}">${n === 3 ? icon('check') + ' Done' : n + '/3'}</span></summary>
      ${d.tasks.map(([t, h], k) => `<label class="check"><input type="checkbox" data-fx="planTick" data-d="${i}" data-k="${k}" ${P.done[planKey(i, k)] ? 'checked' : ''}><span>${esc(t)} <a href="${h}">Open</a></span></label>`).join('')}</details>`; };
  return `${hero(cur >= 30 && doneDays === 30 ? 'You finished the 30-day challenge' : `Day ${cur} of 30: ${PL[cur - 1].t}`, 'Three small tasks a day. Missed a day? Just keep going, nothing resets.')}
    <div class="row between"><div class="bar grow"><i style="width:${doneDays / 30 * 100}%"></i></div><span class="muted small">${doneDays}/30 days complete</span></div>
    <div class="grid sec tight" id="planlist">${card(cur - 1, true)}${PL.map((_, i) => i === cur - 1 ? '' : card(i, false)).join('')}</div>
    <p class="row end-row"><button class="btn ghost danger" data-act="planReset">Restart the challenge</button></p>`;
};
Object.assign(X.actions, {
  planStart() { S().plan30 = { start: sb().dayStr(), done: {}, xp: {} }; sb().save(); sb().render(); },
  planReset() { if (confirm('Restart the 30-day challenge from day 1?')) { S().plan30 = { start: sb().dayStr(), done: {}, xp: {} }; sb().save(); sb().render(); } }
});

/* ---------- badges ---------- */
function badges() {
  const s = S(), done = Object.keys(s.done).length, best = s.streak.best || 0, spoken = Math.round([...s.sessions, ...(s.sims || [])].reduce((a, x) => a + (x.secs || 0), 0) / 60);
  const answers = Object.values(s.answers || {}).filter(a => a.text && a.text.trim()).length, rp = Object.keys(s.rp || {}).length, pd = s.plan30 ? window.PLAN30.filter((d, i) => d.tasks.every((_, k) => s.plan30.done[planKey(i, k)])).length : 0;
  return [
    ['First lesson', done >= 1], ['10 lessons', done >= 10], ['50 lessons', done >= 50], ['7-day streak', best >= 7], ['30-day streak', best >= 30],
    ['1,000 XP', s.xp >= 1000], ['5,000 XP', s.xp >= 5000], ['First speaking session', s.sessions.length >= 1], ['One hour spoken', spoken >= 60],
    ['First interview round', (s.sims || []).length >= 1], ['5 interview rounds', (s.sims || []).length >= 5], ['5 answers written', answers >= 5], ['All 14 answers written', answers >= 14],
    ['First application', (s.jobs || []).length >= 1], ['10 applications', (s.jobs || []).length >= 10], ['An interview booked', (s.jobs || []).some(j => j.stage === 'Interview' || j.stage === 'Offer')],
    ['3 roleplays done', rp >= 3], ['All roleplays done', rp >= window.RP.length], ['50 listening drills right', (s.drill || {}).right >= 50], ['7 challenge days', pd >= 7], ['30-day challenge complete', pd >= 30],
    ['40 words a minute', (s.typing || {}).best >= 40], ['Perfect quick quiz', (s.quizzes || []).some(q => q.score === q.n && q.n >= 10)]
  ];
}

/* ---------- reminders, backup restore, install ---------- */
let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; const b = $('#installBtn'); if (b) b.hidden = false; });
window.addEventListener('appinstalled', () => { deferred = null; toast('App installed'); });
function reminderTick() {
  const r = S().remind; if (!r || !r.on || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Date(), [h, m] = r.time.split(':').map(Number), t = sb().dayStr();
  if (r.last !== t && (n.getHours() > h || (n.getHours() === h && n.getMinutes() >= m)) && !(S().days[t] > 0)) { r.last = t; sb().save(); try { new Notification('SkillBuilder', { body: 'Fifteen minutes today keeps your streak alive.', icon: 'icon.svg' }); } catch { /* blocked */ } }
}
window.addEventListener('DOMContentLoaded', () => { reminderTick(); setInterval(reminderTick, 60000); });
Object.assign(X.actions, {
  installApp() { if (deferred) { deferred.prompt(); deferred = null; const b = $('#installBtn'); if (b) b.hidden = true; } },
  async remindSetup() {
    const cur = S().remind.time || '18:00', t = prompt('What time should I remind you each day? Use 24-hour time, like 18:30.', cur);
    if (t === null) return; if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(t.trim())) { toast('Use the form 18:30'); return; }
    const time = t.trim().padStart(5, '0');
    let granted = false; if ('Notification' in window) { try { granted = (await Notification.requestPermission()) === 'granted'; } catch { /* unsupported */ } }
    S().remind = { on: granted, time, last: '' }; sb().save();
    toast(granted ? `Reminder set for ${time} while the app is open or installed` : 'Notifications are blocked, so I made a calendar reminder instead');
    if (confirm('Also download a daily calendar reminder (.ics) for your phone or calendar app? It works even when the app is closed.')) {
      const [h, m] = time.split(':'), z = n => String(n).padStart(2, '0'), d = new Date(), ymd = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}`;
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SkillBuilder//EN', 'BEGIN:VEVENT', `UID:skillbuilder-daily-${Date.now()}@local`, `DTSTAMP:${ymd}T000000Z`, `DTSTART:${ymd}T${z(h)}${m}00`, 'DURATION:PT20M', 'RRULE:FREQ=DAILY', 'SUMMARY:SkillBuilder practice', `DESCRIPTION:Open SkillBuilder and keep your streak: ${location.href.split('#')[0]}`, 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:SkillBuilder practice', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'skillbuilder-reminder.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  },
  importData() {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'application/json,.json';
    f.onchange = () => {
      const file = f.files[0]; if (!file) return; const rd = new FileReader();
      rd.onload = () => {
        try {
          const d = JSON.parse(rd.result); if (!d || typeof d !== 'object' || !('xp' in d) || !('done' in d)) throw new Error('shape');
          if (!confirm('Replace your current progress with this backup? This cannot be undone.')) return;
          sb().S = Object.assign({}, S(), d); sb().save(); toast('Backup restored'); sb().render();
        } catch { toast('That file is not a SkillBuilder backup.'); }
      };
      rd.readAsText(file);
    };
    f.click();
  }
});

/* ---------- search everything ---------- */
let gsQuery = '', gsIndex = null;
const deepText = l => { const d = l.deep || {}; return [...(d.sections || []).flatMap(s => [s[0], ...s[1]]), ...(d.script ? d.script[1].flat() : []), ...(d.mistakes || []), l.mentor ? l.mentor.hack + ' ' + l.mentor.world : '']; };
const lessonText = x => [x.l.t, x.c.title, x.l.intro, ...x.l.points.flat(), ...x.l.tips, x.l.taglish || '', ...deepText(x.l)].join(' ').toLowerCase();
function gsResults() {
  const terms = gsQuery.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return '<p class="muted">Type a word such as refund, salary, DNS or bulol. Searches every lesson, the Taglish notes and the Toolkit.</p>';
  gsIndex = gsIndex || sb().allLessons.map(x => ({ x, text: lessonText(x), title: (x.l.t + ' ' + x.c.title).toLowerCase() }));
  const hit = gsIndex.filter(e => terms.every(w => e.text.includes(w))).sort((p, q) => terms.filter(w => q.title.includes(w)).length - terms.filter(w => p.title.includes(w)).length);
  const tk = (window.TOOLKIT || []).filter(t => terms.every(w => (t.t + ' ' + t.when + ' ' + t.text + ' ' + t.cat).toLowerCase().includes(w)));
  if (!hit.length && !tk.length) return '<p class="muted">Nothing found. Try a shorter or different word.</p>';
  return `${hit.length ? `<h2 class="h-card">Lessons (${hit.length})</h2><ul class="lessons">${hit.slice(0, 30).map(e => `<li><a href="#/lesson/${e.x.id}"><span class="grow"><b>${esc(e.x.l.t)}</b><br><span class="muted small">${esc(e.x.c.title)} · ${e.x.l.mins} min</span></span><span class="muted">${icon('chev')}</span></a></li>`).join('')}</ul>${hit.length > 30 ? '<p class="muted small">Showing the first 30. Add another word to narrow it down.</p>' : ''}` : ''}
    ${tk.length ? `<h2 class="h-card sec tight">Toolkit (${tk.length})</h2><div class="grid">${tk.slice(0, 8).map(t => `<article class="card tpl"><h3>${esc(t.t)}</h3><p class="muted small">${esc(t.when)}</p><pre class="tplbox">${esc(t.text)}</pre></article>`).join('')}</div>` : ''}`;
}
X.views.search = () => `${hero('Find any lesson, script or phrase', '')}
  <div class="toolbar"><div class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/></svg><input type="search" id="gsQ" placeholder="Search everything" aria-label="Search everything" value="${esc(gsQuery)}"></div></div>
  <div id="gsOut" aria-live="polite">${gsResults()}</div>`;
document.addEventListener('input', e => { if (e.target.id === 'gsQ') { gsQuery = e.target.value; $('#gsOut').innerHTML = gsResults(); } });

/* ---------- saved lessons ---------- */
X.views.saved = () => {
  const list = (S().marks || []).map(id => sb().allLessons.find(x => x.id === id)).filter(Boolean);
  return `${hero('Lessons you saved', 'Your shortlist to reread before interviews and shifts.')}
  ${list.length ? `<ul class="lessons" data-nav>${list.map(x => `<li><a href="#/lesson/${x.id}"><span class="grow"><b>${esc(x.l.t)}</b><br><span class="muted small">${esc(x.c.title)} · ${x.l.mins} min</span></span><span class="muted">${icon('chev')}</span></a></li>`).join('')}</ul>` : '<p class="empty">Nothing saved yet. Open a lesson and press Save.</p>'}`;
};
Object.assign(X.actions, {
  lsnSave(el) {
    const id = el.dataset.id, m = S().marks || (S().marks = []), at = m.indexOf(id);
    if (at < 0) m.unshift(id); else m.splice(at, 1);
    sb().save(); el.setAttribute('aria-pressed', at < 0); el.querySelector('span').textContent = at < 0 ? 'Saved' : 'Save';
  }
});

/* ---------- read a lesson aloud ---------- */
let reading = null;
function stopReading() {
  if (!reading) return; const el = reading.el; reading = null;
  try { speechSynthesis.cancel(); } catch { /* noop */ }
  if (el && el.isConnected) { el.classList.remove('ok'); el.innerHTML = el.dataset.label; }
}
X.actions.lsnRead = el => {
  if (!hasTTS) { toast('Your browser cannot read aloud. Try Chrome, Edge or Safari.'); return; }
  const same = reading && reading.el === el; stopReading(); if (same) return;
  const tl = el.dataset.lang === 'tl';
  const sel = tl ? '#sec-taglish p' : '#sec-overview h1, #sec-overview .intro, #sec-ideas .idea h3, #sec-ideas .idea p, #sec-deeper h3, #sec-deeper p, #sec-tips li, #sec-mentor .mhack p';
  const parts = $$(sel).map(n => n.textContent.trim()).filter(Boolean); if (!parts.length) return;
  speechSynthesis.cancel(); el.dataset.label = el.innerHTML; el.classList.add('ok'); el.textContent = 'Stop reading';
  const job = reading = { el };
  const voices = speechSynthesis.getVoices(), voice = tl ? voices.find(v => /^(fil|tl)/i.test(v.lang)) : voices.find(v => v.lang === 'en-US') || voices.find(v => v.lang.startsWith('en'));
  if (tl && !voice) toast('No Filipino voice on this device, so the default voice will read it.');
  let i = 0;
  const next = () => {
    if (reading !== job) return; if (i >= parts.length) { stopReading(); return; }
    const u = new SpeechSynthesisUtterance(parts[i++]); u.lang = tl ? 'fil-PH' : 'en-US'; if (voice) u.voice = voice; u.rate = .95; u.onend = next; u.onerror = () => { if (reading === job) stopReading(); };
    speechSynthesis.speak(u);
  };
  next();
};

/* ---------- text size ---------- */
const SIZES = { n: ['Normal', ''], l: ['Large', '112.5%'], x: ['Largest', '125%'] };
const applySize = () => { document.documentElement.style.fontSize = (SIZES[S().textSize] || SIZES.n)[1]; };
X.actions.textSize = () => { S().textSize = { n: 'l', l: 'x', x: 'n' }[S().textSize] || 'l'; sb().save(); applySize(); toast('Text size: ' + SIZES[S().textSize][0]); };
window.addEventListener('DOMContentLoaded', applySize);

/* ---------- typing test ---------- */
const PASSAGES = [
  'Thank you for contacting support. I am sorry you are having trouble signing in. Please open the reset page, enter your email address and follow the link we send. If it does not arrive in five minutes, check your spam folder and reply to this message so I can help you further.',
  'Hi Maria, I have checked your order and it left our warehouse on Tuesday. The carrier shows a short delay at the sorting hub. I have opened a trace and I will email you an update by noon tomorrow. Thank you for your patience, and please tell me if your address has changed.',
  'Ticket note: customer reports that the video call drops every ten minutes. Tested with a wired connection and the problem stopped. Likely cause is weak wireless signal in the room. Advised moving the router to a central spot. Follow up on Friday to confirm the calls stay connected.',
  'To protect your account, we will never ask for your password. If you receive a message that looks suspicious, do not click any links. Forward it to our security team and then delete it. We will review it and let you know whether your account needs any further action from you.',
  'Our team will carry out planned maintenance this Saturday between two and four in the morning, Eastern time. Some users may not be able to sign in during this window. No data will be lost. We will post a short update when the work is finished and all services are running as normal.'
];
const TY = { text: '', start: 0, tick: null, done: false };
const typingStop = () => { clearInterval(TY.tick); TY.tick = null; };
function typingStats(v) {
  let ok = 0; for (let i = 0; i < v.length; i++) if (v[i] === TY.text[i]) ok++;
  const mins = Math.max((Date.now() - TY.start) / 60000, 1 / 60);
  return { ok, wpm: Math.round(ok / 5 / mins), acc: v.length ? Math.round(ok / v.length * 100) : 100 };
}
function typingRender() {
  const el = $('#tybox'); if (!el) return;
  typingStop(); TY.start = 0; TY.done = false;
  let next = TY.text; while (next === TY.text) next = rnd(PASSAGES); TY.text = next;
  el.innerHTML = `<div class="card"><p class="ty-text" id="tyText"></p><textarea id="tyIn" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Type the passage here" placeholder="The minute starts with your first key."></textarea>
    <div class="metrics"><div class="metric"><b id="tyTime">60s</b><span class="muted small">Time left</span></div><div class="metric"><b id="tyWpm">0</b><span class="muted small">Words / min</span></div><div class="metric"><b id="tyAcc">100%</b><span class="muted small">Accuracy</span></div></div>
    <div id="tyOut" aria-live="polite"></div><div class="row end-row"><button class="btn" data-act="tyNew">New passage</button></div></div>`;
  typingPaint('');
}
function typingPaint(v) {
  $('#tyText').innerHTML = [...TY.text].map((ch, i) => `<span class="${i < v.length ? (v[i] === ch ? 'ok' : 'no') : i === v.length ? 'at' : ''}">${esc(ch)}</span>`).join('');
}
function typingEnd() {
  if (TY.done) return; TY.done = true; typingStop();
  const box = $('#tyIn'); if (!box) return; box.disabled = true;
  const st = typingStats(box.value), T = S().typing || (S().typing = { best: 0, runs: [] });
  const counted = box.value.length >= 40 && st.acc >= 80, record = counted && st.wpm > T.best;
  if (counted) { T.runs.unshift({ date: sb().dayStr(), wpm: st.wpm, acc: st.acc }); T.runs = T.runs.slice(0, 30); if (record) T.best = st.wpm; sb().touch(10); } else sb().save();
  $('#tyWpm').textContent = st.wpm; $('#tyAcc').textContent = st.acc + '%';
  $('#tyOut').innerHTML = `<div class="why"><b>${!counted ? 'Not counted' : record ? 'New best' : 'Done'}: ${st.wpm} words a minute, ${st.acc}% accurate</b><p>${!counted ? 'Type at least 40 characters with 80% accuracy for the run to count.' : st.acc < 95 ? 'Slow down a little. Accuracy first, speed follows.' : 'Accurate. Now try to keep that accuracy while going a bit faster.'}</p></div>`;
}
document.addEventListener('input', e => {
  if (e.target.id !== 'tyIn' || TY.done) return;
  const v = e.target.value;
  if (!TY.start) {
    TY.start = Date.now();
    TY.tick = setInterval(() => { const left = Math.max(0, 60 - Math.floor((Date.now() - TY.start) / 1000)); const t = $('#tyTime'); if (t) t.textContent = left + 's'; if (!left) typingEnd(); }, 250);
  }
  typingPaint(v); const st = typingStats(v); if (Date.now() - TY.start > 3000) $('#tyWpm').textContent = st.wpm; $('#tyAcc').textContent = st.acc + '%';
  if (v.length >= TY.text.length) typingEnd();
});
document.addEventListener('paste', e => { if (e.target.id === 'tyIn') { e.preventDefault(); toast('Pasting is off for the test.'); } });
document.addEventListener('drop', e => { if (e.target.id === 'tyIn') { e.preventDefault(); toast('Type it rather than dropping text in.'); } });
X.actions.tyNew = () => { typingRender(); $('#tyIn').focus(); };
X.views.typing = () => {
  const T = S().typing || { best: 0, runs: [] };
  return `${hero('Test your typing speed and accuracy', 'Many support employers test typing. Check each job post for the speed they ask for.')}<div id="tybox"></div>
  ${T.runs.length ? `<section class="sec tight"><h2 class="h-card">Recent runs · best ${T.best} words a minute</h2><div class="card flat">${T.runs.slice(0, 6).map(r => `<div class="entry"><div class="row between"><b>${r.wpm} words a minute</b><span class="muted small">${r.acc}% · ${esc(r.date)}</span></div></div>`).join('')}</div></section>` : ''}`;
};

/* ---------- quick quiz ---------- */
const QZ = { set: 'All', qs: [], i: 0, right: 0, wrong: [], picked: null };
function quizPool() {
  const all = sb().allLessons.filter(x => QZ.set === 'All' || (QZ.set === 'My finished lessons' ? S().done[x.id] : x.c.cat === QZ.set));
  return all.flatMap(x => x.l.quiz.map((q, k) => ({ q, x, key: `${x.id}.${k}` })));
}
function quizRender() {
  const el = $('#qzbox'); if (!el) return;
  if (!QZ.qs.length) {
    const sets = ['All', ...new Set(sb().courses.map(c => c.cat)), 'My finished lessons'];
    el.innerHTML = `<div class="card"><h2 class="h-card">Pick a topic</h2><div class="chips" data-nav>${sets.map(s => `<button class="chip ${s === QZ.set ? 'on' : ''}" data-act="qzSet" data-v="${esc(s)}" aria-pressed="${s === QZ.set}">${esc(s)}</button>`).join('')}</div>
      <p class="muted small note">${quizPool().length} questions in this set. Answer with keys 1 to 4.</p><div class="row end-row"><button class="btn primary lg" data-act="qzStart" ${quizPool().length ? '' : 'disabled'}>Start 10 questions</button></div></div>`; return;
  }
  if (QZ.i >= QZ.qs.length) {
    el.innerHTML = `<div class="card"><h2 class="h-card">You got ${QZ.right} of ${QZ.qs.length}</h2>
      ${QZ.wrong.length ? `<h3>Worth rereading</h3><ul class="reviewlist">${QZ.wrong.map(w => `<li><span>${esc(w.q.q)}<br><span class="muted small">Answer: ${esc(w.q.o[w.q.a])}</span></span><span class="small">${lessonLink(w.x.id)}</span></li>`).join('')}</ul>` : '<p>Every one correct. Try another topic.</p>'}
      <div class="row end-row"><button class="btn primary" data-act="qzAgain">Another round</button></div></div>`; return;
  }
  const { q, x } = QZ.qs[QZ.i];
  el.innerHTML = `<div class="card"><p class="eyebrow">Question ${QZ.i + 1} of ${QZ.qs.length} · ${esc(x.c.title)}</p><h2 class="h-card">${esc(q.q)}</h2>
    ${q.o.map((o, j) => `<button class="opt" data-act="qzPick" data-j="${j}"><kbd>${j + 1}</kbd><span>${esc(o)}</span></button>`).join('')}<div id="qzfb"></div></div>`;
}
function quizPick(j) {
  if (QZ.picked != null || !QZ.qs[QZ.i]) return;
  const item = QZ.qs[QZ.i], opts = $$('#qzbox .opt'); if (!opts[j]) return;
  QZ.picked = j; const ok = j === item.q.a; if (ok) QZ.right++; else QZ.wrong.push(item);
  opts.forEach((b, k) => { b.disabled = true; if (k === item.q.a) b.classList.add('right'); else if (k === j) b.classList.add('wrong'); });
  $('#qzfb').innerHTML = `<div class="why">${esc(item.q.w)}</div><div class="row end-row"><button class="btn primary" data-act="qzNext" id="qzNext">${QZ.i + 1 < QZ.qs.length ? 'Next' : 'See score'}</button></div>`;
  $('#qzNext').focus();
}
Object.assign(X.actions, {
  qzSet(el) { QZ.set = el.dataset.v; quizRender(); },
  qzStart() { QZ.qs = shuffled(quizPool(), String(Date.now())).slice(0, 10); QZ.i = 0; QZ.right = 0; QZ.wrong = []; QZ.picked = null; quizRender(); },
  qzPick(el) { quizPick(+el.dataset.j); },
  qzNext() {
    QZ.i++; QZ.picked = null;
    if (QZ.i === QZ.qs.length) { const Z = S().quizzes || (S().quizzes = []); Z.unshift({ date: sb().dayStr(), score: QZ.right, n: QZ.qs.length }); S().quizzes = Z.slice(0, 40); if (QZ.right) { sb().touch(QZ.right * 2); toast(`Quiz done +${QZ.right * 2} XP`); } else sb().save(); }
    quizRender(); window.scrollTo(0, 0);
  },
  qzAgain() { QZ.qs = []; quizRender(); }
});
document.addEventListener('keydown', e => {
  if (location.hash !== '#/quiz' || e.ctrlKey || e.metaKey || e.altKey || !/^[1-4]$/.test(e.key) || !$('#help').hidden) return;
  if (QZ.qs.length && QZ.i < QZ.qs.length) { e.preventDefault(); quizPick(+e.key - 1); }
});
X.views.quiz = () => `${hero('Ten quick questions, mixed from your lessons', 'A fast way to find what has not stuck yet.')}<div id="qzbox"></div>`;

/* ---------- lifecycle ---------- */
X.after = view => {
  reading = null;
  if (view !== 'sim') simStop();
  if (view !== 'listen' && view !== 'roleplay' && hasTTS) { try { speechSynthesis.cancel(); } catch { /* noop */ } }
  if (view === 'sim') simRender();
  if (view === 'roleplay') { RPS.id = null; rpRender(); }
  if (view === 'listen') lsRender();
  typingStop();
  if (view === 'typing') typingRender();
  if (view === 'quiz') { QZ.qs = []; quizRender(); }
  if (view === 'search') { const q = $('#gsQ'); if (q && matchMedia('(hover: hover)').matches) setTimeout(() => q.focus(), 0); }
  if (view === 'profile') { const b = $('#installBtn'); if (b) b.hidden = !deferred; }
};
})();

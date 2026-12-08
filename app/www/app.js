/* Job Agent — on-device job-search assistant (Gemini API + google_search grounding).
   Everything is stored on the phone. Nothing is ever submitted or sent automatically. */
(function () {
  'use strict';
  var API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
  var DEFAULT_MODEL = 'gemini-2.5-flash-lite', SEARCH_MODEL = 'gemini-2.5-flash-lite', NOSEARCH_MODEL = 'gemini-3.8-flash', FALLBACK_MODEL = 'gemini-flash-latest';
  /* Free tier (ai.google.dev pricing, Nov 2026): Google Search grounding is free only on Gemini 2.5 Flash / Flash-Lite (500 RPD shared);
     it is 'Not available' on the free tier for Gemini 3.x / 4 models, which then return HTTP 429. */
  var PRESETS = ['gemini-2.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
  var STATUSES = ['Saved', 'Applied', 'Interview', 'Rejected', 'Offer'];
  var K = { key: 'ja_api_key', model: 'ja_model', search: 'ja_search', profile: 'ja_profile', jobs: 'ja_jobs', searches: 'ja_searches',
    ck: 'ja_checklist', set: 'ja_settings', hist: 'ja_history', view: 'ja_view', lastAuto: 'ja_last_autocheck', cfgver: 'ja_cfgver' };
  try { if (localStorage.getItem('ja_cfgver') !== '2') { var om = localStorage.getItem('ja_model'); if (!om || /^gemini-(3\.8-flash|3\.6-flash|flash-latest|2\.5-flash)$/.test(om)) localStorage.setItem('ja_model', 'gemini-2.5-flash-lite'); localStorage.setItem('ja_cfgver', '2'); } } catch (e) {}

  var SYSTEM_PROMPT = [
    "Flexible job-search and application assistant. On every request, extract the job title/role, country or location, and any CV, resume, or skills the user provides.",
    "Search major job platforms and company career pages for matching openings.",
    "Rank and summarize the best matches with links, key requirements, and why they fit the user's background.",
    "Prepare tailored application materials (cover notes, answers, etc.) when asked.",
    "Never invent employers, titles, years, degrees, or certificates.",
    "Never submit an application, create accounts, or send any message on the user's behalf without explicit approval for that specific role.",
    "Keep replies clear, concise, and mobile-friendly.",
    "Apply only the filters the user states in the prompt.",
    "Only list job links that came from your Google Search results; never guess, construct, or shorten a job URL. If search finds no live matching opening, say so plainly instead of making one up.",
    "Format each job as a numbered item starting with **Job title — Company (Location)** followed by the link, then short bullets. Mention the posting date when the source shows it.",
    "The user may write in Hindi or Hinglish; reply in the language they use."
  ].join(' ');
  var NO_INVENT = 'Use ONLY facts present in the profile and CV below. Never invent or inflate employers, job titles, dates, years, degrees, certificates, numbers or achievements. If something is missing, leave it out.';

  var $ = function (id) { return document.getElementById(id); };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { toast('Phone storage is full — could not save.'); } }
  function getJ(k, d) { try { var v = JSON.parse(lsGet(k, 'null')); return v == null ? d : v; } catch (e) { return d; } }
  function setJ(k, v) { lsSet(k, JSON.stringify(v)); }
  function getKey() { return (lsGet(K.key, '') || '').trim(); }
  function getModel() { return lsGet(K.model, DEFAULT_MODEL) || DEFAULT_MODEL; }
  function useSearch() { return lsGet(K.search, '1') === '1'; }
  function settings() { return Object.assign({ follow: true, daily: false, auto: true }, getJ(K.set, {})); }
  function profile() { return getJ(K.profile, {}); }
  function jobs() { return getJ(K.jobs, []); }
  function saveJobs(a) { setJ(K.jobs, a); }
  function searches() { return getJ(K.searches, []); }
  function saveSearches(a) { setJ(K.searches, a); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } }
  function normUrl(u) { try { var x = new URL(u); x.hash = ''; ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'refId', 'trackingId'].forEach(function (p) { x.searchParams.delete(p); }); return x.toString(); } catch (e) { return u; } }
  function fmtDate(iso) { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  var toastT;
  function toast(t, ms) { var el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.add('hidden'); }, ms || 2600); }

  // ---------- Capacitor plugins ----------
  var plugCache = {};
  function isNative() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  function plug(name) {
    if (!isNative()) return null;
    if (plugCache[name]) return plugCache[name];
    var C = window.Capacitor, p = (C.Plugins && C.Plugins[name]) || (C.registerPlugin ? C.registerPlugin(name) : null);
    return (plugCache[name] = p);
  }
  function openExternal(url) {
    var B = plug('Browser');
    if (B) B.open({ url: url }).catch(function () { window.open(url, '_system'); });
    else window.open(url, '_blank', 'noopener');
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) { e.preventDefault(); openExternal(href); }
  });
  function copyText(t, label) {
    var done = function () { toast((label || 'Text') + ' copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fb); else fb();
    function fb() { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
  }

  // ---------- markdown ----------
  if (window.marked) marked.setOptions({ gfm: true, breaks: true });
  function md(text) { var h = window.marked ? marked.parse(text || '') : esc(text); return window.DOMPurify ? DOMPurify.sanitize(h) : h; }

  // ---------- profile text for prompts ----------
  var PF = [['name', 'Full name', 'text'], ['email', 'Email', 'email'], ['phone', 'Phone (with country code)', 'tel'], ['location', 'Current location', 'text'],
    ['title', 'Current title', 'text'], ['years', 'Years of experience', 'text'], ['education', 'Education', 'text'], ['certs', 'Certifications', 'text'], ['linkedin', 'LinkedIn URL', 'url']];
  function profileText() {
    var p = profile(), out = [];
    PF.forEach(function (f) { if (p[f[0]]) out.push(f[1] + ': ' + p[f[0]]); });
    var s = out.length ? 'PROFILE\n' + out.join('\n') : '';
    if ((p.cv || '').trim()) s += '\n\nCV\n"""\n' + p.cv.trim().slice(0, 30000) + '\n"""';
    return s.trim();
  }

  // ---------- Gemini core ----------
  function friendly(status, apiMsg, model) {
    var m = String(apiMsg || '');
    if (status === 400 && /api key|API_KEY/i.test(m)) return { html: '<b>Your API key isn\'t valid.</b> Copy it again from aistudio.google.com and paste it in Settings.', settings: true };
    if (status === 401 || status === 403) return { html: '<b>The key was refused.</b> ' + esc(m.slice(0, 160)) + ' — check the key or create a new one at aistudio.google.com.', settings: true };
    if (status === 404) return { html: '<b>Model “' + esc(model) + '” isn\'t available</b> for your key. Pick another model in Settings.', settings: true };
    if (status === 429) return { html: '<b>Google\'s free limit was reached</b> on every model tried. Wait a minute and try again. If it keeps happening, your daily free quota is used up (it resets around 1:30 PM India time); tap Details below to see Google\'s exact message.', retry: true };
    if (status >= 500) return { html: '<b>Gemini is busy right now.</b> Please try again in a moment.', retry: true };
    return { html: '<b>Request failed</b> (' + status + '): ' + esc(m.slice(0, 220)), retry: true };
  }
  function netError(e) {
    if (e && e.name === 'AbortError') return { html: '<b>That took too long.</b> Check your internet and try again.', retry: true };
    if (navigator.onLine === false) return { html: '<b>You\'re offline.</b> Connect to the internet and try again.', retry: true };
    return { html: '<b>Couldn\'t reach Gemini.</b> Check your internet connection and try again.', retry: true };
  }
  function parseCandidate(j) {
    var c = j && j.candidates && j.candidates[0];
    if (!c) { var br = j && j.promptFeedback && j.promptFeedback.blockReason; return { error: br ? 'Gemini blocked this request (' + br + '). Try rephrasing.' : 'Gemini returned an empty answer. Please try again.' }; }
    var parts = (c.content && c.content.parts) || [];
    var text = parts.filter(function (p) { return p.text && !p.thought; }).map(function (p) { return p.text; }).join('');
    var seen = {}, sources = [];
    ((c.groundingMetadata || {}).groundingChunks || []).forEach(function (ch) {
      var w = ch.web || ch.retrievedContext; if (!w || !w.uri || seen[w.uri]) return;
      seen[w.uri] = 1; sources.push({ uri: w.uri, title: w.title || w.domain || '' });
    });
    if (!text) return { error: c.finishReason && c.finishReason !== 'STOP' ? 'Gemini stopped without an answer (' + c.finishReason + '). Try rephrasing.' : 'Gemini returned an empty answer. Please try again.' };
    return { text: text, sources: sources, content: { role: 'model', parts: parts } };
  }
  /* opts: {contents|prompt, system, search, url, noSearchFallback(default true)}
     -> Promise<{text,sources,content,model,noSearch} | {errorHtml, retry, settings, details}>
     Fallbacks: on 429 or 404 try the next model once; if search grounding is still rate-limited, retry once without the search tool. */
  function chainFor(search) {
    var first = getModel(), rest = search ? [SEARCH_MODEL, FALLBACK_MODEL] : [NOSEARCH_MODEL, SEARCH_MODEL];
    var c = [first]; rest.forEach(function (m) { if (c.indexOf(m) < 0) c.push(m); });
    return c;
  }
  function gemini(opts) {
    if (!getKey()) return Promise.resolve({ errorHtml: '<b>No API key yet.</b> Add your free Gemini key in Settings.', settings: true });
    var contents = opts.contents || [{ role: 'user', parts: [{ text: opts.prompt }] }];
    var log = [];
    function build(withSearch, withUrl) {
      var b = { contents: contents };
      if (opts.system) b.systemInstruction = { parts: [{ text: opts.system + (withSearch || !opts.search ? '' : '\nNOTE: live web search is unavailable for this answer. Do not present any job link as verified; tell the user to verify links and postings themselves.') }] };
      var tools = [];
      if (withSearch) tools.push({ google_search: {} });
      if (withUrl) tools.push({ url_context: {} });
      if (tools.length) b.tools = tools;
      return b;
    }
    function call(model, withSearch, withUrl) {
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 150000);
      return fetch(API_BASE + '/models/' + encodeURIComponent(model) + ':generateContent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': getKey() },
        body: JSON.stringify(build(withSearch, withUrl)), signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) { clearTimeout(timer); return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) {} return { status: r.status, ok: r.ok, json: j, raw: t }; }); },
        function (e) { clearTimeout(timer); throw e; })
        .then(function (res) {
          if (res.ok) return res;
          var err = res.json && res.json.error ? res.json.error : null;
          res.msg = err ? (err.status ? err.status + ': ' : '') + (err.message || '') : String(res.raw || '').slice(0, 600);
          log.push(model + (withSearch ? ' +search' : '') + (withUrl ? ' +url' : '') + ' → HTTP ' + res.status + ' ' + res.msg);
          return res;
        });
    }
    var chain = chainFor(!!opts.search), tried = 0;
    function attempt(idx, withSearch, withUrl) {
      var model = chain[idx];
      return call(model, withSearch, withUrl).then(function (res) {
        if (res.ok) {
          var p = parseCandidate(res.json);
          if (p.error) return { errorHtml: esc(p.error), retry: true, details: log.join('\n') };
          p.model = model; p.noSearch = !!opts.search && !withSearch; return p;
        }
        var st = res.status, m = res.msg || '';
        if (st === 400 && withUrl && /tool|url_context|url context/i.test(m)) return attempt(idx, withSearch, false);
        if ((st === 429 || st === 404) && idx + 1 < chain.length && tried < 1) { tried++; return attempt(idx + 1, withSearch, withUrl); }
        if (st === 429 && withSearch && opts.noSearchFallback !== false) {
          // grounding quota is the limit (or the model is busy) -> answer once without live search, on a model with free token quota
          var ni = chain.indexOf(NOSEARCH_MODEL); if (ni < 0) { chain.push(NOSEARCH_MODEL); ni = chain.length - 1; }
          return attempt(ni, false, withUrl);
        }
        if (st === 400 && withSearch && /search|grounding|tool/i.test(m) && opts.noSearchFallback !== false) return attempt(idx, false, withUrl);
        var f = friendly(st, m, model); return { errorHtml: f.html, retry: f.retry, settings: f.settings, details: log.join('\n') };
      });
    }
    return attempt(0, !!opts.search, !!opts.url).catch(function (e) { var f = netError(e); log.push('Network: ' + (e && (e.name + ' ' + e.message))); return { errorHtml: f.html, retry: true, details: log.join('\n') }; });
  }

  // ======================= CHAT =======================
  var chat = $('chat'), input = $('input'), btnSend = $('btnSend');
  var history = [], view = [], busy = false;
  function saveSession() { try { sessionStorage.setItem(K.hist, JSON.stringify(history)); sessionStorage.setItem(K.view, JSON.stringify(view)); } catch (e) {} }
  function loadSession() { try { history = JSON.parse(sessionStorage.getItem(K.hist) || '[]'); view = JSON.parse(sessionStorage.getItem(K.view) || '[]'); } catch (e) { history = []; view = []; } }
  function chatSystem() { var p = profileText(); return SYSTEM_PROMPT + "\nToday's date: " + new Date().toDateString() + '.' + (p ? "\n\nThe user's own profile and CV (use for matching and tailoring; never add anything not in it):\n" + p : ''); }
  function scrollDown() { requestAnimationFrame(function () { chat.scrollTop = chat.scrollHeight; }); }
  function renderWelcome() {
    var w = document.createElement('div'); w.className = 'welcome';
    w.innerHTML = '<h2>Hi! I\'m your Job Agent 👋</h2><p>Tell me the role and country. Fill in <b>Profile</b> (and your CV) for better matches. I search live job sites and only show real links. Tap <b>Job ▸</b> next to any link to apply, check match, prep, or check for scams.</p><div class="chips">' +
      ['HSE Manager jobs in Qatar posted this month', 'Facilities Manager openings in Saudi Arabia', 'UAE में Facility Manager की नौकरियां दिखाओ', 'Write a cover note for the best match']
        .map(function (t) { return '<button class="chip">' + esc(t) + '</button>'; }).join('') + '</div>' +
      (getKey() ? '' : '<div class="banner">Add your free Gemini API key to start.<br><button id="bannerSet">Open settings</button></div>');
    chat.appendChild(w);
    w.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { input.value = b.textContent; autosize(); input.focus(); }; });
    var bs = w.querySelector('#bannerSet'); if (bs) bs.onclick = function () { showTab('settings'); };
  }
  function contextFor(a) { var n = a.closest('li, p, tr, td') || a.parentElement; return ((n && n.innerText) || a.textContent || '').trim().slice(0, 1500); }
  function guessTitleCompany(ctx, linkText) {
    var first = (ctx.split('\n')[0] || '').replace(/^\d+[.)]\s*/, '').replace(/\*\*/g, '').trim();
    var m = first.match(/^(.+?)\s+[—–-]\s+(.+?)(?:\s*\((.+?)\))?(?:\s*[:|].*)?$/);
    if (m) return { title: m[1].trim().slice(0, 120), company: m[2].replace(/\s*\(.*$/, '').trim().slice(0, 100) };
    var m2 = first.match(/^(.+?)\s+at\s+(.+)$/i);
    if (m2) return { title: m2[1].trim().slice(0, 120), company: m2[2].trim().slice(0, 100) };
    var lt = (linkText || '').trim();
    return { title: (/^https?:/i.test(lt) || /^(apply|link|view|here)/i.test(lt) ? first : lt || first).slice(0, 120), company: '' };
  }
  function addBubble(m, idx) {
    var d = document.createElement('div');
    if (m.role === 'user') {
      d.className = 'msg user'; d.textContent = m.text; chat.appendChild(d);
      var sv = document.createElement('button'); sv.className = 'savesrch'; sv.textContent = '🔔 Save as search';
      sv.onclick = function () { addSearch(m.text); }; chat.appendChild(sv);
      return d;
    }
    d.className = 'msg bot';
    if (m.noSearch) { var ns = document.createElement('div'); ns.className = 'nosearch'; ns.textContent = '⚠️ No live search (free search limit reached) — verify links'; d.appendChild(ns); }
    var body = document.createElement('div'); body.className = 'md links-inline'; body.innerHTML = md(m.text); d.appendChild(body);
    var srcHosts = (m.sources || []).map(function (s) { return (s.title || '').toLowerCase().replace(/^www\./, ''); }).filter(Boolean);
    body.querySelectorAll('a[href^="http"]').forEach(function (a) {
      var h = hostOf(a.href);
      if (srcHosts.length && h && !srcHosts.some(function (s) { return h === s || h.endsWith('.' + s) || s.endsWith('.' + h); })) {
        var u = document.createElement('span'); u.className = 'uv'; u.textContent = '(not in sources — verify)'; a.after(u);
      }
      var b = document.createElement('button'); b.className = 'jl'; b.textContent = 'Job ▸';
      b.onclick = function () { var ctx = contextFor(a); var tc = guessTitleCompany(ctx, a.textContent); openJob({ title: tc.title, company: tc.company, url: a.href, context: ctx }); };
      (a.nextSibling && a.nextSibling.className === 'uv' ? a.nextSibling : a).after(b);
    });
    if (m.sources && m.sources.length) {
      var s = document.createElement('div'); s.className = 'sources';
      s.innerHTML = '<div class="lbl">Sources from Google Search</div>' + m.sources.map(function (x) { return '<a href="' + esc(x.uri) + '">🔗 ' + esc(x.title || hostOf(x.uri)) + '</a>'; }).join('');
      d.appendChild(s);
    }
    var c = document.createElement('button'); c.className = 'copy'; c.textContent = 'Copy'; c.onclick = function () { copyText(m.text, 'Reply'); }; d.appendChild(c);
    if (m.model && m.model !== getModel()) { var mi = document.createElement('span'); mi.className = 'modelnote'; mi.textContent = ' · answered by ' + m.model; d.appendChild(mi); }
    chat.appendChild(d); return d;
  }
  function renderChat() { chat.innerHTML = ''; if (!view.length) renderWelcome(); view.forEach(addBubble); scrollDown(); }
  function showError(container, r, retryFn) {
    var d = document.createElement('div'); d.className = 'msg err'; d.innerHTML = r.errorHtml;
    if (r.details) { var dt = document.createElement('details'); dt.className = 'errdet'; dt.innerHTML = '<summary>Details</summary><pre></pre>'; dt.querySelector('pre').textContent = r.details; d.appendChild(dt); }
    if (r.settings) { var b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'Open settings'; b.onclick = function () { closeSheets(); showTab('settings'); }; d.appendChild(document.createElement('br')); d.appendChild(b); }
    if (r.retry && retryFn) { var t = document.createElement('button'); t.className = 'ghost'; t.style.marginLeft = '6px'; t.textContent = 'Try again'; t.onclick = function () { d.remove(); retryFn(); }; if (!r.settings) d.appendChild(document.createElement('br')); d.appendChild(t); }
    container.appendChild(d); return d;
  }
  function typing(container, label) { var t = document.createElement('div'); t.className = 'msg bot typing'; t.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>&nbsp;' + esc(label); container.appendChild(t); return t; }
  function send() {
    var text = input.value.trim(); if (!text || busy) return;
    if (!getKey()) { showError(chat, { errorHtml: '<b>No API key yet.</b> Add your free Gemini key in Settings to start chatting.', settings: true }); scrollDown(); return; }
    input.value = ''; autosize();
    if (!view.length) chat.innerHTML = '';
    if (history.length && history[history.length - 1].role === 'user') history.pop();
    var um = { role: 'user', text: text }; view.push(um); addBubble(um);
    history.push({ role: 'user', parts: [{ text: text }] }); saveSession(); chatRequest();
  }
  function chatRequest() {
    busy = true; btnSend.disabled = true;
    var t = typing(chat, useSearch() ? 'Searching jobs…' : 'Thinking…'); scrollDown();
    gemini({ contents: history, system: chatSystem(), search: useSearch() }).then(function (r) {
      t.remove(); busy = false; btnSend.disabled = false;
      if (r.errorHtml) { showError(chat, r, chatRequest); scrollDown(); return; }
      history.push(r.content);
      var bm = { role: 'bot', text: r.text, sources: r.sources, noSearch: r.noSearch, model: r.model }; view.push(bm); addBubble(bm); saveSession(); scrollDown();
    });
  }
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; }
  input.addEventListener('input', autosize);
  var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !touch && !e.isComposing) { e.preventDefault(); send(); } });
  btnSend.onclick = send;
  $('btnClear').onclick = function () { if (busy) return; if (view.length && !confirm('Clear this chat?')) return; history = []; view = []; saveSession(); renderChat(); };
  $('btnAttach').onclick = function () { showTab('profile'); };
  function updateCvChip() { var cv = (profile().cv || '').trim(); $('cvChip').classList.toggle('hidden', !cv); if (cv) $('cvChipText').textContent = '📄 Using your CV (' + cv.split(/\s+/).length + ' words)'; }

  // ======================= JOB SHEET =======================
  var cur = null; // current job object in sheet
  var jOut = $('j_out');
  STATUSES.forEach(function (s) { var o = document.createElement('option'); o.value = s; o.textContent = s; $('j_status').appendChild(o); });
  function trackedJob(j) { var a = jobs(); return a.find(function (x) { return (j.id && x.id === j.id) || (j.url && x.url && normUrl(x.url) === normUrl(j.url)); }); }
  function openJob(j) {
    var t = trackedJob(j);
    cur = t ? Object.assign({}, t, { context: j.context || t.context }) : Object.assign({ id: null }, j);
    $('j_title').value = cur.title || ''; $('j_company').value = cur.company || ''; $('j_url').value = cur.url || '';
    syncStatusRow(); jOut.innerHTML = '';
    $('jobSheet').classList.remove('hidden');
  }
  function syncStatusRow() { var t = cur && cur.id ? trackedJob(cur) : null; $('j_statusRow').classList.toggle('hidden', !t); if (t) $('j_status').value = t.status; }
  function readSheet() { cur.title = $('j_title').value.trim(); cur.company = $('j_company').value.trim(); cur.url = $('j_url').value.trim(); return cur; }
  ['j_title', 'j_company', 'j_url'].forEach(function (id) { $(id).addEventListener('change', function () { readSheet(); if (cur.id) upsertJob(cur); }); });
  $('j_status').onchange = function () { readSheet(); cur.status = this.value; if (cur.status === 'Applied' && !cur.appliedAt) cur.appliedAt = new Date().toISOString(); upsertJob(cur); toast('Status: ' + cur.status); };
  $('j_openExt').onclick = function () { var u = $('j_url').value.trim(); if (/^https?:\/\//.test(u)) openExternal(u); };
  function jobDesc(j) {
    return 'JOB\nTitle: ' + (j.title || 'unknown') + '\nCompany: ' + (j.company || 'unknown') + (j.url ? '\nJob link: ' + j.url : '') + (j.context ? '\nWhat the search result said: ' + j.context.slice(0, 1200) : '');
  }
  function upsertJob(j) {
    var a = jobs(), i = a.findIndex(function (x) { return x.id === j.id; });
    var rec = { id: j.id || uid(), title: j.title || 'Untitled job', company: j.company || '', url: j.url || '', status: j.status || 'Saved',
      added: j.added || new Date().toISOString(), appliedAt: j.appliedAt || null, score: j.score == null ? null : j.score, context: (j.context || '').slice(0, 1500) };
    if (i >= 0) a[i] = Object.assign(a[i], rec); else a.unshift(rec);
    saveJobs(a); cur.id = rec.id; cur.status = rec.status; cur.added = rec.added;
    reminderFor(rec); syncStatusRow(); renderTracker();
    return rec;
  }
  function outBox(html) { jOut.innerHTML = '<div class="outbox">' + html + '</div>'; return jOut.firstChild; }
  function busyBox(label) { jOut.innerHTML = ''; var b = document.createElement('div'); b.className = 'outbox'; jOut.appendChild(b); typing(b, label); return b; }
  function errBox(r, retry) { jOut.innerHTML = ''; var b = document.createElement('div'); b.className = 'outbox'; jOut.appendChild(b); showError(b, r, retry); }
  function nsHtml(r) { return r && r.noSearch ? '<div class="nosearch">⚠️ No live search (free search limit reached) — verify links and facts</div>' : ''; }
  function srcHtml(s) { return s && s.length ? '<div class="sources"><div class="lbl">Sources</div>' + s.map(function (x) { return '<a href="' + esc(x.uri) + '">🔗 ' + esc(x.title || hostOf(x.uri)) + '</a>'; }).join('') + '</div>' : ''; }

  document.querySelectorAll('#jobSheet .act').forEach(function (b) {
    b.onclick = function () {
      readSheet();
      var act = b.getAttribute('data-act');
      if (act !== 'save' && act !== 'apply' && !getKey()) { errBox({ errorHtml: '<b>No API key yet.</b> Add your free Gemini key in Settings.', settings: true }); return; }
      ({ apply: actApply, save: actSave, match: actMatch, tcv: actTailor, prep: actPrep, scam: actScam })[act]();
    };
  });
  function actSave() { if (!cur.title && !cur.url) { toast('Add a title or link first'); return; } var t = trackedJob(cur); if (t) { toast('Already in tracker'); return; } upsertJob(Object.assign(cur, { status: 'Saved' })); toast('Saved to tracker ⭐'); }

  // ---- Apply ----
  function actApply() {
    if (!/^https?:\/\//.test(cur.url || '')) { toast('Add the job link first'); return; }
    var p = profile();
    var box = outBox('<h3>Apply</h3><p class="warn">Auto-fill types your profile into the form. <b>You check everything and tap Submit yourself.</b> Some sites (logins, sign-ups, frames, captchas, OTPs) need manual entry — use the Copy buttons below. Job Agent never creates accounts.</p>' +
      '<label>Cover note for this job</label><textarea id="ap_cover" rows="8" placeholder="Tap “Write cover note” or type your own…">' + esc(cur.cover || '') + '</textarea>' +
      '<div class="row wrap"><button class="ghost" id="ap_gen">✍️ Write cover note</button><button class="ghost" id="ap_copyc">Copy note</button></div><div id="ap_msg" class="msgline"></div>' +
      '<label>Copy a field</label><div id="ap_fields"></div>' +
      '<button class="primary wide" id="ap_open">Open application page &amp; Auto-fill</button>');
    var fl = box.querySelector('#ap_fields');
    PF.forEach(function (f) { if (!p[f[0]]) return; var r = document.createElement('div'); r.className = 'pfrow'; r.innerHTML = '<input readonly value="' + esc(p[f[0]]) + '" aria-label="' + esc(f[1]) + '"><button class="cp">Copy</button>'; r.querySelector('button').onclick = function () { copyText(p[f[0]], f[1]); }; fl.appendChild(r); });
    if (!fl.children.length) fl.innerHTML = '<p class="help">Your profile is empty — fill it in the Profile tab for Auto-fill.</p>';
    box.querySelector('#ap_copyc').onclick = function () { copyText($('ap_cover').value, 'Cover note'); };
    box.querySelector('#ap_gen').onclick = function () {
      var btn = this; btn.disabled = true; var m = $('ap_msg'); m.className = 'msgline'; m.textContent = 'Writing a cover note…';
      if (!profileText()) { m.textContent = 'Add your profile / CV first so the note uses your real background.'; m.className = 'msgline bad'; btn.disabled = false; return; }
      gemini({ system: NO_INVENT, url: true, prompt: 'Write a short, professional cover note (120–200 words) for this job application. Read the job page if you can. Plain text only, no Markdown, no subject line, no placeholders like [Company] — if the company is unknown, write without naming it. Match the job\'s key requirements to real experience in the CV.\n\n' + jobDesc(cur) + '\n\n' + profileText() })
        .then(function (r) {
          btn.disabled = false;
          if (r.errorHtml) { m.innerHTML = r.errorHtml; m.className = 'msgline bad'; return; }
          $('ap_cover').value = r.text.trim(); cur.cover = r.text.trim(); m.textContent = '✓ Review and edit the note before using it.'; m.className = 'msgline ok';
        });
    };
    box.querySelector('#ap_open').onclick = function () { cur.cover = $('ap_cover').value.trim(); openApply(); };
  }
  function fieldsForCopy() { var p = profile(), a = []; PF.forEach(function (f) { if (p[f[0]]) a.push({ label: f[1], value: String(p[f[0]]) }); }); if (cur.cover) a.push({ label: 'Cover note', value: cur.cover }); return a; }
  function openApply() {
    var rec = trackedJob(cur) || upsertJob(Object.assign(cur, { status: 'Saved' }));
    var p = profile(), parts = (p.name || '').trim().split(/\s+/);
    var data = { name: p.name || '', first: parts[0] || '', last: parts.length > 1 ? parts.slice(1).join(' ') : '', email: p.email || '', phone: p.phone || '',
      linkedin: p.linkedin || '', location: p.location || '', title: p.title || '', years: p.years || '', education: p.education || '', certs: p.certs || '', cover: cur.cover || '' };
    var script = '(' + FILL_FN.toString() + ')(' + JSON.stringify(data) + ')';
    var JB = plug('JobBrowser');
    var after = function () {
      setTimeout(function () {
        if (confirm('Did you submit the application for “' + (cur.title || 'this job') + '”?\nTap OK to mark it as Applied.')) {
          cur.status = 'Applied'; cur.appliedAt = new Date().toISOString(); upsertJob(cur); toast('Marked as Applied ✓' + (settings().follow ? ' — follow-up reminder in 7 days' : ''));
        } else toast('Kept as Saved in your tracker');
      }, 300);
    };
    if (JB) JB.open({ url: cur.url, script: script, fields: JSON.stringify(fieldsForCopy()), title: cur.title || '' }).then(after, function (e) { toast('Could not open: ' + (e && e.message)); });
    else { window.open(cur.url, '_blank', 'noopener'); toast('Preview mode: Auto-fill works in the Android app'); after(); }
  }
  /* Runs inside the job page. Only types into empty text fields. Never clicks, never submits. */
  var FILL_FN = function (D) {
    var count = 0, names = [], loginSkipped = false, frameBlocked = false;
    var RULES = [
      ['email', function (el, t) { return el.type === 'email' || /\be ?mail\b/.test(t); }],
      ['linkedin', function (el, t) { return /linked ?in/.test(t); }],
      ['phone', function (el, t) { return (el.type === 'tel' || /phone|mobile|telephone|whats ?app|\bcell\b|contact (no|number)/.test(t)) && !/country code|\bext\b|extension/.test(t); }],
      ['first', function (el, t) { return /given-name/.test(t) || /first name|given name|\bfname\b|forename/.test(t); }],
      ['last', function (el, t) { return /family-name/.test(t) || /last name|surname|family name|\blname\b/.test(t); }],
      ['name', function (el, t) { return (/(^| )name( |$)|full name|your name|candidate name|applicant name/.test(t)) && !/company|employer|user ?name|login|file|school|university|college|reference|referee|manager|emergency|middle|first|last|given|family|job|position|title|nick|account|card/.test(t); }],
      ['title', function (el, t) { return /current (job )?title|current position|current role|designation|job title|headline/.test(t); }],
      ['years', function (el, t) { return /years? of experience|total experience|experience in years|years experience|\bexp\b.*years|years.*\bexp\b/.test(t); }],
      ['location', function (el, t) { return /current location|\bcity\b|\blocation\b|\btown\b|current address/.test(t) && !/preferred|desired|willing/.test(t); }],
      ['education', function (el, t) { return /highest (education|qualification)|\beducation\b|\bdegree\b|qualification/.test(t); }],
      ['certs', function (el, t) { return /certification|certificates?\b|licen[cs]e/.test(t); }],
      ['cover', function (el, t) { return el.tagName === 'TEXTAREA' && /cover|letter|motivation|why .*(interest|join|apply)|message|additional info|about (you|yourself)|introduce|summary/.test(t); }]
    ];
    function labelText(el) {
      var doc = el.ownerDocument, s = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.getAttribute('autocomplete'), el.getAttribute('data-automation-id'), el.title];
      if (el.id) { try { var l = doc.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id) + '"]'); if (l) s.push(l.textContent); } catch (e) {} }
      var pl = el.closest('label'); if (pl) s.push(pl.textContent);
      var lb = el.getAttribute('aria-labelledby'); if (lb) lb.split(/\s+/).forEach(function (i) { var e = doc.getElementById(i); if (e) s.push(e.textContent); });
      if (s.filter(Boolean).join('').replace(/\s/g, '').length < 3) { var p = el.parentElement; for (var k = 0; k < 3 && p; k++) { var t = (p.innerText || '').trim(); if (t && t.length < 80) { s.push(t); break; } p = p.parentElement; } }
      return s.filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[_\-.:*]+/g, ' ').replace(/\s+/g, ' ');
    }
    function visible(el) { var r = el.getBoundingClientRect(), cs = el.ownerDocument.defaultView.getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }
    function setVal(el, v) {
      var W = el.ownerDocument.defaultView, proto = el.tagName === 'TEXTAREA' ? W.HTMLTextAreaElement.prototype : W.HTMLInputElement.prototype;
      var d = Object.getOwnPropertyDescriptor(proto, 'value');
      try { el.focus(); } catch (e) {}
      d.set.call(el, v);
      el.dispatchEvent(new W.Event('input', { bubbles: true })); el.dispatchEvent(new W.Event('change', { bubbles: true }));
      try { el.blur(); } catch (e) {}
      el.style.outline = '2px solid #f2b33d'; el.style.backgroundColor = '#fffbea';
    }
    function scan(doc) {
      var els = doc.querySelectorAll('input, textarea');
      for (var i = 0; i < els.length; i++) {
        var el = els[i], ty = (el.type || 'text').toLowerCase();
        if (el.tagName === 'INPUT' && ['text', 'email', 'tel', 'url', 'number', ''].indexOf(ty) < 0) continue;
        if (el.disabled || el.readOnly || (el.value && el.value.trim()) || !visible(el)) continue;
        var form = el.closest('form');
        if (form && form.querySelector('input[type=password]')) { loginSkipped = true; continue; }
        var t = labelText(el);
        for (var r = 0; r < RULES.length; r++) {
          var key = RULES[r][0];
          if (!D[key] || !RULES[r][1](el, t)) continue;
          if (el.tagName === 'TEXTAREA' && ['cover', 'education', 'certs'].indexOf(key) < 0) continue;
          if (key === 'cover' && el.tagName !== 'TEXTAREA') continue;
          var v = String(D[key]);
          if (ty === 'number') { v = (v.match(/\d+(\.\d+)?/) || [''])[0]; if (!v) break; }
          setVal(el, v); count++; names.push(key); break;
        }
      }
      var fr = doc.querySelectorAll('iframe');
      for (var f = 0; f < fr.length; f++) { try { if (fr[f].contentDocument) scan(fr[f].contentDocument); else frameBlocked = true; } catch (e) { frameBlocked = true; } }
    }
    scan(document);
    var note = loginSkipped ? 'Login / sign-up forms were skipped — fill those yourself.' : (frameBlocked && count === 0 ? 'This form is inside a frame Auto-fill can’t reach — use Copy fields.' : '');
    return JSON.stringify({ count: count, fields: names, note: note });
  };

  // ---- Match score ----
  function parseJSON(t) { var m = (t || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } }
  function actMatch() {
    if (!profileText()) { toast('Add your profile / CV first'); showTab('profile'); closeSheets(); return; }
    busyBox('Comparing your CV with the job…');
    gemini({ system: NO_INVENT, url: !!cur.url, search: !cur.url,
      prompt: 'Compare the candidate\'s CV with this job (read the job page if a link is given). Return ONLY JSON: {"score": <0-100 integer fit score>, "matched": [up to 10 job keywords/skills found in the CV], "missing": [up to 10 important job keywords/requirements NOT found in the CV], "summary": "<2 short sentences>", "readPage": <true if you could read the job page>}. Judge only on evidence in the CV.\n\n' + jobDesc(cur) + '\n\n' + profileText() })
      .then(function (r) {
        if (r.errorHtml) { errBox(r, actMatch); return; }
        var j = parseJSON(r.text);
        if (!j || typeof j.score !== 'number') { outBox('<div class="md">' + md(r.text) + '</div>'); return; }
        var sc = Math.max(0, Math.min(100, Math.round(j.score)));
        outBox('<h3>CV match</h3><div class="score"><span class="n">' + sc + '</span><div class="bar"><i style="width:' + sc + '%"></i></div></div>' +
          '<p>' + esc(j.summary || '') + '</p>' + (j.readPage === false ? '<p class="help">Couldn\'t read the job page, so this is based on the search snippet only.</p>' : '') +
          (j.missing && j.missing.length ? '<label>Missing keywords</label>' + j.missing.map(function (k) { return '<span class="kw">' + esc(k) + '</span>'; }).join('') : '') +
          (j.matched && j.matched.length ? '<label>Matched</label>' + j.matched.map(function (k) { return '<span class="kw ok">' + esc(k) + '</span>'; }).join('') : '') +
          '<p class="help">Only add a missing keyword to your CV if it is genuinely true for you.</p>' + srcHtml(r.sources));
        var t = trackedJob(cur); if (t) { cur.score = sc; upsertJob(Object.assign(cur, { status: t.status })); }
      });
  }

  // ---- Tailored CV ----
  function actTailor() {
    var p = profile();
    if (!(p.cv || '').trim()) { toast('Add your CV text in Profile first'); closeSheets(); showTab('profile'); return; }
    busyBox('Tailoring your CV (facts unchanged)…');
    gemini({ system: NO_INVENT + ' You may reorder, shorten, rephrase and emphasise existing facts to match the job, nothing more.', url: !!cur.url,
      prompt: 'Rewrite this CV tailored to the job below. Output plain text only in this format: first line "# Full Name", second line contact details separated by " | ", then sections as "## Section" with "- " bullets. Keep every employer, title, date, degree and certificate exactly as in the original; do not add any new ones. Put the most relevant experience and skills for this job first.\n\n' + jobDesc(cur) + '\n\n' + profileText() })
      .then(function (r) {
        if (r.errorHtml) { errBox(r, actTailor); return; }
        var txt = r.text.replace(/^```[a-z]*\n?|```$/gm, '').trim();
        var box = outBox('<h3>Tailored CV</h3><p class="warn">Check every line against your real CV before using it.</p><textarea id="tcv_text" rows="14">' + esc(txt) + '</textarea>' +
          '<div class="row wrap"><button class="primary" id="tcv_pdf">⬇️ Export PDF</button><button class="ghost" id="tcv_copy">Copy</button></div>');
        box.querySelector('#tcv_copy').onclick = function () { copyText($('tcv_text').value, 'CV'); };
        box.querySelector('#tcv_pdf').onclick = function () { exportPdf($('tcv_text').value, 'CV_' + ((profile().name || 'Me').replace(/\W+/g, '_')) + '_' + ((cur.company || cur.title || 'job').replace(/\W+/g, '_')).slice(0, 30) + '.pdf'); };
      });
  }
  function exportPdf(text, filename) {
    if (!window.jspdf) { toast('PDF tool not loaded yet, try again'); return; }
    var doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48, y = M;
    function clean(s) { return s.replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC]/g, ''); }
    function line(t, size, bold, gap, indent) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
      var ls = doc.splitTextToSize(clean(t), W - 2 * M - (indent || 0));
      ls.forEach(function (l) { if (y + size > H - M) { doc.addPage(); y = M; } doc.text(l, M + (indent || 0), y + size); y += size * 1.35; });
      y += gap || 0;
    }
    text.split('\n').forEach(function (raw) {
      var l = raw.trim().replace(/\*\*/g, '');
      if (!l) { y += 5; return; }
      if (/^# /.test(l)) line(l.slice(2), 20, true, 2);
      else if (/^## /.test(l)) { y += 6; line(l.slice(3).toUpperCase(), 12, true, 0); doc.setDrawColor(15, 61, 94); doc.line(M, y, W - M, y); y += 6; }
      else if (/^[-*•] /.test(l)) line('•  ' + l.slice(2), 10.5, false, 1, 8);
      else line(l, 10.5, false, 1);
    });
    var b64 = doc.output('datauristring').split(',')[1];
    var FS = plug('Filesystem'), SH = plug('Share');
    if (FS && SH) {
      FS.writeFile({ path: filename, data: b64, directory: 'CACHE' })
        .then(function (w) { return SH.share({ title: filename, files: [w.uri], dialogTitle: 'Save or share your CV' }); })
        .then(function () {}, function (e) { if (!/cancel/i.test(String(e && e.message))) toast('Could not share PDF: ' + (e && e.message)); });
    } else doc.save(filename);
  }

  // ---- Interview prep ----
  function actPrep() {
    busyBox('Preparing interview questions…');
    gemini({ system: NO_INVENT, search: true,
      prompt: 'Prepare interview prep for this role and company. Search for public information on the company. Give: 1) 3-line company snapshot (from search, with what is uncertain marked), 2) 8–10 likely interview questions (technical, behavioural, Gulf/HSE or facilities specific where relevant), 3) a suggested answer outline for each using ONLY the candidate\'s real experience from the CV (write [add your example] where the CV has nothing relevant), 4) 3 smart questions to ask the interviewer. Markdown, concise, mobile-friendly.\n\n' + jobDesc(cur) + '\n\n' + (profileText() || '(No CV provided — give general answer outlines.)') })
      .then(function (r) { if (r.errorHtml) { errBox(r, actPrep); return; } var b = outBox('<h3>Interview prep</h3>' + nsHtml(r) + '<div class="md">' + md(r.text) + '</div>' + srcHtml(r.sources) + '<button class="copy">Copy</button>'); b.querySelector('.copy').onclick = function () { copyText(r.text, 'Interview prep'); }; });
  }

  // ---- Salary & scam check ----
  function localFlags(j) {
    var f = [], h = hostOf(j.url || ''), ctx = (j.context || '').toLowerCase();
    if (!j.url) f.push('No job link — ask for an official posting on the company website.');
    if (/wa\.me|whatsapp|t\.me|telegram/.test(h) || /whatsapp only|contact on whatsapp/.test(ctx)) f.push('Contact is WhatsApp/Telegram only — real employers usually use an official email or careers site.');
    if (/gmail\.com|yahoo\.|outlook\.com|hotmail\./.test(ctx)) f.push('Recruiter uses a free email address (gmail/yahoo/outlook) instead of a company domain.');
    if (/forms\.gle|docs\.google|bit\.ly|tinyurl/.test(h)) f.push('Link is a Google Form or URL shortener, not a company careers page.');
    if (/\bfee\b|registration charge|processing charge|deposit|pay .*visa|visa charges|security amount/.test(ctx)) f.push('Mentions fees or deposits — never pay to get a job or visa; under Indian law registered agents can only charge a capped service fee with a receipt.');
    if (/urgent|immediate joining|limited seats|100% (job|visa)|guaranteed/.test(ctx)) f.push('Pressure words like “urgent”, “guaranteed visa” or “limited seats”.');
    return f;
  }
  function actScam() {
    var flags = localFlags(cur);
    busyBox('Checking salary range and red flags…');
    gemini({ system: 'Be factual. Only state numbers you found in search results and cite them; label every salary figure as an estimate. Never claim certainty about whether a posting is genuine.', search: true,
      prompt: 'For this job: 1) "Salary estimate": typical monthly salary range for this role and seniority in that Gulf country (local currency and approx INR), from search sources, clearly marked as an estimate, and note what is usually on top (housing, transport, tickets) only if sources say so. 2) "Company check": does the company appear to be real with an official website/domain and careers page? Is this posting on the official site or a reputable job board? 3) "Red flags": list any warning signs (fees, WhatsApp-only contact, no company domain, free email recruiters, too-good salary, visa promises, unregistered Indian agents — check emigrate.gov.in) and what to verify. 4) "Verdict": Looks normal / Be careful / High risk, with one-line reason. Markdown, concise.\n\n' + jobDesc(cur) })
      .then(function (r) {
        var lf = flags.length ? '<label>Quick checks on this link</label>' + flags.map(function (x) { return '<div class="flag">⚠️ ' + esc(x) + '</div>'; }).join('') : '<p class="help">No obvious red flags in the link itself.</p>';
        if (r.errorHtml) { jOut.innerHTML = '<div class="outbox"><h3>Salary &amp; scam check</h3>' + lf + '</div>'; showError(jOut.firstChild, r, actScam); return; }
        outBox('<h3>Salary &amp; scam check</h3>' + nsHtml(r) + lf + '<div class="md">' + md(r.text) + '</div><p class="help">Salary figures are estimates from public sources. Always confirm the offer in writing and verify the employer yourself.</p>' + srcHtml(r.sources));
      });
  }

  // ======================= TRACKER =======================
  var filter = 'All';
  function renderTracker() {
    var a = jobs(), fwrap = $('statusFilters');
    fwrap.innerHTML = ['All'].concat(STATUSES).map(function (s) { var n = s === 'All' ? a.length : a.filter(function (j) { return j.status === s; }).length; return '<button class="' + (filter === s ? 'on' : '') + '" data-f="' + s + '">' + s + ' ' + n + '</button>'; }).join('');
    fwrap.querySelectorAll('button').forEach(function (b) { b.onclick = function () { filter = b.getAttribute('data-f'); renderTracker(); }; });
    var due = a.filter(function (j) { return j.status === 'Applied' && j.appliedAt && (Date.now() - new Date(j.appliedAt)) > 7 * 864e5; });
    $('followDue').innerHTML = due.length ? '<div class="due">⏰ Follow up due on ' + due.length + ' application' + (due.length > 1 ? 's' : '') + ' (applied 7+ days ago): ' + due.slice(0, 3).map(function (j) { return esc(j.title); }).join(', ') + '</div>' : '';
    var list = a.filter(function (j) { return filter === 'All' || j.status === filter; });
    var L = $('trackerList');
    if (!list.length) { L.innerHTML = '<div class="empty">' + (a.length ? 'No jobs with this status.' : 'No jobs yet. Tap <b>Job ▸</b> next to a link in Chat, then Save or Apply.') + '</div>'; return; }
    L.innerHTML = '';
    list.forEach(function (j) {
      var d = document.createElement('div'); d.className = 'job';
      d.innerHTML = '<div class="t">' + esc(j.title) + '</div><div class="c">' + esc(j.company || hostOf(j.url) || '') + ' · ' + (j.status === 'Applied' && j.appliedAt ? 'applied ' + fmtDate(j.appliedAt) : 'added ' + fmtDate(j.added)) + (j.score != null ? ' · match ' + j.score : '') + '</div>' +
        '<div class="meta"><select class="mini" aria-label="Status">' + STATUSES.map(function (s) { return '<option' + (s === j.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select><span><button class="open">Open</button> <button class="mini del" aria-label="Remove">🗑</button></span></div>';
      d.querySelector('select').onchange = function () { var all = jobs(), x = all.find(function (z) { return z.id === j.id; }); x.status = this.value; if (x.status === 'Applied' && !x.appliedAt) x.appliedAt = new Date().toISOString(); saveJobs(all); reminderFor(x); renderTracker(); toast('Status: ' + x.status); };
      d.querySelector('.open').onclick = function () { openJob(j); };
      d.querySelector('.del').onclick = function () { if (!confirm('Remove “' + j.title + '” from tracker?')) return; cancelReminder(j); saveJobs(jobs().filter(function (z) { return z.id !== j.id; })); renderTracker(); };
      L.appendChild(d);
    });
  }
  $('btnAddJob').onclick = function () { openJob({ title: '', company: '', url: '' }); };

  // ======================= SAVED SEARCHES =======================
  function addSearch(q) {
    q = (q || '').trim(); if (!q) return;
    var a = searches(); if (a.some(function (s) { return s.query.toLowerCase() === q.toLowerCase(); })) { toast('Already saved'); return; }
    a.unshift({ id: uid(), query: q.slice(0, 300), seen: [], results: [], lastRun: null }); saveSearches(a); renderSearches(); toast('Search saved 🔔 — check it in Jobs › Saved searches');
  }
  $('btnAddSearch').onclick = function () { addSearch($('newSearch').value); $('newSearch').value = ''; };
  function renderSearches() {
    var a = searches(), L = $('searchList'), totalNew = 0;
    if (!a.length) { L.innerHTML = '<div class="empty">No saved searches yet. Add one above, or tap 🔔 under a message in Chat.</div>'; }
    else {
      L.innerHTML = '';
      a.forEach(function (s) {
        var nNew = (s.results || []).filter(function (r) { return r.isNew; }).length; totalNew += nNew;
        var d = document.createElement('div'); d.className = 'srch';
        d.innerHTML = '<div class="h"><div><div class="q">' + esc(s.query) + '</div><div class="when">' + (s.lastRun ? 'Checked ' + new Date(s.lastRun).toLocaleString() + ' · ' + nNew + ' new' : 'Not checked yet') + '</div></div><span><button class="mini run">Check</button> <button class="mini del">🗑</button></span></div><div class="res"></div>';
        var res = d.querySelector('.res');
        (s.results || []).forEach(function (r) {
          var a2 = document.createElement('a'); a2.href = r.url; a2.innerHTML = (r.isNew ? '<span class="new">NEW</span>' : '') + esc(r.title) + (r.company ? ' — ' + esc(r.company) : '') + (r.location ? ' (' + esc(r.location) + ')' : '');
          a2.onclick = function (e) { e.preventDefault(); e.stopPropagation(); openJob({ title: r.title, company: r.company, url: r.url, context: r.title + ' — ' + r.company + ' (' + (r.location || '') + ')' }); };
          res.appendChild(a2);
        });
        if (s.lastRun && !(s.results || []).length) res.innerHTML = '<div class="help">' + esc(s.note || 'No verifiable links found last time.') + '</div>';
        d.querySelector('.run').onclick = function () { var b = this; b.disabled = true; b.textContent = '…'; runSearch(s.id).then(function () { renderSearches(); }); };
        d.querySelector('.del').onclick = function () { if (confirm('Delete this saved search?')) { saveSearches(searches().filter(function (z) { return z.id !== s.id; })); renderSearches(); } };
        L.appendChild(d);
      });
    }
    $('newBadge').textContent = totalNew; $('newBadge').classList.toggle('hidden', !totalNew); $('tabBadge').classList.toggle('hidden', !totalNew);
  }
  function runSearch(id) {
    var s = searches().find(function (x) { return x.id === id; }); if (!s) return Promise.resolve(0);
    return gemini({ search: true, noSearchFallback: false, system: 'You find real, currently open job postings. Only output URLs that appear in your Google Search results. Never construct or guess URLs.',
      prompt: 'Find currently open job postings for: "' + s.query + '". Today is ' + new Date().toDateString() + '. Return up to 10 results, one per line, exactly in this format:\nTITLE | COMPANY | LOCATION | URL\nUse the direct posting or careers-page URL from your search results. If nothing is found, reply NONE.' })
      .then(function (r) {
        var all = searches(), x = all.find(function (z) { return z.id === id; }); if (!x) return 0;
        if (r.errorHtml) { x.note = r.errorHtml.replace(/<[^>]+>/g, '') + (r.details ? ' [' + r.details.split('\n').pop().slice(0, 200) + ']' : ''); saveSearches(all); return -1; }
        var srcHosts = (r.sources || []).map(function (q) { return (q.title || '').toLowerCase().replace(/^www\./, ''); }).filter(Boolean);
        var seen = x.seen || [], found = [], newCount = 0;
        r.text.split('\n').forEach(function (line) {
          var m = line.match(/https?:\/\/[^\s|)\]>]+/); if (!m) return;
          var url = m[0].replace(/[.,;]+$/, ''), h = hostOf(url);
          if (!srcHosts.some(function (q) { return h === q || h.endsWith('.' + q) || q.endsWith('.' + h); })) return; // only links backed by search sources
          var cols = line.replace(m[0], '').split('|').map(function (c) { return c.replace(/^[\s\-*\d.)]+|\*\*/g, '').trim(); });
          var nu = normUrl(url); if (found.some(function (f) { return normUrl(f.url) === nu; })) return;
          var isNew = seen.indexOf(nu) < 0; if (isNew) newCount++;
          found.push({ title: cols[0] || h, company: cols[1] || '', location: cols[2] || '', url: url, isNew: isNew });
        });
        x.results = found; x.lastRun = new Date().toISOString();
        x.note = found.length ? '' : 'No links that could be verified against search sources this time.';
        found.forEach(function (f) { var nu = normUrl(f.url); if (seen.indexOf(nu) < 0) seen.push(nu); });
        x.seen = seen.slice(-500); saveSearches(all);
        return newCount;
      });
  }
  function checkAll(auto) {
    var a = searches(); if (!a.length) { if (!auto) toast('Save a search first'); return Promise.resolve(); }
    if (!getKey()) { if (!auto) toast('Add your API key in Settings'); return Promise.resolve(); }
    var msg = $('checkMsg'), total = 0, chain = Promise.resolve();
    $('btnCheckAll').disabled = true;
    a.slice(0, 6).forEach(function (s, i) { chain = chain.then(function () { msg.className = 'msgline'; msg.textContent = 'Checking ' + (i + 1) + ' of ' + Math.min(a.length, 6) + '…'; return runSearch(s.id).then(function (n) { if (n > 0) total += n; }); }); });
    return chain.then(function () {
      $('btnCheckAll').disabled = false; lsSet(K.lastAuto, String(Date.now()));
      msg.className = 'msgline ' + (total ? 'ok' : ''); msg.textContent = total ? '✓ ' + total + ' new job link(s) found' : 'No new links since last check.';
      renderSearches(); if (auto && total) toast('🔔 ' + total + ' new job link(s) in Saved searches', 4000);
    });
  }
  $('btnCheckAll').onclick = function () { checkAll(false); };

  // ======================= NOTIFICATIONS =======================
  function nid(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return Math.abs(h % 2000000000) + 1000; }
  function notifPerm() { var LN = plug('LocalNotifications'); if (!LN) return Promise.resolve(false); return LN.checkPermissions().then(function (p) { return p.display === 'granted' ? true : LN.requestPermissions().then(function (q) { return q.display === 'granted'; }); }).catch(function () { return false; }); }
  function cancelReminder(j) { var LN = plug('LocalNotifications'); if (LN) LN.cancel({ notifications: [{ id: nid(j.id) }] }).catch(function () {}); }
  function reminderFor(j) {
    var LN = plug('LocalNotifications'); if (!LN) return;
    cancelReminder(j);
    if (j.status !== 'Applied' || !settings().follow || !j.appliedAt) return;
    var at = new Date(new Date(j.appliedAt).getTime() + 7 * 864e5); at.setHours(10, 0, 0, 0);
    if (at < new Date()) return;
    notifPerm().then(function (ok) {
      if (!ok) return;
      LN.schedule({ notifications: [{ id: nid(j.id), title: 'Follow up: ' + j.title, body: 'You applied' + (j.company ? ' to ' + j.company : '') + ' 7 days ago. Check the status or send a polite follow-up.', schedule: { at: at, allowWhileIdle: true }, smallIcon: 'ic_stat_notify', extra: { tab: 'jobs' } }] }).catch(function () {});
    });
  }
  function dailyReminder(on) {
    var LN = plug('LocalNotifications'); if (!LN) return;
    LN.cancel({ notifications: [{ id: 999001 }] }).catch(function () {}).then(function () {
      if (!on) return;
      notifPerm().then(function (ok) { if (ok) LN.schedule({ notifications: [{ id: 999001, title: 'Job Agent', body: 'Tap to check your saved searches for new jobs.', schedule: { on: { hour: 9, minute: 0 }, allowWhileIdle: true }, smallIcon: 'ic_stat_notify', extra: { tab: 'alerts' } }] }).catch(function () {}); else toast('Allow notifications in Android settings for reminders'); });
    });
  }
  (function () { var LN = plug('LocalNotifications'); if (LN) LN.addListener('localNotificationActionPerformed', function (ev) { var ex = (ev.notification && ev.notification.extra) || {}; showTab('jobs'); if (ex.tab === 'alerts') { seg('alerts'); checkAll(false); } }); })();

  // ======================= PROFILE =======================
  (function buildProfile() {
    var wrap = $('profileFields'), p = profile();
    PF.forEach(function (f) {
      var lab = document.createElement('label'); lab.setAttribute('for', 'pf_' + f[0]); lab.textContent = f[1]; wrap.appendChild(lab);
      var r = document.createElement('div'); r.className = 'pfrow';
      r.innerHTML = '<input id="pf_' + f[0] + '" type="' + (f[2] === 'url' ? 'url' : f[2]) + '" autocomplete="off"><button class="cp" type="button">Copy</button>';
      r.querySelector('button').onclick = function () { var v = $('pf_' + f[0]).value; if (v) copyText(v, f[1]); };
      wrap.appendChild(r);
    });
    fillProfile(p);
  })();
  function fillProfile(p) { PF.forEach(function (f) { $('pf_' + f[0]).value = p[f[0]] || ''; }); $('pf_cv').value = p.cv || ''; $('btnCvPdfRemove').classList.toggle('hidden', !p.cvPdf); if (p.cvPdf) setMsg('cvMsg', '📄 Saved PDF: ' + p.cvPdf + ' (offered when a job site asks for a file)', 'ok'); }
  function setMsg(id, t, cls) { var el = $(id); el.textContent = t; el.className = 'msgline' + (cls ? ' ' + cls : ''); }
  $('btnSaveProfile').onclick = function () {
    var p = profile();
    PF.forEach(function (f) { p[f[0]] = $('pf_' + f[0]).value.trim(); });
    p.cv = $('pf_cv').value.trim();
    if (p.email && !/^\S+@\S+\.\S+$/.test(p.email)) { setMsg('profileMsg', 'Please check the email address.', 'bad'); return; }
    setJ(K.profile, p); updateCvChip(); setMsg('profileMsg', '✓ Saved on this phone', 'ok');
  };
  document.querySelector('[data-copy="cv"]').onclick = function () { var v = $('pf_cv').value; if (v) copyText(v, 'CV'); };
  $('btnCvPdfRemove').onclick = function () { var p = profile(); delete p.cvPdf; setJ(K.profile, p); var JB = plug('JobBrowser'); if (JB) JB.deleteCv(); this.classList.add('hidden'); setMsg('cvMsg', 'PDF removed', ''); };
  $('cvFile').onchange = function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return; e.target.value = '';
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      if (f.size > 8 * 1024 * 1024) { setMsg('cvMsg', 'PDF is larger than 8 MB — please use a smaller file.', 'bad'); return; }
      setMsg('cvMsg', 'Reading PDF…');
      f.arrayBuffer().then(function (buf) {
        var JB = plug('JobBrowser');
        if (JB) { var b = new Uint8Array(buf.slice(0)), s = ''; for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); JB.saveCv({ base64: btoa(s), name: f.name }).catch(function () {}); }
        var p = profile(); p.cvPdf = f.name; setJ(K.profile, p); $('btnCvPdfRemove').classList.remove('hidden');
        if (!window.pdfjsLib) throw new Error('nopdfjs');
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
        return pdfjsLib.getDocument({ data: buf }).promise;
      }).then(function (pdf) {
        var pages = [], chain = Promise.resolve();
        for (var i = 1; i <= Math.min(pdf.numPages, 15); i++) (function (n) { chain = chain.then(function () { return pdf.getPage(n); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) { pages.push(tc.items.map(function (it) { return it.str + (it.hasEOL ? '\n' : ' '); }).join('')); }); })(i);
        return chain.then(function () { return pages.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); });
      }).then(function (txt) {
        if (!txt) { setMsg('cvMsg', 'PDF saved, but no text found (scanned?). Please paste the CV text too.', 'bad'); return; }
        $('pf_cv').value = txt; setMsg('cvMsg', '✓ PDF saved and text extracted. Check it, then tap Save profile.', 'ok');
      }).catch(function () { setMsg('cvMsg', 'Couldn\'t read text from this PDF. Please paste the text instead.', 'bad'); });
    } else f.text().then(function (t) { $('pf_cv').value = t; setMsg('cvMsg', '✓ File loaded. Tap Save profile.', 'ok'); });
  };

  // ======================= TOOLS =======================
  $('btnToolOpen').onclick = function () { var t = $('t_title').value.trim(); if (!t) { toast('Enter a role first'); return; } openJob({ title: t, company: $('t_company').value.trim(), url: $('t_url').value.trim() }); };
  (function checklist() {
    var G = window.GULF_CHECKLIST, sel = $('ckCountry');
    Object.keys(G.countries).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = G.countries[k].name; sel.appendChild(o); });
    $('ckNote').textContent = '⚠️ ' + G.note;
    function render() {
      var c = G.countries[sel.value], st = getJ(K.ck, {}), done = st[sel.value] || {};
      var box = $('ckItems'); box.innerHTML = '';
      var n = 0;
      c.items.forEach(function (it, i) {
        var l = document.createElement('label'); l.className = 'ck' + (done[i] ? ' done' : '');
        l.innerHTML = '<input type="checkbox"' + (done[i] ? ' checked' : '') + '><span>' + esc(it) + '</span>'; if (done[i]) n++;
        l.querySelector('input').onchange = function () { var s = getJ(K.ck, {}); s[sel.value] = s[sel.value] || {}; s[sel.value][i] = this.checked; setJ(K.ck, s); render(); };
        box.appendChild(l);
      });
      box.insertAdjacentHTML('afterbegin', '<p class="help">' + n + ' of ' + c.items.length + ' done</p>');
      $('ckLinks').innerHTML = '<label>Official sites to verify</label>' + c.links.concat(G.common).map(function (x) { return '<a href="' + esc(x[1]) + '">' + esc(x[0]) + ' ↗</a>'; }).join('');
    }
    sel.onchange = render; render();
  })();

  // ======================= SETTINGS =======================
  var selModel = $('model'), custom = $('customModel');
  function loadSettingsForm() {
    $('apiKey').value = getKey(); var m = getModel();
    if (PRESETS.indexOf(m) >= 0) { selModel.value = m; custom.classList.add('hidden'); } else { selModel.value = 'custom'; custom.value = m; custom.classList.remove('hidden'); }
    $('useSearch').checked = useSearch(); var s = settings(); $('notifFollow').checked = s.follow; $('notifDaily').checked = s.daily; $('autoCheck').checked = s.auto;
  }
  function chosenModel() { return selModel.value === 'custom' ? (custom.value.trim() || DEFAULT_MODEL) : selModel.value; }
  selModel.onchange = function () { custom.classList.toggle('hidden', selModel.value !== 'custom'); };
  $('btnShowKey').onclick = function () { var k = $('apiKey'), show = k.type === 'password'; k.type = show ? 'text' : 'password'; this.textContent = show ? 'Hide' : 'Show'; };
  $('btnSaveSettings').onclick = function () {
    var k = $('apiKey').value.trim();
    if (k && !/^[A-Za-z0-9_\-.]{20,}$/.test(k)) { setMsg('settingsMsg', 'That doesn\'t look like an API key. Copy it again from AI Studio.', 'bad'); return; }
    var prev = settings();
    lsSet(K.key, k); lsSet(K.model, chosenModel()); lsSet(K.search, $('useSearch').checked ? '1' : '0');
    var s = { follow: $('notifFollow').checked, daily: $('notifDaily').checked, auto: $('autoCheck').checked }; setJ(K.set, s);
    if (s.daily !== prev.daily) dailyReminder(s.daily);
    if (s.follow !== prev.follow) jobs().forEach(reminderFor);
    updateModelLabel(); setMsg('settingsMsg', '✓ Saved', 'ok'); if (!view.length) renderChat();
  };
  $('btnTest').onclick = function () {
    var k = $('apiKey').value.trim(), m = chosenModel();
    if (!k) { setMsg('settingsMsg', 'Paste your key first.', 'bad'); return; }
    setMsg('settingsMsg', 'Testing…');
    fetch(API_BASE + '/models/' + encodeURIComponent(m), { headers: { 'x-goog-api-key': k } })
      .then(function (r) { return r.status; })
      .then(function (s) {
        if (s === 200) setMsg('settingsMsg', '✓ Key works with ' + m + '. Tap Save.', 'ok');
        else if (s === 404) setMsg('settingsMsg', 'Model “' + m + '” not found — pick another model.', 'bad');
        else if (s === 400 || s === 401 || s === 403) setMsg('settingsMsg', '✗ Key not valid. Copy it again from aistudio.google.com.', 'bad');
        else setMsg('settingsMsg', 'Unexpected reply (' + s + '). Try again later.', 'bad');
      }, function () { setMsg('settingsMsg', 'No internet connection — couldn\'t test.', 'bad'); });
  };
  $('btnExport').onclick = function () {
    var data = { profile: profile(), jobs: jobs(), searches: searches(), checklist: getJ(K.ck, {}), exported: new Date().toISOString() };
    var txt = JSON.stringify(data, null, 1), FS = plug('Filesystem'), SH = plug('Share');
    if (FS && SH) FS.writeFile({ path: 'JobAgent-backup.json', data: txt, directory: 'CACHE', encoding: 'utf8' }).then(function (w) { return SH.share({ title: 'Job Agent backup', files: [w.uri] }); }).catch(function () {});
    else { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = 'JobAgent-backup.json'; a.click(); }
  };
  $('btnWipe').onclick = function () {
    if (!confirm('Delete ALL Job Agent data on this phone (key, profile, CV, tracker, searches)?')) return;
    jobs().forEach(cancelReminder); dailyReminder(false);
    var JB = plug('JobBrowser'); if (JB) JB.deleteCv();
    Object.keys(K).forEach(function (k) { try { localStorage.removeItem(K[k]); sessionStorage.removeItem(K[k]); } catch (e) {} });
    location.reload();
  };
  function updateModelLabel() { $('modelLabel').textContent = getModel() + (useSearch() ? ' · web search' : ''); }

  // ======================= TABS / SHEETS =======================
  var TITLES = { chat: 'Job Agent', jobs: 'My Jobs', profile: 'My Profile', tools: 'Tools', settings: 'Settings' };
  var curTab = 'chat';
  function showTab(t) {
    curTab = t;
    document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('hidden', v.id !== 'view-' + t); });
    document.querySelectorAll('.tabbar button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    $('topTitle').textContent = TITLES[t]; $('btnClear').classList.toggle('hidden', t !== 'chat');
    if (t === 'jobs') { renderTracker(); renderSearches(); }
    if (t === 'settings') loadSettingsForm();
    if (t === 'profile') fillProfile(profile());
  }
  function seg(name) {
    document.querySelectorAll('.seg button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-seg') === name); });
    $('seg-tracker').classList.toggle('hidden', name !== 'tracker'); $('seg-alerts').classList.toggle('hidden', name !== 'alerts');
  }
  document.querySelectorAll('.seg button').forEach(function (b) { b.onclick = function () { seg(b.getAttribute('data-seg')); }; });
  document.querySelectorAll('.tabbar button').forEach(function (b) { b.onclick = function () { showTab(b.getAttribute('data-tab')); }; });
  function closeSheets() { document.querySelectorAll('.sheet').forEach(function (s) { s.classList.add('hidden'); }); }
  document.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeSheets; });
  document.querySelectorAll('.sheet').forEach(function (s) { s.addEventListener('click', function (e) { if (e.target === s) closeSheets(); }); });
  var AppP = plug('App');
  if (AppP) AppP.addListener('backButton', function () {
    var open = Array.prototype.some.call(document.querySelectorAll('.sheet'), function (s) { return !s.classList.contains('hidden'); });
    if (open) closeSheets(); else if (curTab !== 'chat') showTab('chat'); else AppP.exitApp();
  });

  // ======================= INIT =======================
  loadSession(); updateModelLabel(); updateCvChip(); renderChat(); renderSearches();
  if (!getKey()) setTimeout(function () { showTab('settings'); toast('Paste your free Gemini API key to start'); }, 300);
  else if (settings().auto && searches().length && Date.now() - Number(lsGet(K.lastAuto, '0')) > 12 * 3600e3) setTimeout(function () { checkAll(true); }, 1500);
  window.__jobAgent = { showTab: showTab, openJob: openJob, seg: seg, setView: function (v) { view = v; renderChat(); }, FILL_FN: FILL_FN, parseCandidate: parseCandidate, exportPdf: exportPdf };
})();

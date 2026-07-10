// fallrecruit-us SDK · sovereign single-file library · MIT · AI-Native Solutions
// Extracted from fallrecruit-us/index.html · 64089 bytes of source logic
// Public-safe: no primes/glyphs/dyad references

/*!
 * Fall Kit · v1.0.0 · the shared cascade for every estate seed
 *
 * Inlineable JS module. Drop into any seed via <script> or copy-paste inline.
 * Preserves single-HTML sovereignty (no external deps until user opts in to T2 WebLLM).
 *
 * What it gives every seed:
 *  - AI tier picker: T0 (off · default) · T2 (WebLLM in-browser, 5 models 1B-70B) · T3 (BYOK Anthropic/OpenAI/Google)
 *  - Universal entry: FallKit.aiComplete(systemPrompt, userMsg, maxTokens) → string|null
 *  - AI chip UI in header
 *  - WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN)
 *  - Help section partial: FallKit.helpSection()
 *  - Settings panel: FallKit.openSettings()
 *
 * Doctrine (per botler CLAUDE.md):
 *  - T0 fallback ALWAYS works · aiComplete returns null · caller MUST degrade gracefully
 *  - NEVER hide a feature behind AI · NEVER proxy API keys · NEVER log keys
 *  - WebLLM is lazy-loaded · model weights download ONLY on user opt-in
 *
 * Estate-first canonical references:
 *  - WebLLM pattern: Downloads/botler/index.html (T0/T2/T3 cascade)
 *  - WebRTC pattern: Downloads/fallnet/fallnet-shim.js (raw RTCPeerConnection)
 *  - Mesh channel:   'fall-signal'
 */
(function (root) {
  'use strict';
  const FALL_KIT_VERSION = '1.2.0';
  const KCC_MINT_URL = 'https://sjgant80-hub.github.io/kcc-mint/';
  // ─── Model registry ──────────────────────────────────────────────
  const WEBLLM_MODELS = {
    'llama-1b':  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',   size: '~700MB', label: '1B · fast · any laptop / phone' },
    'llama-3b':  { id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',   size: '~2GB',   label: '3B · balanced · default · most laptops' },
    'qwen-7b':   { id: 'Qwen2.5-7B-Instruct-q4f16_1-MLC',     size: '~5GB',   label: '7B · capable · needs decent GPU (M-series Mac / 8GB+ VRAM)' },
    'llama-8b':  { id: 'Llama-3.1-8B-Instruct-q4f16_1-MLC',   size: '~5GB',   label: '8B · common · needs decent GPU' },
    'llama-70b': { id: 'Llama-3.1-70B-Instruct-q4f16_1-MLC',  size: '~40GB',  label: '70B · frontier · needs serious GPU + 64GB+ RAM' },
  };
  const DEFAULT_MODEL = 'llama-3b';
  const T3_PROVIDERS = {
    anthropic: { label: 'Anthropic Claude', models: ['claude-sonnet-4-5','claude-opus-4-7','claude-haiku-4-5'], default: 'claude-sonnet-4-5', url: 'https://api.anthropic.com/v1/messages' },
    openai:    { label: 'OpenAI',           models: ['gpt-4o','gpt-4o-mini','o1-mini'],                          default: 'gpt-4o-mini',      url: 'https://api.openai.com/v1/chat/completions' },
    google:    { label: 'Google Gemini',    models: ['gemini-1.5-pro','gemini-1.5-flash','gemini-2.0-flash-exp'], default: 'gemini-1.5-flash', url: 'https://generativelanguage.googleapis.com/v1beta/models/' },
  };
  // ─── State ───────────────────────────────────────────────────────
  const STATE = {
    config: loadConfig(),
    ai: { ready: false, loading: false, progress: 0, engine: null, model: null },
    mesh: { active: false, peers: new Map(), bc: null, signal: null },
  };
  function loadConfig() {
    try { return JSON.parse(localStorage.getItem('fall-kit.config') || '{}'); }
    catch (e) { return {}; }
  }
  function saveConfig() {
    try { localStorage.setItem('fall-kit.config', JSON.stringify(STATE.config)); } catch (e) {}
  }
  // ─── DOM helpers ─────────────────────────────────────────────────
  function $(s, root) { return (root || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  // ─── AI tier ─────────────────────────────────────────────────────
  function aiTier() { return STATE.config.ai_tier || 'T0'; }
  function renderAiChip() {
    const chip = $('#fk-ai-chip');
    if (!chip) return;
    const txt = $('#fk-ai-chip-text');
    chip.classList.remove('fk-chip-live', 'fk-chip-loading', 'fk-chip-warn');
    const tier = aiTier();
    if (tier === 'T0') { txt.textContent = 'T0 · off'; }
    else if (tier === 'T2') {
      if (STATE.ai.ready) { txt.textContent = 'T2 ' + (WEBLLM_MODELS[STATE.config.webllm_model || DEFAULT_MODEL]?.label.split(' · ')[0] || '') + ' · ready'; chip.classList.add('fk-chip-live'); }
      else if (STATE.ai.loading) { txt.textContent = 'T2 loading ' + Math.round(STATE.ai.progress) + '%'; chip.classList.add('fk-chip-loading'); }
      else { txt.textContent = 'T2 · click to load'; chip.classList.add('fk-chip-warn'); }
    } else if (tier === 'T3') {
      if (STATE.config.api_key) { txt.textContent = 'T3 ' + (T3_PROVIDERS[STATE.config.api_provider]?.label || 'BYOK') + ' · active'; chip.classList.add('fk-chip-live'); }
      else { txt.textContent = 'T3 · no key set'; chip.classList.add('fk-chip-warn'); }
    }
  }
  async function loadWebLLM(modelKey) {
    if (STATE.ai.loading) return;
    const key = modelKey || STATE.config.webllm_model || DEFAULT_MODEL;
    const model = WEBLLM_MODELS[key];
    if (!model) { console.error('fall-kit: unknown model', key); return; }
    if (STATE.ai.ready && STATE.ai.model === model.id) return;
    STATE.ai.loading = true; STATE.ai.progress = 0; renderAiChip();
    notify('Loading WebLLM · ' + model.label + ' · ' + model.size + ' first time', 'info');
    try {
      const { CreateMLCEngine } = await import('https://esm.run/@mlc-ai/web-llm@0.2.79');
      const engine = await CreateMLCEngine(model.id, {
        initProgressCallback: p => { STATE.ai.progress = (p.progress || 0) * 100; renderAiChip(); }
      });
      STATE.ai.engine = engine;
      STATE.ai.model = model.id;
      STATE.ai.ready = true;
      STATE.ai.loading = false;
      STATE.config.webllm_model = key; saveConfig();
      renderAiChip();
      notify('WebLLM ready · sovereign mode · ' + model.label.split(' · ')[0], 'ok');
    } catch (e) {
      console.error('fall-kit: WebLLM load failed', e);
      STATE.ai.loading = false; renderAiChip();
      notify('WebLLM load failed · ' + e.message, 'err');
    }
  }
  async function aiComplete(systemPrompt, userMsg, maxTokens) {
    maxTokens = maxTokens || 600;
    const tier = aiTier();
    if (tier === 'T2' && STATE.ai.ready && STATE.ai.engine) {
      const r = await STATE.ai.engine.chat.completions.create({
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMsg }],
        max_tokens: maxTokens,
      });
      return r.choices[0].message.content;
    }
    if (tier === 'T3' && STATE.config.api_key && STATE.config.api_provider) {
      return await aiCloudCall(systemPrompt, userMsg, maxTokens);
    }
    return null;
  }
  async function aiCloudCall(sys, msg, maxTokens) {
    const provider = STATE.config.api_provider;
    const key = STATE.config.api_key;
    const model = STATE.config.api_model || T3_PROVIDERS[provider]?.default;
    if (provider === 'anthropic') {
      const r = await fetch(T3_PROVIDERS.anthropic.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system: sys, messages: [{ role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('Anthropic ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const j = await r.json();
      return j.content[0].text;
    }
    if (provider === 'openai') {
      const r = await fetch(T3_PROVIDERS.openai.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: sys }, { role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('OpenAI ' + r.status);
      const j = await r.json();
      return j.choices[0].message.content;
    }
    if (provider === 'google') {
      const r = await fetch(T3_PROVIDERS.google.url + model + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: sys + '\n\n---\n\n' + msg }] }], generationConfig: { maxOutputTokens: maxTokens } }),
      });
      if (!r.ok) throw new Error('Google ' + r.status);
      const j = await r.json();
      return j.candidates[0].content.parts[0].text;
    }
    throw new Error('unknown provider: ' + provider);
  }
  // ─── WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN) ───
  const MESH_CHANNEL = 'fall-signal';
  const STUN_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  function meshStart(opts) {
    if (STATE.mesh.active) return;
    opts = opts || {};
    const seedId = opts.seedId || (location.pathname + '#' + Math.random().toString(36).slice(2, 8));
    STATE.mesh.seedId = seedId;
    try { STATE.mesh.bc = new BroadcastChannel(MESH_CHANNEL); }
    catch (e) { console.warn('fall-kit: BroadcastChannel unavailable'); return; }
    STATE.mesh.bc.onmessage = e => {
      const m = e.data;
      if (!m || !m.kind || m.peerId === seedId) return;
      if (opts.onMessage) opts.onMessage(m);
    };
    STATE.mesh.bc.postMessage({ kind: 'fall-kit:hello', peerId: seedId, ts: Date.now(), seedName: opts.seedName || 'unknown' });
    STATE.mesh.active = true;
    notify('Mesh active · channel ' + MESH_CHANNEL, 'ok');
  }
  function meshPost(kind, payload) {
    if (!STATE.mesh.active || !STATE.mesh.bc) return false;
    STATE.mesh.bc.postMessage({ kind: kind, peerId: STATE.mesh.seedId, ts: Date.now(), payload: payload });
    return true;
  }
  // ─── Toast ───────────────────────────────────────────────────────
  function notify(msg, kind) {
    let t = $('#fk-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'fk-toast';
      t.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%) translateY(20px);background:#c08a3a;color:#0a0a0a;padding:9px 18px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;opacity:0;transition:all .22s;z-index:10000;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.background = kind === 'err' ? '#a14a2a' : kind === 'ok' ? '#6b8d4a' : '#c08a3a';
    t.style.color = kind === 'err' ? '#fff' : '#0a0a0a';
    t.style.opacity = '1';
    t.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(t._to);
    t._to = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(20px)'; }, 2400);
  }
  // ─── Settings modal ──────────────────────────────────────────────
  function openSettings() {
    let bg = $('#fk-modal-bg');
    if (!bg) {
      bg = document.createElement('div'); bg.id = 'fk-modal-bg';
      bg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;overflow-y:auto;z-index:9999';
      bg.onclick = e => { if (e.target.id === 'fk-modal-bg') closeSettings(); };
      document.body.appendChild(bg);
    }
    const tier = aiTier();
    const provider = STATE.config.api_provider || 'anthropic';
    const providerCfg = T3_PROVIDERS[provider];
    bg.innerHTML = `
      <div style="background:#13121a;border:1px solid #c08a3a;border-radius:5px;max-width:600px;width:100%;padding:22px 24px;color:#ebe3d2;font-family:system-ui,-apple-system,sans-serif;font-size:13.5px;line-height:1.55">
        <div style="margin-bottom:14px"><label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Tier</label>
          <select id="fk-tier" style="width:100%;padding:8px 11px;background:#1a1922;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13.5px;font-family:inherit">
            <option value="T0"${tier==='T0'?' selected':''}>T0 · off (default · the seed works fully without AI)</option>
            <option value="T2"${tier==='T2'?' selected':''}>T2 · WebLLM in-browser · sovereign · pick a model below</option>
            <option value="T3"${tier==='T3'?' selected':''}>T3 · BYOK · Anthropic / OpenAI / Google · stored in your browser only</option>
          </select>
        </div>
        <div id="fk-t2-block" style="display:${tier==='T2'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">WebLLM model · 1B → 70B cascade</label>
          <select id="fk-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit">
            ${Object.entries(WEBLLM_MODELS).map(([k,m]) => `<option value="${k}"${(STATE.config.webllm_model||DEFAULT_MODEL)===k?' selected':''}>${esc(m.label)} · ${esc(m.size)}</option>`).join('')}
          </select>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button id="fk-load-llm" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">${STATE.ai.ready?'✓ Loaded · switch':'Load model (one-time download)'}</button>
            <span id="fk-llm-status" style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.04em">${STATE.ai.ready?'ready':STATE.ai.loading?Math.round(STATE.ai.progress)+'%':'not loaded'}</span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">First load downloads the model from @mlc-ai/web-llm CDN. Cached forever after. Inference is 100% local — open DevTools → Network during use, nothing leaves.</div>
        </div>
        <div id="fk-t3-block" style="display:${tier==='T3'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">BYOK provider</label>
          <select id="fk-provider" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${Object.entries(T3_PROVIDERS).map(([k,p]) => `<option value="${k}"${provider===k?' selected':''}>${esc(p.label)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Model</label>
          <select id="fk-api-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${providerCfg.models.map(m => `<option value="${m}"${(STATE.config.api_model||providerCfg.default)===m?' selected':''}>${esc(m)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">API key</label>
          <input type="password" id="fk-key" value="${esc(STATE.config.api_key || '')}" placeholder="${STATE.config.api_key ? '(set · leave empty to keep)' : 'sk-ant-... or sk-... or AIza...'}" autocomplete="off" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:ui-monospace,Menlo,monospace">
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">Key lives in this browser only (localStorage). Sent direct to the provider — never to us. Wipe with Reset.</div>
        </div>
        <div style="margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Cross-seed mesh</label>
          <div style="display:flex;gap:8px;align-items:center">
            <button id="fk-mesh-toggle" style="padding:6px 12px;background:${STATE.mesh.active?'#6b8d4a':'#1a1922'};color:${STATE.mesh.active?'#fff':'#a89e88'};border:1px solid ${STATE.mesh.active?'#6b8d4a':'#3a342c'};border-radius:3px;font-size:11px;cursor:pointer;font-family:inherit">${STATE.mesh.active?'✓ Active · disconnect':'Activate mesh'}</button>
            <span style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#6e6a5e;letter-spacing:.04em">channel · <code style="background:#22212c;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code></span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">BroadcastChannel for same-device · WebRTC for cross-device (planned). Other estate seeds on the same channel discover each other automatically.</div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
          <button onclick="FallKit.closeSettings()" style="padding:7px 14px;background:transparent;color:#a89e88;border:1px solid #3a342c;border-radius:3px;font-size:12px;cursor:pointer;font-family:inherit">Close</button>
          <button id="fk-save" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">Save</button>
        </div>
      </div>`;
    // Wire interactions
    $('#fk-tier').onchange = () => {
      const t = $('#fk-tier').value;
      $('#fk-t2-block').style.display = t === 'T2' ? 'block' : 'none';
      $('#fk-t3-block').style.display = t === 'T3' ? 'block' : 'none';
    };
    $('#fk-provider') && ($('#fk-provider').onchange = () => {
      const p = $('#fk-provider').value;
      const sel = $('#fk-api-model');
      sel.innerHTML = T3_PROVIDERS[p].models.map(m => `<option value="${m}">${esc(m)}</option>`).join('');
    });
    $('#fk-load-llm') && ($('#fk-load-llm').onclick = () => {
      const m = $('#fk-model').value;
      loadWebLLM(m);
    });
    $('#fk-mesh-toggle').onclick = () => {
      if (STATE.mesh.active) { STATE.mesh.bc?.close(); STATE.mesh.active = false; STATE.mesh.bc = null; notify('Mesh disconnected'); }
      else meshStart({ seedName: STATE.config.seedName || 'seed' });
      openSettings();  // refresh modal
    };
    $('#fk-save').onclick = () => {
      STATE.config.ai_tier = $('#fk-tier').value;
      if ($('#fk-model')) STATE.config.webllm_model = $('#fk-model').value;
      if ($('#fk-provider')) STATE.config.api_provider = $('#fk-provider').value;
      if ($('#fk-api-model')) STATE.config.api_model = $('#fk-api-model').value;
      const newKey = $('#fk-key')?.value;
      if (newKey) STATE.config.api_key = newKey;
      saveConfig(); renderAiChip(); notify('Saved', 'ok'); closeSettings();
    };
  }
  function closeSettings() { const bg = $('#fk-modal-bg'); if (bg) bg.remove(); }
  // ─── Help section (returns HTML string for inclusion in seed Help tabs) ───
  function helpSection() {
    return `<div style="background:rgba(192,138,58,.05);border:1px solid #3a342c;border-radius:4px;padding:18px 22px;margin:14px 0">
      <p style="font-size:13px;color:#a89e88;line-height:1.7;margin-bottom:10px">This seed runs fully without AI (<strong style="color:#c08a3a">T0</strong>, default). Enable a tier in settings if you want AI-assist features:</p>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px">
        <thead><tr><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">Tier</th><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">What it is</th></tr></thead>
        <tbody>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T0</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">Off. The seed works fully. No AI · no downloads · no API calls.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T2</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">WebLLM in-browser. Pick a model: 1B (700MB, fast) → 3B (2GB, balanced) → 7B (5GB, capable) → 70B (40GB, frontier). One-time download, runs offline forever after. Zero data leaves your device.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T3</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">BYOK · Anthropic Claude · OpenAI GPT · Google Gemini. You bring the API key, you pay the provider direct. Key stays in your browser, sent direct to the provider, never proxied.</td></tr>
        </tbody>
      </table>
      <p style="font-size:12px;color:#6e6a5e;line-height:1.6;margin-top:10px">Open the AI chip in the header to switch tier or check status. Cross-seed mesh activates a BroadcastChannel on <code style="background:#1a1922;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code> so other estate seeds on the same device discover this one.</p>
    </div>`;
  }
  // ─── CSS for AI chip ─────────────────────────────────────────────
  function injectCss() {
    const s = document.createElement('style');
    s.id = 'fk-css';
    s.textContent = `
      #fk-ai-chip { display:inline-flex; align-items:center; gap:6px; padding:4px 9px; border-radius:3px; font-family:ui-monospace,Menlo,monospace; font-size:10px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; cursor:pointer; border:1px solid #3a342c; background:#1a1922; color:#a89e88; user-select:none; vertical-align:middle }
      #fk-ai-chip:hover { border-color:#c08a3a; color:#ebe3d2 }
      #fk-ai-chip.fk-chip-live { border-color:#6b8d4a; color:#6b8d4a; background:rgba(107,141,74,.10) }
      #fk-ai-chip.fk-chip-loading { border-color:#e8a83a; color:#e8a83a; background:rgba(232,168,58,.10) }
      #fk-ai-chip.fk-chip-warn { border-color:#a14a2a; color:#a14a2a; background:rgba(161,74,42,.08) }
      #fk-ai-chip .fk-dot { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0 }
      #fk-ai-chip.fk-chip-loading .fk-dot { animation:fk-pulse 1s infinite }
      @keyframes fk-pulse { 0%,100%{opacity:1}50%{opacity:.3} }
      .fk-ai-assist { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:11px; border:1px solid #c08a3a; color:#c08a3a; background:transparent; border-radius:3px; cursor:pointer; font-family:inherit }
      .fk-ai-assist:hover { background:#c08a3a; color:#0a0a0a }
      .fk-ai-assist::before { content:'✦'; font-size:12px }
    `;
    document.head.appendChild(s);
  }
  // ─── KCC Mint launcher (v1.2 · fork-this-seed shortcut) ──────────
  function openMint() {
    const slug = (STATE.config.seedName || location.hostname.split('.')[0] || 'seed').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    const url = location.href.split('?')[0].split('#')[0];
    const params = new URLSearchParams({ fork: '1', parent_slug: slug, parent_name: name, parent_url: url, parent_desc: desc });
  }
  // ─── Init ────────────────────────────────────────────────────────
  function init(opts) {
    opts = opts || {};
    injectCss();
    if (opts.seedName) STATE.config.seedName = opts.seedName;
    if ($('#fk-ai-chip')) { renderAiChip(); return { version: FALL_KIT_VERSION, mounted: false }; }
    const chip = document.createElement('button');
    chip.id = 'fk-ai-chip';
    chip.title = 'AI cascade · click to configure tier and model';
    chip.innerHTML = '<span class="fk-dot"></span><span id="fk-ai-chip-text">T0 · off</span>';
    chip.onclick = openSettings;
    // Try anchor first, fall back to floating bottom-right
    const anchor = opts.chipAnchor ? $(opts.chipAnchor) : null;
    if (anchor) { anchor.appendChild(chip); }
    else {
      chip.style.cssText += ';position:fixed;bottom:14px;left:14px;z-index:9998;box-shadow:0 4px 14px rgba(0,0,0,.4)';
      document.body.appendChild(chip);
    }
    // v1.2 · floating mint button next to chip
    if (!$('#fk-mint-btn') && !opts.hideMint) {
      const mintBtn = document.createElement('button');
      mintBtn.id = 'fk-mint-btn';
      mintBtn.title = 'Mint a fork of this seed as a KCC bundle · provenance economy';
      mintBtn.innerHTML = '<span style="font-size:13px">✦</span> mint fork';
      mintBtn.style.cssText = 'position:fixed;bottom:14px;left:130px;z-index:9998;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;font-weight:600;cursor:pointer;border:1px solid #c08a3a;color:#c08a3a;background:rgba(10,10,15,.7);box-shadow:0 4px 14px rgba(0,0,0,.4)';
      mintBtn.onmouseover = () => { mintBtn.style.background = '#c08a3a'; mintBtn.style.color = '#0a0a0a'; };
      mintBtn.onmouseout  = () => { mintBtn.style.background = 'rgba(10,10,15,.7)'; mintBtn.style.color = '#c08a3a'; };
      mintBtn.onclick = openMint;
      document.body.appendChild(mintBtn);
    }
    renderAiChip();
    return { version: FALL_KIT_VERSION, mounted: true };
  }
  // ─── Public API ──────────────────────────────────────────────────
  root.FallKit = {
    version: FALL_KIT_VERSION,
    init: init,
    aiTier: aiTier,
    aiComplete: aiComplete,
    loadWebLLM: loadWebLLM,
    openSettings: openSettings,
    closeSettings: closeSettings,
    renderAiChip: renderAiChip,
    helpSection: helpSection,
    meshStart: meshStart,
    meshPost: meshPost,
    notify: notify,
    openMint: openMint,  // v1.2 · launch kcc-mint with this seed prefilled as parent
    MODELS: WEBLLM_MODELS,
    PROVIDERS: T3_PROVIDERS,
    state: STATE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
  // fall-kit init · auto-mounts a floating AI chip bottom-left
  (function () {
    function go() { if (typeof FallKit !== 'undefined') FallKit.init({ seedName: "fallrecruit-us" }); }
    else go();
  })();
'use strict';
const TOOLNAME='fallrecruit-us',VERSION='1.0.0',PRIME=977,STORE='fallrecruit-us-v1';
const TABS=[{id:'dashboard',label:'dashboard'},{id:'candidates',label:'candidates'},{id:'clients',label:'clients'},{id:'vacancies',label:'vacancies'},{id:'placements',label:'placements'},{id:'compliance',label:'compliance'},{id:'qa',label:'Q&A'}];
const RULES={
  awrWeeks:12,
  conductRegsYear:2003,
  optOutCooling:7,
  wtrWeeks:0,
  minNoticeTempDays:0,
  transferFeeCapMonths:8,
  maxPermFeePercent:30,
  hmrcRTIDeadline:19,
};
let state={active:'dashboard',firm:null,candidates:[],clients:[],vacancies:[],placements:[],audit:[],
  ui:{chat:[]},settings:{anthropicKey:'',auditChain:true}};
const $=(s,p=document)=>p.querySelector(s);const uid=p=>(p||'')+'_'+Math.random().toString(36).slice(2,11);const now=()=>Date.now();
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>{const v=Number(n);return isNaN(v)?'—':'$'+v.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})};
const dateStr=ts=>{if(!ts)return '—';return new Date(ts).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})};
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._to);t._to=setTimeout(()=>t.classList.remove('show'),1900)}
async function sha256(s){const buf=new TextEncoder().encode(s);const h=await crypto.subtle.digest('SHA-256',buf);return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('')}
let db;
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(STORE,1);r.onupgradeneeded=e=>{const d=e.target.result;['state','audit','firms','candidates','clients','vacancies','placements'].forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:s==='state'?undefined:'id'})})};r.onsuccess=e=>{db=e.target.result;res(db)};r.onerror=rej})}
function idbGetAll(s){return new Promise(res=>{const tx=db.transaction(s,'readonly');const q=tx.objectStore(s).getAll();q.onsuccess=()=>res(q.result||[]);q.onerror=()=>res([])})}
function idbGet(s,k){return new Promise(res=>{const tx=db.transaction(s,'readonly');const q=tx.objectStore(s).get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})}
function idbPut(s,v,k){return new Promise(res=>{const tx=db.transaction(s,'readwrite');const o=tx.objectStore(s);const q=k!=null?o.put(v,k):o.put(v);q.onsuccess=()=>res(true);q.onerror=()=>res(false)})}
async function loadAll(){if(!db)await openDB();const[firms,cands,cls,vacs,plcs,auditArr,uiState]=await Promise.all([idbGetAll('firms'),idbGetAll('candidates'),idbGetAll('clients'),idbGetAll('vacancies'),idbGetAll('placements'),idbGetAll('audit'),idbGet('state','ui')]);state.firm=firms[0]||null;state.candidates=cands;state.clients=cls;state.vacancies=vacs;state.placements=plcs;state.audit=auditArr.sort((a,b)=>a.i-b.i);if(uiState){state.ui=Object.assign({},state.ui,uiState.value||{});state.settings=Object.assign({},state.settings,uiState.settings||{})}}
async function persistUI(){await idbPut('state',{value:{...state.ui},settings:state.settings},'ui')}
async function auditLog(action,opts={}){if(!state.settings.auditChain)return;const prev=state.audit.length?state.audit[state.audit.length-1]:null;const i=(prev?prev.i:0)+1;const entry={id:uid('au'),i,ts:now(),tool:TOOLNAME,action,reasoning:opts.reasoning||'',configVersion:TOOLNAME+'@'+VERSION,prevHash:prev?.docHash||'',docHash:'',payload:opts.payload||{}};entry.docHash=await sha256(JSON.stringify({i,ts:entry.ts,action,prevHash:entry.prevHash,payload:entry.payload}));state.audit.push(entry);await idbPut('audit',entry)}
let bcRecruit,bcSignal;
function initMesh(){try{bcSignal=new BroadcastChannel('fall-signal');bcSignal.postMessage({source:TOOLNAME,type:'hello',prime:PRIME,version:VERSION,ts:now()})}catch(e){}try{bcRecruit=new BroadcastChannel('fall-recruit');bcRecruit.addEventListener('message',async e=>{const m=e.data;if(!m||m.source===TOOLNAME)return;if(m.type==='sync.snapshot'){const p=m.payload||{};if(Array.isArray(p.candidates))for(const c of p.candidates){if(!state.candidates.find(x=>x.id===c.id)){state.candidates.push(c);await idbPut('candidates',c)}}if(Array.isArray(p.clients))for(const c of p.clients){if(!state.clients.find(x=>x.id===c.id)){state.clients.push(c);await idbPut('clients',c)}}if(p.firm&&!state.firm){state.firm=p.firm;await idbPut('firms',p.firm)}render()}});bcRecruit.postMessage({v:1,type:'sync.request',ts:now(),source:TOOLNAME})}catch(e){}}
function totalPlacements(){return state.placements.length}
function activePlacements(){return state.placements.filter(p=>p.status==='active').length}
function totalFees(){return state.placements.reduce((s,p)=>s+Number(p.fee||0),0)}
function totalInvoiced(){return state.placements.filter(p=>p.invoiced).reduce((s,p)=>s+Number(p.fee||0),0)}
function totalOutstanding(){return totalFees()-totalInvoiced()}
function openVacancies(){return state.vacancies.filter(v=>v.status==='open').length}
function awrDueCount(){return state.placements.filter(p=>{if(p.type!=='temporary'||p.status!=='active')return false;if(!p.startDate)return false;const start=new Date(p.startDate);const weeks=(now()-start.getTime())/(7*24*60*60*1000);return weeks>=RULES.awrWeeks-2&&weeks<RULES.awrWeeks}).length}
function render(){$('#tabNav').innerHTML=TABS.map(t=>`<button class="${state.active===t.id?'active':''}" onclick="switchTab('${t.id}')">${t.label}</button>`).join('');const v=$('#view');switch(state.active){case 'dashboard':return renderDashboard(v);case 'candidates':return renderCandidates(v);case 'clients':return renderClients(v);case 'vacancies':return renderVacancies(v);case 'placements':return renderPlacements(v);case 'compliance':return renderCompliance(v);case 'qa':return renderQA(v)}}
function switchTab(id){state.active=id;persistUI();render()}
function renderCandidates(v){v.innerHTML=`<div class="section-h"><h2>Candidates</h2><div class="sub">${state.candidates.length}</div><div class="actions"><button class="btn brass sm" onclick="openModal('addCandidate')">+ Candidate</button></div></div>${state.candidates.length?`<table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Sector</th><th>Status</th><th>RTW</th><th>DBS</th></tr></thead><tbody>${state.candidates.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.phone)}</td><td>${esc(c.sector)}</td><td><span class="pill ${c.status==='available'?'green':c.status==='placed'?'blue':'amber'}">${c.status}</span></td><td><span class="pill ${c.rtw?'green':'red'}">${c.rtw?'✓':'✗'}</span></td><td>${esc(c.dbsDate||'—')}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">No candidates. Add candidates or sync from fallrecruit-usonboard.</div>'}`}
function renderClients(v){v.innerHTML=`<div class="section-h"><h2>Clients</h2><div class="sub">${state.clients.length}</div><div class="actions"><button class="btn brass sm" onclick="openModal('addClient')">+ Client</button></div></div>${state.clients.length?`<table><thead><tr><th>Company</th><th>Contact</th><th>Email</th><th>Sector</th><th>Terms</th><th>Vacancies</th></tr></thead><tbody>${state.clients.map(c=>{const vCount=state.vacancies.filter(v=>v.clientId===c.id).length;return `<tr><td>${esc(c.company)}</td><td>${esc(c.contact)}</td><td>${esc(c.email)}</td><td>${esc(c.sector)}</td><td>${esc(c.termsType||'—')}</td><td>${vCount}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No clients.</div>'}`}
function renderVacancies(v){v.innerHTML=`<div class="section-h"><h2>Vacancies</h2><div class="sub">${openVacancies()} open / ${state.vacancies.length} total</div><div class="actions"><button class="btn brass sm" onclick="openModal('addVacancy')">+ Vacancy</button></div></div>${state.vacancies.length?`<table><thead><tr><th>Title</th><th>Client</th><th>Type</th><th>Rate/Salary</th><th>Status</th><th>IR35</th><th>Candidates</th></tr></thead><tbody>${state.vacancies.sort((a,b)=>(b.ts||0)-(a.ts||0)).map(vc=>{const cl=state.clients.find(c=>c.id===vc.clientId);return `<tr><td>${esc(vc.title)}</td><td>${esc(cl?.company||vc.clientId?.slice(0,8)||'—')}</td><td><span class="pill ${vc.type==='permanent'?'blue':'amber'}">${vc.type}</span></td><td>${vc.type==='permanent'?fmt(vc.salary):fmt(vc.dayRate)+'/day'}</td><td><span class="pill ${vc.status==='open'?'green':vc.status==='filled'?'blue':'red'}">${vc.status}</span></td><td>${vc.type==='temporary'||vc.type==='contract'?esc(vc.ir35||'TBD'):'n/a'}</td><td>${vc.candidateCount||0}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No vacancies.</div>'}`}
function renderPlacements(v){v.innerHTML=`<div class="section-h"><h2>Placements</h2><div class="sub">${activePlacements()} active / ${totalPlacements()} total</div><div class="actions"><button class="btn brass sm" onclick="openModal('addPlacement')">+ Placement</button></div></div>${state.placements.length?`<table><thead><tr><th>Candidate</th><th>Client</th><th>Role</th><th>Type</th><th>Start</th><th>Status</th><th>AWR wk</th><th class="num">Fee</th><th>Invoiced</th></tr></thead><tbody>${state.placements.sort((a,b)=>(b.ts||0)-(a.ts||0)).map(p=>{let awrWk='—';if((p.type==='temporary'||p.type==='contract')&&p.startDate){const w=Math.floor((now()-new Date(p.startDate).getTime())/(7*24*60*60*1000));awrWk=w;if(w>=RULES.awrWeeks)awrWk=`<span style="color:var(--red);font-weight:700">${w} ⚠</span>`}return `<tr><td>${esc(p.candidateName)}</td><td>${esc(p.clientName)}</td><td>${esc(p.role)}</td><td><span class="pill ${p.type==='permanent'?'blue':'amber'}">${p.type}</span></td><td>${esc(p.startDate)}</td><td><span class="pill ${p.status==='active'?'green':p.status==='completed'?'blue':'red'}">${p.status}</span></td><td>${awrWk}</td><td class="num">${fmt(p.fee)}</td><td><span class="pill ${p.invoiced?'green':'amber'}">${p.invoiced?'yes':'no'}</span></td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No placements.</div>'}`}
function renderCompliance(v){const checks=[
  {id:'eaa',name:'Employment Agencies Act 1973 compliance',cat:'Core',desc:'Agency registered. No charging work-seekers for finding work (s.6). Terms agreed before services.'},
  {id:'conduct2003',name:'Conduct of Employment Agencies Regulations 2003',cat:'Core',desc:'Written terms to hirers and work-seekers. Suitability checks. Opt-out records. Record keeping 1 year (Reg 29).'},
  {id:'awr',name:'Agency Workers Regulations 2010 compliance',cat:'AWR',desc:'After 12 qualifying weeks: equal pay, working time, facilities. Swedish Derogation abolished April 2020.'},
  {id:'ir35',name:'IR35 / Off-payroll status determinations',cat:'Tax',desc:'Client responsibility (medium/large). SDS issued, right to appeal, reasonable care. CEST tool recommended.'},
  {id:'rtw',name:'Right to Work checks documented',cat:'Immigration',desc:'Immigration, Asylum and Nationality Act 2006. Check before engagement starts. Retain copies 2 years after end.'},
  {id:'dbs',name:'DBS checks (where applicable)',cat:'Safeguarding',desc:'Regulated activity roles: enhanced DBS. Update Service checks. Portability between agencies limited.'},
  {id:'gdpr',name:'CCPA/Data Protection Act 2018 compliance',cat:'Data',desc:'Privacy notices, lawful basis (consent/legitimate interest), data retention policy, candidate data rights (access/erasure/portability).'},
  {id:'hmrc',name:'HMRC PAYE/RTI for temp workers',cat:'Tax',desc:'Operate PAYE for agency workers unless genuinely self-employed or inside PSC. RTI submissions by 19th. Holiday pay calculations.'},
  {id:'insurance',name:'Professional indemnity + public liability',cat:'Insurance',desc:'PI insurance for recruitment advice. PL if placing workers on client sites. Employers liability for temps on agency payroll.'},
  {id:'complaints',name:'Complaints procedure in place',cat:'Governance',desc:'Written complaints procedure accessible to candidates and clients. EAS (Employment Agency Standards Inspectorate) can investigate.'},
  {id:'optout',name:'Opt-out records maintained',cat:'Conduct',desc:'Conduct Regs 2003 Reg 10: work-seeker may opt out of certain provisions. Opt-out must be in writing, cooling-off period '+RULES.optOutCooling+' days.'},
  {id:'equalops',name:'Equal opportunities / anti-discrimination',cat:'Equality',desc:'Equality Act 2010: cannot discriminate in providing recruitment services. Reasonable adjustments. Monitor and report.'},
];
  const done=state.ui.compChecks||[];
  v.innerHTML=`<div class="section-h"><h2>Compliance</h2><div class="sub">${done.length}/${checks.length}</div></div><div style="display:flex;flex-direction:column;gap:6px">${checks.map(c=>{const isDone=done.includes(c.id);return `<div class="card" style="cursor:pointer;padding:12px 16px;${isDone?'opacity:0.6':''}" onclick="toggleComp('${c.id}')"><div style="display:flex;gap:10px;align-items:flex-start"><span style="font-size:16px;flex-shrink:0;width:20px">${isDone?'<span style="color:var(--green)">✓</span>':'○'}</span><div><strong>${esc(c.name)}</strong><div style="font-size:11px;color:var(--cream-muted);margin-top:2px">${esc(c.cat)} · ${esc(c.desc)}</div></div></div></div>`}).join('')}</div>`}
async function toggleComp(id){if(!state.ui.compChecks)state.ui.compChecks=[];const idx=state.ui.compChecks.indexOf(id);if(idx>=0)state.ui.compChecks.splice(idx,1);else state.ui.compChecks.push(id);await persistUI();await auditLog('compliance.toggle',{payload:{id}});render()}
const T0_QA=[
  {q:/conduct|regulation|2003|terms/i,a:'Conduct of Employment Agencies and Employment Businesses Regulations 2003: agencies must agree written terms with hirers AND work-seekers before providing services. Terms must include: fees/charges, notice periods, payment details, opt-out provisions. Records retained for at least 1 year after last provision of services. Employment businesses (temps) must also confirm: pay rate, holiday entitlement, length of assignment, expenses.'},
  {q:/awr|agency.?worker|12.?week|equal/i,a:'Agency Workers Regulations 2010 (AWR): after 12 qualifying weeks in the same role with the same hirer, agency workers are entitled to: equal pay (basic pay, overtime, shift allowances, bonuses, commission, holiday pay), equal access to facilities (canteen, transport, childcare), information about vacancies. Swedish Derogation (pay-between-assignments contracts) abolished 6 April 2020. Anti-avoidance: structuring assignments to prevent qualifying is unlawful.'},
  {q:/ir35|off.?payroll|sds|status|inside|outside/i,a:'Off-payroll working (IR35): since April 2021 (private sector) and April 2017 (public), medium/large end-clients determine employment status for tax (Status Determination Statement). Agency must: pass SDS to worker, deduct tax/NI if inside IR35, allow worker to appeal. HMRC CEST tool recommended (not conclusive). Small company exemption: PSC self-assesses. Factors: control, substitution, mutuality of obligation.'},
  {q:/rtw|right.?to.?work|immigration|visa/i,a:'Immigration, Asylum and Nationality Act 2006: agencies must verify Right to Work before engagement. Acceptable documents: US/Irish passport, share code from gov.uk, BRP (biometric residence permit), valid visa. Keep copies for duration of employment + 2 years after termination. Online RTW checks via gov.uk share code for non-US nationals. Civil penalty up to $45,000 per illegal worker (2024 rates). Repeat offence: criminal prosecution.'},
  {q:/fee|charge|transfer|temp.?to.?perm/i,a:'Conduct Regulations 2003: employment businesses cannot charge work-seekers for finding work. Hirer fees: temp-to-perm fees capped at reasonable amount. Extended hire period (transfer fee alternative): max '+RULES.transferFeeCapMonths+' months. After that, no transfer fee. Perm agency fees: typically 15-25% of annual salary, agreed in terms of business. Fee rebate schedules common (pro-rata refund if candidate leaves within guarantee period).'},
  {q:/gdpr|data|privacy|retention/i,a:'US CCPA / Data Protection Act 2018: lawful basis required for processing candidate data — typically consent (job applications) or legitimate interest (proactive sourcing). Privacy notice required before processing. Data retention: active candidates — duration of relationship + reasonable period; unsuccessful applicants — typically 6-12 months. Rights: access, rectification, erasure, portability. Special category data (disability, health) — explicit consent required. ICO registration mandatory.'},
  {q:/holiday|wtr|working.?time|pay/i,a:'Working Time Regulations 1998: agency workers entitled to 5.6 weeks paid annual leave (28 days for full-time). Holiday pay: calculated on average earnings over 52-week reference period. Rolled-up holiday pay: permitted since January 2024 (Employment Rights (Amendment, Revocation and Transitional Provision) Regulations 2023). Agency must clearly show holiday pay element on payslip if using rolled-up method.'},
  {q:/hmrc|paye|rti|tax|ni/i,a:'HMRC: agency operates PAYE for agency workers on payroll. RTI (Real Time Information): Full Payment Submission by or before each payday. Employer Payment Summary by 19th of following month. Starter/leaver declarations. NI: employer NI on earnings above secondary threshold. Student loan deductions where applicable. HMRC penalties for late filing.'},
  {q:/insurance|indemnity|liability/i,a:'Recruitment insurance: Professional Indemnity (PI) — covers advice and service failures. Public Liability (PL) — injury/damage on client premises. Employers\' Liability (EL) — mandatory for temp workers on agency payroll (min $5M, Employers\' Liability (Compulsory Insurance) Act 1969). Consider also: cyber liability, D&O. SHRM members may get preferential rates.'},
  {q:/eas|inspectorate|enforcement|penalty/i,a:'Employment Agency Standards Inspectorate (EAS): enforcement body under Employment Agencies Act 1973 and Conduct Regulations 2003. Powers: inspect records, interview staff, issue prohibition orders (banning individuals from running agencies), prosecute. Offences: charging work-seekers, withholding pay, failing to keep records, operating without agreed terms. Maximum fine: unlimited (post-Legal Aid, Sentencing and Punishment of Offenders Act 2012).'},
];
function askT0(q){for(const r of T0_QA){if(r.q.test(q))return {answer:r.a,source:'T0 · US recruitment rules'}}return null}
async function askT3(q){if(!state.settings.anthropicKey)return null;try{const res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':state.settings.anthropicKey,'anthropic-version':'2023-06-01','content-type':'application/json'},body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:600,messages:[{role:'user',content:'You are a US recruitment agency compliance expert. Conduct Regulations 2003, AWR 2010, IR35 off-payroll, HMRC PAYE, EAS. Concise.\n\n'+q}]})});if(!res.ok)return null;const j=await res.json();return {answer:j.content?.[0]?.text,source:'T3 · Anthropic'}}catch(e){return null}}
function renderQA(v){v.innerHTML=`<div class="section-h"><h2>Q & A</h2><div class="sub">T0 + T3 BYOK</div></div><div class="card" style="max-width:780px"><div class="chat" id="chatBox">${(state.ui.chat||[]).map(m=>`<div class="msg ${m.role}">${esc(m.text)}${m.source?`<div class="src">${esc(m.source)}</div>`:''}</div>`).join('')}</div><div class="chat-input"><input id="chatIn" placeholder="Ask… 'AWR 12-week rule?' · 'IR35 determination?' · 'transfer fees?'" onkeydown="if(event.key==='Enter')askQ()"><button class="btn brass" onclick="askQ()">Ask</button></div></div>`;const box=$('#chatBox');if(box)box.scrollTop=box.scrollHeight}
async function askQ(){const inp=$('#chatIn');if(!inp)return;const q=inp.value.trim();if(!q)return;inp.value='';if(!state.ui.chat)state.ui.chat=[];state.ui.chat.push({role:'user',text:q});render();let r=askT0(q);if(!r)r=await askT3(q);state.ui.chat.push(r?{role:'bot',text:r.answer,source:r.source}:{role:'bot',text:'No T0 match. Add BYOK key for T3.',source:'system'});persistUI();render()}
function openModal(type){const modal=$('#modal');modal.classList.add('open');
  if(type==='settings'){$('#modalTitle').textContent='Settings';$('#modalBody').innerHTML=`<div class="card"><h3>Agency</h3><div class="row"><div class="field"><label>Agency name</label><input id="fName" value="${esc(state.firm?.name||'')}"></div><div class="field"><label>Company no</label><input id="fCoNo" value="${esc(state.firm?.companyNo||'')}"></div></div><div class="field"><label>Address</label><input id="fAddr" value="${esc(state.firm?.address||'')}"></div><div class="row"><div class="field"><label>Phone</label><input id="fPhone" value="${esc(state.firm?.phone||'')}"></div><div class="field"><label>Email</label><input id="fEmail" value="${esc(state.firm?.email||'')}"></div></div><div class="field"><label>ICO registration no</label><input id="fIco" value="${esc(state.firm?.icoNumber||'')}"></div></div><div class="card"><h3>API</h3><div class="field"><label>Anthropic key (T3)</label><input type="password" id="sKey" value="${esc(state.settings.anthropicKey||'')}"></div><div style="margin:10px 0"><label style="font-size:12px"><input type="checkbox" id="sAudit" ${state.settings.auditChain?'checked':''}> Audit chain</label></div></div><div class="actions"><button class="btn ghost sm" onclick="exportAll()">Export</button><button class="btn ghost sm" onclick="importAll()">Import</button><button class="btn danger sm" onclick="wipeAll()">Wipe</button><button class="btn brass" onclick="saveSettings()">Save</button><button class="btn ghost" onclick="closeModal()">Cancel</button></div>`}
  else if(type==='addCandidate'){$('#modalTitle').textContent='Add Candidate';$('#modalBody').innerHTML=`<div class="row"><div class="field"><label>Name</label><input id="cName"></div><div class="field"><label>Email</label><input id="cEmail"></div></div><div class="row"><div class="field"><label>Phone</label><input id="cPhone"></div><div class="field"><label>Sector</label><select id="cSector"><option>IT</option><option>Finance</option><option>Engineering</option><option>Healthcare</option><option>Legal</option><option>Construction</option><option>Education</option><option>Admin</option><option>Other</option></select></div></div><div class="row"><div class="field"><label>Status</label><select id="cStatus"><option>available</option><option>placed</option><option>unavailable</option></select></div><div class="field"><label>Right to work verified</label><select id="cRtw"><option value="1">Yes</option><option value="0">No</option></select></div></div><div class="field"><label>DBS date (if applicable)</label><input type="date" id="cDbs"></div><div class="actions"><button class="btn brass" onclick="addCandidate()">Add</button><button class="btn ghost" onclick="closeModal()">Cancel</button></div>`}
  else if(type==='addClient'){$('#modalTitle').textContent='Add Client';$('#modalBody').innerHTML=`<div class="row"><div class="field"><label>Company</label><input id="clComp"></div><div class="field"><label>Contact name</label><input id="clContact"></div></div><div class="row"><div class="field"><label>Email</label><input id="clEmail"></div><div class="field"><label>Sector</label><select id="clSector"><option>IT</option><option>Finance</option><option>Engineering</option><option>Healthcare</option><option>Legal</option><option>Construction</option><option>Education</option><option>Other</option></select></div></div><div class="row"><div class="field"><label>Terms type</label><select id="clTerms"><option>standard</option><option>PSL</option><option>exclusive</option><option>RPO</option></select></div><div class="field"><label>IR35 size</label><select id="clIr35"><option>large</option><option>medium</option><option>small</option></select></div></div><div class="actions"><button class="btn brass" onclick="addClient()">Add</button><button class="btn ghost" onclick="closeModal()">Cancel</button></div>`}
  else if(type==='addPlacement'){$('#modalTitle').textContent='Add Placement';$('#modalBody').innerHTML=`<div class="row"><div class="field"><label>Candidate name</label><input id="pCand"></div><div class="field"><label>Client name</label><input id="pClient"></div></div><div class="row"><div class="field"><label>Role</label><input id="pRole"></div><div class="field"><label>Type</label><select id="pType"><option>permanent</option><option>temporary</option><option>contract</option><option>fixed-term</option></select></div></div><div class="row"><div class="field"><label>Start date</label><input type="date" id="pStart"></div><div class="field"><label>Status</label><select id="pStatus"><option>active</option><option>completed</option><option>cancelled</option></select></div></div><div class="row"><div class="field"><label>Fee $</label><input type="number" id="pFee"></div><div class="field"><label>Invoiced</label><select id="pInv"><option value="0">No</option><option value="1">Yes</option></select></div></div><div class="actions"><button class="btn brass" onclick="addPlacement()">Add</button><button class="btn ghost" onclick="closeModal()">Cancel</button></div>`}
}
function closeModal(){$('#modal').classList.remove('open')}
async function addCandidate(){const c={id:uid('cn'),name:$('#cName').value.trim(),email:$('#cEmail').value.trim(),phone:$('#cPhone').value.trim(),sector:$('#cSector').value,status:$('#cStatus').value,rtw:$('#cRtw').value==='1',dbsDate:$('#cDbs').value,ts:now()};state.candidates.push(c);await idbPut('candidates',c);await auditLog('candidate.added',{payload:{id:c.id}});closeModal();toast('Added');render()}
async function addClient(){const c={id:uid('cl'),company:$('#clComp').value.trim(),contact:$('#clContact').value.trim(),email:$('#clEmail').value.trim(),sector:$('#clSector').value,termsType:$('#clTerms').value,ir35Size:$('#clIr35').value,ts:now()};state.clients.push(c);await idbPut('clients',c);await auditLog('client.added',{payload:{id:c.id}});closeModal();toast('Added');render()}
async function addVacancy(){const vc={id:uid('vc'),title:$('#vTitle').value.trim(),clientId:$('#vClient').value,type:$('#vType').value,status:$('#vStatus').value,salary:Number($('#vSalary').value||0),dayRate:Number($('#vRate').value||0),ir35:$('#vIr35').value,candidateCount:Number($('#vCands').value||0),ts:now()};state.vacancies.push(vc);await idbPut('vacancies',vc);await auditLog('vacancy.added',{payload:{id:vc.id}});closeModal();toast('Added');render()}
async function addPlacement(){const p={id:uid('pl'),candidateName:$('#pCand').value.trim(),clientName:$('#pClient').value.trim(),role:$('#pRole').value.trim(),type:$('#pType').value,startDate:$('#pStart').value,status:$('#pStatus').value,fee:Number($('#pFee').value||0),invoiced:$('#pInv').value==='1',ts:now()};state.placements.push(p);await idbPut('placements',p);await auditLog('placement.added',{payload:{id:p.id}});closeModal();toast('Added');render()}
async function saveSettings(){const f=state.firm||{id:uid('fi'),ts:now()};f.name=$('#fName').value.trim();f.companyNo=$('#fCoNo').value.trim();f.address=$('#fAddr').value.trim();f.phone=$('#fPhone').value.trim();f.email=$('#fEmail').value.trim();f.icoNumber=$('#fIco').value.trim();f.updatedAt=now();state.firm=f;await idbPut('firms',f);state.settings.anthropicKey=$('#sKey').value.trim();state.settings.auditChain=$('#sAudit').checked;$('#tierBadge').textContent=state.settings.anthropicKey?'T3':'T0';await persistUI();closeModal();toast('Saved');render()}
function exportAll(){const d={tool:TOOLNAME,v:VERSION,ts:now(),firm:state.firm,candidates:state.candidates,clients:state.clients,vacancies:state.vacancies,placements:state.placements};const b=new Blob([JSON.stringify(d,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download='fallrecruit-us-export.json';a.click();URL.revokeObjectURL(u);toast('Exported')}
function importAll(){const inp=document.createElement('input');inp.type='file';inp.accept='.json';inp.onchange=async()=>{const f=inp.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(d.firm){state.firm=d.firm;await idbPut('firms',d.firm)}for(const k of['candidates','clients','vacancies','placements']){if(Array.isArray(d[k]))for(const r of d[k]){state[k].push(r);await idbPut(k,r)}}persistUI();toast('Imported');render()}catch(e){toast('Failed')}};inp.click()}
async function wipeAll(){if(!confirm('Wipe ALL data?'))return;for(const s of['firms','candidates','clients','vacancies','placements','audit','state']){const tx=db.transaction(s,'readwrite');tx.objectStore(s).clear();await new Promise(r=>{tx.oncomplete=r})}location.reload()}
async function seedDemo(){if(state.candidates.length||state.firm)return;
  const firm={id:uid('fi'),name:'Apex Talent Partners',address:'28 Chancery Lane, London WC2A 1EN',email:'hello@apextalent.co.uk',phone:'020 7946 0958',companyNo:'12345678',icoNumber:'ZA123456',updatedAt:now(),isDemo:true};
  state.firm=firm;await idbPut('firms',firm);
  const clients=[
    {id:uid('cl'),company:'TechVault Ltd',contact:'James Harper',email:'james@techvault.io',sector:'IT',termsType:'standard',ir35Size:'large',ts:now(),isDemo:true},
    {id:uid('cl'),company:'Meridian Financial',contact:'Priya Sharma',email:'p.sharma@meridian.co.uk',sector:'Finance',termsType:'PSL',ir35Size:'large',ts:now(),isDemo:true},
    {id:uid('cl'),company:'BuildRight Construction',contact:'Steve Morrison',email:'steve@buildright.co.uk',sector:'Construction',termsType:'exclusive',ir35Size:'medium',ts:now(),isDemo:true},
  ];
  state.clients=clients;for(const c of clients)await idbPut('clients',c);
  const candidates=[
    {id:uid('cn'),name:'Alex Turner',email:'a.turner@email.com',phone:'07700 900333',sector:'IT',status:'available',rtw:true,dbsDate:'',ts:now(),isDemo:true},
    {id:uid('cn'),name:'Rebecca Osei',email:'r.osei@email.com',phone:'07700 900444',sector:'Finance',status:'placed',rtw:true,dbsDate:'2025-09-01',ts:now(),isDemo:true},
    {id:uid('cn'),name:'Daniel Murphy',email:'d.murphy@email.com',phone:'07700 900555',sector:'IT',status:'available',rtw:true,dbsDate:'',ts:now(),isDemo:true},
    {id:uid('cn'),name:'Fatima Khan',email:'f.khan@email.com',phone:'07700 900666',sector:'Engineering',status:'available',rtw:true,dbsDate:'2026-01-15',ts:now(),isDemo:true},
    {id:uid('cn'),name:'Liam O\'Brien',email:'l.obrien@email.com',phone:'07700 900777',sector:'Construction',status:'placed',rtw:true,dbsDate:'',ts:now(),isDemo:true},
  ];
  state.candidates=candidates;for(const c of candidates)await idbPut('candidates',c);
  const vacancies=[
    {id:uid('vc'),title:'Senior Python Developer',clientId:clients[0].id,type:'contract',status:'open',salary:0,dayRate:550,ir35:'outside',candidateCount:3,ts:now(),isDemo:true},
    {id:uid('vc'),title:'Financial Analyst',clientId:clients[1].id,type:'permanent',status:'filled',salary:65000,dayRate:0,ir35:'n/a',candidateCount:5,ts:now(),isDemo:true},
    {id:uid('vc'),title:'Site Manager',clientId:clients[2].id,type:'temporary',status:'open',salary:0,dayRate:280,ir35:'inside',candidateCount:2,ts:now(),isDemo:true},
    {id:uid('vc'),title:'DevOps Engineer',clientId:clients[0].id,type:'permanent',status:'open',salary:85000,dayRate:0,ir35:'n/a',candidateCount:1,ts:now(),isDemo:true},
  ];
  state.vacancies=vacancies;for(const vc of vacancies)await idbPut('vacancies',vc);
  const placements=[
    {id:uid('pl'),candidateName:'Rebecca Osei',clientName:'Meridian Financial',role:'Financial Analyst',type:'permanent',startDate:'2026-05-12',status:'active',fee:16250,invoiced:true,ts:now(),isDemo:true},
    {id:uid('pl'),candidateName:'Liam O\'Brien',clientName:'BuildRight Construction',role:'Site Manager',type:'temporary',startDate:'2026-04-01',status:'active',fee:0,invoiced:false,ts:now(),isDemo:true},
    {id:uid('pl'),candidateName:'Alex Turner',clientName:'TechVault Ltd',role:'Python Developer (prev)',type:'contract',startDate:'2025-09-01',status:'completed',fee:8500,invoiced:true,ts:now(),isDemo:true},
  ];
  state.placements=placements;for(const p of placements)await idbPut('placements',p);
  state.ui.compChecks=['eaa','conduct2003','rtw','gdpr','insurance'];
  await auditLog('demo.seeded',{reasoning:'first boot'});await persistUI()}
  try {
    const { installAutopilot } = await import('https://sjgant80-hub.github.io/fall-autopilot-kit/src/autopilot.js');
    const manifestRes = await fetch('https://sjgant80-hub.github.io/fall-autopilot-kit/manifests/fallrecruit-us.json');
    const manifest = await manifestRes.json();
    // Wire actions to stub run functions (each tool implements its own; missing ones alert the user)
    manifest.actions = manifest.actions.map(a => ({ ...a, run: async (params) => {
      const fn = window._app?.[a.id];
      if (typeof fn === 'function') return fn(params);
      alert('Autopilot proposes: ' + a.name + ' · params: ' + JSON.stringify(params) + '\n\nThis tool has not yet implemented the ' + a.id + ' handler. Proposal logged to audit.');
      return { stub: true, action: a.id, params };
    }}));
    manifest.state = () => ({ ...(window._app || {}), now: new Date().toISOString() });
    installAutopilot(manifest);
  } catch (e) { console.warn('[autopilot] init failed:', e); }

// Named exports for the primary API surface
export { loadConfig };
export { saveConfig };
export { $ };
export { esc };
export { aiTier };
export { renderAiChip };
export { loadWebLLM };
export { aiComplete };
export { aiCloudCall };
export { meshStart };

export { FALL_KIT_VERSION };
export { KCC_MINT_URL };
export { WEBLLM_MODELS };
export { DEFAULT_MODEL };
export { T3_PROVIDERS };
export { STATE };
export { MESH_CHANNEL };
export { STUN_SERVERS };
export { TOOLNAME };
export { TABS };

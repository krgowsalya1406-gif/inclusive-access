/* Speech Tools page: visual states for the four cards. All speech work is done by the existing code
   (app.js speak/pause/resume/stop, tools.js dictation and voice search, the top-bar voice commands).
   This file only reflects their state (listening, reading, done, error) and proxies one button. */
(() => {
  'use strict';
  const IA = window.IA;
  if (!IA || !document.getElementById('spTts')) return;
  const { $, t } = IA;
  const PILL = { idle: 'sp2_s_idle', speaking: 'sp2_s_speaking', paused: 'sp2_s_paused', listening: 'sp2_s_listening', working: 'sp2_s_working', done: 'sp2_s_done', error: 'sp2_s_error', on: 'sp2_s_on', off: 'sp2_s_off' };
  const setState = (id, st) => { const c = $('#' + id); if (!c) return; if (c.dataset.state !== st) c.dataset.state = st; const p = c.querySelector('.sp-pill'); if (p) { const tx = t(PILL[st] || PILL.idle); if (p.textContent !== tx) p.textContent = tx; } };
  const paint = () => ['spTts', 'spStt', 'spVs', 'spCmd'].forEach((id) => setState(id, $('#' + id).dataset.state || 'idle'));

  /* ---- text to speech ---- */
  const ttsBtns = { play: $('#ttsPlay'), pause: $('#ttsPause'), resume: $('#ttsResume'), stop: $('#ttsStop') };
  let prevTts = 'idle';
  function ttsUI(st) {
    // dimmed, not disabled, so keyboard focus is never lost when a button's turn passes
    ttsBtns.pause.setAttribute('aria-disabled', String(st !== 'speaking'));
    ttsBtns.resume.setAttribute('aria-disabled', String(st !== 'paused'));
    ttsBtns.stop.setAttribute('aria-disabled', String(st === 'idle'));
    ttsBtns.play.querySelector('span').textContent = t(st === 'speaking' || st === 'paused' ? 'sp2_restart' : 'play');
    setState('spTts', st === 'idle' ? (prevTts !== 'idle' ? 'done' : 'idle') : st);
    prevTts = st;
  }
  document.addEventListener('ia:tts', (e) => ttsUI(e.detail));
  const count = () => { const n = $('#readText').value.length; $('#spTtsCount').textContent = n ? t('sp2_count', { n }) : ''; };
  $('#readText').addEventListener('input', () => { count(); if ($('#spTts').dataset.state === 'done' || $('#spTts').dataset.state === 'error') setState('spTts', 'idle'); });
  if (!window.speechSynthesis) { setState('spTts', 'error'); $('#ttsStatus').textContent = t('toast_no_tts'); }
  const fillRate = () => { const r = $('#rateRange'); r.style.setProperty('--fill', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); };
  $('#rateRange').addEventListener('input', fillRate); document.addEventListener('ia:prefs', fillRate); document.addEventListener('ia:lang', fillRate);

  /* ---- speech to text ---- */
  const dictBtn = $('#dictBtn');
  new MutationObserver(() => {
    const on = dictBtn.getAttribute('aria-pressed') === 'true', cur = $('#spStt').dataset.state;
    if (on) setState('spStt', 'listening');
    else if (cur === 'listening') setState('spStt', cur === 'error' ? 'error' : ($('#dictText').value.trim() ? 'done' : 'idle'));
  }).observe(dictBtn, { attributes: true, attributeFilter: ['aria-pressed'] });
  new MutationObserver(() => { if ($('#spStt').dataset.state === 'listening' && dictBtn.getAttribute('aria-pressed') !== 'true') setState('spStt', $('#dictText').value.trim() ? 'done' : 'idle'); }).observe($('#dictStatus'), { childList: true, characterData: true, subtree: true });
  $('#dictClear').addEventListener('click', () => { if ($('#spStt').dataset.state !== 'listening') setState('spStt', 'idle'); });

  /* ---- voice search: state is set by tools.js, this only keeps the pill text in step ---- */
  new MutationObserver(() => setState('spVs', $('#spVs').dataset.state)).observe($('#spVs'), { attributes: true, attributeFilter: ['data-state'] });
  new MutationObserver(() => setState('spStt', $('#spStt').dataset.state)).observe($('#spStt'), { attributes: true, attributeFilter: ['data-state'] });

  /* ---- voice commands: this button presses the existing top-bar "Voice commands" button ---- */
  const top = $('#voiceBtn'), cmdBtn = $('#spCmdBtn');
  function cmdUI() {
    const on = top.getAttribute('aria-pressed') === 'true';
    cmdBtn.setAttribute('aria-pressed', String(on));
    $('#spCmdBtnText').textContent = t(on ? 'sp2_cmd_off' : 'sp2_cmd_on');
    $('#spCmdStatus').textContent = t(on ? 'sp2_cmd_state_on' : 'sp2_cmd_state_off');
    setState('spCmd', on ? 'listening' : 'idle');
  }
  cmdBtn.addEventListener('click', () => { if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) { setState('spCmd', 'error'); $('#spCmdStatus').textContent = t('toast_no_voice'); return; } top.click(); });
  new MutationObserver(cmdUI).observe(top, { attributes: true, attributeFilter: ['aria-pressed'] });
  document.addEventListener('ia:lang', () => { paint(); cmdUI(); });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'speech') { paint(); cmdUI(); count(); fillRate(); } });
  $('#spCmdStatus').textContent = ''; paint(); fillRate(); count(); ttsUI('idle'); prevTts = 'idle'; setState('spTts', window.speechSynthesis ? 'idle' : 'error');
  $('#spCmdStatus').textContent = '';
})();

const NURSE_LABEL = '護理師-米飛兔';

const CONSENT_ASK = {
  role: 'nurse',
  speakerLabel: NURSE_LABEL,
  text: '您好，本次遠距對話內容將被紀錄，並用於整理護理紀錄。請問您是否同意授權使用？',
};
const CONSENT_OK = {
  role: 'patient',
  speakerLabel: '病患',
  text: '我同意，授權使用本次對話紀錄。',
};

const DIALOGUE = [
  { role: 'patient', speakerLabel: '病患', text: '我今天量的血壓 144／58，心跳 77 下。' },
  { role: 'nurse', speakerLabel: NURSE_LABEL, text: '最近體溫有沒有變化？疫苗有去施打了嗎？' },
  { role: 'patient', speakerLabel: '病患', text: '早上 36.2 度，後來再量是 36.5 度，都還正常。疫苗已經去打了，沒有不舒服。' },
  { role: 'patient', speakerLabel: '病患', text: '我先生的血壓 133／72，心跳 84 下，目前沒有不舒服。' },
];

const RECORD_DEFAULTS = {
  grandmaBp: 'BP 144/58 mmHg　HR 77 bpm',
  grandmaBt: 'BT 36.2 → 36.5 °C',
  grandpaBp: 'BP 133/72 mmHg　HR 84 bpm',
  grandpaNote: '目前無不適主訴',
  flow1: '已完成疫苗接種，無不良反應',
  flow2: '建議持續追蹤後續疫苗時程',
  care1: '持續監測血壓、心跳與體溫變化',
  care2: '留意如出現不適症狀，建議盡速就醫',
  care3: '維持規律用藥與居家照護措施',
};

const els = {
  playBtn: document.getElementById('playBtn'),
  pauseBtn: document.getElementById('pauseBtn'),
  replayBtn: document.getElementById('replayBtn'),
  chatBody: document.getElementById('chatBody'),
  emptyHint: document.getElementById('emptyHint'),
  voiceHint: document.getElementById('voiceHint'),
  aiCore: document.getElementById('aiCore'),
  aiStatus: document.getElementById('aiStatus'),
  waitHint: document.getElementById('waitHint'),
  recordPanel: document.getElementById('recordPanel'),
  recordVitals: document.getElementById('recordVitals'),
  recordFlow: document.getElementById('recordFlow'),
  recordCare: document.getElementById('recordCare'),
  reviewBar: document.getElementById('reviewBar'),
  stampBtn: document.getElementById('stampBtn'),
  nurseStamp: document.getElementById('nurseStamp'),
};

const state = {
  phase: 'idle', // idle | playing | paused | awaiting-consent | organizing | reviewing | stamped
  runId: 0,
  step: 'consent-ask',
  lineIndex: 0,
  voices: { patient: null, nurse: null },
  speechOk: false,
};

const TYPE_MS = 150;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function highlight(text) {
  return text
    .replace(/(\d+(?:\.\d+)?(?:\s*[／/]\s*\d+(?:\.\d+)?)?)/g, '<span class="hl-num">$1</span>')
    .replace(/(疫苗有去施打了嗎？|疫苗已經去打了|同意授權|授權使用)/g, '<span class="hl-alert">$1</span>');
}

function isChineseVoice(voice) {
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  return lang.startsWith('zh') || /chinese|中文|國語|普通话|普通話|粵語|粤语|hanhan|yating|zhiwei|mei-jia|sin-ji/i.test(`${voice.name} ${voice.lang}`);
}

function listChineseVoices() {
  if (!window.speechSynthesis) return [];
  const voices = speechSynthesis.getVoices().filter(isChineseVoice);
  const rank = (voice) => {
    const lang = (voice.lang || '').toLowerCase().replace('_', '-');
    if (lang.startsWith('zh-tw')) return 0;
    if (lang.startsWith('zh-hk')) return 1;
    if (lang.startsWith('zh-cn')) return 2;
    return 3;
  };
  return voices.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh-Hant'));
}

function pickRoleVoices() {
  const voices = listChineseVoices();
  if (!voices.length) return { patient: null, nurse: null };
  const named = (pattern) => voices.find((voice) => pattern.test(voice.name));
  const patient = named(/hanhan|yating/i) || voices[0];
  const nurse = voices.find((voice) => voice !== patient && /zhiwei/i.test(voice.name))
    || voices.find((voice) => voice !== patient && /yating|hanhan/i.test(voice.name))
    || voices.find((voice) => voice !== patient)
    || patient;
  return { patient, nurse };
}

function refreshVoiceSupport() {
  if (!window.speechSynthesis) {
    state.voices = { patient: null, nurse: null };
    state.speechOk = false;
    els.voiceHint.hidden = false;
    return;
  }
  const voices = speechSynthesis.getVoices();
  state.voices = pickRoleVoices();
  state.speechOk = Boolean(state.voices.patient);
  if (state.speechOk) {
    els.voiceHint.hidden = true;
    return;
  }
  els.voiceHint.hidden = voices.length === 0;
}

function setButtons() {
  const playing = state.phase === 'playing';
  const paused = state.phase === 'paused';
  const busy = playing || paused || state.phase === 'organizing' || state.phase === 'awaiting-consent';
  els.playBtn.disabled = busy || state.phase === 'reviewing' || state.phase === 'stamped';
  els.pauseBtn.disabled = !(playing || paused);
  els.pauseBtn.textContent = paused ? '繼續' : '暫停';
  els.replayBtn.disabled = state.phase === 'idle';
}

function recordLines() {
  return [...document.querySelectorAll('.edit-line')];
}

function restoreRecordDefaults() {
  recordLines().forEach((line) => {
    line.textContent = RECORD_DEFAULTS[line.dataset.field];
    line.contentEditable = 'false';
  });
}

function setRecordEditable(on) {
  els.recordPanel.classList.toggle('editing', on);
  recordLines().forEach((line) => {
    line.contentEditable = on ? 'true' : 'false';
  });
}

function resetChat() {
  els.chatBody.innerHTML = '';
  els.chatBody.appendChild(els.emptyHint);
  els.emptyHint.hidden = false;
}

function resetRecord() {
  els.waitHint.hidden = false;
  els.recordVitals.hidden = true;
  els.recordFlow.hidden = true;
  els.recordCare.hidden = true;
  els.reviewBar.hidden = true;
  els.nurseStamp.hidden = true;
  restoreRecordDefaults();
  setRecordEditable(false);
  els.aiCore.classList.remove('busy');
  els.aiStatus.innerHTML = '生成式 AI<br>自動整理';
}

function createBubble(line) {
  els.emptyHint.hidden = true;
  const msg = document.createElement('div');
  msg.className = `msg ${line.role}`;
  msg.innerHTML = `
    <div class="avatar">${line.role === 'patient' ? '病' : '米'}</div>
    <div class="bubble-wrap">
      <div class="role">${line.speakerLabel}</div>
      <div class="bubble"><span class="typed"></span><span class="caret"></span></div>
    </div>`;
  els.chatBody.appendChild(msg);
  els.chatBody.scrollTop = els.chatBody.scrollHeight;
  return msg;
}

function finishBubble(msg, text) {
  const bubble = msg.querySelector('.bubble');
  bubble.innerHTML = highlight(text);
}

function showConsentCard() {
  const card = document.createElement('div');
  card.className = 'consent-card';
  card.id = 'consentCard';
  card.innerHTML = `
    <p>請確認是否授權紀錄本次對話，供後續護理紀錄整理使用。</p>
    <button class="btn primary" id="agreeBtn" type="button">同意授權</button>`;
  els.chatBody.appendChild(card);
  els.chatBody.scrollTop = els.chatBody.scrollHeight;
  card.querySelector('#agreeBtn').addEventListener('click', onAgreeConsent);
}

async function typeText(msg, text, runId) {
  const typed = msg.querySelector('.typed');
  for (let i = 1; i <= text.length; i += 1) {
    if (runId !== state.runId) return false;
    if (state.phase === 'paused') return 'paused';
    typed.textContent = text.slice(0, i);
    els.chatBody.scrollTop = els.chatBody.scrollHeight;
    await sleep(TYPE_MS);
  }
  return true;
}

function speak(text, role, runId) {
  return new Promise((resolve) => {
    if (!state.speechOk) {
      resolve('skipped');
      return;
    }
    const voice = role === 'nurse' ? state.voices.nurse : state.voices.patient;
    const sameVoice = state.voices.patient === state.voices.nurse;
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = voice;
    utter.lang = (voice && voice.lang) || 'zh-TW';
    utter.rate = role === 'nurse' ? 1.02 : 0.96;
    utter.pitch = sameVoice ? (role === 'nurse' ? 1.18 : 0.88) : (role === 'nurse' ? 1.08 : 0.94);
    let settled = false;
    const done = (reason) => {
      if (settled) return;
      settled = true;
      resolve(reason);
    };
    utter.onend = () => done(runId === state.runId ? 'ended' : 'aborted');
    utter.onerror = () => done('error');
    speechSynthesis.cancel();
    speechSynthesis.speak(utter);
  });
}

async function playLine(line, runId) {
  const spoken = await speak(line.text, line.role, runId);
  if (runId !== state.runId) return 'aborted';
  if (state.phase === 'paused' || spoken === 'aborted') return 'paused';

  const msg = createBubble(line);
  const typed = await typeText(msg, line.text, runId);
  if (typed === 'paused' || runId !== state.runId) {
    msg.remove();
    return typed === 'paused' ? 'paused' : 'aborted';
  }
  finishBubble(msg, line.text);
  return 'done';
}

async function revealRecords(runId) {
  state.phase = 'organizing';
  setButtons();
  els.aiCore.classList.add('busy');
  els.aiStatus.innerHTML = '生成式 AI<br>自動整理中…';
  els.waitHint.textContent = '生成式 AI 正在整理對話內容…';
  await sleep(1600);
  if (runId !== state.runId) return;
  els.waitHint.hidden = true;
  els.recordVitals.hidden = false;
  await sleep(550);
  if (runId !== state.runId) return;
  els.recordFlow.hidden = false;
  await sleep(550);
  if (runId !== state.runId) return;
  els.recordCare.hidden = false;
  els.aiCore.classList.remove('busy');
  els.aiStatus.innerHTML = '護理師決策層<br>待米飛兔確認';
  enterReview();
}

function enterReview() {
  state.phase = 'reviewing';
  els.reviewBar.hidden = false;
  setRecordEditable(true);
  setButtons();
}

function applyStamp() {
  if (state.phase !== 'reviewing') return;
  setRecordEditable(false);
  els.reviewBar.hidden = true;
  els.nurseStamp.hidden = false;
  els.aiStatus.innerHTML = '護理師決策層<br>米飛兔已用印';
  state.phase = 'stamped';
  setButtons();
}

async function continueDemo(runId) {
  refreshVoiceSupport();
  if (!state.speechOk) els.voiceHint.hidden = false;
  state.phase = 'playing';
  setButtons();

  if (state.step === 'consent-ask') {
    const result = await playLine(CONSENT_ASK, runId);
    if (result === 'paused') {
      state.phase = 'paused';
      setButtons();
      return;
    }
    if (result !== 'done') return;
    state.step = 'consent-wait';
  }

  if (state.step === 'consent-wait') {
    state.phase = 'awaiting-consent';
    setButtons();
    if (!document.getElementById('consentCard')) showConsentCard();
    return;
  }

  if (state.step === 'consent-ok') {
    const result = await playLine(CONSENT_OK, runId);
    if (result === 'paused') {
      state.phase = 'paused';
      setButtons();
      return;
    }
    if (result !== 'done') return;
    state.step = 'dialogue';
    state.lineIndex = 0;
  }

  if (state.step === 'dialogue') {
    for (let i = state.lineIndex; i < DIALOGUE.length; i += 1) {
      state.lineIndex = i;
      const result = await playLine(DIALOGUE[i], runId);
      if (result === 'paused') {
        state.phase = 'paused';
        setButtons();
        return;
      }
      if (result !== 'done') return;
      await sleep(280);
      if (runId !== state.runId) return;
      if (state.phase === 'paused') {
        setButtons();
        return;
      }
      state.lineIndex = i + 1;
    }
    state.step = 'organize';
  }

  if (state.step === 'organize') {
    await revealRecords(runId);
  }
}

function onAgreeConsent() {
  if (state.phase !== 'awaiting-consent') return;
  const card = document.getElementById('consentCard');
  if (card) card.remove();
  state.step = 'consent-ok';
  continueDemo(state.runId);
}

function startPlayback() {
  if (state.phase !== 'idle') return;
  state.runId += 1;
  state.step = 'consent-ask';
  state.lineIndex = 0;
  resetChat();
  resetRecord();
  continueDemo(state.runId);
}

function pauseOrResume() {
  if (state.phase === 'playing') {
    state.phase = 'paused';
    if (window.speechSynthesis) speechSynthesis.cancel();
    setButtons();
    return;
  }
  if (state.phase === 'paused') {
    continueDemo(state.runId);
  }
}

function resetPlayback() {
  state.runId += 1;
  if (window.speechSynthesis) speechSynthesis.cancel();
  state.phase = 'idle';
  state.step = 'consent-ask';
  state.lineIndex = 0;
  resetChat();
  resetRecord();
  els.waitHint.textContent = '等待對話結束後整理護理紀錄。';
  refreshVoiceSupport();
  if (state.speechOk) els.voiceHint.hidden = true;
  setButtons();
}

els.playBtn.addEventListener('click', startPlayback);
els.pauseBtn.addEventListener('click', pauseOrResume);
els.stampBtn.addEventListener('click', applyStamp);
els.replayBtn.addEventListener('click', () => {
  resetPlayback();
  startPlayback();
});

if (window.speechSynthesis) {
  refreshVoiceSupport();
  speechSynthesis.addEventListener('voiceschanged', refreshVoiceSupport);
} else {
  els.voiceHint.hidden = false;
}
restoreRecordDefaults();
setButtons();

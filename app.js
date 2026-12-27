import * as THREE from './vendor/three.module.min.js';

/* ============================================================================
   1. SHARED HARDWARE FOLEY & SYNTH AUDIO ENGINE
   ============================================================================ */
class StudioAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.volume = 0.7;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(norm) {
    this.volume = Math.max(0, Math.min(1, norm));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? this.volume * 0.35 : 0, this.ctx.currentTime, 0.02);
    }
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(flag ? this.volume * 0.35 : 0, this.ctx.currentTime, 0.02);
    }
  }

  click(pitch = 620, dur = 0.025) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + dur);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.005);
  }

  printerStep() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980 + Math.random() * 240, now);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  note(freq, dur = 0.32, type = 'triangle', gainPeak = 0.22) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1400, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}

const audio = new StudioAudio();

/* Toast helper */
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-shown'), 2100);
}

/* ============================================================================
   2. TOP-LEVEL TAB SWITCHING & AUDIO TOGGLE
   ============================================================================ */
let activeTab = 'kitchen';
const tabButtons = document.querySelectorAll('.tab-btn');
const panels = {
  kitchen: document.getElementById('panel-kitchen'),
  motion: document.getElementById('panel-motion'),
  hue: document.getElementById('panel-hue'),
};

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    if (target === activeTab) return;
    activeTab = target;
    audio.click(540, 0.022);
    tabButtons.forEach((b) => {
      const on = b.dataset.tab === target;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    Object.entries(panels).forEach(([k, p]) => {
      p.classList.toggle('is-active', k === target);
    });
    if (target === 'motion') {
      resizeVanta();
      runDecryptAnimation();
    }
  });
});

const soundToggle = document.getElementById('soundToggle');
soundToggle.addEventListener('click', () => {
  const next = !audio.enabled;
  audio.setEnabled(next);
  soundToggle.setAttribute('aria-pressed', String(next));
  soundToggle.querySelector('.pill-led').classList.toggle('on', next);
  soundToggle.querySelector('span:last-child').textContent = next ? 'Audio on' : 'Audio muted';
  if (next) audio.click(740, 0.025);
});

/* ============================================================================
   3. KITCHEN UI: CASSETTE DECK
   ============================================================================ */
const tapeState = {
  mode: 'stop', // 'play' | 'ff' | 'rew' | 'stop'
  side: 'A',
  seconds: 12,
  maxSeconds: 180,
  angle: 0,
  stepIdx: 0,
  lastStepTime: 0,
};

const SIDE_MELODIES = {
  A: {
    title: '01. Late Night Lo-Fi Study',
    notes: [261.63, 329.63, 392.0, 493.88, 440.0, 392.0, 329.63, 293.66],
    bass: [130.81, 130.81, 110.0, 110.0, 146.83, 146.83, 196.0, 196.0],
  },
  B: {
    title: '02. Midnight Synth Arpeggio',
    notes: [220.0, 261.63, 329.63, 392.0, 329.63, 293.66, 261.63, 246.94],
    bass: [110.0, 110.0, 98.0, 98.0, 130.81, 130.81, 146.83, 146.83],
  },
};

const leftReel = document.getElementById('leftReel');
const rightReel = document.getElementById('rightReel');
const leftPack = document.getElementById('leftPack');
const rightPack = document.getElementById('rightPack');
const tapeCounter = document.getElementById('tapeCounter');
const cassetteShell = document.getElementById('cassetteShell');
const tapeSideBadge = document.getElementById('tapeSideBadge');
const tapeTrackTitle = document.getElementById('tapeTrackTitle');
const vuSegs = Array.from(document.querySelectorAll('#vuStrip .vu-seg'));

const transportBtns = {
  rew: document.getElementById('btnRew'),
  play: document.getElementById('btnPlay'),
  ff: document.getElementById('btnFf'),
  stop: document.getElementById('btnStop'),
};

function setTapeMode(mode) {
  audio.click(mode === 'stop' ? 320 : 660, 0.03);
  tapeState.mode = mode;
  Object.entries(transportBtns).forEach(([k, b]) => {
    b.classList.toggle('is-pressed', k === mode && mode !== 'stop');
  });
  transportBtns.play.textContent = mode === 'play' ? 'PAUSE' : 'PLAY';
}

transportBtns.play.addEventListener('click', () => {
  setTapeMode(tapeState.mode === 'play' ? 'stop' : 'play');
});
transportBtns.ff.addEventListener('click', () => setTapeMode('ff'));
transportBtns.rew.addEventListener('click', () => setTapeMode('rew'));
transportBtns.stop.addEventListener('click', () => setTapeMode('stop'));
document.getElementById('btnFlip').addEventListener('click', () => {
  audio.click(420, 0.04);
  cassetteShell.classList.add('is-flipping');
  setTimeout(() => {
    tapeState.side = tapeState.side === 'A' ? 'B' : 'A';
    cassetteShell.dataset.side = tapeState.side;
    tapeSideBadge.textContent = `SIDE ${tapeState.side}`;
    tapeTrackTitle.textContent = SIDE_MELODIES[tapeState.side].title;
    tapeState.seconds = Math.max(4, tapeState.maxSeconds - tapeState.seconds);
    cassetteShell.classList.remove('is-flipping');
  }, 180);
});

function formatCounter(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

function updateCassette(dt, nowMs) {
  let rate = 0;
  if (tapeState.mode === 'play') rate = 1;
  else if (tapeState.mode === 'ff') rate = 7;
  else if (tapeState.mode === 'rew') rate = -7;

  if (rate !== 0) {
    tapeState.seconds += dt * rate;
    if (tapeState.seconds >= tapeState.maxSeconds) {
      tapeState.seconds = tapeState.maxSeconds;
      setTapeMode('stop');
    } else if (tapeState.seconds <= 0) {
      tapeState.seconds = 0;
      setTapeMode('stop');
    }
    tapeState.angle += dt * rate * 140;
    leftReel.style.transform = `rotate(${tapeState.angle}deg)`;
    rightReel.style.transform = `rotate(${tapeState.angle * 1.12}deg)`;
  }

  const ratio = tapeState.seconds / tapeState.maxSeconds;
  leftPack.style.transform = `scale(${(0.98 - ratio * 0.34).toFixed(3)})`;
  rightPack.style.transform = `scale(${(0.64 + ratio * 0.34).toFixed(3)})`;
  tapeCounter.textContent = formatCounter(tapeState.seconds);

  // Synth step sequencer while playing
  if (tapeState.mode === 'play' && nowMs - tapeState.lastStepTime > 420) {
    tapeState.lastStepTime = nowMs;
    const bank = SIDE_MELODIES[tapeState.side];
    const i = tapeState.stepIdx % bank.notes.length;
    audio.note(bank.notes[i], 0.36, 'triangle', 0.18);
    if (i % 2 === 0) audio.note(bank.bass[i], 0.55, 'sine', 0.16);
    tapeState.stepIdx += 1;
  }

  // VU LED meter
  const level =
    tapeState.mode === 'play'
      ? Math.floor(3 + Math.abs(Math.sin(nowMs * 0.0085)) * 5)
      : tapeState.mode === 'ff' || tapeState.mode === 'rew'
      ? 2
      : 0;
  vuSegs.forEach((seg, idx) => {
    seg.classList.remove('lit-green', 'lit-amber', 'lit-red');
    if (idx < level) {
      if (idx < 5) seg.classList.add('lit-green');
      else if (idx < 7) seg.classList.add('lit-amber');
      else seg.classList.add('lit-red');
    }
  });
}

/* ============================================================================
   4. KITCHEN UI: THERMAL RECEIPT CHECKOUT
   ============================================================================ */
const cartRows = Array.from(document.querySelectorAll('#cartList li'));
const cartTotalEl = document.getElementById('cartTotal');
const btnPayPrint = document.getElementById('btnPayPrint');
const btnTearReceipt = document.getElementById('btnTearReceipt');
const receiptPaper = document.getElementById('receiptPaper');
const receiptInner = document.getElementById('receiptInner');
const printerLed = document.getElementById('printerLed');
const orderStatus = document.getElementById('orderStatus');
let orderSeq = 1042;
let printing = false;

function getCartSnapshot() {
  let subtotal = 0;
  const items = [];
  cartRows.forEach((row) => {
    const qty = Number(row.querySelector('.qty-val').textContent);
    const price = Number(row.dataset.price);
    const name = row.querySelector('strong').textContent;
    if (qty > 0) {
      subtotal += qty * price;
      items.push({ name, qty, lineTotal: qty * price });
    }
  });
  const tax = subtotal * 0.08;
  return { items, subtotal, tax, total: subtotal + tax };
}

function updateCartTotal() {
  const { total, items } = getCartSnapshot();
  cartTotalEl.textContent = `$${total.toFixed(2)}`;
  btnPayPrint.disabled = items.length === 0 || printing;
}

cartRows.forEach((row) => {
  row.querySelectorAll('.qty-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const valEl = row.querySelector('.qty-val');
      const next = Math.max(0, Math.min(9, Number(valEl.textContent) + Number(btn.dataset.delta)));
      valEl.textContent = String(next);
      audio.click(580, 0.018);
      updateCartTotal();
    });
  });
});

btnPayPrint.addEventListener('click', () => {
  if (printing) return;
  const snap = getCartSnapshot();
  if (!snap.items.length) return;

  printing = true;
  btnPayPrint.disabled = true;
  btnTearReceipt.disabled = true;
  receiptPaper.classList.remove('is-torn');
  receiptInner.innerHTML = '';
  printerLed.classList.add('printing');
  orderStatus.textContent = 'PRINTING';
  orderSeq += 1;

  const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const lines = [
    { type: 'center', html: '<strong>KITCHEN COFFEE LAB</strong>' },
    { type: 'center', html: `ORDER #${orderSeq} · ${stamp}` },
    { type: 'rule' },
    ...snap.items.map((it) => ({
      type: 'row',
      left: `${it.qty}x ${it.name}`,
      right: `$${it.lineTotal.toFixed(2)}`,
    })),
    { type: 'rule' },
    { type: 'row', left: 'Subtotal', right: `$${snap.subtotal.toFixed(2)}` },
    { type: 'row', left: 'Tax (8%)', right: `$${snap.tax.toFixed(2)}` },
    { type: 'row', left: '<strong>TOTAL PAID</strong>', right: `<strong>$${snap.total.toFixed(2)}</strong>` },
    { type: 'rule' },
    { type: 'center', html: 'CARD **** 4242 · APPROVED' },
    { type: 'barcode' },
  ];

  lines.forEach((entry, idx) => {
    setTimeout(() => {
      audio.printerStep();
      let el;
      if (entry.type === 'rule') {
        el = document.createElement('div');
        el.className = 'r-rule';
      } else if (entry.type === 'barcode') {
        el = document.createElement('div');
        el.className = 'r-barcode';
      } else if (entry.type === 'center') {
        el = document.createElement('div');
        el.className = 'r-center';
        el.innerHTML = entry.html;
      } else {
        el = document.createElement('div');
        el.className = 'r-line';
        el.innerHTML = `<span>${entry.left}</span><span>${entry.right}</span>`;
      }
      receiptInner.appendChild(el);

      if (idx === lines.length - 1) {
        printing = false;
        printerLed.classList.remove('printing');
        orderStatus.textContent = 'PRINTED';
        btnTearReceipt.disabled = false;
        updateCartTotal();
      }
    }, idx * 105);
  });
});

btnTearReceipt.addEventListener('click', () => {
  audio.click(340, 0.05);
  receiptPaper.classList.add('is-torn');
  btnTearReceipt.disabled = true;
  orderStatus.textContent = 'READY';
  setTimeout(() => {
    receiptInner.innerHTML = '<p class="receipt-placeholder">Receipt torn off. Ready for next order.</p>';
    receiptPaper.classList.remove('is-torn');
  }, 380);
});

updateCartTotal();

/* ============================================================================
   5. KITCHEN UI: HOLD-TO-CONFIRM DELETE
   ============================================================================ */
const holdBtn = document.getElementById('holdDeleteBtn');
const holdFill = document.getElementById('holdFill');
const holdLabel = document.getElementById('holdLabel');
const deleteState = document.getElementById('deleteState');
const targetFileCard = document.getElementById('targetFileCard');
const btnRestoreFile = document.getElementById('btnRestoreFile');

let holdStart = 0;
let holdRaf = null;
let isDeleted = false;
const HOLD_DURATION = 1600;

function cancelHold() {
  if (holdRaf) cancelAnimationFrame(holdRaf);
  holdRaf = null;
  holdBtn.classList.remove('is-shaking');
  if (!isDeleted) {
    holdFill.style.width = '0%';
    holdLabel.textContent = 'Hold 1.6s to delete snapshot';
    deleteState.textContent = 'ARMED';
  }
}

function tickHold(ts) {
  const pct = Math.min(1, (ts - holdStart) / HOLD_DURATION);
  holdFill.style.width = `${(pct * 100).toFixed(1)}%`;
  deleteState.textContent = `${Math.round(pct * 100)}%`;
  if (pct > 0.65) holdBtn.classList.add('is-shaking');
  if (pct >= 1) {
    isDeleted = true;
    holdBtn.classList.remove('is-shaking');
    holdBtn.disabled = true;
    holdLabel.textContent = 'Snapshot deleted';
    deleteState.textContent = 'DELETED';
    targetFileCard.classList.add('is-deleted');
    btnRestoreFile.hidden = false;
    audio.click(220, 0.08);
    showToast('Snapshot deleted after full 1.6s hold');
    return;
  }
  holdRaf = requestAnimationFrame(tickHold);
}

function startHold(e) {
  if (isDeleted) return;
  e.preventDefault();
  audio.click(480, 0.025);
  holdStart = performance.now();
  holdLabel.textContent = 'Keep holding to confirm...';
  holdRaf = requestAnimationFrame(tickHold);
}

holdBtn.addEventListener('pointerdown', startHold);
holdBtn.addEventListener('pointerup', cancelHold);
holdBtn.addEventListener('pointerleave', cancelHold);
holdBtn.addEventListener('pointercancel', cancelHold);

btnRestoreFile.addEventListener('click', () => {
  isDeleted = false;
  holdBtn.disabled = false;
  holdFill.style.width = '0%';
  holdLabel.textContent = 'Hold 1.6s to delete snapshot';
  deleteState.textContent = 'ARMED';
  targetFileCard.classList.remove('is-deleted');
  btnRestoreFile.hidden = true;
  audio.click(720, 0.025);
});

/* ============================================================================
   6. KITCHEN UI: ROTARY DETENT DIAL
   ============================================================================ */
const dialRing = document.getElementById('dialRing');
const dialKnob = document.getElementById('dialKnob');
const dialTicks = document.getElementById('dialTicks');
const dialReadout = document.getElementById('dialReadout');
const dialDb = document.getElementById('dialDb');

const TICK_COUNT = 21;
const tickEls = [];
for (let i = 0; i < TICK_COUNT; i++) {
  const t = document.createElement('span');
  t.className = 'dial-tick';
  const deg = -135 + (i / (TICK_COUNT - 1)) * 270;
  t.style.transform = `translateX(-50%) rotate(${deg}deg)`;
  dialTicks.appendChild(t);
  tickEls.push(t);
}

let dialValue = 70;
let lastDetent = 7;

function renderDial(val, withClick = false) {
  dialValue = Math.max(0, Math.min(100, Math.round(val)));
  const deg = -135 + (dialValue / 100) * 270;
  dialKnob.style.transform = `rotate(${deg}deg)`;
  dialReadout.textContent = `${dialValue}%`;
  dialRing.setAttribute('aria-valuenow', String(dialValue));
  const db = dialValue === 0 ? '-inf dB' : `${(20 * Math.log10(dialValue / 100)).toFixed(1)} dB`;
  dialDb.textContent = db;
  audio.setVolume(dialValue / 100);

  const litCount = Math.round((dialValue / 100) * TICK_COUNT);
  tickEls.forEach((el, idx) => el.classList.toggle('is-lit', idx < litCount));

  const detent = Math.floor(dialValue / 10);
  if (withClick && detent !== lastDetent) {
    lastDetent = detent;
    audio.click(520 + detent * 26, 0.015);
  }
}

let draggingDial = false;
let dialStartY = 0;
let dialStartVal = 70;

dialRing.addEventListener('pointerdown', (e) => {
  draggingDial = true;
  dialStartY = e.clientY;
  dialStartVal = dialValue;
  dialRing.setPointerCapture(e.pointerId);
});

dialRing.addEventListener('pointermove', (e) => {
  if (!draggingDial) return;
  const dy = dialStartY - e.clientY;
  renderDial(dialStartVal + dy * 0.65, true);
});

dialRing.addEventListener('pointerup', () => {
  draggingDial = false;
});

dialRing.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
    e.preventDefault();
    renderDial(dialValue + 10, true);
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
    e.preventDefault();
    renderDial(dialValue - 10, true);
  }
});

renderDial(70, false);

/* ============================================================================
   7. VANTA & REACT BITS WEBGL STUDIO (THREE.JS r169)
   ============================================================================ */
const vantaCanvas = document.getElementById('vantaCanvas');
const vantaViewport = document.getElementById('vantaViewport');
const bgSpeedInput = document.getElementById('bgSpeed');
const bgDensityInput = document.getElementById('bgDensity');
const bgKicker = document.getElementById('bgKicker');
const bgTitle = document.getElementById('bgTitle');
const bgDesc = document.getElementById('bgDesc');

const BG_PALETTES = {
  cobalt: { c1: 0x3b82f6, c2: 0x06b6d4, bg: 0x060a14, hex1: '#3b82f6', hex2: '#06b6d4' },
  amber: { c1: 0xf59e0b, c2: 0xea580c, bg: 0x120b06, hex1: '#f59e0b', hex2: '#ea580c' },
  emerald: { c1: 0x10b981, c2: 0x14b8a6, bg: 0x06120e, hex1: '#10b981', hex2: '#14b8a6' },
  rose: { c1: 0xf43f5e, c2: 0xa855f7, bg: 0x130710, hex1: '#f43f5e', hex2: '#a855f7' },
};

const BG_META = {
  net: {
    kicker: 'THREE.JS SPATIAL CONSTELLATION',
    title: 'Vanta Net',
    desc: 'Interactive 3D node mesh with pointer parallax and distance-weighted edges.',
  },
  waves: {
    kicker: 'THREE.JS LOW-POLY SURFACE',
    title: 'Vanta Waves',
    desc: 'Illuminated 3D faceted ocean surface with directional specular highlights.',
  },
  aurora: {
    kicker: 'REACT BITS GLSL SHADER',
    title: 'React Bits Aurora',
    desc: 'Fluid multi-band fragment shader ribbons reacting smoothly to pointer drift.',
  },
  topo: {
    kicker: 'REACT BITS GLSL CONTOURS',
    title: 'React Bits Topography',
    desc: 'Animated elevation contour lines with interactive pointer ripple field.',
  },
};

const vantaState = {
  mode: 'net',
  palette: 'cobalt',
  speed: 1.0,
  density: 1.0,
  mx: 0,
  my: 0,
  tx: 0,
  ty: 0,
};

const renderer = new THREE.WebGLRenderer({ canvas: vantaCanvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene3D = new THREE.Scene();
const cam3D = new THREE.PerspectiveCamera(50, 2, 0.1, 100);
cam3D.position.set(0, 0, 14);

const scene2D = new THREE.Scene();
const cam2D = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// 1) Vanta Net
const netGroup = new THREE.Group();
const NET_COUNT = 68;
const netPts = [];
for (let i = 0; i < NET_COUNT; i++) {
  netPts.push({
    x: (Math.random() - 0.5) * 20,
    y: (Math.random() - 0.5) * 10,
    z: (Math.random() - 0.5) * 8,
    vx: (Math.random() - 0.5) * 0.45,
    vy: (Math.random() - 0.5) * 0.35,
    vz: (Math.random() - 0.5) * 0.3,
  });
}
const netDotGeo = new THREE.BufferGeometry();
netDotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NET_COUNT * 3), 3));
const netDotMat = new THREE.PointsMaterial({ color: 0x3b82f6, size: 0.22, transparent: true, opacity: 0.95 });
const netDots = new THREE.Points(netDotGeo, netDotMat);
netGroup.add(netDots);

const MAX_SEGS = NET_COUNT * 8;
const netLineGeo = new THREE.BufferGeometry();
netLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SEGS * 6), 3));
const netLineMat = new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.35 });
const netLines = new THREE.LineSegments(netLineGeo, netLineMat);
netGroup.add(netLines);
scene3D.add(netGroup);

// 2) Vanta Waves
const waveGroup = new THREE.Group();
const waveGeo = new THREE.PlaneGeometry(26, 16, 42, 26);
const waveBaseZ = new Float32Array(waveGeo.attributes.position.count);
for (let i = 0; i < waveBaseZ.length; i++) waveBaseZ[i] = Math.random() * 0.35;
const waveMat = new THREE.MeshStandardMaterial({
  color: 0x1d4ed8,
  roughness: 0.32,
  metalness: 0.55,
  flatShading: true,
});
const waveMesh = new THREE.Mesh(waveGeo, waveMat);
waveMesh.rotation.x = -1.05;
waveMesh.position.y = -1.2;
waveGroup.add(waveMesh);

const waveLightA = new THREE.DirectionalLight(0x60a5fa, 2.2);
waveLightA.position.set(6, 8, 6);
const waveLightB = new THREE.PointLight(0x06b6d4, 3.0, 28);
waveLightB.position.set(-6, 3, 5);
waveGroup.add(waveLightA, waveLightB, new THREE.AmbientLight(0x1e293b, 0.9));
waveGroup.visible = false;
scene3D.add(waveGroup);

// 3) Fullscreen GLSL Shader Quad for React Bits Aurora & Topography
const shaderUniforms = {
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector2(800, 310) },
  uMouse: { value: new THREE.Vector2(0.5, 0.5) },
  uC1: { value: new THREE.Color(0x3b82f6) },
  uC2: { value: new THREE.Color(0x06b6d4) },
  uBg: { value: new THREE.Color(0x060a14) },
  uDensity: { value: 1.0 },
  uMode: { value: 0 }, // 0 aurora, 1 topo
};

const shaderMat = new THREE.ShaderMaterial({
  uniforms: shaderUniforms,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    uniform float uTime;
    uniform vec2 uRes;
    uniform vec2 uMouse;
    uniform vec3 uC1;
    uniform vec3 uC2;
    uniform vec3 uBg;
    uniform float uDensity;
    uniform int uMode;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.04;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
      vec2 p = vUv * aspect;
      vec2 m = uMouse * aspect;

      if (uMode == 0) {
        // React Bits Aurora
        float w1 = sin(p.x * (1.8 * uDensity) + uTime * 0.7 + fbm(p * 1.4 + uTime * 0.18) * 3.0);
        float w2 = cos(p.x * (2.6 * uDensity) - uTime * 0.55 + fbm(p * 2.1 - uTime * 0.15) * 2.4);
        float band1 = exp(-pow((vUv.y - 0.54 - w1 * 0.16) * 4.2, 2.0));
        float band2 = exp(-pow((vUv.y - 0.44 - w2 * 0.18) * 4.6, 2.0));
        float pointerGlow = exp(-length(p - m) * 2.4) * 0.35;
        vec3 col = uBg + uC1 * (band1 * 0.78 + pointerGlow) + uC2 * (band2 * 0.68);
        gl_FragColor = vec4(col, 1.0);
      } else {
        // React Bits Topography
        float d = length(p - m);
        float ripple = sin(d * 14.0 - uTime * 3.0) * exp(-d * 2.2) * 0.18;
        float h = fbm(p * (2.2 * uDensity) + vec2(uTime * 0.12, -uTime * 0.09)) + ripple;
        float lines = abs(fract(h * (9.5 * uDensity)) - 0.5);
        float contour = smoothstep(0.065, 0.012, lines);
        vec3 lineCol = mix(uC1, uC2, smoothstep(0.25, 0.75, h));
        vec3 col = mix(uBg, lineCol, contour * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }
    }
  `,
});

const shaderQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shaderMat);
scene2D.add(shaderQuad);

function applyVantaPalette() {
  const pal = BG_PALETTES[vantaState.palette];
  scene3D.background = new THREE.Color(pal.bg);
  netDotMat.color.setHex(pal.c1);
  netLineMat.color.setHex(pal.c2);
  waveMat.color.setHex(pal.c1);
  waveLightA.color.setHex(pal.c1);
  waveLightB.color.setHex(pal.c2);
  shaderUniforms.uC1.value.setHex(pal.c1);
  shaderUniforms.uC2.value.setHex(pal.c2);
  shaderUniforms.uBg.value.setHex(pal.bg);
}

function applyVantaMode() {
  const m = vantaState.mode;
  netGroup.visible = m === 'net';
  waveGroup.visible = m === 'waves';
  shaderUniforms.uMode.value = m === 'topo' ? 1 : 0;
  bgKicker.textContent = BG_META[m].kicker;
  bgTitle.textContent = BG_META[m].title;
  bgDesc.textContent = BG_META[m].desc;
}

function resizeVanta() {
  const rect = vantaViewport.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  renderer.setSize(rect.width, rect.height, false);
  cam3D.aspect = rect.width / rect.height;
  cam3D.updateProjectionMatrix();
  shaderUniforms.uRes.value.set(rect.width, rect.height);
}

window.addEventListener('resize', resizeVanta);

vantaViewport.addEventListener('pointermove', (e) => {
  const rect = vantaViewport.getBoundingClientRect();
  vantaState.tx = (e.clientX - rect.left) / rect.width;
  vantaState.ty = 1.0 - (e.clientY - rect.top) / rect.height;
});

document.querySelectorAll('.seg-btn[data-bg]').forEach((btn) => {
  btn.addEventListener('click', () => {
    vantaState.mode = btn.dataset.bg;
    document.querySelectorAll('.seg-btn[data-bg]').forEach((b) => b.classList.toggle('is-active', b === btn));
    audio.click(640, 0.02);
    applyVantaMode();
  });
});

document.querySelectorAll('.swatch[data-palette]').forEach((btn) => {
  btn.addEventListener('click', () => {
    vantaState.palette = btn.dataset.palette;
    document.querySelectorAll('.swatch[data-palette]').forEach((b) => b.classList.toggle('is-active', b === btn));
    audio.click(720, 0.018);
    applyVantaPalette();
  });
});

bgSpeedInput.addEventListener('input', () => {
  vantaState.speed = Number(bgSpeedInput.value);
});
bgDensityInput.addEventListener('input', () => {
  vantaState.density = Number(bgDensityInput.value);
  shaderUniforms.uDensity.value = vantaState.density;
});

document.getElementById('btnCopyBgCode').addEventListener('click', () => {
  const pal = BG_PALETTES[vantaState.palette];
  const snippet = `// ${BG_META[vantaState.mode].title} preset (Item 18)\nconst config = {\n  effect: "${vantaState.mode}",\n  primaryColor: "${pal.hex1}",\n  secondaryColor: "${pal.hex2}",\n  speed: ${vantaState.speed},\n  density: ${vantaState.density}\n};`;
  navigator.clipboard?.writeText(snippet).catch(() => {});
  audio.click(780, 0.02);
  showToast(`Copied ${BG_META[vantaState.mode].title} config snippet`);
});

applyVantaPalette();
applyVantaMode();

let vantaClock = 0;
function renderVanta(dt) {
  if (activeTab !== 'motion') return;
  vantaClock += dt * vantaState.speed;
  vantaState.mx += (vantaState.tx - vantaState.mx) * 0.08;
  vantaState.my += (vantaState.ty - vantaState.my) * 0.08;

  if (vantaState.mode === 'net') {
    const posArr = netDotGeo.attributes.position.array;
    for (let i = 0; i < NET_COUNT; i++) {
      const p = netPts[i];
      p.x += p.vx * dt * vantaState.speed;
      p.y += p.vy * dt * vantaState.speed;
      p.z += p.vz * dt * vantaState.speed;
      if (Math.abs(p.x) > 10.5) p.vx *= -1;
      if (Math.abs(p.y) > 5.5) p.vy *= -1;
      if (Math.abs(p.z) > 4.2) p.vz *= -1;
      posArr[i * 3] = p.x;
      posArr[i * 3 + 1] = p.y;
      posArr[i * 3 + 2] = p.z;
    }
    netDotGeo.attributes.position.needsUpdate = true;

    const lineArr = netLineGeo.attributes.position.array;
    const thresh = 3.2 * vantaState.density;
    const threshSq = thresh * thresh;
    let ptr = 0;
    for (let i = 0; i < NET_COUNT; i++) {
      const a = netPts[i];
      for (let j = i + 1; j < NET_COUNT; j++) {
        const b = netPts[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        if (dx * dx + dy * dy + dz * dz < threshSq && ptr < MAX_SEGS * 6 - 6) {
          lineArr[ptr++] = a.x;
          lineArr[ptr++] = a.y;
          lineArr[ptr++] = a.z;
          lineArr[ptr++] = b.x;
          lineArr[ptr++] = b.y;
          lineArr[ptr++] = b.z;
        }
      }
    }
    netLineGeo.setDrawRange(0, ptr / 3);
    netLineGeo.attributes.position.needsUpdate = true;
    cam3D.position.x = (vantaState.mx - 0.5) * 4.2;
    cam3D.position.y = (vantaState.my - 0.5) * 2.4;
    cam3D.lookAt(0, 0, 0);
    renderer.render(scene3D, cam3D);
  } else if (vantaState.mode === 'waves') {
    const pos = waveGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z =
        Math.sin(x * 0.45 * vantaState.density + vantaClock * 1.4) * 0.65 +
        Math.cos(y * 0.55 * vantaState.density + vantaClock * 1.1) * 0.5 +
        waveBaseZ[i];
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
    waveGeo.computeVertexNormals();
    cam3D.position.x = (vantaState.mx - 0.5) * 3.5;
    cam3D.position.y = 2.6 + (vantaState.my - 0.5) * 1.6;
    cam3D.lookAt(0, -1, 0);
    renderer.render(scene3D, cam3D);
  } else {
    shaderUniforms.uTime.value = vantaClock;
    shaderUniforms.uMouse.value.set(vantaState.mx, vantaState.my);
    renderer.render(scene2D, cam2D);
  }
}

/* ============================================================================
   8. REACT BITS INTERACTIVE COMPONENT SHELF
   ============================================================================ */
// 1) Decrypted Text
const decryptTarget = document.getElementById('decryptTarget');
const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*';
let decryptTimer = null;

function runDecryptAnimation() {
  const finalText = decryptTarget.dataset.text;
  let frame = 0;
  clearInterval(decryptTimer);
  decryptTimer = setInterval(() => {
    frame += 1;
    const revealed = Math.floor(frame / 2);
    let out = '';
    for (let i = 0; i < finalText.length; i++) {
      if (finalText[i] === ' ') out += ' ';
      else if (i < revealed) out += finalText[i];
      else out += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
    }
    decryptTarget.textContent = out;
    if (revealed >= finalText.length) {
      decryptTarget.textContent = finalText;
      clearInterval(decryptTimer);
    }
  }, 28);
}

document.getElementById('btnReplayDecrypt').addEventListener('click', () => {
  audio.click(700, 0.02);
  runDecryptAnimation();
});

// 2) Spotlight Card
const spotlightCard = document.getElementById('spotlightCard');
spotlightCard.addEventListener('pointermove', (e) => {
  const rect = spotlightCard.getBoundingClientRect();
  spotlightCard.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  spotlightCard.style.setProperty('--my', `${e.clientY - rect.top}px`);
  spotlightCard.style.setProperty('--spot-alpha', '1');
});
spotlightCard.addEventListener('pointerleave', () => {
  spotlightCard.style.setProperty('--spot-alpha', '0');
});

// 3) 3D Tilt Foil Card
const tiltCard = document.getElementById('tiltCard');
const tiltGlare = document.getElementById('tiltGlare');
tiltCard.addEventListener('pointermove', (e) => {
  const rect = tiltCard.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  const rx = (0.5 - y) * 18;
  const ry = (x - 0.5) * 20;
  tiltCard.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
  tiltGlare.style.opacity = '1';
  tiltGlare.style.background = `radial-gradient(circle at ${(x * 100).toFixed(0)}% ${(y * 100).toFixed(0)}%, rgba(255,255,255,0.28), transparent 60%)`;
});
tiltCard.addEventListener('pointerleave', () => {
  tiltCard.style.transform = 'rotateX(0deg) rotateY(0deg)';
  tiltGlare.style.opacity = '0';
});

// 4) Magnetic Dock
const magDock = document.getElementById('magDock');
const dockItems = Array.from(magDock.querySelectorAll('.dock-item'));
const dockCaption = document.getElementById('dockCaption');

magDock.addEventListener('pointermove', (e) => {
  dockItems.forEach((item) => {
    const rect = item.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = Math.abs(e.clientX - center);
    const scale = dist < 90 ? 1 + Math.cos((dist / 90) * (Math.PI / 2)) * 0.45 : 1;
    item.style.transform = `scale(${scale.toFixed(3)})`;
  });
});

magDock.addEventListener('pointerleave', () => {
  dockItems.forEach((item) => {
    item.style.transform = 'scale(1)';
  });
  dockCaption.textContent = 'Hover an icon';
});

dockItems.forEach((item) => {
  item.addEventListener('pointerenter', () => {
    dockCaption.textContent = `Active module: ${item.dataset.label}`;
  });
  item.addEventListener('click', () => {
    audio.click(760, 0.02);
    showToast(`Selected ${item.dataset.label} dock module`);
  });
});

/* ============================================================================
   9. HUE & EXTRACT DESIGN.MD STUDIO
   ============================================================================ */
const HUE_PRESETS = {
  obsidian: { name: 'Obsidian Studio', bg: '#0e1014', surface: '#171a21', text: '#f3f4f6', accent: '#3b82f6', display: 'Inter', radius: '12px' },
  editorial: { name: 'Warm Editorial', bg: '#f7f3eb', surface: '#ffffff', text: '#1c1917', accent: '#c2410c', display: 'Instrument Serif', radius: '12px' },
  swiss: { name: 'Swiss Grid', bg: '#f4f4f5', surface: '#ffffff', text: '#09090b', accent: '#dc2626', display: 'Inter', radius: '4px' },
  forest: { name: 'Botanical Ink', bg: '#0b1411', surface: '#13201b', text: '#ecfdf5', accent: '#10b981', display: 'Instrument Serif', radius: '20px' },
};

const hueName = document.getElementById('hueName');
const hueBg = document.getElementById('hueBg');
const hueSurface = document.getElementById('hueSurface');
const hueText = document.getElementById('hueText');
const hueAccent = document.getElementById('hueAccent');
const hueDisplayFont = document.getElementById('hueDisplayFont');
const hueRadius = document.getElementById('hueRadius');
const huePreview = document.getElementById('huePreview');
const prevTitle = document.getElementById('prevTitle');
const designMdOutput = document.getElementById('designMdOutput');
const cssExtractInput = document.getElementById('cssExtractInput');

function renderDesignMd() {
  const name = hueName.value.trim() || 'Custom Design System';
  const bg = hueBg.value;
  const surface = hueSurface.value;
  const text = hueText.value;
  const accent = hueAccent.value;
  const display = hueDisplayFont.value;
  const radius = hueRadius.value;

  // Update live preview card
  huePreview.style.background = surface;
  huePreview.style.color = text;
  huePreview.style.borderRadius = radius;
  huePreview.style.boxShadow = `inset 0 0 0 1px ${accent}33`;
  prevTitle.textContent = name;
  prevTitle.style.fontFamily = display === 'Instrument Serif' ? 'var(--font-serif)' : display === 'JetBrains Mono' ? 'var(--font-mono)' : 'var(--font-sans)';
  const primBtn = huePreview.querySelector('.prev-btn-primary');
  primBtn.style.background = accent;
  primBtn.style.color = '#ffffff';
  primBtn.style.borderRadius = radius === '20px' ? '999px' : radius;
  huePreview.querySelector('.prev-btn-ghost').style.borderRadius = radius === '20px' ? '999px' : radius;

  const md = `# DESIGN.md: ${name}

## 1. Visual Direction
- System: ${name}
- Surface hierarchy: calm tinted base (${bg}) stepping cleanly to elevated cards (${surface}).
- Emphasis rule: reserve primary accent (${accent}) for main actions and active indicators only.

## 2. Color Tokens
\`\`\`css
:root {
  --bg: ${bg};
  --surface: ${surface};
  --text: ${text};
  --accent: ${accent};
}
\`\`\`

## 3. Typography
- Display font: ${display}
- Body font: Inter, system-ui, sans-serif
- Monospace / tabular figures: JetBrains Mono (use \`font-variant-numeric: tabular-nums\` for counters and prices)

## 4. Layout & Geometry
- Base spacing grid: 4px (use 8px, 12px, 16px, 24px steps)
- Default card radius: ${radius}
- Interactive targets: minimum 36px height, sentence-case labels, no layout shift on hover.

## 5. Agent Implementation Rules
- Never introduce unrequested neon gradients or off-palette accents.
- Keep one clear primary button per section; demote secondary actions to subtle surface borders.
- Test desktop and narrow side-pane widths before finishing.
`;

  designMdOutput.textContent = md;
}

document.querySelectorAll('.chip-btn[data-hue-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = HUE_PRESETS[btn.dataset.huePreset];
    if (!p) return;
    hueName.value = p.name;
    hueBg.value = p.bg;
    hueSurface.value = p.surface;
    hueText.value = p.text;
    hueAccent.value = p.accent;
    hueDisplayFont.value = p.display;
    hueRadius.value = p.radius;
    document.querySelectorAll('.chip-btn[data-hue-preset]').forEach((b) => b.classList.toggle('is-active', b === btn));
    audio.click(660, 0.02);
    renderDesignMd();
  });
});

[hueName, hueBg, hueSurface, hueText, hueAccent, hueDisplayFont, hueRadius].forEach((el) => {
  el.addEventListener('input', renderDesignMd);
});

document.getElementById('btnExtractSelf').addEventListener('click', () => {
  const cs = getComputedStyle(document.documentElement);
  const pick = (v, fb) => cs.getPropertyValue(v).trim() || fb;
  hueName.value = 'Tactile & Motion UI Lab';
  hueBg.value = pick('--bg', '#0c0d10');
  hueSurface.value = pick('--surface', '#14161b');
  hueText.value = pick('--text', '#f3f4f6');
  hueAccent.value = pick('--accent', '#3b82f6');
  hueDisplayFont.value = 'Inter';
  hueRadius.value = '12px';
  audio.click(720, 0.02);
  renderDesignMd();
  showToast('Extracted live CSS tokens from this page');
});

document.getElementById('btnParseCss').addEventListener('click', () => {
  const raw = cssExtractInput.value.trim();
  const hexes = raw.match(/#[0-9a-fA-F]{6}\b/g);
  if (!hexes || hexes.length === 0) {
    showToast('Paste CSS with 6-digit hex colors like #faf7f2');
    return;
  }
  if (hexes[0]) hueBg.value = hexes[0];
  if (hexes[1]) hueSurface.value = hexes[1];
  if (hexes[2]) hueText.value = hexes[2];
  if (hexes[3]) hueAccent.value = hexes[3];
  hueName.value = 'Extracted CSS Palette';
  audio.click(740, 0.02);
  renderDesignMd();
  showToast(`Extracted ${Math.min(4, hexes.length)} hex tokens into DESIGN.md`);
});

document.getElementById('btnCopyDesignMd').addEventListener('click', () => {
  navigator.clipboard?.writeText(designMdOutput.textContent).catch(() => {});
  audio.click(780, 0.02);
  showToast('Copied DESIGN.md to clipboard');
});

document.getElementById('btnDownloadDesignMd').addEventListener('click', () => {
  const blob = new Blob([designMdOutput.textContent], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'DESIGN.md';
  a.click();
  URL.revokeObjectURL(url);
  audio.click(820, 0.025);
  showToast('Downloaded DESIGN.md');
});

renderDesignMd();

/* ============================================================================
   10. MAIN ANIMATION LOOP
   ============================================================================ */
let prevTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  updateCassette(dt, now);
  renderVanta(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

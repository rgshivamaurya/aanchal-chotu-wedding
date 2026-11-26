'use strict';

const scene = document.querySelector('#scene');
const entrance = document.querySelector('#entrance');
const artwork = scene.querySelector('.mandap');
const gate = scene.querySelector('.gate');
const replayButton = document.querySelector('#replay-motion');
const motionButton = document.querySelector('#toggle-motion');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const pointerPreference = window.matchMedia('(pointer: fine)');
const canvas = document.querySelector('#petals');
const context = canvas.getContext('2d');
const canObserveVisibility = 'IntersectionObserver' in window;
let manuallyPaused = false;
let sceneInView = !canObserveVisibility;
let entranceStarted = false;
let frameId = null;
let lastFrame = null;
let elapsed = 0;
let width = 0;
let height = 0;

function motionAllowed() {
  return !manuallyPaused && !motionPreference.matches;
}

function playEntrance() {
  if (!motionAllowed()) return;
  entranceStarted = true;
  scene.classList.remove('gate-playing');
  void scene.offsetWidth;
  scene.classList.add('gate-playing');
}

function openWhenVisible() {
  if (!entranceStarted && sceneInView && artwork.complete && artwork.naturalWidth) playEntrance();
}

gate.addEventListener('animationend', (event) => {
  if (event.animationName === 'open-gate') scene.classList.remove('gate-playing');
});

replayButton.addEventListener('click', () => {
  if (manuallyPaused) {
    manuallyPaused = false;
    syncMotion();
  }
  playEntrance();
});

motionButton.addEventListener('click', () => {
  manuallyPaused = !manuallyPaused;
  syncMotion();
});

function syncMotion() {
  const paused = !motionAllowed();
  document.documentElement.classList.toggle('motion-paused', paused);
  motionButton.closest('.scene-actions').hidden = motionPreference.matches;
  const label = manuallyPaused ? 'एनिमेशन चलाएँ' : 'एनिमेशन रोकें';
  motionButton.setAttribute('aria-label', label);
  motionButton.title = label;
  motionButton.querySelector('use').setAttribute('href', manuallyPaused ? '#play' : '#pause');
  if (paused) {
    scene.classList.remove('gate-playing');
    resetTilt();
  }
  syncFrame();
  openWhenVisible();
}

function resetTilt() {
  scene.style.removeProperty('--pitch');
  scene.style.removeProperty('--yaw');
}

entrance.addEventListener('pointermove', (event) => {
  if (!motionAllowed() || !pointerPreference.matches) return;
  const bounds = entrance.getBoundingClientRect();
  const pitch = (0.5 - (event.clientY - bounds.top) / bounds.height) * 9;
  const yaw = ((event.clientX - bounds.left) / bounds.width - 0.5) * 12;
  scene.style.setProperty('--pitch', `${pitch}deg`);
  scene.style.setProperty('--yaw', `${yaw}deg`);
});
entrance.addEventListener('pointerleave', resetTilt);
motionPreference.addEventListener('change', syncMotion);

// Project floating petals from world space through a perspective camera.
const petalColors = ['#ffe2a7', '#ff9eae', '#fff0d1', '#e76d8b', '#ffc6c6'];
const petals = Array.from({ length: 33 }, (_, index) => ({
  x: Math.random() * 2.25 - 1.125,
  y: Math.random() * 2.4,
  z: Math.random() * 2.7 - 1.6,
  phase: Math.random() * Math.PI * 2,
  speed: .105 + Math.random() * .165,
  size: 1.7 + Math.random() * 2.9,
  color: petalColors[index % petalColors.length],
  spark: index % 3 === 0
})).sort((a, b) => a.z - b.z);

function resizeCanvas() {
  if (!context) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
}

function drawPetals(time) {
  elapsed += lastFrame === null ? 0 : Math.min((time - lastFrame) / 1000, .05);
  lastFrame = time;
  context.clearRect(0, 0, width, height);

  for (const petal of petals) {
    const worldY = (petal.y + elapsed * petal.speed) % 2.4 - 1.2;
    const sway = elapsed * .78 + petal.phase;
    const worldX = petal.x + Math.sin(sway) * .14;
    const depth = 3.25 / (3.25 - petal.z);
    const x = width * (0.5 + worldX * depth * .51);
    const y = height * (0.5 + worldY * depth * .55);
    const size = petal.size * depth;
    const fadeAtEdges = Math.max(0, Math.min(1, (1.2 - Math.abs(worldY)) * 3.3));

    context.save();
    context.translate(x, y);
    context.rotate(sway);
    context.globalAlpha = fadeAtEdges * (.47 + Math.sin(sway) * .2);
    context.fillStyle = petal.color;
    context.beginPath();
    if (petal.spark) {
      context.arc(0, 0, size * .57, 0, Math.PI * 2);
    } else {
      const tumble = .2 + Math.abs(Math.cos(sway * 1.37)) * .8;
      context.moveTo(-size, 0);
      context.quadraticCurveTo(0, -size * tumble, size, 0);
      context.quadraticCurveTo(0, size * tumble * 1.3, -size, 0);
    }
    context.fill();
    context.restore();
  }

  frameId = window.requestAnimationFrame(drawPetals);
}

function syncFrame() {
  if (!context) return;
  if (motionAllowed() && sceneInView && !document.hidden) {
    if (frameId === null) frameId = window.requestAnimationFrame(drawPetals);
    return;
  }
  if (frameId !== null) window.cancelAnimationFrame(frameId);
  frameId = null;
  lastFrame = null;
  if (!motionAllowed()) context.clearRect(0, 0, width, height);
}

if (context) {
  resizeCanvas();
  if ('ResizeObserver' in window) new ResizeObserver(resizeCanvas).observe(canvas);
  else window.addEventListener('resize', resizeCanvas);
  document.addEventListener('visibilitychange', syncFrame);
}

if (canObserveVisibility) {
  const sceneObserver = new IntersectionObserver(([entry]) => {
    sceneInView = entry.intersectionRatio >= .14;
    syncFrame();
    openWhenVisible();
  }, { threshold: .14 });
  sceneObserver.observe(entrance);

  const revealObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (motionAllowed()) entry.target.classList.add('entered');
      observer.unobserve(entry.target);
    }
  }, { threshold: .14 });
  document.querySelectorAll('[data-reveal]').forEach((element) => revealObserver.observe(element));
}

artwork.addEventListener('load', openWhenVisible, { once: true });
syncMotion();

const weddingTime = Date.parse(document.querySelector('#wedding-time').dateTime);
const countdown = document.querySelector('#countdown');
const clock = countdown.querySelector('.countdown-clock');
const clockCaption = document.querySelector('#countdown-caption');
const clockUnits = [...clock.querySelectorAll('[data-time]')];
let clockInterval;

function updateCountdown() {
  const seconds = Math.ceil((weddingTime - Date.now()) / 1000);
  if (seconds <= 0) {
    clockCaption.textContent = 'शुभ विवाह · 9 दिसम्बर 2026';
    clock.hidden = true;
    window.clearInterval(clockInterval);
    return;
  }
  const values = [Math.floor(seconds / 86400), Math.floor((seconds % 86400) / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  for (const [index, value] of values.entries()) clockUnits[index].textContent = String(value).padStart(2, '0');
}

clockInterval = window.setInterval(updateCountdown, 1000);
updateCountdown();
countdown.hidden = false;

const toast = document.querySelector('#toast');
let toastTimeout;

function announce(message) {
  window.clearTimeout(toastTimeout);
  toast.textContent = message;
  toastTimeout = window.setTimeout(() => { toast.textContent = ''; }, 4000);
}

const music = document.querySelector('#wedding-music');
const musicToggle = document.querySelector('#music-toggle');

function updateMusicToggle() {
  const playing = !music.paused && !music.ended && !music.error;
  musicToggle.setAttribute('aria-pressed', String(playing));
  musicToggle.title = playing ? 'संगीत रोकें' : 'संगीत चलाएँ';
}

function stopStartingOnClick() {
  document.removeEventListener('click', startOnFirstClick, true);
}

function startMusic(requestedByButton = false) {
  music.play().catch((error) => {
    if (error.name === 'AbortError') return;
    if (error.name !== 'NotAllowedError') stopStartingOnClick();
    if (requestedByButton) announce('संगीत अभी नहीं चल सका। फिर से कोशिश करें।');
  });
}

function startOnFirstClick(event) {
  if (event.isTrusted && music.paused && !event.composedPath().includes(musicToggle)) startMusic();
}

music.volume = .9;
musicToggle.hidden = false;
for (const event of ['play', 'pause', 'ended', 'error']) music.addEventListener(event, updateMusicToggle);
music.addEventListener('playing', stopStartingOnClick, { once: true });
musicToggle.addEventListener('click', () => {
  stopStartingOnClick();
  if (music.paused) startMusic(true);
  else music.pause();
});
document.addEventListener('click', startOnFirstClick, true);
startMusic();

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // A local preview or browser setting can prevent clipboard access.
    }
  }
  const activeElement = document.activeElement;
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.cssText = 'position:fixed;opacity:0;inset:0 auto auto 0';
  document.body.append(input);
  input.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    input.remove();
    activeElement?.focus({ preventScroll: true });
  }
}

const copyAddressButton = document.querySelector('#copy-address');
copyAddressButton.hidden = false;
copyAddressButton.addEventListener('click', async () => {
  const address = document.querySelector('#venue-address');
  if (await copyText(`श्री राम पैलेस मैरेज हॉल, ${address.textContent}`)) {
    announce('विवाह स्थल का पता कॉपी हो गया।');
    return;
  }
  const selection = window.getSelection();
  selection.selectAllChildren(address);
  announce('पता चुन दिया गया है। इसे कॉपी करें।');
});

for (const button of document.querySelectorAll('[data-share]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const url = new URL(window.location.href);
    if (url.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      announce('साझा करने के लिए वेबसाइट का प्रकाशित लिंक खोलें।');
      return;
    }
    url.hash = '';
    const share = { title: document.title, text: 'आँचल और छोटू पांडे के शुभ विवाह का सप्रेम निमंत्रण।', url: url.href };
    if (navigator.share) {
      try {
        await navigator.share(share);
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    if (await copyText(share.url)) announce('निमंत्रण का लिंक कॉपी हो गया।');
    else announce('शेयर करने के लिए ब्राउज़र के एड्रेस बार से लिंक कॉपी करें।');
  });
}

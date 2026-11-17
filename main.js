import './style.css';
import { initial, sample, reelSequence } from './model.js';
import { createDiceScene } from './dice.js';

const stage = document.querySelector('.stage');
const tracks = [...document.querySelectorAll('.reel-track')];
const rollButton = document.querySelector('#roll');
const rollLabel = document.querySelector('#roll-label');
const resetButton = document.querySelector('#reset');
const result = document.querySelector('#result');
const message = document.querySelector('#message');
const modeNote = document.querySelector('#mode-note');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let mode = 'display';
let current = initial(mode);
let pending = null;
let sequences = current.digits.map(digit => [digit]);
let frame = 0;
let started = 0;
let cellHeight = stage.clientHeight;
const progress = [1, 1, 1];
const numeralProgress = [1, 1, 1];
let scene;
try {
  scene = createDiceScene(document.querySelector('canvas'), stage);
  document.body.classList.add('webgl-ready');
} catch (error) {
  document.querySelector('#render-error').hidden = false;
  console.error('Unable to initialize dice rendering', error);
}

function setBusy(busy) {
  document.body.dataset.rolling = String(busy);
  rollButton.setAttribute('aria-disabled', String(busy));
  rollLabel.textContent = busy ? 'Rolling' : 'Roll again';
}

function announce() {
  result.textContent = mode === 'dice'
    ? `六面骰点数 ${current.digits.join('、')}；合计 ${current.digits.reduce((sum, n) => sum + n, 0)}。`
    : `数字 ${current.digits.join('')}；骰子仅作装饰。`;
  stage.dataset.digits = current.digits.join('');
  stage.dataset.faces = current.faces.join('');
}

function showRest() {
  tracks.forEach((track, i) => {
    const digit = document.createElement('span');
    digit.textContent = current.digits[i];
    track.replaceChildren(digit);
    track.style.transform = 'translate3d(0, 0, 0)';
  });
  sequences = current.digits.map(digit => [digit]);
  progress.fill(1);
  numeralProgress.fill(1);
  scene?.setFaces(current.faces);
  scene?.draw(sequences, progress, numeralProgress);
  announce();
}

function cancelRoll() {
  cancelAnimationFrame(frame);
  frame = 0;
  pending = null;
  setBusy(false);
}

function finishRoll() {
  current = pending;
  cancelRoll();
  showRest();
}

function drawFrame(now) {
  let complete = true;
  for (let i = 0; i < 3; i++) {
    const linear = Math.min(1, Math.max(0, (now - started) / (1800 + i * 180)));
    progress[i] = linear;
    numeralProgress[i] = 1 - Math.pow(1 - linear, 3);
    tracks[i].style.transform = `translate3d(0, ${-numeralProgress[i] * (sequences[i].length - 1) * cellHeight}px, 0)`;
    if (linear < 1) complete = false;
  }
  scene?.draw(sequences, progress, numeralProgress);
  if (complete) finishRoll();
  else frame = requestAnimationFrame(drawFrame);
}

function roll(event) {
  if (pending) return;
  pending = sample(mode);
  // Keyboard activation and reduced motion resolve immediately, without slot-machine travel.
  if (reducedMotion.matches || event.detail === 0) {
    finishRoll();
    return;
  }
  startMotion(true);
}

function startMotion(rollDigits) {
  sequences = rollDigits
    ? current.digits.map((digit, i) => reelSequence(digit, pending.digits[i], mode, i))
    : pending.digits.map(digit => [digit]);
  tracks.forEach((track, i) => {
    track.replaceChildren(...sequences[i].map(value => {
      const digit = document.createElement('span');
      digit.textContent = value;
      return digit;
    }));
  });
  scene?.setFaces(pending.faces);
  setBusy(true);
  progress.fill(0);
  numeralProgress.fill(0);
  scene?.draw(sequences, progress, numeralProgress);
  started = performance.now();
  frame = requestAnimationFrame(drawFrame);
}

function reset() {
  cancelRoll();
  current = initial(mode);
  showRest();
}

rollButton.addEventListener('click', roll);
resetButton.addEventListener('click', reset);
document.querySelectorAll('[name="mode"]').forEach(input => input.addEventListener('change', () => {
  mode = input.value;
  message.replaceChildren();
  if (mode === 'dice') {
    message.append('Three dice. Six faces.');
    message.append(document.createElement('br'), '每个数字对应落定后骰子的顶面。');
  } else {
    message.append('The page you are looking for cannot be found');
    message.append(document.createElement('br'), 'or no longer exists.');
  }
  modeNote.textContent = mode === 'dice' ? '1–6 等概率取样 · 点数与数字一致' : '0–9 数字演示 · 骰子仅作装饰，不代表点数';
  resetButton.replaceChildren(mode === 'dice' ? '重置 123 ' : '重置 404 ');
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '↗';
  resetButton.append(arrow);
  reset();
}));
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches && pending) finishRoll(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && pending) finishRoll(); });
function resizeScene() {
  cellHeight = stage.clientHeight;
  scene?.resize();
  scene?.draw(sequences, progress, numeralProgress);
  if (pending) tracks.forEach((track, i) => {
    track.style.transform = `translate3d(0, ${-numeralProgress[i] * (sequences[i].length - 1) * cellHeight}px, 0)`;
  });
}
const resizeObserver = new ResizeObserver(resizeScene);
window.addEventListener('resize', resizeScene);
window.addEventListener('scroll', resizeScene, { passive: true });
resizeObserver.observe(stage);
scene?.resize();
showRest();
if (!reducedMotion.matches) {
  pending = current;
  startMotion(false);
}
window.addEventListener('pagehide', event => {
  if (!event.persisted) {
    cancelRoll();
    resizeObserver.disconnect();
    window.removeEventListener('resize', resizeScene);
    window.removeEventListener('scroll', resizeScene);
    scene?.dispose();
  }
});

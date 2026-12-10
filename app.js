// 서명 패드. 모든 처리는 브라우저 안에서만 한다.
const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const strokes = []; // [{color, width, points:[{x,y,w,t}]}] (CSS px, w = 그 지점의 굵기)
let color = '#111111';
let width = 4;
let current = null;
let size = { w: 0, h: 0 };

/* ---------- 그리기 ---------- */
function drawStroke(c, s) {
  const p = s.points;
  c.strokeStyle = c.fillStyle = s.color;
  c.lineCap = c.lineJoin = 'round';
  if (p.length === 1) { c.beginPath(); c.arc(p[0].x, p[0].y, p[0].w / 2, 0, Math.PI * 2); c.fill(); return; }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: (a.w + b.w) / 2 });
  let from = p[0];
  for (let i = 1; i < p.length - 1; i++) { const to = mid(p[i], p[i + 1]); curve(c, from, p[i], to); from = to; }
  const last = p[p.length - 1];
  curve(c, from, mid(from, last), last);
}

/** 곡선을 잘게 나눠 굵기를 조금씩 바꾸며 긋는다. */
function curve(c, a, m, b) {
  const n = Math.max(1, Math.ceil((Math.hypot(m.x - a.x, m.y - a.y) + Math.hypot(b.x - m.x, b.y - m.y)) / 1.5));
  let x = a.x, y = a.y;
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const nx = u * u * a.x + 2 * u * t * m.x + t * t * b.x;
    const ny = u * u * a.y + 2 * u * t * m.y + t * t * b.y;
    c.lineWidth = a.w + (b.w - a.w) * t;
    c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
    x = nx; y = ny;
  }
}

/* ---------- 펜 느낌 ---------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * 점을 더하며 굵기를 정한다.
 * 펜(애플펜슬·S펜 등)은 누르는 힘으로, 손가락·마우스는 누르는 힘을 알 수 없어
 * 긋는 속도로 정한다(천천히 = 굵게, 빠르게 = 가늘게).
 */
function addPoint(s, e) {
  const { x, y } = at(e);
  const t = e.timeStamp;
  const byPressure = e.pointerType === 'pen' && e.pressure > 0;
  const prev = s.points[s.points.length - 1];
  if (!prev) { s.points.push({ x, y, t, w: s.width * (byPressure ? 0.3 + 1.6 * e.pressure : 1) }); return; }
  const dist = Math.hypot(x - prev.x, y - prev.y);
  if (dist < 1) return; // 손떨림
  const speed = dist / Math.max(8, t - prev.t); // px/ms
  const k = byPressure ? 0.3 + 1.6 * e.pressure : clamp(1.8 - speed * 1.3, 0.35, 1.8);
  const follow = Math.min(0.6, dist / 16); // 굵기가 갑자기 튀지 않게
  s.points.push({ x, y, t, w: prev.w + (s.width * k - prev.w) * follow });
}

function redraw() {
  ctx.clearRect(0, 0, size.w, size.h);
  strokes.forEach((s) => drawStroke(ctx, s));
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  // 화면을 돌려도 서명이 잘리지 않게, 좁아진 만큼 줄인다.
  if (size.w && strokes.length) {
    const k = Math.min(1, w / size.w, h / size.h);
    if (k < 1) strokes.forEach((s) => { s.width *= k; s.points.forEach((p) => { p.x *= k; p.y *= k; p.w *= k; }); });
  }
  size = { w, h };
  const r = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * r);
  canvas.height = Math.round(h * r);
  ctx.setTransform(r, 0, 0, r, 0, 0);
  redraw();
}

const at = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left - canvas.clientLeft, y: e.clientY - b.top - canvas.clientTop }; };

canvas.addEventListener('pointerdown', (e) => {
  if (current || e.button > 0) return; // 두 번째 손가락과 오른쪽 클릭은 무시
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* 일부 브라우저 */ }
  current = { id: e.pointerId, color, width, points: [] };
  addPoint(current, e);
  strokes.push(current);
  redraw();
  update();
});
canvas.addEventListener('pointermove', (e) => {
  if (!current || e.pointerId !== current.id) return;
  const list = e.getCoalescedEvents?.() || [];
  (list.length ? list : [e]).forEach((ev) => addPoint(current, ev));
  redraw();
});
const end = (e) => { if (current && e.pointerId === current.id) current = null; };
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);

/* ---------- 도구 ---------- */
function update() {
  const empty = !strokes.length;
  $('hint').hidden = !empty;
  for (const id of ['undo', 'clear', 'share', 'copy', 'mail', 'save']) $(id).disabled = empty;
  $('result').hidden = true;
  say('');
}
function say(text) { $('msg').textContent = text; }

function pick(selector, button) {
  document.querySelectorAll(selector).forEach((b) => { b.classList.toggle('on', b === button); b.setAttribute('aria-pressed', String(b === button)); });
}
document.querySelectorAll('.color').forEach((b) => b.addEventListener('click', () => { color = b.dataset.color; pick('.color', b); }));
document.querySelectorAll('.width').forEach((b) => b.addEventListener('click', () => { width = +b.dataset.width; pick('.width', b); }));
$('undo').addEventListener('click', () => { strokes.pop(); current = null; redraw(); update(); });
$('clear').addEventListener('click', () => { strokes.length = 0; current = null; redraw(); update(); });
$('transparent').addEventListener('change', () => { $('result').hidden = true; });

/* ---------- 내보내기 ---------- */
/** 서명한 부분만 잘라 PNG(data URL)로 만든다. */
function toPng() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const p of s.points) {
    x0 = Math.min(x0, p.x - p.w); y0 = Math.min(y0, p.y - p.w);
    x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.w);
  }
  const pad = 12;
  const w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
  const k = Math.min(4, 1600 / Math.max(w, h));
  const out = document.createElement('canvas');
  out.width = Math.ceil(w * k); out.height = Math.ceil(h * k);
  const c = out.getContext('2d');
  if (!$('transparent').checked) { c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height); }
  c.setTransform(k, 0, 0, k, (pad - x0) * k, (pad - y0) * k);
  strokes.forEach((s) => drawStroke(c, s));
  return out.toDataURL('image/png');
}

// 공유·복사는 버튼을 누른 직후에만 허용되므로 파일을 기다림 없이 만든다.
function toFile(url = toPng()) {
  const bin = atob(url.split(',')[1]);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const name = `signature-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.png`;
  return new File([bytes], name, { type: 'image/png' });
}

/** 공유·복사가 안 되는 환경에서는 그림을 보여 주어 직접 저장하게 한다. */
function showResult(url) {
  $('resultImg').src = url;
  $('result').hidden = false;
  $('result').scrollIntoView({ block: 'nearest' });
}

const inKakao = /KAKAOTALK/i.test(navigator.userAgent);

async function share() {
  const url = toPng();
  const files = [toFile(url)];
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); say('공유 창에서 보냈습니다.'); }
    catch (e) { if (e.name !== 'AbortError') { say('공유하지 못했습니다. 아래 그림을 저장해서 보내 주세요.'); showResult(url); } }
    return;
  }
  say(inKakao ? '카카오톡 안에서는 공유가 막혀 있습니다. 오른쪽 아래 메뉴에서 “다른 브라우저로 열기”를 눌러 주세요.' : '이 브라우저는 파일 공유를 지원하지 않습니다. “이미지 복사”나 “파일 저장”을 사용하세요.');
  showResult(url);
}

async function copyImage(url) {
  if (!window.ClipboardItem || !navigator.clipboard?.write) return false;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toFile(url) })]); return true; }
  catch { return false; }
}

async function copy() {
  const url = toPng();
  if (await copyImage(url)) say('복사했습니다. 카카오톡 대화창이나 메일 본문에 붙여넣으세요.');
  else { say('이 브라우저에서는 이미지를 복사할 수 없습니다.'); showResult(url); }
}

function download(file = toFile()) {
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = href; a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

// 메일 주소(mailto)로는 파일을 첨부할 수 없어, 그림을 복사해 두고 붙여넣게 한다.
async function mail() {
  const url = toPng();
  const copied = await copyImage(url);
  if (!copied) download(toFile(url));
  const body = copied ? '(여기에 붙여넣기 하면 서명 그림이 들어갑니다.)' : '(방금 저장한 서명 파일을 첨부해 주세요.)';
  say(copied ? '서명을 복사했습니다. 메일 본문에 붙여넣으세요.' : '서명 파일을 저장했습니다. 메일에 첨부하세요.');
  location.href = `mailto:?subject=${encodeURIComponent('서명 보내드립니다')}&body=${encodeURIComponent(body)}`;
}

async function copyLink() {
  const link = location.origin + location.pathname;
  try { await navigator.clipboard.writeText(link); say('이 페이지 주소를 복사했습니다.'); }
  catch { say(link); }
}

$('share').addEventListener('click', share);
$('copy').addEventListener('click', copy);
$('mail').addEventListener('click', mail);
$('save').addEventListener('click', () => { download(); say('서명 파일을 저장했습니다.'); });
$('link').addEventListener('click', copyLink);

new ResizeObserver(resize).observe(canvas);

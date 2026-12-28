import QRCode from "qrcode";
import "./style.css";

const WIDTH = 390;
const HEIGHT = 844;
const LANES = [112, 195, 278] as const;
const PLAYER_Y = 666;
const DURATION = 38;
const palette = {
  ink: "#20223c", night: "#242749", roof: "#3d4263", roofLight: "#535978",
  gold: "#ffca67", coral: "#ff6b69", mint: "#8fe3c0", cream: "#fff2d5", lilac: "#c6c9dd",
};

type State = "title" | "running" | "paused" | "gameover" | "complete";
type Entity = { kind: "parcel" | "hazard"; lane: number; y: number; taken: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string };

const canvas = getElement<HTMLCanvasElement>("game");
const context = canvas.getContext("2d");
if (!context) throw new Error("Canvas rendering is not available in this browser.");
const ctx = context;

const ui = {
  hud: getElement<HTMLElement>("hud"), time: getElement<HTMLElement>("time"),
  parcelCount: getElement<HTMLElement>("parcel-count"), score: getElement<HTMLElement>("score"),
  title: getElement<HTMLElement>("title-overlay"), result: getElement<HTMLElement>("result-overlay"),
  pause: getElement<HTMLElement>("pause-shade"), resultTitle: getElement<HTMLElement>("result-title"),
  resultMessage: getElement<HTMLElement>("result-message"), resultScore: getElement<HTMLElement>("result-score"),
  resultParcels: getElement<HTMLElement>("result-parcels"), bestScore: getElement<HTMLElement>("best-score"),
};

let state: State = "title";
let lane = 1;
let playerX = LANES[1];
let elapsed = 0;
let score = 0;
let parcels = 0;
let spawnClock = 0;
let roofScroll = 0;
let entities: Entity[] = [];
let particles: Particle[] = [];
let pointerStart: { x: number; y: number } | null = null;
let bestScore = readBestScore();
let previousFrame = 0;
let audioContext: AudioContext | null = null;

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required game element: #${id}`);
  return element as T;
}

function fitCanvas(): void {
  const bounds = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(bounds.width * dpr);
  canvas.height = Math.round(bounds.height * dpr);
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  draw();
}

function frame(now: number): void {
  const delta = Math.min((now - (previousFrame || now)) / 1000, 0.04);
  previousFrame = now;
  if (state === "running") update(delta);
  draw();
  requestAnimationFrame(frame);
}

function update(delta: number): void {
  elapsed += delta;
  roofScroll = (roofScroll + delta * 185) % 180;
  playerX += (LANES[lane] - playerX) * Math.min(1, delta * 10);
  spawnClock -= delta;
  if (spawnClock <= 0) {
    spawnRow();
    spawnClock = Math.max(0.82, 1.35 - elapsed * 0.009);
  }

  const speed = 225 + Math.min(elapsed * 2, 100);
  for (let i = entities.length - 1; i >= 0; i--) {
    const item = entities[i];
    item.y += delta * speed;
    if (!item.taken && Math.abs(item.y - PLAYER_Y) < 39 && item.lane === lane) {
      if (item.kind === "parcel") {
        item.taken = true;
        parcels++;
        score += 100;
        burst(LANES[item.lane], item.y, palette.gold);
        playTone(680, 0.07, "sine");
      } else {
        endRun("A rooftop hazard caught you.", false);
        return;
      }
    }
    if (item.y > 920) entities.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
    particle.life -= delta;
    if (particle.life <= 0) particles.splice(i, 1);
  }
  if (elapsed >= DURATION) endRun("Delivery complete!", true);
  syncHud();
}

function spawnRow(): void {
  const hazardLane = Math.floor(Math.random() * 3);
  const parcelLane = (hazardLane + 1 + Math.floor(Math.random() * 2)) % 3;
  entities.push({ kind: "hazard", lane: hazardLane, y: 112, taken: false });
  entities.push({ kind: "parcel", lane: parcelLane, y: 112, taken: false });
}

function startRun(): void {
  state = "running";
  lane = 1;
  playerX = LANES[1];
  elapsed = 0;
  score = 0;
  parcels = 0;
  spawnClock = 0.55;
  roofScroll = 0;
  entities = [];
  particles = [];
  ui.title.hidden = true;
  ui.result.hidden = true;
  ui.pause.hidden = true;
  ui.hud.hidden = false;
  syncHud();
  playTone(460, 0.09, "triangle");
}

function endRun(message: string, complete: boolean): void {
  state = complete ? "complete" : "gameover";
  bestScore = Math.max(bestScore, score);
  saveBestScore(bestScore);
  ui.hud.hidden = true;
  ui.pause.hidden = true;
  ui.result.hidden = false;
  ui.resultTitle.textContent = complete ? "NICE WORK!" : "RUN OVER";
  ui.resultMessage.textContent = message;
  ui.resultScore.textContent = String(score).padStart(4, "0");
  ui.resultParcels.textContent = String(parcels).padStart(2, "0");
  ui.bestScore.textContent = String(bestScore).padStart(4, "0");
  playTone(complete ? 740 : 180, 0.2, complete ? "triangle" : "sawtooth");
}

function setPaused(paused: boolean): void {
  if (state !== "running" && state !== "paused") return;
  state = paused ? "paused" : "running";
  ui.pause.hidden = !paused;
  ui.hud.hidden = paused;
}

function moveLane(direction: number): void {
  if (state === "running") lane = Math.max(0, Math.min(2, lane + direction));
}

function syncHud(): void {
  ui.time.textContent = String(Math.max(0, Math.ceil(DURATION - elapsed))).padStart(2, "0");
  ui.parcelCount.textContent = `PARCELS  ${String(parcels).padStart(2, "0")}`;
  ui.score.textContent = `SCORE  ${String(score).padStart(4, "0")}`;
}

function draw(): void {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawWorld();
  if (state === "running" || state === "paused") drawCourier(playerX, PLAYER_Y);
}

function drawWorld(): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#393458");
  sky.addColorStop(0.45, "#bd7779");
  sky.addColorStop(1, "#f0a36c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#ffc77b";
  ctx.beginPath(); ctx.arc(327, 172, 67, 0, Math.PI * 2); ctx.fill();

  for (let i = 0; i < 10; i++) {
    const x = i * 45 - 8;
    const h = 102 + ((i * 41) % 118);
    ctx.fillStyle = i % 2 ? "#363451" : "#403a58";
    ctx.fillRect(x, 333 - h, 38, h);
    ctx.fillStyle = "rgba(255,205,151,.38)";
    for (let row = 0; row < Math.floor(h / 32); row++) {
      ctx.fillRect(x + 7, 232 - row * 29, 5, 8);
      ctx.fillRect(x + 23, 232 - row * 29, 5, 8);
    }
  }

  ctx.fillStyle = "#5a526e";
  ctx.beginPath(); ctx.moveTo(48, 292); ctx.lineTo(342, 292); ctx.lineTo(WIDTH, HEIGHT); ctx.lineTo(0, HEIGHT); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#68617e";
  ctx.beginPath(); ctx.moveTo(48, 292); ctx.lineTo(342, 292); ctx.lineTo(380, 365); ctx.lineTo(12, 365); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(238,218,206,.48)";
  ctx.lineWidth = 2;
  for (const x of [153, 237]) { ctx.beginPath(); ctx.moveTo(x, 310); ctx.lineTo(x, HEIGHT); ctx.stroke(); }
  for (let i = 0; i < 7; i++) {
    const y = 370 + ((i * 158 + roofScroll) % 690);
    ctx.strokeStyle = "rgba(220,216,230,.22)";
    ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(356, y); ctx.stroke();
  }
  drawRoofProps();
  for (const entity of entities) if (!entity.taken) {
    if (entity.kind === "parcel") drawParcel(LANES[entity.lane], entity.y);
    else drawHazard(LANES[entity.lane], entity.y);
  }
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life / 0.45);
    ctx.fillStyle = particle.color;
    ctx.beginPath(); ctx.arc(particle.x, particle.y, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRoofProps(): void {
  for (const x of [45, 318]) {
    ctx.fillStyle = "#81758b"; ctx.fillRect(x, 391, 28, 28);
    ctx.fillStyle = "#a18b91"; ctx.fillRect(x + 6, 383, 16, 9);
    ctx.fillStyle = "#e6a06f"; ctx.fillRect(x + 8, 399, 4, 5);
  }
  ctx.fillStyle = "#39374f"; ctx.fillRect(10, 475, 19, 74);
  ctx.fillStyle = "#e77a70"; ctx.fillRect(7, 468, 25, 9);
  ctx.fillStyle = "#39374f"; ctx.fillRect(358, 510, 20, 92);
  ctx.fillStyle = "#83b49f"; ctx.fillRect(354, 501, 28, 10);
}

function drawCourier(x: number, y: number): void {
  ctx.fillStyle = "rgba(27,25,43,.27)";
  ctx.beginPath(); ctx.ellipse(x, y + 28, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = palette.coral; roundedRect(x - 19, y - 12, 14, 29, 5);
  ctx.fillStyle = palette.mint; roundedRect(x - 13, y - 23, 27, 42, 9);
  ctx.fillStyle = palette.cream; ctx.beginPath(); ctx.arc(x, y - 31, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = palette.coral; roundedRect(x - 16, y - 42, 32, 8, 5);
  ctx.fillStyle = palette.ink; ctx.beginPath(); ctx.arc(x + 5, y - 32, 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = palette.ink; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x - 7, y + 13); ctx.lineTo(x - 14, y + 25); ctx.moveTo(x + 7, y + 13); ctx.lineTo(x + 14, y + 24); ctx.stroke();
}

function drawParcel(x: number, y: number): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin((elapsed + y) * 0.02) * 0.08);
  ctx.fillStyle = palette.gold; roundedRect(-14, -14, 28, 28, 4);
  ctx.fillStyle = palette.coral; ctx.fillRect(-2, -14, 4, 28);
  ctx.fillStyle = palette.cream; ctx.fillRect(-14, -2, 28, 3);
  ctx.restore();
}

function drawHazard(x: number, y: number): void {
  ctx.fillStyle = "#2c2e48"; roundedRect(x - 27, y - 15, 54, 31, 7);
  ctx.fillStyle = palette.coral; roundedRect(x - 22, y - 24, 44, 12, 5);
  ctx.strokeStyle = "#2c2e48"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 17, y + 13); ctx.lineTo(x - 22, y + 23); ctx.moveTo(x + 17, y + 13); ctx.lineTo(x + 22, y + 23); ctx.stroke();
  ctx.fillStyle = palette.gold; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
}

function roundedRect(x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath(); ctx.roundRect(x, y, width, height, radius); ctx.fill();
}

function burst(x: number, y: number, color: string): void {
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI * 2 * i) / 10;
    particles.push({ x, y, vx: Math.cos(angle) * (35 + Math.random() * 50), vy: Math.sin(angle) * (35 + Math.random() * 50), life: 0.45, color });
  }
}

function playTone(frequency: number, duration: number, type: OscillatorType): void {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.045, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  } catch { /* Audio is an optional enhancement; gameplay works without it. */ }
}

function readBestScore(): number {
  try { return Number(localStorage.getItem("pocket-panic-best") ?? 0) || 0; }
  catch { return 0; }
}

function saveBestScore(value: number): void {
  try { localStorage.setItem("pocket-panic-best", String(value)); }
  catch { /* Private browsing may block storage; the current run remains playable. */ }
}

function onPointerDown(event: PointerEvent): void {
  pointerStart = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
}

function onPointerUp(event: PointerEvent): void {
  if (!pointerStart) return;
  const dx = event.clientX - pointerStart.x;
  if (state === "running" && Math.abs(dx) > 25) moveLane(dx > 0 ? 1 : -1);
  else if (state === "paused") setPaused(false);
  pointerStart = null;
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", () => { pointerStart = null; });
getElement<HTMLButtonElement>("start-button").addEventListener("click", startRun);
getElement<HTMLButtonElement>("retry-button").addEventListener("click", startRun);
getElement<HTMLButtonElement>("pause-button").addEventListener("click", () => setPaused(true));
getElement<HTMLButtonElement>("resume-button").addEventListener("click", () => setPaused(false));
getElement<HTMLElement>("pause-shade").addEventListener("click", (event) => {
  if (event.target === ui.pause) setPaused(false);
});
window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") moveLane(-1);
  else if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") moveLane(1);
  else if (event.key === "Escape") setPaused(state !== "paused");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "running") setPaused(true);
});
window.addEventListener("resize", fitCanvas);

async function createShareQr(): Promise<void> {
  const qrCanvas = getElement<HTMLCanvasElement>("qr-code");
  const urlLabel = getElement<HTMLElement>("share-url");
  let url = window.location.href;
  if (import.meta.env.VITE_DEV_NETWORK_URL && ["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    const current = new URL(window.location.href);
    url = new URL(`${current.pathname}${current.search}${current.hash}`, import.meta.env.VITE_DEV_NETWORK_URL).href;
  }
  urlLabel.textContent = url.length > 35 ? `${url.slice(0, 32)}…` : url;
  try {
    await QRCode.toCanvas(qrCanvas, url, { width: 216, margin: 2, errorCorrectionLevel: "M", color: { dark: "#20223c", light: "#fffaf0" } });
  } catch {
    urlLabel.textContent = "QR unavailable — use the address bar link.";
  }
}

fitCanvas();
void createShareQr();
requestAnimationFrame(frame);

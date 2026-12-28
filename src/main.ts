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
type HazardKind = "vent" | "gap" | "banner" | "tank";
type Move = "jump" | "slide" | null;
type Entity = { kind: "parcel" | HazardKind; lane: number; y: number; taken: boolean };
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
  controls: getElement<HTMLElement>("action-controls"), jumpButton: getElement<HTMLButtonElement>("jump-button"),
  slideButton: getElement<HTMLButtonElement>("slide-button"),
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
let activeMove: Move = null;
let moveTime = 0;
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
  if (moveTime > 0) {
    moveTime = Math.max(0, moveTime - delta);
    if (moveTime === 0) activeMove = null;
  }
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
        const cleared = (item.kind === "gap" && activeMove === "jump") || (item.kind === "banner" && activeMove === "slide");
        if (cleared) {
          item.taken = true;
          score += 50;
          burst(LANES[item.lane], item.y, item.kind === "gap" ? palette.mint : palette.coral);
          playTone(item.kind === "gap" ? 840 : 540, 0.1, "triangle");
        } else {
          const reason = item.kind === "gap" ? "That gap needs a jump." : item.kind === "banner" ? "Slide under the low sign." : "Switch lanes to dodge the rooftop gear.";
          endRun(reason, false);
          return;
        }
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
  const hazards: HazardKind[] = ["vent", "gap", "banner", "tank"];
  entities.push({ kind: hazards[Math.floor(Math.random() * hazards.length)], lane: hazardLane, y: 112, taken: false });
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
  activeMove = null;
  moveTime = 0;
  ui.title.hidden = true;
  ui.result.hidden = true;
  ui.pause.hidden = true;
  ui.hud.hidden = false;
  ui.controls.hidden = false;
  ui.jumpButton.classList.remove("is-active");
  ui.slideButton.classList.remove("is-active");
  syncHud();
  playTone(460, 0.09, "triangle");
}

function endRun(message: string, complete: boolean): void {
  state = complete ? "complete" : "gameover";
  bestScore = Math.max(bestScore, score);
  saveBestScore(bestScore);
  ui.hud.hidden = true;
  ui.controls.hidden = true;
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
  ui.controls.hidden = paused;
}

function moveLane(direction: number): void {
  if (state === "running") lane = Math.max(0, Math.min(2, lane + direction));
}

function performMove(move: Exclude<Move, null>): void {
  if (state !== "running") return;
  activeMove = move;
  moveTime = move === "jump" ? 0.95 : 0.8;
  ui.jumpButton.classList.toggle("is-active", move === "jump");
  ui.slideButton.classList.toggle("is-active", move === "slide");
  if (move === "jump") playTone(520, 0.08, "triangle");
  else playTone(320, 0.08, "sine");
}

function syncHud(): void {
  ui.time.textContent = String(Math.max(0, Math.ceil(DURATION - elapsed))).padStart(2, "0");
  ui.parcelCount.textContent = `PARCELS  ${String(parcels).padStart(2, "0")}`;
  ui.score.textContent = `SCORE  ${String(score).padStart(4, "0")}`;
  ui.jumpButton.classList.toggle("is-active", activeMove === "jump");
  ui.slideButton.classList.toggle("is-active", activeMove === "slide");
}

function draw(): void {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawWorld();
  if (state === "running" || state === "paused") drawCourier(playerX, PLAYER_Y, activeMove, moveTime);
}

function drawWorld(): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#393458");
  sky.addColorStop(0.42, "#bd7779");
  sky.addColorStop(0.76, "#f0a36c");
  sky.addColorStop(1, "#a55b65");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = ctx.createRadialGradient(326, 170, 15, 326, 170, 175);
  glow.addColorStop(0, "rgba(255,211,145,.42)");
  glow.addColorStop(1, "rgba(255,183,135,0)");
  ctx.fillStyle = glow; ctx.fillRect(130, 0, 260, 365);
  ctx.fillStyle = "#ffc77b";
  ctx.beginPath(); ctx.arc(327, 172, 67, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,240,207,.12)";
  ctx.beginPath(); ctx.ellipse(327, 172, 91, 82, 0, 0, Math.PI * 2); ctx.fill();

  drawCloud(45 + Math.sin(elapsed * 0.08) * 18, 163, 0.82);
  drawCloud(250 - (elapsed * 3) % 470, 225, 0.56);

  for (let i = 0; i < 10; i++) {
    const x = i * 45 - 8;
    const h = 102 + ((i * 41) % 118);
    ctx.fillStyle = i % 2 ? "#363451" : "#403a58";
    ctx.fillRect(x, 333 - h, 38, h);
    ctx.fillStyle = "rgba(255,205,151,.34)";
    for (let row = 0; row < Math.floor(h / 27); row++) {
      for (let col = 0; col < 2; col++) {
        if ((i + row + col) % 4 !== 0) ctx.fillRect(x + 7 + col * 16, 232 - row * 25, 5, 8);
      }
    }
    ctx.fillStyle = "#51445f";
    ctx.fillRect(x - 2, 333 - h - 4, 42, 5);
  }

  const roof = ctx.createLinearGradient(0, 300, 0, HEIGHT);
  roof.addColorStop(0, "#625671"); roof.addColorStop(0.55, "#4b4968"); roof.addColorStop(1, "#343750");
  ctx.fillStyle = roof;
  ctx.beginPath(); ctx.moveTo(48, 292); ctx.lineTo(342, 292); ctx.lineTo(WIDTH, HEIGHT); ctx.lineTo(0, HEIGHT); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#827087";
  ctx.beginPath(); ctx.moveTo(48, 292); ctx.lineTo(342, 292); ctx.lineTo(380, 365); ctx.lineTo(12, 365); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,214,166,.34)";
  ctx.beginPath(); ctx.moveTo(48, 292); ctx.lineTo(342, 292); ctx.lineTo(350, 307); ctx.lineTo(40, 307); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(238,218,206,.35)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(48, 316); ctx.lineTo(0, HEIGHT); ctx.moveTo(342, 316); ctx.lineTo(WIDTH, HEIGHT); ctx.stroke();
  for (const x of [153, 237]) { ctx.beginPath(); ctx.moveTo(x, 310); ctx.lineTo(x, HEIGHT); ctx.stroke(); }
  for (let i = 0; i < 7; i++) {
    const y = 370 + ((i * 158 + roofScroll) % 690);
    ctx.strokeStyle = "rgba(220,216,230,.22)";
    ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(356, y); ctx.stroke();
  }
  drawRoofProps();
  for (const entity of entities) if (!entity.taken) {
    if (entity.kind === "parcel") drawParcel(LANES[entity.lane], entity.y);
    else drawHazard(LANES[entity.lane], entity.y, entity.kind);
  }
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life / 0.45);
    ctx.fillStyle = particle.color;
    ctx.beginPath(); ctx.arc(particle.x, particle.y, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCloud(x: number, y: number, scale: number): void {
  ctx.fillStyle = "rgba(255,220,198,.12)";
  ctx.beginPath();
  ctx.ellipse(x, y, 34 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 25 * scale, y - 4 * scale, 24 * scale, 10 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 48 * scale, y, 28 * scale, 7 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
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
  // Laundry line, antenna, and little rooftop windows add city life at the edges.
  ctx.strokeStyle = "rgba(35,34,57,.7)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(47, 451); ctx.lineTo(93, 459); ctx.stroke();
  ctx.fillStyle = "#f5c778"; ctx.fillRect(57, 453, 11, 17);
  ctx.fillStyle = "#f48b85"; ctx.fillRect(72, 456, 12, 13);
  ctx.strokeStyle = "#34334d"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(354, 447); ctx.lineTo(354, 414); ctx.lineTo(366, 414); ctx.moveTo(360, 414); ctx.lineTo(360, 403); ctx.stroke();
  ctx.fillStyle = "rgba(255,207,137,.65)";
  ctx.beginPath(); ctx.arc(360, 400, 3, 0, Math.PI * 2); ctx.fill();
}

function drawCourier(x: number, baseY: number, move: Move, timeLeft: number): void {
  const progress = move ? 1 - timeLeft / (move === "jump" ? 0.95 : 0.8) : 0;
  const jumpArc = move === "jump" ? Math.sin(Math.PI * progress) * 76 : 0;
  const y = baseY - jumpArc;
  const sliding = move === "slide";
  ctx.fillStyle = "rgba(27,25,43,.27)";
  ctx.globalAlpha = Math.max(0.25, 1 - jumpArc / 120);
  ctx.beginPath(); ctx.ellipse(x, baseY + 28, 24 + jumpArc * 0.09, 7 - jumpArc * 0.025, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  if (sliding) {
    ctx.translate(x + 4, baseY + 2); ctx.rotate(-0.2);
    ctx.fillStyle = palette.coral; roundedRect(-24, -5, 16, 18, 5);
    ctx.fillStyle = palette.mint; roundedRect(-12, -11, 36, 20, 8);
    ctx.fillStyle = palette.cream; ctx.beginPath(); ctx.arc(25, -12, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = palette.coral; roundedRect(14, -23, 24, 7, 4);
    ctx.fillStyle = palette.ink; ctx.beginPath(); ctx.arc(28, -13, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = palette.ink; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(-29, 12); ctx.moveTo(10, 8); ctx.lineTo(29, 12); ctx.stroke();
  } else {
    ctx.fillStyle = palette.coral; roundedRect(x - 19, y - 12, 14, 29, 5);
    ctx.fillStyle = palette.mint; roundedRect(x - 13, y - 23, 27, 42, 9);
    ctx.fillStyle = palette.cream; ctx.beginPath(); ctx.arc(x, y - 31, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = palette.coral; roundedRect(x - 16, y - 42, 32, 8, 5);
    ctx.fillStyle = palette.ink; ctx.beginPath(); ctx.arc(x + 5, y - 32, 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = palette.ink; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x - 7, y + 13); ctx.lineTo(x - 14, y + 25); ctx.moveTo(x + 7, y + 13); ctx.lineTo(x + 14, y + 24); ctx.stroke();
  }
  ctx.restore();
}

function drawParcel(x: number, y: number): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin((elapsed + y) * 0.02) * 0.08);
  ctx.fillStyle = palette.gold; roundedRect(-14, -14, 28, 28, 4);
  ctx.fillStyle = palette.coral; ctx.fillRect(-2, -14, 4, 28);
  ctx.fillStyle = palette.cream; ctx.fillRect(-14, -2, 28, 3);
  ctx.restore();
}

function drawHazard(x: number, y: number, kind: HazardKind): void {
  if (kind === "gap") {
    ctx.fillStyle = "#272a42";
    ctx.beginPath(); ctx.moveTo(x - 38, y - 16); ctx.lineTo(x + 38, y - 16); ctx.lineTo(x + 32, y + 28); ctx.lineTo(x - 32, y + 28); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = palette.gold; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 36, y - 18); ctx.lineTo(x - 31, y + 27); ctx.moveTo(x + 36, y - 18); ctx.lineTo(x + 31, y + 27); ctx.stroke();
    ctx.fillStyle = "rgba(255,107,105,.65)"; ctx.fillRect(x - 29, y + 8, 58, 3);
    ctx.fillStyle = palette.cream; ctx.font = "800 9px ui-rounded, sans-serif"; ctx.textAlign = "center"; ctx.fillText("JUMP", x, y - 25);
  } else if (kind === "banner") {
    ctx.strokeStyle = "#282a43"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 29, y - 37); ctx.lineTo(x - 29, y + 23); ctx.moveTo(x + 29, y - 37); ctx.lineTo(x + 29, y + 23); ctx.stroke();
    ctx.fillStyle = palette.coral; roundedRect(x - 36, y - 30, 72, 19, 6);
    ctx.fillStyle = palette.cream; ctx.font = "800 9px ui-rounded, sans-serif"; ctx.textAlign = "center"; ctx.fillText("DUCK!", x, y - 17);
  } else if (kind === "tank") {
    ctx.fillStyle = "#30324d"; roundedRect(x - 25, y - 20, 50, 39, 8);
    ctx.fillStyle = "#76b9c0"; ctx.beginPath(); ctx.ellipse(x, y - 19, 25, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#527c91"; ctx.fillRect(x - 25, y - 18, 50, 7);
    ctx.fillStyle = palette.gold; ctx.fillRect(x - 8, y - 5, 16, 4);
    ctx.strokeStyle = "#30324d"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 16, y + 18); ctx.lineTo(x - 19, y + 27); ctx.moveTo(x + 16, y + 18); ctx.lineTo(x + 19, y + 27); ctx.stroke();
  } else {
    ctx.fillStyle = "#30324d"; roundedRect(x - 29, y - 16, 58, 34, 8);
    ctx.fillStyle = "#484d6c"; roundedRect(x - 23, y - 28, 46, 15, 6);
    ctx.strokeStyle = "#24263f"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 13, y - 20); ctx.lineTo(x + 13, y - 20); ctx.moveTo(x, y - 27); ctx.lineTo(x, y - 13); ctx.stroke();
    ctx.fillStyle = palette.gold; ctx.beginPath(); ctx.arc(x, y + 3, 5, 0, Math.PI * 2); ctx.fill();
  }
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
  const dy = event.clientY - pointerStart.y;
  if (state === "running" && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 34) performMove(dy < 0 ? "jump" : "slide");
  else if (state === "running" && Math.abs(dx) > 25) moveLane(dx > 0 ? 1 : -1);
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
  else if (event.key === "ArrowUp" || event.key === " " || event.key.toLowerCase() === "w") performMove("jump");
  else if (event.key === "ArrowDown" || event.key === "Shift" || event.key.toLowerCase() === "s") performMove("slide");
  else if (event.key === "Escape") setPaused(state !== "paused");
});
ui.jumpButton.addEventListener("click", () => performMove("jump"));
ui.slideButton.addEventListener("click", () => performMove("slide"));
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

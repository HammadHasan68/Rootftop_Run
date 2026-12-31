import QRCode from "qrcode";
import "./style.css";

const WIDTH = 390;
const HEIGHT = 844;
const LANES = [112, 195, 278] as const;
const PLAYER_Y = 666;
const DURATION = 38;
const HAZARD_TYPES: HazardKind[] = ["vent", "gap", "banner", "tank"];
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
  musicButton: getElement<HTMLButtonElement>("music-button"), titleMusicButton: getElement<HTMLButtonElement>("title-music-button"),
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
let hazardBag: HazardKind[] = [];
let particles: Particle[] = [];
let pointerStart: { x: number; y: number } | null = null;
let activeMove: Move = null;
let moveTime = 0;
let bestScore = readBestScore();
let previousFrame = 0;
let audioContext: AudioContext | null = null;
let musicEnabled = readMusicSetting();
let musicTimer: number | null = null;
let musicBus: GainNode | null = null;
let musicNextTime = 0;
let musicStep = 0;
let hitFlash = 0;
let cameraTilt = 0;
let nearMissTime = 0;
const musicMelody = [659, 0, 784, 523, 988, 0, 784, 698, 659, 523, 587, 0, 784, 659, 523, 392];
const musicBass = [131, 0, 196, 0, 147, 0, 220, 0, 131, 0, 196, 0, 174, 0, 220, 0];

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
  hitFlash = Math.max(0, hitFlash - delta * 2.8);
  nearMissTime = Math.max(0, nearMissTime - delta);
  cameraTilt *= Math.max(0, 1 - delta * 4);
  if (state === "running") update(delta);
  draw();
  requestAnimationFrame(frame);
}

function update(delta: number): void {
  elapsed += delta;
  roofScroll = (roofScroll + delta * 185) % 180;
  playerX += (LANES[lane] - playerX) * Math.min(1, delta * 10);
  cameraTilt = (LANES[lane] - playerX) * 0.00022;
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
          nearMissTime = 0.34;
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
  if (hazardBag.length === 0) {
    hazardBag = [...HAZARD_TYPES];
    for (let i = hazardBag.length - 1; i > 0; i--) {
      const swapIndex = Math.floor(Math.random() * (i + 1));
      [hazardBag[i], hazardBag[swapIndex]] = [hazardBag[swapIndex], hazardBag[i]];
    }
  }
  entities.push({ kind: hazardBag.pop()!, lane: hazardLane, y: 112, taken: false });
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
  hazardBag = [];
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
  startMusic();
  playTone(460, 0.09, "triangle");
}

function endRun(message: string, complete: boolean): void {
  if (!complete) { hitFlash = 0.75; burst(playerX, PLAYER_Y - 12, palette.coral); }
  state = complete ? "complete" : "gameover";
  stopMusic();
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
  if (paused) stopMusic();
  else startMusic();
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
  ui.parcelCount.textContent = String(parcels).padStart(2, "0");
  ui.score.textContent = String(score).padStart(4, "0");
  ui.jumpButton.classList.toggle("is-active", activeMove === "jump");
  ui.slideButton.classList.toggle("is-active", activeMove === "slide");
}

function draw(): void {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawWorld();
  if (state === "running" || state === "paused" || (state === "gameover" && hitFlash > 0)) drawCourier(playerX, PLAYER_Y, state === "gameover" ? null : activeMove, moveTime, state === "gameover", nearMissTime > 0);
}

function drawWorld(): void {
  ctx.save();
  if (state === "running" || state === "paused") ctx.translate(Math.sin(elapsed * 1.7) * hitFlash * 5, 0);
  ctx.rotate(cameraTilt);
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  const dusk = Math.min(1, elapsed / DURATION);
  sky.addColorStop(0, dusk > .7 ? "#292d50" : "#393458");
  sky.addColorStop(0.42, dusk > .7 ? "#8f617b" : "#bd7779");
  sky.addColorStop(0.76, "#f0a36c");
  sky.addColorStop(1, "#a55b65");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = ctx.createRadialGradient(326, 170, 15, 326, 170, 175);
  glow.addColorStop(0, "rgba(255,211,145,.42)");
  glow.addColorStop(1, "rgba(255,183,135,0)");
  ctx.fillStyle = glow; ctx.fillRect(130, 0, 260, 365);
  ctx.fillStyle = dusk > .7 ? "#ffb278" : "#ffc77b";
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
  drawSkylineDetails();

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
  ctx.restore();
  if (hitFlash > 0) { ctx.fillStyle = `rgba(255,75,86,${hitFlash * .24})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
}

function drawSkylineDetails(): void {
  // Fixed silhouettes give the skyline an extra, low contrast parallax layer.
  const drift = (elapsed * 7) % 470;
  ctx.globalAlpha = .52;
  for (let i = 0; i < 4; i++) {
    const x = ((i * 143 - drift + 470) % 470) - 42;
    const y = 274 + (i % 2) * 16;
    ctx.fillStyle = i % 2 ? "#65516a" : "#574d68";
    ctx.fillRect(x, y - 30, 34, 30);
    ctx.fillStyle = "#d8a06f";
    ctx.beginPath(); ctx.arc(x + 17, y - 36, 5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#45425e"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 7, y - 30); ctx.lineTo(x + 7, y - 42); ctx.moveTo(x + 27, y - 30); ctx.lineTo(x + 27, y - 42); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {
    const x = ((i * 173 + elapsed * (10 + i * 2)) % 460) - 35;
    const y = 104 + (i % 2) * 44;
    ctx.strokeStyle = "rgba(55,48,69,.62)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.quadraticCurveTo(x, y - 5, x + 4, y); ctx.quadraticCurveTo(x + 8, y - 5, x + 13, y); ctx.stroke();
  }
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
  const wind = Math.sin(elapsed * 5);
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
  ctx.fillStyle = "#f5c778"; ctx.beginPath(); ctx.moveTo(57,453); ctx.lineTo(68,454 + wind * 3); ctx.lineTo(66,470); ctx.lineTo(58,468); ctx.fill();
  ctx.fillStyle = "#f48b85"; ctx.beginPath(); ctx.moveTo(72,456); ctx.lineTo(84,458 - wind * 3); ctx.lineTo(83,469); ctx.lineTo(73,469); ctx.fill();
  ctx.strokeStyle = "#34334d"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(354, 447); ctx.lineTo(354, 414); ctx.lineTo(366, 414); ctx.moveTo(360, 414); ctx.lineTo(360, 403); ctx.stroke();
  ctx.fillStyle = "rgba(255,207,137,.65)";
  ctx.beginPath(); ctx.arc(360, 400, 3, 0, Math.PI * 2); ctx.fill();
}

function drawCourier(x: number, baseY: number, move: Move, timeLeft: number, hit = false, nearMiss = false): void {
  const progress = move ? 1 - timeLeft / (move === "jump" ? 0.95 : 0.8) : 0;
  const jumpArc = move === "jump" ? Math.sin(Math.PI * progress) * 90 : 0;
  const stretch = move === "jump" ? 1 + Math.sin(Math.PI * progress) * .11 : 1;
  const run = Math.sin(elapsed * 15) * 7;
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
    ctx.save(); ctx.translate(x + (nearMiss ? 3 : 0), y); ctx.rotate(hit ? -.12 : nearMiss ? -.07 : 0); ctx.scale(1 / stretch, stretch);
    ctx.fillStyle = "#b94759"; roundedRect(-20, -18, 17, 34, 6);
    ctx.fillStyle = palette.coral; roundedRect(-18, -21, 17, 34, 6);
    ctx.fillStyle = "#f3b15c"; roundedRect(-14, -17, 8, 6, 2);
    ctx.fillStyle = palette.mint; roundedRect(-14, -27, 29, 43, 10);
    ctx.fillStyle = "#70c8aa"; roundedRect(-9, 7, 19, 7, 3);
    ctx.fillStyle = palette.cream; ctx.beginPath(); ctx.arc(1, -39, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e7ad86"; ctx.beginPath(); ctx.arc(-14, -37, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = palette.coral; roundedRect(-17, -53, 36, 10, 5);
    ctx.fillStyle = "#ff9a75"; roundedRect(-8, -53, 15, 4, 2);
    ctx.fillStyle = palette.ink; ctx.beginPath(); ctx.ellipse(7, -40, 2.8, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = palette.cream; ctx.beginPath(); ctx.arc(8, -41, .9, 0, Math.PI * 2); ctx.fill();
    if (hit) { ctx.strokeStyle = palette.cream; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, -44); ctx.lineTo(10, -38); ctx.moveTo(10, -44); ctx.lineTo(4, -38); ctx.stroke(); }
    else if (nearMiss) { ctx.strokeStyle = palette.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(7, -34, 3, .2, 2.8); ctx.stroke(); }
    ctx.strokeStyle = palette.ink; ctx.lineWidth = 5; ctx.lineCap = "round";
    const legSwing = move === "jump" ? -5 : run;
    ctx.beginPath(); ctx.moveTo(-7, 12); ctx.lineTo(-13 + legSwing, 27); ctx.lineTo(-18 + legSwing, 28); ctx.moveTo(7, 12); ctx.lineTo(13 - legSwing, 27); ctx.lineTo(18 - legSwing, 28); ctx.stroke();
    ctx.strokeStyle = "#e7ad86"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-11, -20); ctx.lineTo(-20 - run * .2, -9); ctx.moveTo(12, -19); ctx.lineTo(20 + run * .2, -11); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = palette.ink; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x - 7, y + 13); ctx.lineTo(x - 14, y + 25); ctx.moveTo(x + 7, y + 13); ctx.lineTo(x + 14, y + 24); ctx.stroke();
  }
  ctx.restore();
}

function drawParcel(x: number, y: number): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin((elapsed + y) * 0.02) * 0.08);
  ctx.globalAlpha = .24; ctx.fillStyle = palette.gold; ctx.beginPath(); ctx.arc(0, 0, 25 + Math.sin(elapsed * 5 + y) * 2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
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
    ctx.fillStyle = "#b67b61"; ctx.fillRect(x - 23, y - 10, 46, 3);
    ctx.fillStyle = "#b67b61"; ctx.fillRect(x - 23, y + 8, 46, 3);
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

function readMusicSetting(): boolean {
  try { return localStorage.getItem("pocket-panic-music") !== "off"; }
  catch { return true; }
}

function saveMusicSetting(): void {
  try { localStorage.setItem("pocket-panic-music", musicEnabled ? "on" : "off"); }
  catch { /* Audio preference is still honored for this page when storage is blocked. */ }
}

function syncMusicButtons(): void {
  for (const button of [ui.musicButton, ui.titleMusicButton]) {
    button.classList.toggle("is-muted", !musicEnabled);
    button.setAttribute("aria-pressed", String(musicEnabled));
    button.setAttribute("aria-label", musicEnabled ? "Mute background music" : "Play background music");
    button.querySelector("span")!.textContent = musicEnabled ? "♫" : "×";
  }
}

function toggleMusic(): void {
  musicEnabled = !musicEnabled;
  saveMusicSetting();
  syncMusicButtons();
  if (!musicEnabled) stopMusic();
  else if (state === "running") startMusic();
}

function startMusic(): void {
  if (!musicEnabled || musicTimer !== null) return;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume();
    musicBus = audioContext.createGain();
    musicBus.gain.value = 0.15;
    musicBus.connect(audioContext.destination);
    musicNextTime = audioContext.currentTime + 0.06;
    musicStep = 0;
    musicTimer = window.setInterval(() => {
      if (!audioContext || !musicBus) return;
      const stepLength = 0.205;
      while (musicNextTime < audioContext.currentTime + 0.18) {
        const step = musicStep % musicMelody.length;
        const melodyNote = musicMelody[step];
        if (melodyNote > 0) scheduleMusicNote(melodyNote, musicNextTime, 0.13, 0.16, "triangle");
        if (musicBass[step] > 0) scheduleMusicNote(musicBass[step], musicNextTime, 0.1, 0.24, "sine");
        if (step === 0 || step === 8) scheduleMusicNote(94, musicNextTime, 0.055, 0.08, "sine", 62);
        if (step === 4 || step === 12) scheduleMusicNote(1240, musicNextTime, 0.025, 0.035, "square", 720);
        musicNextTime += stepLength;
        musicStep++;
      }
    }, 70);
  } catch { /* The run stays playable when browser audio is unavailable. */ }
}

function scheduleMusicNote(frequency: number, at: number, volume: number, duration: number, wave: OscillatorType, endFrequency?: number): void {
  if (!audioContext || !musicBus) return;
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency, at);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, at + duration);
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  oscillator.connect(envelope).connect(musicBus);
  oscillator.start(at);
  oscillator.stop(at + duration + 0.02);
}

function stopMusic(): void {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  if (musicBus && audioContext) {
    const bus = musicBus;
    musicBus = null;
    try {
      bus.gain.setTargetAtTime(0, audioContext.currentTime, 0.035);
      window.setTimeout(() => bus.disconnect(), 160);
    } catch { bus.disconnect(); }
  }
  musicStep = 0;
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
ui.musicButton.addEventListener("click", toggleMusic);
ui.titleMusicButton.addEventListener("click", toggleMusic);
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
  const qrImage = getElement<HTMLImageElement>("qr-code");
  const urlLabel = getElement<HTMLElement>("share-url");
  let url = window.location.href;
  if (import.meta.env.VITE_DEV_NETWORK_URL && ["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    const current = new URL(window.location.href);
    url = new URL(`${current.pathname}${current.search}${current.hash}`, import.meta.env.VITE_DEV_NETWORK_URL).href;
  }
  urlLabel.textContent = url.length > 35 ? `${url.slice(0, 32)}…` : url;
  try {
    qrImage.src = await QRCode.toDataURL(url, { width: 512, margin: 4, errorCorrectionLevel: "H", color: { dark: "#20223c", light: "#fffaf0" } });
  } catch {
    urlLabel.textContent = "QR unavailable — use the address bar link.";
  }
}

fitCanvas();
syncMusicButtons();
void createShareQr();
requestAnimationFrame(frame);

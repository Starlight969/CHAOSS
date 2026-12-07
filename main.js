const GAME_WIDTH = 960;
const GAME_HEIGHT = 720;
const ROUND_DURATION_SECONDS = 60;

const ARENA = {
  x: 58,
  y: 96,
  width: 844,
  height: 558
};

const COLOURS = {
  background: "#08090d",
  backgroundSecondary: "#10111a",
  purple: "#8b5cf6",
  cyan: "#22d3ee",
  danger: "#ff416c",
  text: "#f5f5f7",
  muted: "#85869a",
  grid: "#1b1d2a"
};

const MUTATIONS = [
  {
    id: "inverted-universe",
    name: "INVERTED UNIVERSE",
    description: "Movement controls are reversed.",
    duration: 8500,
    warning: 1800
  },
  {
    id: "ice-age",
    name: "ICE AGE",
    description: "Friction collapses. Sliding increases.",
    duration: 9500,
    warning: 1800
  },
  {
    id: "magnetic-repulsion",
    name: "MAGNETIC REPULSION",
    description: "Hazards push the core away unpredictably.",
    duration: 8500,
    warning: 1800
  },
  {
    id: "screen-pulse",
    name: "GLITCH VISION",
    description: "The arena pulses and visibility drops.",
    duration: 7500,
    warning: 1800
  },
  {
    id: "sudden-speed-burst",
    name: "SUDDEN SPEED BURST",
    description: "Movement speed spikes.",
    duration: 6500,
    warning: 1500
  }
];

const elements = {
  menu: document.querySelector("#menu"),
  howToPlay: document.querySelector("#howToPlay"),
  gameWrap: document.querySelector("#gameWrap"),
  results: document.querySelector("#results"),
  startButton: document.querySelector("#startButton"),
  howButton: document.querySelector("#howButton"),
  closeHowButton: document.querySelector("#closeHowButton"),
  retryButton: document.querySelector("#retryButton"),
  menuButton: document.querySelector("#menuButton"),
  pauseButton: document.querySelector("#pauseButton"),
  canvas: document.querySelector("#gameCanvas"),
  timer: document.querySelector("#timer"),
  score: document.querySelector("#score"),
  integrity: document.querySelector("#integrity"),
  mutationLabel: document.querySelector("#mutationLabel"),
  mutationWarning: document.querySelector("#mutationWarning"),
  warningName: document.querySelector("#warningName"),
  warningDescription: document.querySelector("#warningDescription"),
  bestScore: document.querySelector("#bestScore"),
  bestTime: document.querySelector("#bestTime"),
  lastMutation: document.querySelector("#lastMutation"),
  finalScore: document.querySelector("#finalScore"),
  finalTime: document.querySelector("#finalTime"),
  finalMutations: document.querySelector("#finalMutations"),
  finalCollisions: document.querySelector("#finalCollisions"),
  resultTitle: document.querySelector("#resultTitle"),
  resultEyebrow: document.querySelector("#resultEyebrow")
};

const context = elements.canvas.getContext("2d");

const storage = {
  get() {
    try {
      return JSON.parse(localStorage.getItem("chaos-protocol:prototype")) ?? {
        bestScore: 0,
        bestTime: 0,
        lastMutation: "NONE"
      };
    } catch {
      return {
        bestScore: 0,
        bestTime: 0,
        lastMutation: "NONE"
      };
    }
  },

  set(data) {
    try {
      localStorage.setItem("chaos-protocol:prototype", JSON.stringify(data));
    } catch {
      // Local storage can be unavailable in strict browser modes.
    }
  }
};

const input = {
  keys: new Set(),
  pointerActive: false,
  pointerX: 0,
  pointerY: 0
};

let state = createInitialState();
let animationId = 0;
let lastFrameTime = performance.now();

function createInitialState() {
  return {
    screen: "menu",
    running: false,
    paused: false,
    completed: false,
    elapsedMs: 0,
    score: 0,
    collisions: 0,
    mutationsCleared: 0,
    nextMutationAt: 5200,
    warning: null,
    activeMutation: null,
    mutationEndsAt: 0,
    invulnerableUntil: 0,
    cameraShakeUntil: 0,
    player: {
      x: ARENA.x + ARENA.width / 2,
      y: ARENA.y + ARENA.height / 2,
      vx: 0,
      vy: 0,
      radius: 18,
      integrity: 3
    },
    hazards: createHazards(),
    particles: []
  };
}

function createHazards() {
  return [
    { x: 170, y: 190, width: 72, height: 26, vx: 94, vy: 0 },
    { x: 640, y: 210, width: 30, height: 92, vx: -70, vy: 0 },
    { x: 250, y: 555, width: 120, height: 24, vx: 120, vy: 0 },
    { x: 710, y: 522, width: 26, height: 112, vx: -86, vy: 0 },
    { x: 450, y: 350, width: 34, height: 34, vx: 70, vy: 88 }
  ];
}

function showOnly(screen) {
  for (const element of [
    elements.menu,
    elements.howToPlay,
    elements.gameWrap,
    elements.results
  ]) {
    element.classList.add("hidden");
  }

  screen.classList.remove("hidden");
}

function updateMenuStats() {
  const data = storage.get();

  elements.bestScore.textContent = String(data.bestScore ?? 0).padStart(6, "0");
  elements.bestTime.textContent = `${Number(data.bestTime ?? 0).toFixed(1)}s`;
  elements.lastMutation.textContent = data.lastMutation ?? "NONE";
}

function startGame() {
  state = createInitialState();
  state.screen = "game";
  state.running = true;
  state.paused = false;
  lastFrameTime = performance.now();

  showOnly(elements.gameWrap);
  updateHud();

  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(loop);
}

function endGame(completed) {
  state.running = false;
  state.completed = completed;

  const survivedSeconds = state.elapsedMs / 1000;
  const finalScore = Math.max(0, Math.round(state.score));

  const current = storage.get();

  storage.set({
    bestScore: Math.max(current.bestScore ?? 0, finalScore),
    bestTime: Math.max(current.bestTime ?? 0, survivedSeconds),
    lastMutation: state.activeMutation?.name ?? current.lastMutation ?? "NONE"
  });

  elements.resultTitle.textContent = completed ? "PROTOCOL COMPLETE" : "PROTOCOL FAILED";
  elements.resultEyebrow.textContent = completed ? "SURVIVAL CONFIRMED" : "INTEGRITY LOST";
  elements.finalScore.textContent = String(finalScore).padStart(6, "0");
  elements.finalTime.textContent = `${survivedSeconds.toFixed(1)}s`;
  elements.finalMutations.textContent = String(state.mutationsCleared);
  elements.finalCollisions.textContent = String(state.collisions);

  updateMenuStats();
  showOnly(elements.results);
}

function loop(now) {
  const delta = Math.min(100, now - lastFrameTime);
  lastFrameTime = now;

  if (state.running && !state.paused) {
    update(delta);
  }

  render();

  if (state.running) {
    animationId = requestAnimationFrame(loop);
  }
}

function update(delta) {
  state.elapsedMs += delta;

  const remaining = Math.max(0, ROUND_DURATION_SECONDS * 1000 - state.elapsedMs);

  state.score += (delta / 1000) * 100;

  updateMutationSchedule(delta);
  updatePlayer(delta);
  updateHazards(delta);
  updateParticles(delta);
  checkCollisions();

  if (remaining <= 0) {
    state.score += 1000 + state.mutationsCleared * 250;
    endGame(true);
  }

  updateHud();
}

function updateMutationSchedule() {
  if (!state.warning && !state.activeMutation && state.elapsedMs >= state.nextMutationAt) {
    const mutation = MUTATIONS[Math.floor(Math.random() * MUTATIONS.length)];

    state.warning = {
      mutation,
      activatesAt: state.elapsedMs + mutation.warning
    };

    elements.warningName.textContent = mutation.name;
    elements.warningDescription.textContent = mutation.description;
    elements.mutationWarning.classList.remove("hidden");
  }

  if (state.warning && state.elapsedMs >= state.warning.activatesAt) {
    activateMutation(state.warning.mutation);
    state.warning = null;
    elements.mutationWarning.classList.add("hidden");
  }

  if (state.activeMutation && state.elapsedMs >= state.mutationEndsAt) {
    state.mutationsCleared += 1;
    state.score += 250;
    state.activeMutation = null;
    state.mutationEndsAt = 0;
    state.nextMutationAt = state.elapsedMs + randomBetween(4300, 7200);
  }
}

function activateMutation(mutation) {
  state.activeMutation = mutation;
  state.mutationEndsAt = state.elapsedMs + mutation.duration;
  state.cameraShakeUntil = state.elapsedMs + 260;
}

function updatePlayer(delta) {
  const player = state.player;
  const seconds = delta / 1000;

  const mutationId = state.activeMutation?.id;

  let ax = 0;
  let ay = 0;

  if (input.keys.has("KeyW") || input.keys.has("ArrowUp")) ay -= 1;
  if (input.keys.has("KeyS") || input.keys.has("ArrowDown")) ay += 1;
  if (input.keys.has("KeyA") || input.keys.has("ArrowLeft")) ax -= 1;
  if (input.keys.has("KeyD") || input.keys.has("ArrowRight")) ax += 1;

  if (input.pointerActive) {
    const dx = input.pointerX - player.x;
    const dy = input.pointerY - player.y;
    const distance = Math.hypot(dx, dy);

    if (distance > 12) {
      ax += dx / distance;
      ay += dy / distance;
    } else {
      input.pointerActive = false;
    }
  }

  if (mutationId === "inverted-universe") {
    ax *= -1;
    ay *= -1;
  }

  const magnitude = Math.hypot(ax, ay);

  if (magnitude > 1) {
    ax /= magnitude;
    ay /= magnitude;
  }

  const acceleration =
    mutationId === "sudden-speed-burst"
      ? 1650
      : mutationId === "ice-age"
        ? 760
        : 1120;

  const maxSpeed =
    mutationId === "sudden-speed-burst"
      ? 470
      : mutationId === "ice-age"
        ? 380
        : 315;

  const drag =
    mutationId === "ice-age"
      ? 0.985
      : 0.87;

  player.vx += ax * acceleration * seconds;
  player.vy += ay * acceleration * seconds;

  player.vx *= Math.pow(drag, delta / 16.6667);
  player.vy *= Math.pow(drag, delta / 16.6667);

  const speed = Math.hypot(player.vx, player.vy);

  if (speed > maxSpeed) {
    player.vx = (player.vx / speed) * maxSpeed;
    player.vy = (player.vy / speed) * maxSpeed;
  }

  if (mutationId === "magnetic-repulsion") {
    for (const hazard of state.hazards) {
      const hx = hazard.x + hazard.width / 2;
      const hy = hazard.y + hazard.height / 2;
      const dx = player.x - hx;
      const dy = player.y - hy;
      const distance = Math.max(1, Math.hypot(dx, dy));

      if (distance < 170) {
        const force = (1 - distance / 170) * 360;
        player.vx += (dx / distance) * force * seconds;
        player.vy += (dy / distance) * force * seconds;
      }
    }
  }

  player.x += player.vx * seconds;
  player.y += player.vy * seconds;

  const padding = player.radius + 6;

  if (player.x < ARENA.x + padding) {
    player.x = ARENA.x + padding;
    player.vx *= -0.18;
  }

  if (player.x > ARENA.x + ARENA.width - padding) {
    player.x = ARENA.x + ARENA.width - padding;
    player.vx *= -0.18;
  }

  if (player.y < ARENA.y + padding) {
    player.y = ARENA.y + padding;
    player.vy *= -0.18;
  }

  if (player.y > ARENA.y + ARENA.height - padding) {
    player.y = ARENA.y + ARENA.height - padding;
    player.vy *= -0.18;
  }

  if (Math.hypot(player.vx, player.vy) > 90) {
    state.particles.push({
      x: player.x,
      y: player.y,
      life: 360,
      maxLife: 360,
      radius: randomBetween(2, 5)
    });
  }
}

function updateHazards(delta) {
  const seconds = delta / 1000;
  const speedMultiplier = state.activeMutation?.id === "sudden-speed-burst" ? 1.35 : 1;

  for (const hazard of state.hazards) {
    hazard.x += hazard.vx * seconds * speedMultiplier;
    hazard.y += hazard.vy * seconds * speedMultiplier;

    if (hazard.x < ARENA.x + 10 || hazard.x + hazard.width > ARENA.x + ARENA.width - 10) {
      hazard.vx *= -1;
      hazard.x = clamp(hazard.x, ARENA.x + 10, ARENA.x + ARENA.width - hazard.width - 10);
    }

    if (hazard.y < ARENA.y + 10 || hazard.y + hazard.height > ARENA.y + ARENA.height - 10) {
      hazard.vy *= -1;
      hazard.y = clamp(hazard.y, ARENA.y + 10, ARENA.y + ARENA.height - hazard.height - 10);
    }
  }
}

function updateParticles(delta) {
  for (const particle of state.particles) {
    particle.life -= delta;
  }

  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function checkCollisions() {
  if (state.elapsedMs < state.invulnerableUntil) {
    return;
  }

  const player = state.player;

  for (const hazard of state.hazards) {
    if (circleRectOverlap(player.x, player.y, player.radius, hazard)) {
      player.integrity -= 1;
      state.collisions += 1;
      state.score = Math.max(0, state.score - 125);
      state.invulnerableUntil = state.elapsedMs + 1050;
      state.cameraShakeUntil = state.elapsedMs + 220;

      const dx = player.x - (hazard.x + hazard.width / 2);
      const dy = player.y - (hazard.y + hazard.height / 2);
      const distance = Math.max(1, Math.hypot(dx, dy));

      player.vx += (dx / distance) * 420;
      player.vy += (dy / distance) * 420;

      if (player.integrity <= 0) {
        endGame(false);
      }

      return;
    }
  }
}

function render() {
  context.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  context.save();

  if (state.cameraShakeUntil > state.elapsedMs) {
    const strength = 6;
    context.translate(
      randomBetween(-strength, strength),
      randomBetween(-strength, strength)
    );
  }

  drawBackground();
  drawArena();
  drawHazards();
  drawParticles();
  drawPlayer();
  drawMutationOverlay();

  context.restore();
}

function drawBackground() {
  context.fillStyle = COLOURS.background;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  context.strokeStyle = "rgba(27, 29, 42, 0.58)";
  context.lineWidth = 1;

  for (let x = 0; x < GAME_WIDTH; x += 40) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, GAME_HEIGHT);
    context.stroke();
  }

  for (let y = 0; y < GAME_HEIGHT; y += 40) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(GAME_WIDTH, y);
    context.stroke();
  }
}

function drawArena() {
  context.fillStyle = "rgba(16, 17, 26, 0.78)";
  context.fillRect(ARENA.x, ARENA.y, ARENA.width, ARENA.height);

  context.strokeStyle = COLOURS.purple;
  context.lineWidth = 2;
  context.strokeRect(ARENA.x, ARENA.y, ARENA.width, ARENA.height);

  context.strokeStyle = "rgba(34, 211, 238, 0.24)";
  context.lineWidth = 1;
  context.strokeRect(ARENA.x + 8, ARENA.y + 8, ARENA.width - 16, ARENA.height - 16);
}

function drawHazards() {
  for (const hazard of state.hazards) {
    context.fillStyle = "rgba(255, 65, 108, 0.82)";
    context.shadowColor = COLOURS.danger;
    context.shadowBlur = 16;
    context.fillRect(hazard.x, hazard.y, hazard.width, hazard.height);
    context.shadowBlur = 0;

    context.strokeStyle = "rgba(255, 255, 255, 0.24)";
    context.strokeRect(hazard.x, hazard.y, hazard.width, hazard.height);
  }
}

function drawParticles() {
  for (const particle of state.particles) {
    const alpha = particle.life / particle.maxLife;

    context.fillStyle = `rgba(34, 211, 238, ${alpha * 0.38})`;
    context.beginPath();
    context.arc(particle.x, particle.y, particle.radius * alpha, 0, Math.PI * 2);
    context.fill();
  }
}

function drawPlayer() {
  const player = state.player;
  const invulnerable = state.elapsedMs < state.invulnerableUntil;

  context.save();

  if (invulnerable && Math.floor(state.elapsedMs / 90) % 2 === 0) {
    context.globalAlpha = 0.42;
  }

  context.shadowColor = COLOURS.cyan;
  context.shadowBlur = 26;

  context.fillStyle = COLOURS.cyan;
  context.beginPath();
  context.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 0;
  context.strokeStyle = COLOURS.text;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(player.x, player.y, player.radius + 6, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = COLOURS.background;
  context.beginPath();
  context.arc(player.x + 5, player.y + 5, 5, 0, Math.PI * 2);
  context.fill();

  context.restore();
}

function drawMutationOverlay() {
  if (state.activeMutation?.id !== "screen-pulse") {
    return;
  }

  const pulse = 0.12 + Math.sin(state.elapsedMs / 90) * 0.05;

  context.fillStyle = `rgba(139, 92, 246, ${pulse})`;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  context.strokeStyle = "rgba(255, 255, 255, 0.12)";
  context.lineWidth = 2;

  for (let y = 0; y < GAME_HEIGHT; y += 12) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(GAME_WIDTH, y);
    context.stroke();
  }
}

function updateHud() {
  const remaining = Math.max(0, ROUND_DURATION_SECONDS - state.elapsedMs / 1000);

  elements.timer.textContent = remaining.toFixed(1);
  elements.score.textContent = String(Math.max(0, Math.round(state.score))).padStart(6, "0");
  elements.integrity.textContent = String(Math.max(0, state.player.integrity));
  elements.mutationLabel.textContent = state.paused
    ? "PAUSED"
    : state.warning
      ? "WARNING"
      : state.activeMutation
        ? state.activeMutation.name
        : "STABLE";
}

function circleRectOverlap(cx, cy, radius, rect) {
  const closestX = clamp(cx, rect.x, rect.x + rect.width);
  const closestY = clamp(cy, rect.y, rect.y + rect.height);
  const dx = cx - closestX;
  const dy = cy - closestY;

  return dx * dx + dy * dy <= radius * radius;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function getCanvasPoint(event) {
  const rect = elements.canvas.getBoundingClientRect();

  return {
    x: ((event.clientX - rect.left) / rect.width) * GAME_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * GAME_HEIGHT
  };
}

window.addEventListener("keydown", (event) => {
  input.keys.add(event.code);

  if ((event.code === "KeyP" || event.code === "Escape") && state.screen === "game") {
    state.paused = !state.paused;
    updateHud();

    if (state.paused) {
      elements.pauseButton.textContent = "RESUME";
    } else {
      elements.pauseButton.textContent = "PAUSE";
      lastFrameTime = performance.now();
    }
  }
});

window.addEventListener("keyup", (event) => {
  input.keys.delete(event.code);
});

elements.canvas.addEventListener("pointerdown", (event) => {
  const point = getCanvasPoint(event);

  input.pointerActive = true;
  input.pointerX = clamp(point.x, ARENA.x + 24, ARENA.x + ARENA.width - 24);
  input.pointerY = clamp(point.y, ARENA.y + 24, ARENA.y + ARENA.height - 24);
});

elements.canvas.addEventListener("pointermove", (event) => {
  if (!event.buttons) {
    return;
  }

  const point = getCanvasPoint(event);

  input.pointerActive = true;
  input.pointerX = clamp(point.x, ARENA.x + 24, ARENA.x + ARENA.width - 24);
  input.pointerY = clamp(point.y, ARENA.y + 24, ARENA.y + ARENA.height - 24);
});

elements.startButton.addEventListener("click", startGame);
elements.retryButton.addEventListener("click", startGame);

elements.menuButton.addEventListener("click", () => {
  state.running = false;
  updateMenuStats();
  showOnly(elements.menu);
});

elements.howButton.addEventListener("click", () => {
  showOnly(elements.howToPlay);
});

elements.closeHowButton.addEventListener("click", () => {
  showOnly(elements.menu);
});

elements.pauseButton.addEventListener("click", () => {
  if (state.screen !== "game") {
    return;
  }

  state.paused = !state.paused;
  elements.pauseButton.textContent = state.paused ? "RESUME" : "PAUSE";
  updateHud();

  if (!state.paused) {
    lastFrameTime = performance.now();
  }
});

updateMenuStats();
showOnly(elements.menu);
render();

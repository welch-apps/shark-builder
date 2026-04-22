const bgCanvas = document.getElementById("bgCanvas");
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const gl = bgCanvas.getContext("webgl", { alpha: false, antialias: true, premultipliedAlpha: false });

const ui = {
  levelNumber: document.getElementById("levelNumber"),
  levelName: document.getElementById("levelName"),
  lessonTitle: document.getElementById("lessonTitle"),
  lessonText: document.getElementById("lessonText"),
  restartButton: document.getElementById("restartButton"),
  endBanner: document.getElementById("endBanner"),
  endTitle: document.getElementById("endTitle"),
  endMessage: document.getElementById("endMessage"),
  playAgainButton: document.getElementById("playAgainButton"),
  badges: Array.from(document.querySelectorAll(".badge"))
};

const design = { width: 1280, height: 720 };

const choiceGroups = {
  body: [
    { key: "streamlined", label: "Streamlined", desc: "High speed", bonus: { speed: 80, turn: 0.2, sense: 0, strike: 0 } },
    { key: "strong", label: "Strong", desc: "Quick turning", bonus: { speed: 30, turn: 0.8, sense: 0, strike: 8 } },
    { key: "wide", label: "Wide", desc: "Big reach", bonus: { speed: 10, turn: 0.3, sense: 12, strike: 18 } }
  ],
  snout: [
    { key: "pointed", label: "Pointed Snout", desc: "Fast pursuit", bonus: { speed: 24, turn: 0.1, sense: 0, strike: 4 } },
    { key: "broad", label: "Broad Snout", desc: "Steady tracking", bonus: { speed: 6, turn: 0.25, sense: 18, strike: 10 } },
    { key: "hammer", label: "Hammer Head", desc: "Strong sensing", bonus: { speed: 10, turn: 0.3, sense: 34, strike: 6 } }
  ],
  tail: [
    { key: "sprint", label: "Sprint Tail", desc: "Top speed", bonus: { speed: 60, turn: 0.1, sense: 0, strike: 0 } },
    { key: "power", label: "Power Tail", desc: "Sharp turns", bonus: { speed: 24, turn: 0.65, sense: 0, strike: 8 } },
    { key: "cruise", label: "Cruise Tail", desc: "Smooth control", bonus: { speed: 30, turn: 0.35, sense: 8, strike: 4 } }
  ],
  habitat: [
    { key: "reef", label: "Reef", desc: "Agile hunter", bonus: { speed: 0, turn: 0.45, sense: 10, strike: 6 } },
    { key: "open", label: "Open Ocean", desc: "Long chase", bonus: { speed: 40, turn: 0.05, sense: 8, strike: 0 } },
    { key: "kelp", label: "Kelp Forest", desc: "Hidden prey", bonus: { speed: 8, turn: 0.25, sense: 24, strike: 10 } }
  ]
};

const fishTemplates = [
  { type: "minnow", label: "Minnow", color: "#ffd766", points: 10, speed: 78, flee: 95, need: { speed: 120, turn: 2.5, sense: 90, strike: 40 } },
  { type: "reef", label: "Reef Fish", color: "#ff9d72", points: 20, speed: 96, flee: 120, need: { speed: 150, turn: 3.2, sense: 100, strike: 48 } },
  { type: "squid", label: "Squid", color: "#d6b6ff", points: 30, speed: 120, flee: 140, need: { speed: 185, turn: 3.8, sense: 120, strike: 52 } },
  { type: "silver", label: "Silver Flash", color: "#dff7ff", points: 45, speed: 150, flee: 155, need: { speed: 220, turn: 4.1, sense: 110, strike: 46 } }
];

const game = {
  phase: "design",
  selections: { body: null, snout: null, tail: null, habitat: null },
  stats: { speed: 120, turn: 2.2, sense: 80, strike: 34 },
  cards: [],
  shark: { x: 930, y: 280, tx: 930, ty: 280, angle: Math.PI, bob: 0 },
  huntShark: { x: 220, y: 380, tx: 220, ty: 380, angle: 0, bob: 0 },
  fish: [],
  score: 0,
  timer: 45,
  spawnTimer: 0,
  pointer: { x: 220, y: 380 },
  bestCatch: null
};

let lastTime = performance.now();
let webgl = null;

if (gl) {
  webgl = initWebGL(gl);
}

function buildCards() {
  const rows = [
    ["body", 116],
    ["snout", 246],
    ["tail", 376],
    ["habitat", 506]
  ];
  const cards = [];
  rows.forEach(([group, y]) => {
    choiceGroups[group].forEach((choice, index) => {
      cards.push({
        group,
        key: choice.key,
        label: choice.label,
        desc: choice.desc,
        x: 76 + index * 240,
        y,
        w: 220,
        h: 96
      });
    });
  });
  cards.push({
    group: "confirm",
    key: "confirm",
    label: "Start Hunt",
    desc: "Lock in your shark and start scoring points.",
    x: 820,
    y: 560,
    w: 360,
    h: 92
  });
  return cards;
}

function computeStats() {
  const stats = { speed: 120, turn: 2.2, sense: 80, strike: 34 };
  for (const [group, options] of Object.entries(choiceGroups)) {
    const chosen = game.selections[group];
    const match = options.find((option) => option.key === chosen);
    if (!match) {
      continue;
    }
    stats.speed += match.bonus.speed;
    stats.turn += match.bonus.turn;
    stats.sense += match.bonus.sense;
    stats.strike += match.bonus.strike;
  }
  game.stats = stats;
}

function updateHud() {
  if (game.phase === "design") {
    ui.levelNumber.textContent = "Designer";
    ui.levelName.textContent = "Choose your shark parts";
  } else if (game.phase === "hunt") {
    ui.levelNumber.textContent = `Score ${game.score}`;
    ui.levelName.textContent = `Time ${game.timer.toFixed(1)}s`;
  } else {
    ui.levelNumber.textContent = `Final Score ${game.score}`;
    ui.levelName.textContent = "Hunt complete";
  }

  const values = [
    `Speed ${Math.round(game.stats.speed)}`,
    `Turn ${game.stats.turn.toFixed(1)}`,
    `Sense ${Math.round(game.stats.sense)}`,
    `Strike ${Math.round(game.stats.strike)}`
  ];
  ui.badges.forEach((badge, index) => {
    badge.textContent = values[index];
    badge.classList.add("earned");
  });
}

function setLesson(title, text) {
  ui.lessonTitle.textContent = title;
  ui.lessonText.textContent = text;
}

function resetGame() {
  game.phase = "design";
  game.selections = { body: null, snout: null, tail: null, habitat: null };
  game.cards = buildCards();
  game.score = 0;
  game.timer = 45;
  game.spawnTimer = 0;
  game.fish = [];
  game.bestCatch = null;
  game.pointer = { x: 220, y: 380 };
  game.shark = { x: 930, y: 280, tx: 930, ty: 280, angle: Math.PI, bob: 0 };
  game.huntShark = { x: 220, y: 380, tx: 220, ty: 380, angle: 0, bob: 0 };
  computeStats();
  ui.endBanner.hidden = true;
  setLesson("Shark Designer", "Choose a body, snout, tail, and habitat. Different fish are easier to catch with different shark builds.");
  updateHud();
}

function startHunt() {
  game.phase = "hunt";
  game.score = 0;
  game.timer = 45;
  game.spawnTimer = 0.3;
  game.fish = [];
  game.bestCatch = null;
  game.huntShark = { x: 220, y: 380, tx: 220, ty: 380, angle: 0, bob: 0 };
  setLesson("Catch fish", "Move your shark toward swimming fish. Fast fish need speed, agile fish need turning, hidden fish need sensing, and slippery fish reward strike radius.");
  updateHud();
}

function finishHunt() {
  game.phase = "results";
  ui.endTitle.textContent = "Hunt complete!";
  const best = game.bestCatch ? ` Best catch: ${game.bestCatch.label} for ${game.bestCatch.points} points.` : "";
  ui.endMessage.textContent = `Final score: ${game.score}. Your shark used speed, steering, sensing, and strike reach to chase fish across the water.${best}`;
  ui.endBanner.hidden = false;
  setLesson("Try another shark", "A different shark design will make some fish easier to catch next time.");
  updateHud();
}

function spawnFish() {
  const template = fishTemplates[Math.floor(Math.random() * fishTemplates.length)];
  const fromRight = Math.random() > 0.5;
  const y = 130 + Math.random() * 470;
  const x = fromRight ? 1320 : -40;
  const direction = fromRight ? -1 : 1;
  game.fish.push({
    ...template,
    x,
    y,
    vx: direction * template.speed,
    vy: (Math.random() * 2 - 1) * 24,
    radius: 22,
    escaped: false
  });
}

function getPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * design.width,
    y: ((event.clientY - rect.top) / rect.height) * design.height
  };
}

function handlePointer(event) {
  event.preventDefault();
  const point = getPoint(event);
  if (game.phase === "design") {
    const card = game.cards.find((item) => contains(point, item));
    if (!card) {
      return;
    }
    if (card.group === "confirm") {
      if (Object.values(game.selections).every(Boolean)) {
        startHunt();
      } else {
        setLesson("One more step", "Pick one option in each row before starting the hunt.");
      }
      return;
    }
    game.selections[card.group] = card.key;
    computeStats();
    const selected = choiceGroups[card.group].find((choice) => choice.key === card.key);
    setLesson(selected.label, `${selected.desc}. This changes how your shark handles the hunt.`);
    updateHud();
    return;
  }

  if (game.phase === "hunt") {
    game.pointer = point;
    game.huntShark.tx = clamp(point.x, 80, design.width - 80);
    game.huntShark.ty = clamp(point.y, 90, design.height - 80);
  }
}

function update(delta) {
  if (game.phase === "design") {
    updateDesign(delta);
  } else if (game.phase === "hunt") {
    updateHunt(delta);
  } else {
    game.huntShark.bob += delta * 4.2;
  }
}

function updateDesign(delta) {
  game.shark.bob += delta * 3.6;
}

function updateHunt(delta) {
  game.timer = Math.max(0, game.timer - delta);
  if (game.timer === 0) {
    finishHunt();
    return;
  }

  game.spawnTimer -= delta;
  if (game.spawnTimer <= 0 && game.fish.length < 8) {
    spawnFish();
    game.spawnTimer = 0.65 + Math.random() * 0.55;
  }

  moveShark(game.huntShark, delta, game.stats.speed, game.stats.turn);
  game.huntShark.bob += delta * 5;

  for (const fish of game.fish) {
    const dx = fish.x - game.huntShark.x;
    const dy = fish.y - game.huntShark.y;
    const dist = Math.hypot(dx, dy);
    if (dist < fish.flee + game.stats.sense * 0.18) {
      const awayX = dx === 0 ? 1 : dx;
      const awayY = dy;
      const scale = Math.max(1, Math.hypot(awayX, awayY));
      fish.vx += (awayX / scale) * 120 * delta;
      fish.vy += (awayY / scale) * 120 * delta;
    }

    const speed = Math.hypot(fish.vx, fish.vy);
    const maxSpeed = fish.speed + 60;
    if (speed > maxSpeed) {
      fish.vx = (fish.vx / speed) * maxSpeed;
      fish.vy = (fish.vy / speed) * maxSpeed;
    }

    fish.x += fish.vx * delta;
    fish.y += fish.vy * delta;
    if (fish.y < 120 || fish.y > 620) {
      fish.vy *= -1;
    }

    if (fish.x < -80 || fish.x > 1360) {
      fish.escaped = true;
    }

    if (dist < game.stats.strike + fish.radius) {
      catchFish(fish);
      fish.escaped = true;
    }
  }

  game.fish = game.fish.filter((fish) => !fish.escaped);
  updateHud();
}

function catchFish(fish) {
  let points = fish.points;
  if (game.stats.speed >= fish.need.speed) {
    points += 4;
  }
  if (game.stats.turn >= fish.need.turn) {
    points += 4;
  }
  if (game.stats.sense >= fish.need.sense) {
    points += 4;
  }
  if (game.stats.strike >= fish.need.strike) {
    points += 4;
  }
  game.score += points;
  game.bestCatch = !game.bestCatch || points > game.bestCatch.points ? { label: fish.label, points } : game.bestCatch;
  setLesson("Catch!", `${fish.label} caught for ${points} points. Some fish reward speed, others turning, sensing, or strike reach.`);
}

function moveShark(shark, delta, speed, turnRate) {
  const dx = shark.tx - shark.x;
  const dy = shark.ty - shark.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 2) {
    const step = Math.min(distance, speed * delta);
    shark.x += (dx / distance) * step;
    shark.y += (dy / distance) * step;
    const targetAngle = Math.atan2(dy, dx);
    shark.angle = lerpAngle(shark.angle, targetAngle, Math.min(1, delta * turnRate));
  }
}

function render() {
  if (webgl) {
    renderWebGLScene();
  } else {
    drawBackground();
  }
  ctx.clearRect(0, 0, design.width, design.height);
  if (game.phase === "design") {
    drawDesigner();
  } else {
    drawHuntScene();
  }
}

function drawBackground() {
  const sceneTime = performance.now() * 0.001;
  const gradient = ctx.createLinearGradient(0, 0, 0, design.height);
  gradient.addColorStop(0, "#c7f6ff");
  gradient.addColorStop(0.18, "#8fdaf0");
  gradient.addColorStop(0.58, "#367ea9");
  gradient.addColorStop(1, "#123b58");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, design.width, design.height);

  const topGlow = ctx.createRadialGradient(640, -20, 40, 640, -20, 460);
  topGlow.addColorStop(0, "rgba(255,255,255,0.52)");
  topGlow.addColorStop(0.5, "rgba(173,238,255,0.18)");
  topGlow.addColorStop(1, "rgba(173,238,255,0)");
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, design.width, 420);

  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${0.035 + i * 0.004})`;
    ctx.beginPath();
    ctx.ellipse(110 + i * 105, 70 + (i % 3) * 16, 84, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  for (let i = 0; i < 8; i += 1) {
    const x = 70 + i * 150 + Math.sin(sceneTime * 0.5 + i) * 18;
    const alpha = 0.035 + (i % 3) * 0.01;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 58, 0);
    ctx.lineTo(x + 130, design.height);
    ctx.lineTo(x + 54, design.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = "#eafcff";
  ctx.lineWidth = 3;
  for (let y = 110; y < 620; y += 92) {
    ctx.beginPath();
    for (let x = -40; x <= design.width + 40; x += 44) {
      const wobble = Math.sin(sceneTime * 1.35 + x * 0.018 + y * 0.012) * 9;
      const py = y + wobble;
      if (x === -40) {
        ctx.moveTo(x, py);
      } else {
        ctx.lineTo(x, py);
      }
    }
    ctx.stroke();
  }
  ctx.restore();

  for (let i = 0; i < 22; i += 1) {
    const x = (i * 71 + sceneTime * 18) % (design.width + 60) - 30;
    const y = 92 + ((i * 57) % 520);
    const r = 2 + (i % 4);
    ctx.fillStyle = `rgba(225, 248, 255, ${0.1 + (i % 5) * 0.025})`;
    ctx.beginPath();
    ctx.arc(x, y - (sceneTime * (10 + i)) % 30, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDesigner() {
  const shellGradient = ctx.createLinearGradient(52, 72, 1228, 674);
  shellGradient.addColorStop(0, "rgba(6, 42, 61, 0.44)");
  shellGradient.addColorStop(0.6, "rgba(10, 56, 79, 0.28)");
  shellGradient.addColorStop(1, "rgba(6, 33, 48, 0.36)");
  ctx.fillStyle = shellGradient;
  roundRect(52, 72, 1176, 602, 28, true, false);
  ctx.strokeStyle = "rgba(198, 242, 255, 0.22)";
  ctx.lineWidth = 1.5;
  roundRect(52, 72, 1176, 602, 28, false, true);

  const rows = [
    ["1. Pick a body", 104],
    ["2. Pick a snout", 234],
    ["3. Pick a tail", 364],
    ["4. Pick a habitat", 494]
  ];
  ctx.fillStyle = "#effdff";
  ctx.font = "700 28px Arial";
  rows.forEach(([label, y]) => ctx.fillText(label, 76, y));

  for (const card of game.cards) {
    const selected = card.group !== "confirm" && game.selections[card.group] === card.key;
    if (card.group === "confirm") {
      const ready = Object.values(game.selections).every(Boolean);
      const fill = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
      fill.addColorStop(0, ready ? "rgba(255,248,199,0.98)" : "rgba(255,255,255,0.9)");
      fill.addColorStop(1, ready ? "rgba(236,205,111,0.88)" : "rgba(220,236,244,0.82)");
      ctx.fillStyle = fill;
      ctx.strokeStyle = ready ? "rgba(224, 184, 59, 0.95)" : "rgba(168, 209, 224, 0.8)";
    } else {
      const fill = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
      fill.addColorStop(0, selected ? "rgba(239,250,255,0.98)" : "rgba(255,255,255,0.9)");
      fill.addColorStop(1, selected ? "rgba(180,229,245,0.9)" : "rgba(215,235,244,0.82)");
      ctx.fillStyle = fill;
      ctx.strokeStyle = selected ? "rgba(112, 196, 223, 0.95)" : "rgba(190, 221, 232, 0.75)";
    }
    ctx.lineWidth = selected || card.group === "confirm" ? 4 : 2;
    ctx.shadowColor = selected ? "rgba(101, 198, 230, 0.34)" : "rgba(11, 42, 61, 0.08)";
    ctx.shadowBlur = selected ? 22 : 12;
    ctx.shadowOffsetY = 10;
    roundRect(card.x, card.y, card.w, card.h, 18, true, false);
    ctx.shadowColor = "transparent";
    roundRect(card.x, card.y, card.w, card.h, 18, false, true);

    ctx.fillStyle = "#143042";
    ctx.font = "700 23px Arial";
    ctx.fillText(card.label, card.x + 16, card.y + 36);
    ctx.fillStyle = "#4f6a79";
    ctx.font = "18px Arial";
    ctx.fillText(card.desc, card.x + 16, card.y + 66);
  }

  drawDesignerPanel();
}

function drawDesignerPanel() {
  const panelFill = ctx.createLinearGradient(820, 92, 1180, 522);
  panelFill.addColorStop(0, "rgba(255,255,255,0.92)");
  panelFill.addColorStop(1, "rgba(223,243,252,0.78)");
  ctx.fillStyle = panelFill;
  ctx.shadowColor = "rgba(11, 43, 61, 0.18)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 14;
  roundRect(820, 92, 360, 430, 22, true, false);
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(190, 220, 232, 0.82)";
  ctx.lineWidth = 2;
  roundRect(820, 92, 360, 430, 22, false, true);

  const previewGlow = ctx.createRadialGradient(1000, 295, 18, 1000, 295, 150);
  previewGlow.addColorStop(0, "rgba(214,245,255,0.82)");
  previewGlow.addColorStop(0.5, "rgba(173,227,247,0.18)");
  previewGlow.addColorStop(1, "rgba(173,227,247,0)");
  ctx.fillStyle = previewGlow;
  ctx.fillRect(840, 164, 320, 210);

  ctx.fillStyle = "#153143";
  ctx.font = "700 30px Arial";
  ctx.fillText("Live shark", 850, 132);
  ctx.font = "18px Arial";
  ctx.fillStyle = "#54707f";
  ctx.fillText("Your parts change how this shark handles the hunt.", 850, 162);

  const bars = [
    ["Speed", game.stats.speed, 320],
    ["Turn", game.stats.turn * 75, 320],
    ["Sense", game.stats.sense, 320],
    ["Strike", game.stats.strike * 4.5, 320]
  ];

  bars.forEach(([label, value, max], index) => {
    const y = 420 + index * 34;
    ctx.fillStyle = "#153143";
    ctx.font = "700 18px Arial";
    ctx.fillText(label, 850, y);
    const back = ctx.createLinearGradient(930, y - 16, 930, y);
    back.addColorStop(0, "rgba(213,236,245,0.98)");
    back.addColorStop(1, "rgba(188,221,233,0.72)");
    ctx.fillStyle = back;
    roundRect(930, y - 16, 210, 16, 8, true, false);
    const fill = ctx.createLinearGradient(930, y - 16, 1140, y);
    fill.addColorStop(0, "#7eddf5");
    fill.addColorStop(0.5, "#4bbedc");
    fill.addColorStop(1, "#1d83aa");
    ctx.fillStyle = fill;
    roundRect(930, y - 16, clamp((value / max) * 210, 20, 210), 16, 8, true, false);
  });
}

function drawHuntScene() {
  const aura = ctx.createRadialGradient(game.huntShark.x, game.huntShark.y, game.stats.strike * 0.2, game.huntShark.x, game.huntShark.y, game.stats.sense);
  aura.addColorStop(0, "rgba(168, 237, 255, 0.12)");
  aura.addColorStop(0.6, "rgba(168, 237, 255, 0.06)");
  aura.addColorStop(1, "rgba(168, 237, 255, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(game.huntShark.x, game.huntShark.y, game.stats.sense, 0, Math.PI * 2);
  ctx.fill();

  drawPointerGlow();
}

function drawPointerGlow() {
  const glow = ctx.createRadialGradient(game.huntShark.tx, game.huntShark.ty, 4, game.huntShark.tx, game.huntShark.ty, 28);
  glow.addColorStop(0, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(game.huntShark.tx, game.huntShark.ty, 28, 0, Math.PI * 2);
  ctx.fill();
}

function drawSeafloor() {
  const sand = ctx.createLinearGradient(0, 610, 0, 720);
  sand.addColorStop(0, "#bfa363");
  sand.addColorStop(0.55, "#d9bf78");
  sand.addColorStop(1, "#ab8f59");
  ctx.fillStyle = sand;
  ctx.fillRect(0, 610, design.width, 110);

  ctx.fillStyle = "rgba(255, 244, 193, 0.18)";
  for (let i = 0; i < 10; i += 1) {
    ctx.beginPath();
    ctx.ellipse(70 + i * 130, 650 + (i % 2) * 18, 90, 16, -0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(78, 96, 108, 0.28)";
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.ellipse(120 + i * 210, 640 + (i % 3) * 14, 34, 16, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 7; i += 1) {
    drawSeaweed(90 + i * 170, 644);
  }
}

function drawSeaweed(x, y) {
  ctx.strokeStyle = "#1f5d43";
  ctx.lineWidth = 7;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 16, y);
    ctx.bezierCurveTo(x + i * 16 - 10, y - 45, x + i * 16 + 10, y - 90, x + i * 16 - 6, y - 130);
    ctx.stroke();
  }
}

function drawFish(fish) {
  ctx.save();
  ctx.translate(fish.x, fish.y);
  ctx.scale(fish.vx >= 0 ? 1 : -1, 1);
  ctx.shadowColor = "rgba(9, 24, 34, 0.24)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 8;

  const bodyGradient = ctx.createLinearGradient(-28, -18, 22, 18);
  bodyGradient.addColorStop(0, lighten(fish.color, 30));
  bodyGradient.addColorStop(0.55, fish.color);
  bodyGradient.addColorStop(1, darken(fish.color, 38));
  ctx.fillStyle = bodyGradient;

  ctx.beginPath();
  ctx.ellipse(0, 0, 28, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-40, -15);
  ctx.lineTo(-35, 0);
  ctx.lineTo(-40, 15);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255,255,255,0.38)";
  ctx.beginPath();
  ctx.ellipse(8, -6, 9, 4, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-14, -5);
  ctx.quadraticCurveTo(2, -12, 18, -3);
  ctx.stroke();

  ctx.fillStyle = darken(fish.color, 28);
  ctx.beginPath();
  ctx.moveTo(-6, -14);
  ctx.lineTo(6, -28);
  ctx.lineTo(12, -6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#163142";
  ctx.beginPath();
  ctx.arc(12, -4, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "rgba(226,245,252,0.9)";
  ctx.font = "600 16px Arial";
  ctx.fillText(`${fish.label} ${fish.points}`, fish.x - 34, fish.y - 28);
}

function drawShark(shark, scale) {
  ctx.save();
  ctx.translate(shark.x, shark.y + Math.sin(shark.bob) * 2);
  ctx.rotate(shark.angle);
  ctx.scale(scale, scale);

  const body = game.selections.body || "streamlined";
  const snout = game.selections.snout || "pointed";
  const tail = game.selections.tail || "sprint";
  const length = body === "wide" ? 166 : body === "strong" ? 154 : 160;
  const height = body === "wide" ? 56 : body === "strong" ? 54 : 44;
  const snoutExtra = snout === "hammer" ? 38 : snout === "broad" ? 22 : 30;
  const tailHeight = tail === "power" ? 64 : tail === "cruise" ? 54 : 70;

  ctx.shadowColor = "rgba(9, 23, 34, 0.28)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 18;
  const bodyGradient = ctx.createLinearGradient(-length / 2, -height, length / 2, height);
  bodyGradient.addColorStop(0, "#f0fbff");
  bodyGradient.addColorStop(0.18, "#b9dae7");
  bodyGradient.addColorStop(0.52, "#7ea9b8");
  bodyGradient.addColorStop(1, "#44687b");
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(length / 2 + snoutExtra, 0);
  ctx.quadraticCurveTo(length / 2 - 16, -height / 2, -length / 2 + 16, -height / 2 + 6);
  ctx.lineTo(-length / 2 - 8, 0);
  ctx.lineTo(-length / 2 + 18, height / 2 - 6);
  ctx.quadraticCurveTo(length / 2 - 16, height / 2, length / 2 + snoutExtra, 0);
  ctx.fill();

  ctx.shadowColor = "transparent";
  const finGradient = ctx.createLinearGradient(-length / 3, -tailHeight / 2, 0, tailHeight / 2);
  finGradient.addColorStop(0, "#6a8fa2");
  finGradient.addColorStop(1, "#274554");
  ctx.fillStyle = finGradient;
  ctx.beginPath();
  ctx.moveTo(-length / 2 + 8, 0);
  ctx.lineTo(-length / 2 - 46, -tailHeight / 2);
  ctx.lineTo(-length / 2 - 28, -5);
  ctx.lineTo(-length / 2 - 48, tailHeight / 2);
  ctx.lineTo(-length / 2 + 12, 6);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-8, -height / 2 + 5);
  ctx.lineTo(24, -height / 2 - 48);
  ctx.lineTo(60, -height / 2 + 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(6, height / 2 - 2);
  ctx.lineTo(-18, height / 2 + 32);
  ctx.lineTo(26, height / 2 + 8);
  ctx.closePath();
  ctx.fill();

  if (snout === "hammer") {
    const hammerGradient = ctx.createLinearGradient(length / 2 + 4, -8, length / 2 + 34, 8);
    hammerGradient.addColorStop(0, "#d8edf3");
    hammerGradient.addColorStop(1, "#557789");
    ctx.fillStyle = hammerGradient;
    ctx.fillRect(length / 2 + 4, -8, 30, 16);
  } else if (snout === "broad") {
    const broadGradient = ctx.createLinearGradient(length / 2 - 4, -12, length / 2 + 18, 8);
    broadGradient.addColorStop(0, "#d8edf3");
    broadGradient.addColorStop(1, "#5a7d90");
    ctx.fillStyle = broadGradient;
    ctx.beginPath();
    ctx.ellipse(length / 2 + 8, 0, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const belly = ctx.createLinearGradient(0, 0, 0, height / 2 + 22);
  belly.addColorStop(0, "rgba(255,255,255,0.02)");
  belly.addColorStop(1, "rgba(239,248,252,0.72)");
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.moveTo(length / 3, 10);
  ctx.quadraticCurveTo(0, height / 2 + 12, -length / 3, 10);
  ctx.quadraticCurveTo(0, 22, length / 3, 10);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.42)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(length / 2 - 18, -8);
  ctx.quadraticCurveTo(12, -24, -length / 4, -8);
  ctx.stroke();

  ctx.strokeStyle = "rgba(33, 59, 73, 0.42)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    const gx = length / 2 - 30 - i * 7;
    ctx.beginPath();
    ctx.moveTo(gx, -2);
    ctx.lineTo(gx - 4, 12);
    ctx.stroke();
  }

  ctx.fillStyle = "#0e2531";
  ctx.beginPath();
  ctx.arc(length / 2 - 12, -8, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.arc(length / 2 - 10, -9, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function lighten(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${clamp(r + amount, 0, 255)}, ${clamp(g + amount, 0, 255)}, ${clamp(b + amount, 0, 255)})`;
}

function darken(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${clamp(r - amount, 0, 255)}, ${clamp(g - amount, 0, 255)}, ${clamp(b - amount, 0, 255)})`;
}

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ];
}

function hexToRgbNormalized(hex) {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
}

function contains(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerpAngle(a, b, t) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

function roundRect(x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  if (fill) {
    ctx.fill();
  }
  if (stroke) {
    ctx.stroke();
  }
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  bgCanvas.width = Math.round(rect.width * dpr);
  bgCanvas.height = Math.round(rect.height * dpr);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform((rect.width / design.width) * dpr, 0, 0, (rect.height / design.height) * dpr, 0, 0);
  if (webgl) {
    gl.viewport(0, 0, bgCanvas.width, bgCanvas.height);
  }
}

function initWebGL(glContext) {
  const backgroundVertexSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  const backgroundFragmentSource = `
    precision mediump float;
    varying vec2 v_uv;
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_designMode;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;
      for (int i = 0; i < 5; i++) {
        value += amplitude * noise(p);
        p *= 2.05;
        amplitude *= 0.5;
      }
      return value;
    }

    vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
      return a + b * cos(6.28318 * (c * t + d));
    }

    void main() {
      vec2 uv = v_uv;
      vec2 p = uv * 2.0 - 1.0;
      p.x *= u_resolution.x / u_resolution.y;
      float time = u_time * 0.22;

      float depth = smoothstep(-0.95, 0.85, uv.y);
      vec3 shallow = vec3(0.70, 0.95, 0.99);
      vec3 mid = vec3(0.19, 0.55, 0.73);
      vec3 deep = vec3(0.03, 0.16, 0.26);
      vec3 color = mix(shallow, mid, smoothstep(0.02, 0.52, uv.y));
      color = mix(color, deep, smoothstep(0.42, 1.0, uv.y));

      float godray = 0.0;
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float beam = sin((p.x + fi * 0.36) * 5.0 - time * (0.8 + fi * 0.15) + uv.y * 3.4);
        beam = smoothstep(0.62, 1.0, beam);
        godray += beam * (1.0 - uv.y) * 0.13;
      }
      color += godray * vec3(0.34, 0.72, 0.86);

      float waveA = fbm(vec2(uv.x * 3.2 + time, uv.y * 5.0 - time * 0.4));
      float waveB = fbm(vec2(uv.x * 6.0 - time * 0.6, uv.y * 7.8 + time));
      float caustics = smoothstep(0.72, 1.08, waveA + waveB * 0.75);
      color += caustics * (0.16 + (1.0 - uv.y) * 0.18) * vec3(0.58, 0.95, 1.0);

      float fog = smoothstep(0.18, 0.92, uv.y);
      color = mix(color, vec3(0.03, 0.14, 0.22), fog * 0.24);

      float horizonGlow = smoothstep(0.0, 0.3, 1.0 - uv.y) * exp(-abs(p.x) * 1.5);
      color += horizonGlow * vec3(0.14, 0.28, 0.34);

      float floorMask = smoothstep(0.82, 0.96, uv.y);
      vec3 sand = mix(vec3(0.76, 0.66, 0.40), vec3(0.53, 0.42, 0.23), smoothstep(0.82, 1.0, uv.y));
      float floorNoise = fbm(vec2(uv.x * 10.0, uv.y * 28.0 - time * 0.15));
      sand += (floorNoise - 0.5) * 0.1;
      color = mix(color, sand, floorMask);

      float rockBand = smoothstep(0.84, 0.98, uv.y) * smoothstep(0.45, 0.92, fbm(vec2(uv.x * 7.0 + 2.0, uv.y * 23.0)));
      color = mix(color, color * 0.72 + vec3(0.08, 0.07, 0.06), rockBand * 0.28);

      if (u_designMode > 0.5) {
        float chamber = smoothstep(0.05, 0.24, uv.x) * (1.0 - smoothstep(0.83, 0.97, uv.x));
        chamber *= smoothstep(0.08, 0.24, uv.y) * (1.0 - smoothstep(0.88, 0.97, uv.y));
        color = mix(color, color * 0.74 + vec3(0.02, 0.05, 0.07), chamber * 0.32);
      }

      vec3 grade = palette(uv.y * 0.55 + time * 0.03, vec3(0.52), vec3(0.18), vec3(1.0), vec3(0.0, 0.08, 0.16));
      color *= mix(vec3(1.0), grade, 0.08);
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  const spriteVertexSource = `
    attribute vec2 a_corner;
    uniform vec2 u_resolution;
    uniform vec2 u_center;
    uniform vec2 u_size;
    uniform float u_rotation;
    varying vec2 v_local;
    void main() {
      v_local = a_corner;
      float c = cos(u_rotation);
      float s = sin(u_rotation);
      vec2 rotated = mat2(c, -s, s, c) * (a_corner * u_size * 0.5);
      vec2 pos = u_center + rotated;
      vec2 clip = pos / u_resolution * 2.0 - 1.0;
      clip.y *= -1.0;
      gl_Position = vec4(clip, 0.0, 1.0);
    }
  `;

  const spriteFragmentSource = `
    precision mediump float;
    varying vec2 v_local;
    uniform float u_kind;
    uniform vec3 u_color;
    uniform float u_time;
    uniform float u_body;
    uniform float u_snout;
    uniform float u_tail;
    uniform float u_variant;

    float sdEllipse(vec2 p, vec2 ab) {
      return (length(p / ab) - 1.0) * min(ab.x, ab.y);
    }

    float sdCircle(vec2 p, float r) {
      return length(p) - r;
    }

    float sdBox(vec2 p, vec2 b) {
      vec2 d = abs(p) - b;
      return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    }

    float sdTriangle(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
      vec2 e0 = p1 - p0;
      vec2 e1 = p2 - p1;
      vec2 e2 = p0 - p2;
      vec2 v0 = p - p0;
      vec2 v1 = p - p1;
      vec2 v2 = p - p2;
      vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
      vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
      vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
      float s = sign(e0.x * e2.y - e0.y * e2.x);
      vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                       vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
      return -sqrt(d.x) * sign(d.y);
    }

    float opUnion(float a, float b) {
      return min(a, b);
    }

    vec3 litColor(vec3 base, vec2 p, float metallic, float gloss) {
      float sideLight = smoothstep(-0.95, 0.22, p.x) * 0.12;
      float topLight = smoothstep(-0.72, 0.46, -p.y) * 0.18;
      float coolBounce = smoothstep(0.05, 0.74, p.y) * 0.08;
      float ridgeSpec = exp(-pow((p.y + 0.12) * (8.0 + gloss * 6.0), 2.0)) * exp(-pow((p.x - 0.04) * 2.7, 2.0)) * (0.18 + gloss * 0.22);
      float noseSpec = exp(-pow((p.x - 0.76) * 6.0, 2.0)) * exp(-pow((p.y + 0.05) * 10.0, 2.0)) * 0.15;
      vec3 specColor = mix(vec3(1.0), vec3(0.78, 0.90, 1.0), metallic * 0.55);
      vec3 lit = base + vec3(sideLight + topLight) + vec3(coolBounce * 0.4, coolBounce * 0.8, coolBounce);
      lit += specColor * (ridgeSpec + noseSpec * gloss);
      return lit;
    }

    void main() {
      vec2 p = v_local;
      float alpha = 0.0;
      vec3 color = vec3(0.0);

      if (u_kind < 0.5) {
        float bodyStretch = mix(0.14, 0.0, u_body);
        float bodyLength = mix(0.86, 0.74, u_body);
        float bodyHeight = mix(0.22, 0.33, u_body);
        float taper = smoothstep(-0.9, 1.0, p.x);
        float dynamicHeight = mix(bodyHeight * 1.25, bodyHeight * 0.84, taper);
        float bodyD = sdEllipse(p - vec2(0.02, 0.0), vec2(bodyLength + bodyStretch * 0.16, dynamicHeight));
        float peduncle = sdEllipse(p - vec2(-0.72, 0.0), vec2(0.20, bodyHeight * 0.42));
        bodyD = opUnion(bodyD, peduncle);

        float tailSpread = mix(0.48, 0.78, u_tail);
        float tailInset = mix(-0.80, -0.72, u_tail);
        float tailUpper = sdTriangle(p, vec2(tailInset, 0.02), vec2(-1.12, -tailSpread), vec2(-0.88, -0.04));
        float tailLower = sdTriangle(p, vec2(tailInset, -0.02), vec2(-1.05, tailSpread * 0.86), vec2(-0.86, 0.05));

        float dorsalBack = mix(0.02, -0.04, u_body);
        float dorsal = sdTriangle(p, vec2(dorsalBack, -0.16), vec2(0.18, -0.78), vec2(0.38, -0.10));
        float pectoralA = sdTriangle(p, vec2(-0.12, 0.10), vec2(-0.48, 0.50), vec2(0.08, 0.16));
        float pectoralB = sdTriangle(p, vec2(0.14, 0.06), vec2(-0.04, 0.34), vec2(0.30, 0.13));
        float pelvic = sdTriangle(p, vec2(-0.24, 0.18), vec2(-0.42, 0.42), vec2(-0.04, 0.22));

        float pointedSnout = sdTriangle(p, vec2(0.64, -0.10), vec2(1.08 + u_snout * 0.04, 0.0), vec2(0.64, 0.10));
        float broadSnout = sdEllipse(p - vec2(0.80, 0.0), vec2(0.24 + u_snout * 0.04, 0.15));
        float hammerStem = sdEllipse(p - vec2(0.78, 0.0), vec2(0.18, 0.13));
        float hammerHead = sdBox(p - vec2(1.00, 0.0), vec2(0.24, 0.08));
        float snoutD = mix(pointedSnout, broadSnout, smoothstep(0.15, 0.75, u_snout));
        if (u_snout > 0.85) {
          snoutD = opUnion(hammerStem, hammerHead);
        }

        float shapeD = bodyD;
        shapeD = opUnion(shapeD, tailUpper);
        shapeD = opUnion(shapeD, tailLower);
        shapeD = opUnion(shapeD, dorsal);
        shapeD = opUnion(shapeD, pectoralA);
        shapeD = opUnion(shapeD, pectoralB);
        shapeD = opUnion(shapeD, pelvic);
        shapeD = opUnion(shapeD, snoutD);
        alpha = 1.0 - smoothstep(0.00, 0.03, shapeD);

        vec3 darkTop = vec3(0.20, 0.30, 0.36);
        vec3 midBody = vec3(0.52, 0.64, 0.71);
        vec3 shoulder = vec3(0.68, 0.78, 0.84);
        vec3 belly = vec3(0.94, 0.98, 0.99);
        float dorsalBlend = smoothstep(-0.34, 0.02, p.y);
        vec3 base = mix(darkTop, midBody, dorsalBlend);
        base = mix(base, shoulder, exp(-pow((p.y + 0.07) * 5.0, 2.0)) * 0.28);
        base = mix(base, belly, smoothstep(0.10, 0.34, p.y));
        float countershade = smoothstep(-0.30, 0.10, p.x) * smoothstep(-0.08, 0.26, p.y) * 0.12;
        base -= countershade;
        color = litColor(base, p, 0.38, 0.92);

        float gill = 0.0;
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          vec2 gp = p - vec2(0.42 - fi * 0.055, 0.03 + fi * 0.01);
          gill += 1.0 - smoothstep(0.0, 0.018, sdBox(gp, vec2(0.004, 0.08)));
        }
        color = mix(color, color * 0.58, clamp(gill, 0.0, 1.0) * alpha);

        float eye = 1.0 - smoothstep(0.0, 0.024, sdCircle(p - vec2(0.64 + u_snout * 0.16, -0.10), 0.036));
        if (u_snout > 0.85) {
          eye += 1.0 - smoothstep(0.0, 0.022, sdCircle(p - vec2(1.12, -0.06), 0.028));
          eye += 1.0 - smoothstep(0.0, 0.022, sdCircle(p - vec2(0.86, -0.06), 0.028));
        }
        color = mix(color, vec3(0.03, 0.06, 0.08), clamp(eye, 0.0, 1.0));

        float scarLine = exp(-pow((p.y + 0.02) * 8.0, 2.0)) * smoothstep(0.05, 0.85, p.x) * smoothstep(0.8, -0.3, p.x);
        color += scarLine * vec3(0.05, 0.07, 0.08);
      } else {
        float fishType = u_variant;
        float bodyLength = mix(0.56, 0.72, step(0.2, fishType));
        float bodyHeight = mix(0.22, 0.30, step(0.2, fishType));
        if (fishType > 0.62 && fishType < 0.9) {
          bodyLength = 0.64;
          bodyHeight = 0.26;
        }
        if (fishType > 0.9) {
          bodyLength = 0.78;
          bodyHeight = 0.20;
        }
        float bodyD = sdEllipse(p - vec2(0.04, 0.0), vec2(bodyLength, bodyHeight));
        float tailFork = mix(0.40, 0.62, smoothstep(0.85, 1.0, fishType));
        float tailD = sdTriangle(p, vec2(-0.26, 0.0), vec2(-0.98, -tailFork), vec2(-0.92, tailFork));
        float dorsal = sdTriangle(p, vec2(-0.02, -0.12), vec2(0.14, -0.48 - fishType * 0.06), vec2(0.28, -0.08));
        float ventral = sdTriangle(p, vec2(0.02, 0.06), vec2(-0.18, 0.32 + fishType * 0.08), vec2(0.18, 0.14));
        float headD = sdEllipse(p - vec2(0.60, 0.0), vec2(0.16 + fishType * 0.05, 0.14));
        float beak = 999.0;
        if (fishType > 0.62 && fishType < 0.9) {
          beak = sdTriangle(p, vec2(0.66, -0.04), vec2(1.02, 0.0), vec2(0.66, 0.12));
        }
        float shapeD = opUnion(bodyD, tailD);
        shapeD = opUnion(shapeD, dorsal);
        shapeD = opUnion(shapeD, ventral);
        shapeD = opUnion(shapeD, headD);
        shapeD = opUnion(shapeD, beak);
        alpha = 1.0 - smoothstep(0.00, 0.03, shapeD);

        vec3 base = mix(u_color * 0.42, u_color * 1.14, smoothstep(-0.26, 0.18, p.y));
        float stripe = 0.10 * sin((p.x + u_time * 0.45 + u_variant * 0.7) * (9.0 + u_variant * 4.0)) * (1.0 - smoothstep(0.3, 0.88, abs(p.y)));
        base += stripe;
        if (fishType < 0.18) {
          base += exp(-pow((p.y + 0.02) * 20.0, 2.0)) * 0.12;
        } else if (fishType < 0.55) {
          base -= smoothstep(-0.1, 0.22, p.y) * 0.08;
        } else if (fishType < 0.9) {
          base += vec3(0.06, 0.02, 0.09) * exp(-pow((p.y + 0.04) * 7.0, 2.0));
        } else {
          base += vec3(0.08) * exp(-pow((p.x - 0.1) * 3.5, 2.0));
        }
        color = litColor(base, p, 0.22, 0.72);
        float eye = 1.0 - smoothstep(0.0, 0.022, sdCircle(p - vec2(0.66, -0.06), 0.038));
        color = mix(color, vec3(0.04, 0.05, 0.07), eye);
      }

      float rim = smoothstep(0.03, -0.012, abs(p.y) - 0.15) * 0.12;
      color += rim;
      gl_FragColor = vec4(color, alpha);
    }
  `;

  const backgroundProgram = createProgram(glContext, backgroundVertexSource, backgroundFragmentSource);
  const spriteProgram = createProgram(glContext, spriteVertexSource, spriteFragmentSource);
  if (!backgroundProgram || !spriteProgram) {
    return null;
  }

  const positionBuffer = glContext.createBuffer();
  glContext.bindBuffer(glContext.ARRAY_BUFFER, positionBuffer);
  glContext.bufferData(
    glContext.ARRAY_BUFFER,
    new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1
    ]),
    glContext.STATIC_DRAW
  );

  const spriteBuffer = glContext.createBuffer();
  glContext.bindBuffer(glContext.ARRAY_BUFFER, spriteBuffer);
  glContext.bufferData(
    glContext.ARRAY_BUFFER,
    new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1
    ]),
    glContext.STATIC_DRAW
  );

  return {
    backgroundProgram,
    spriteProgram,
    positionBuffer,
    spriteBuffer,
    positionLocation: glContext.getAttribLocation(backgroundProgram, "a_position"),
    resolutionLocation: glContext.getUniformLocation(backgroundProgram, "u_resolution"),
    timeLocation: glContext.getUniformLocation(backgroundProgram, "u_time"),
    designModeLocation: glContext.getUniformLocation(backgroundProgram, "u_designMode"),
    spritePositionLocation: glContext.getAttribLocation(spriteProgram, "a_corner"),
    spriteResolutionLocation: glContext.getUniformLocation(spriteProgram, "u_resolution"),
    spriteCenterLocation: glContext.getUniformLocation(spriteProgram, "u_center"),
    spriteSizeLocation: glContext.getUniformLocation(spriteProgram, "u_size"),
    spriteRotationLocation: glContext.getUniformLocation(spriteProgram, "u_rotation"),
    spriteKindLocation: glContext.getUniformLocation(spriteProgram, "u_kind"),
    spriteColorLocation: glContext.getUniformLocation(spriteProgram, "u_color"),
    spriteTimeLocation: glContext.getUniformLocation(spriteProgram, "u_time"),
    spriteBodyLocation: glContext.getUniformLocation(spriteProgram, "u_body"),
    spriteSnoutLocation: glContext.getUniformLocation(spriteProgram, "u_snout"),
    spriteTailLocation: glContext.getUniformLocation(spriteProgram, "u_tail"),
    spriteVariantLocation: glContext.getUniformLocation(spriteProgram, "u_variant")
  };
}

function renderWebGLScene() {
  gl.disable(gl.BLEND);
  gl.useProgram(webgl.backgroundProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER, webgl.positionBuffer);
  gl.enableVertexAttribArray(webgl.positionLocation);
  gl.vertexAttribPointer(webgl.positionLocation, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(webgl.resolutionLocation, bgCanvas.width, bgCanvas.height);
  gl.uniform1f(webgl.timeLocation, performance.now() * 0.001);
  gl.uniform1f(webgl.designModeLocation, game.phase === "design" ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(webgl.spriteProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER, webgl.spriteBuffer);
  gl.enableVertexAttribArray(webgl.spritePositionLocation);
  gl.vertexAttribPointer(webgl.spritePositionLocation, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(webgl.spriteResolutionLocation, bgCanvas.width, bgCanvas.height);
  gl.uniform1f(webgl.spriteTimeLocation, performance.now() * 0.001);

  if (game.phase === "design") {
    drawWebGLShark(game.shark, 390, 165);
  } else {
    for (const fish of game.fish) {
      drawWebGLFish(fish);
    }
    drawWebGLShark(game.huntShark, 265, 118);
  }
  gl.disable(gl.BLEND);
}

function drawWebGLShark(shark, width, height) {
  const scaleX = bgCanvas.width / design.width;
  const scaleY = bgCanvas.height / design.height;
  const bodyMap = { streamlined: 0.0, strong: 0.5, wide: 1.0 };
  const snoutMap = { pointed: 0.0, broad: 0.5, hammer: 1.0 };
  const tailMap = { cruise: 0.45, power: 0.7, sprint: 1.0 };

  gl.uniform2f(webgl.spriteCenterLocation, shark.x * scaleX, (shark.y + Math.sin(shark.bob) * 2) * scaleY);
  gl.uniform2f(webgl.spriteSizeLocation, width * scaleX, height * scaleY);
  gl.uniform1f(webgl.spriteRotationLocation, shark.angle);
  gl.uniform1f(webgl.spriteKindLocation, 0);
  gl.uniform3f(webgl.spriteColorLocation, 0.6, 0.72, 0.78);
  gl.uniform1f(webgl.spriteBodyLocation, bodyMap[game.selections.body || "streamlined"]);
  gl.uniform1f(webgl.spriteSnoutLocation, snoutMap[game.selections.snout || "pointed"]);
  gl.uniform1f(webgl.spriteTailLocation, tailMap[game.selections.tail || "sprint"]);
  gl.uniform1f(webgl.spriteVariantLocation, 0.0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawWebGLFish(fish) {
  const scaleX = bgCanvas.width / design.width;
  const scaleY = bgCanvas.height / design.height;
  const sizeMap = {
    minnow: [66, 30],
    reef: [84, 44],
    squid: [92, 52],
    silver: [104, 32]
  };
  const variantMap = { minnow: 0.0, reef: 0.35, squid: 0.7, silver: 1.0 };
  const [width, height] = sizeMap[fish.type] || [80, 40];
  const [r, g, b] = hexToRgbNormalized(fish.color);

  gl.uniform2f(webgl.spriteCenterLocation, fish.x * scaleX, fish.y * scaleY);
  gl.uniform2f(webgl.spriteSizeLocation, width * scaleX, height * scaleY);
  gl.uniform1f(webgl.spriteRotationLocation, Math.atan2(fish.vy, fish.vx));
  gl.uniform1f(webgl.spriteKindLocation, 1);
  gl.uniform3f(webgl.spriteColorLocation, r, g, b);
  gl.uniform1f(webgl.spriteBodyLocation, 0.0);
  gl.uniform1f(webgl.spriteSnoutLocation, 0.0);
  gl.uniform1f(webgl.spriteTailLocation, 0.0);
  gl.uniform1f(webgl.spriteVariantLocation, variantMap[fish.type] || 0.0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function createShader(glContext, type, source) {
  const shader = glContext.createShader(type);
  glContext.shaderSource(shader, source);
  glContext.compileShader(shader);
  if (!glContext.getShaderParameter(shader, glContext.COMPILE_STATUS)) {
    glContext.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(glContext, vertexSource, fragmentSource) {
  const vertexShader = createShader(glContext, glContext.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(glContext, glContext.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) {
    return null;
  }
  const program = glContext.createProgram();
  glContext.attachShader(program, vertexShader);
  glContext.attachShader(program, fragmentShader);
  glContext.linkProgram(program);
  if (!glContext.getProgramParameter(program, glContext.LINK_STATUS)) {
    glContext.deleteProgram(program);
    return null;
  }
  return program;
}

function tick(now) {
  const delta = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  update(delta);
  render();
  requestAnimationFrame(tick);
}

canvas.addEventListener("pointerdown", handlePointer);
canvas.addEventListener("pointermove", (event) => {
  if (game.phase !== "hunt" || event.buttons === 0) {
    return;
  }
  handlePointer(event);
});
window.addEventListener("resize", resizeCanvas);
ui.restartButton.addEventListener("click", resetGame);
ui.playAgainButton.addEventListener("click", resetGame);

resizeCanvas();
resetGame();
requestAnimationFrame(tick);

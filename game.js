(function () {
  const SLOTS = [
    { id: "s1", x: 0.28, y: 0.52, n: ["s2", "s3"], k: "painting", w: 1 },
    { id: "s2", x: 0.42, y: 0.52, n: ["s1", "s4"], k: "painting", w: 1.1 },
    { id: "s3", x: 0.22, y: 0.62, n: ["s1", "s5"], k: "pillar", w: 1.2 },
    { id: "s4", x: 0.55, y: 0.52, n: ["s2", "s6"], k: "painting", w: 0.9 },
    { id: "s5", x: 0.18, y: 0.72, n: ["s3"], k: "bench", w: 0.8 },
    { id: "s6", x: 0.62, y: 0.58, n: ["s4", "s7"], k: "hydrant", w: 1.3 },
    { id: "s7", x: 0.78, y: 0.55, n: ["s6", "s8"], k: "sculpture", w: 1 },
    { id: "s8", x: 0.85, y: 0.65, n: ["s7"], k: "specimen", w: 1.1 },
  ];
  const byId = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const ui = {
    timer: document.getElementById("timer"),
    phase: document.getElementById("phase"),
    lobby: document.getElementById("lobby"),
    result: document.getElementById("result"),
    resultTitle: document.getElementById("resultTitle"),
    focus: document.getElementById("focus"),
    silhouette: document.getElementById("silhouette"),
    focusHint: document.getElementById("focusHint"),
    room: document.getElementById("room"),
    joystick: document.getElementById("joystick"),
    knob: document.getElementById("knob"),
    radial: document.getElementById("radial"),
  };

  let W = 0;
  let H = 0;
  let dpr = 1;
  let phase = "LOBBY";
  let timeLeft = 18;
  let slotId = "s1";
  let pose = 0;
  let offsetQ = 0;
  let locked = false;
  let player = { x: 0.3, y: 0.6 };
  let bot = { x: 0.1, y: 0.5 };
  let move = { x: 0, y: 0 };
  let roomCode = "----";
  let lastT = 0;

  function randCode() {
    const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 4; i++) s += c[(Math.random() * c.length) | 0];
    return s;
  }

  function pickSlot() {
    const pool = SLOTS.flatMap((s) => Array((s.w * 10) | 0).fill(s.id));
    return pool[(Math.random() * pool.length) | 0];
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawField() {
    ctx.fillStyle = "#121018";
    ctx.fillRect(0, 0, W, H);
    const rug = ctx.createLinearGradient(0, H * 0.35, 0, H);
    rug.addColorStop(0, "#1e1822");
    rug.addColorStop(1, "#141018");
    ctx.fillStyle = rug;
    ctx.fillRect(0, H * 0.28, W, H * 0.72);
    ctx.fillStyle = "#241e18";
    ctx.fillRect(0, H * 0.22, W, 12);
    ctx.strokeStyle = "rgba(201,169,98,0.25)";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const x = ((i + 0.5) / 8) * W;
      ctx.moveTo(x, H * 0.3);
      ctx.lineTo(x - 20, H);
    }
    ctx.stroke();

    SLOTS.forEach((s) => {
      const px = s.x * W;
      const py = s.y * H;
      const active = s.id === slotId;
      ctx.fillStyle = active ? "rgba(201,169,98,0.35)" : "rgba(90,80,70,0.35)";
      ctx.beginPath();
      ctx.arc(px, py, active ? 14 : 9, 0, Math.PI * 2);
      ctx.fill();
    });

    const px = player.x * W;
    const py = player.y * H;
    ctx.fillStyle = "#d8cfc0";
    ctx.fillRect(px - 10, py - 16, 20, 28);

    if (phase === "HUNT") {
      const bx = bot.x * W;
      const by = bot.y * H;
      ctx.fillStyle = "#c45a52";
      ctx.fillRect(bx - 10, by - 16, 20, 28);
    }
  }

  function syncPlayerToSlot() {
    const s = byId[slotId];
    player.x = s.x;
    player.y = s.y;
  }

  function updateFocusUI() {
    const s = byId[slotId];
    ui.focusHint.textContent =
      phase === "PREP" ? s.k + " — align & lock" : phase === "HUNT" ? "curator closing in" : "";
    let tx = 50 + offsetQ * 8;
    let ty = 0;
    let sc = 1;
    let op = 0.92;
    if (pose % 4 === 1) tx -= 12;
    if (pose % 4 === 2) tx += 12;
    if (pose % 4 === 3) {
      sc = 0.82;
      ty = 14;
    }
    if (phase === "HUNT" && !document.body.classList.contains("flash")) op = 0.45;
    ui.silhouette.style.transform = "translate(calc(-50% + " + tx + "px), " + ty + "px) scale(" + sc + ")";
    ui.silhouette.style.opacity = String(op);
  }

  function setPhase(p) {
    phase = p;
    ui.phase.textContent = p;
    const inGame = p !== "LOBBY" && p !== "RESULT";
    ui.lobby.classList.toggle("hidden", p !== "LOBBY");
    ui.result.classList.toggle("hidden", p !== "RESULT");
    ui.joystick.classList.toggle("hidden", !inGame);
    ui.radial.classList.toggle("hidden", p !== "PREP");
    ui.focus.classList.toggle("hidden", !(p === "PREP" || (p === "HUNT" && document.body.classList.contains("flash"))));
    if (p === "PREP") {
      ui.focus.classList.remove("hidden");
      ui.focus.setAttribute("aria-hidden", "false");
    }
    updateFocusUI();
  }

  function neighbor(dir) {
    const s = byId[slotId];
    const ns = s.n;
    if (!ns.length) return;
    const idx = ns.indexOf(slotId);
    let next;
    if (idx >= 0) next = ns[(idx + dir + ns.length) % ns.length];
    else next = ns[dir > 0 ? 0 : ns.length - 1];
    if (byId[next]) {
      slotId = next;
      syncPlayerToSlot();
      updateFocusUI();
    }
  }

  function startRound() {
    locked = false;
    pose = 0;
    offsetQ = 0;
    slotId = pickSlot();
    syncPlayerToSlot();
    bot.x = 0.08;
    bot.y = 0.45;
    timeLeft = 18;
    setPhase("PREP");
  }

  function lockAndHunt() {
    locked = true;
    setPhase("LOCK");
    setTimeout(() => {
      timeLeft = 75;
      setPhase("HUNT");
      ui.focus.classList.add("hidden");
    }, 500);
  }

  function endRound(caught) {
    ui.resultTitle.textContent = caught ? "CAUGHT" : "TIME — YOU WIN";
    setPhase("RESULT");
  }

  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastT) / 1000 || 0);
    lastT = ts;
    if (phase === "PREP" || phase === "HUNT") {
      if (phase === "PREP") {
        timeLeft -= dt;
        if (timeLeft <= 0) lockAndHunt();
      }
      if (phase === "HUNT") {
        timeLeft -= dt;
        if (timeLeft <= 0) endRound(false);
        const tx = byId[slotId].x;
        const ty = byId[slotId].y;
        const dx = tx - bot.x;
        const dy = ty - bot.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = 0.22 * dt;
        bot.x += (dx / d) * sp;
        bot.y += (dy / d) * sp;
        if (d < 0.045) {
          document.body.classList.add("flash");
          ui.focus.classList.remove("hidden");
          updateFocusUI();
          setTimeout(() => endRound(true), 600);
        }
      }
      if (move.x || move.y) {
        const sp = (phase === "HUNT" ? 0.35 : 0.25) * dt;
        player.x = Math.max(0.05, Math.min(0.95, player.x + move.x * sp));
        player.y = Math.max(0.25, Math.min(0.92, player.y + move.y * sp));
      }
      ui.timer.textContent = String(Math.ceil(Math.max(0, timeLeft)));
    }
    drawField();
    requestAnimationFrame(tick);
  }

  // Joystick
  let joyActive = false;
  let joyOx = 0;
  let joyOy = 0;
  const joyR = 48;

  function joyPos(clientX, clientY) {
    const rect = ui.joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const l = Math.hypot(dx, dy);
    if (l > joyR) {
      dx = (dx / l) * joyR;
      dy = (dy / l) * joyR;
    }
    ui.knob.style.left = 36 + dx + "px";
    ui.knob.style.top = 36 + dy + "px";
    move.x = dx / joyR;
    move.y = dy / joyR;
  }

  ui.joystick.addEventListener("pointerdown", (e) => {
    joyActive = true;
    ui.joystick.setPointerCapture(e.pointerId);
    joyPos(e.clientX, e.clientY);
  });
  ui.joystick.addEventListener("pointermove", (e) => {
    if (!joyActive) return;
    joyPos(e.clientX, e.clientY);
  });
  ui.joystick.addEventListener("pointerup", () => {
    joyActive = false;
    move.x = move.y = 0;
    ui.knob.style.left = "36px";
    ui.knob.style.top = "36px";
  });

  document.getElementById("play").onclick = startRound;
  document.getElementById("again").onclick = () => {
    document.body.classList.remove("flash");
    startRound();
  };

  ui.radial.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      const a = btn.getAttribute("data-a");
      if (a === "prev") neighbor(-1);
      if (a === "next") neighbor(1);
      if (a === "poseL") {
        pose = (pose + 3) % 4;
        updateFocusUI();
      }
      if (a === "poseR") {
        pose = (pose + 1) % 4;
        updateFocusUI();
      }
      if (a === "lock") lockAndHunt();
    };
  });

  roomCode = randCode();
  ui.room.textContent = "ROOM " + roomCode;
  window.addEventListener("resize", resize);
  resize();
  setPhase("LOBBY");
  requestAnimationFrame(tick);
})();
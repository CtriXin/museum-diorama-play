/* Museum Diorama v2 — canvas museum, camera zoom, gesture radial */
(function () {
  const WORLD = { w: 1280, h: 720 };
  const SLOTS = [
    { id: "p1", wx: 220, wy: 420, hall: "west", kind: "painting", label: "Study in Amber", n: ["p2", "col1", "ben1"], w: 1, wall: 0.18 },
    { id: "p2", wx: 360, wy: 420, hall: "west", kind: "painting", label: "Blue Hour", n: ["p1", "p3", "hyd1"], w: 1.1, wall: 0.38 },
    { id: "p3", wx: 500, wy: 420, hall: "west", kind: "painting", label: "Crimson Field", n: ["p2", "col2"], w: 0.95, wall: 0.58 },
    { id: "col1", wx: 160, wy: 480, hall: "west", kind: "pillar", label: "Column", n: ["p1", "ben1"], w: 1.2, wall: 0.12 },
    { id: "col2", wx: 560, wy: 480, hall: "west", kind: "pillar", label: "Column", n: ["p3", "hyd1"], w: 1, wall: 0.65 },
    { id: "ben1", wx: 280, wy: 540, hall: "west", kind: "bench", label: "Rest", n: ["col1", "p1"], w: 0.85, wall: 0.28 },
    { id: "hyd1", wx: 440, wy: 520, hall: "west", kind: "hydrant", label: "Safety", n: ["p2", "col2"], w: 1.25, wall: 0.48 },
    { id: "sc1", wx: 900, wy: 400, hall: "atrium", kind: "sculpture", label: "Discus", n: ["sc2", "fos1"], w: 1, wall: 0.32 },
    { id: "sc2", wx: 1020, wy: 420, hall: "atrium", kind: "sculpture", label: "Torso", n: ["sc1", "pl1"], w: 1.05, wall: 0.5 },
    { id: "fos1", wx: 1120, wy: 460, hall: "atrium", kind: "specimen", label: "Rib Cage", n: ["sc1", "pl1"], w: 1.15, wall: 0.72 },
    { id: "pl1", wx: 980, wy: 520, hall: "atrium", kind: "plinth", label: "Plinth", n: ["sc2", "fos1"], w: 0.9, wall: 0.42 },
  ];
  const byId = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });
  const $ = (id) => document.getElementById(id);

  let vw = 0, vh = 0, dpr = 1;
  let phase = "LOBBY";
  let timeLeft = 20;
  let slotId = "p1";
  let pose = 0, offsetQ = 0, neighborIdx = 0;
  let player = { x: 300, y: 500, dir: 1 };
  let bot = { x: 80, y: 400, beam: 0 };
  let cam = { x: 640, y: 360, z: 1, tz: 1 };
  let move = { x: 0, y: 0 };
  let focusBlend = 0;
  let flashT = 0;
  let lastT = 0;
  let radial = { on: false, ox: 0, oy: 0, x: 0, y: 0, pick: "" };

  const PAINTINGS = [
    ["#4a3878", "#6d5aa8"],
    ["#2a4a52", "#4a7a82"],
    ["#5c2830", "#8a4050"],
    ["#3d5240", "#5a8060"],
  ];

  function pickSlot() {
    const pool = SLOTS.flatMap((s) => Array(Math.round(s.w * 12)).fill(s.id));
    return pool[(Math.random() * pool.length) | 0];
  }

  function randCode() {
    const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 4; i++) s += c[(Math.random() * c.length) | 0];
    return s;
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    vw = innerWidth;
    vh = innerHeight;
    canvas.width = vw * dpr;
    canvas.height = vh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function hallAt(wx, wy) {
    return wx < 640 ? "west" : "atrium";
  }

  function drawFloor(hx, hy, hw, hh, c1, c2) {
    ctx.fillStyle = c1;
    ctx.fillRect(hx, hy, hw, hh);
    const ts = 32;
    for (let y = hy; y < hy + hh; y += ts) {
      for (let x = hx; x < hx + hw; x += ts) {
        const odd = ((x - hx) / ts + (y - hy) / ts) % 2;
        ctx.fillStyle = odd ? c2 : c1;
        ctx.fillRect(x, y, ts, ts);
      }
    }
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(hx, hy + hh - 40, hw, 40);
  }

  function drawWall(x, y, w, h) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, "#3a322c");
    g.addColorStop(1, "#221e1a");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(201,169,98,0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 6, y + h - 28, w - 12, 20);
  }

  function drawPainting(x, y, w, h, idx, title, glow) {
    ctx.fillStyle = "#1a1612";
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.fillStyle = "#8a7344";
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    const pal = PAINTINGS[idx % PAINTINGS.length];
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, pal[0]);
    g.addColorStop(1, pal[1]);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    if (glow) {
      ctx.shadowColor = "rgba(232, 200, 120, 0.55)";
      ctx.shadowBlur = 24;
      ctx.strokeStyle = "rgba(232, 200, 120, 0.6)";
      ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(x + 8, y + 8, w * 0.35, h * 0.2);
    ctx.font = '500 11px "DM Sans", sans-serif';
    ctx.fillStyle = "rgba(90, 80, 70, 0.9)";
    ctx.fillText(title, x, y + h + 14);
  }

  function drawPillar(wx, wy, active) {
    const pw = 36, ph = 90;
    ctx.fillStyle = "#2a2622";
    ctx.fillRect(wx - pw / 2 - 4, wy - ph, pw + 8, ph);
    const g = ctx.createLinearGradient(wx - pw / 2, 0, wx + pw / 2, 0);
    g.addColorStop(0, "#5a544e");
    g.addColorStop(0.5, "#8a847c");
    g.addColorStop(1, "#4a4440");
    ctx.fillStyle = g;
    ctx.fillRect(wx - pw / 2, wy - ph, pw, ph);
    if (active) {
      ctx.strokeStyle = "rgba(232, 200, 120, 0.5)";
      ctx.strokeRect(wx - pw / 2 - 2, wy - ph - 2, pw + 4, ph + 4);
    }
  }

  function drawProp(wx, wy, kind, active) {
    if (kind === "pillar") {
      drawPillar(wx, wy, active);
      return;
    }
    const h = kind === "bench" ? 22 : kind === "hydrant" ? 36 : 50;
    const w = kind === "bench" ? 70 : kind === "hydrant" ? 24 : 40;
    ctx.fillStyle = kind === "hydrant" ? "#8a3030" : kind === "bench" ? "#4a3828" : "#6a645c";
    ctx.fillRect(wx - w / 2, wy - h, w, h);
    if (kind === "sculpture" || kind === "specimen") {
      ctx.fillStyle = "#9a948c";
      ctx.beginPath();
      ctx.ellipse(wx, wy - h - 10, 22, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (active) {
      ctx.strokeStyle = "rgba(232, 200, 120, 0.45)";
      ctx.strokeRect(wx - w / 2 - 3, wy - h - 3, w + 6, h + 6);
    }
  }

  function drawMuseum() {
    ctx.fillStyle = "#0c0a0e";
    ctx.fillRect(0, 0, WORLD.w, WORLD.h);
    drawFloor(0, 200, 640, 520, "#1e1a18", "#24201c");
    drawFloor(640, 180, 640, 540, "#181c1a", "#1c221e");
    drawWall(0, 80, 640, 130);
    drawWall(640, 60, 640, 130);
    ctx.fillStyle = "rgba(201,169,98,0.15)";
    ctx.fillRect(630, 80, 20, 640);
    drawPainting(120, 110, 70, 90, 0, "Study in Amber", slotId === "p1");
    drawPainting(300, 100, 80, 100, 1, "Blue Hour", slotId === "p2");
    drawPainting(470, 115, 75, 85, 2, "Crimson Field", slotId === "p3");
    drawPainting(820, 95, 90, 110, 3, "Marble Study", false);
    drawPainting(1020, 105, 70, 95, 0, "After Rain", false);
    SLOTS.forEach((s, i) => {
      if (s.kind === "painting") return;
      drawProp(s.wx, s.wy, s.kind, s.id === slotId && phase !== "HUNT");
    });
    ctx.font = '500 13px "DM Sans", sans-serif';
    ctx.fillStyle = "rgba(120, 110, 95, 0.7)";
    ctx.fillText("WEST GALLERY", 48, 260);
    ctx.fillText("SCULPTURE ATRIUM", 688, 240);
  }

  function drawChar(x, y, color, scale) {
    const s = scale || 1;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 14 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(x - 10 * s, y - 32 * s, 20 * s, 32 * s);
    ctx.fillStyle = "#e8dcc8";
    ctx.beginPath();
    ctx.arc(x, y - 40 * s, 10 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function worldToScreen(wx, wy) {
    const sx = (wx - cam.x) * cam.z + vw / 2;
    const sy = (wy - cam.y) * cam.z + vh / 2;
    return { x: sx, y: sy };
  }

  function drawWorldEntities() {
    const ents = [
      { y: player.y, draw: () => drawChar(player.x, player.y, "#d8d0c4", 1) },
    ];
    if (phase === "HUNT" || phase === "LOCK") {
      ents.push({ y: bot.y, draw: () => {
        drawChar(bot.x, bot.y, "#c45048", 1.05);
        ctx.save();
        ctx.translate(bot.x, bot.y - 20);
        ctx.rotate(bot.beam);
        ctx.fillStyle = "rgba(255, 240, 200, 0.06)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(220, -80);
        ctx.lineTo(220, 80);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }});
    }
    ents.sort((a, b) => a.y - b.y);
    ents.forEach((e) => e.draw());
    if (phase === "PREP" && !locked()) {
      const s = byId[slotId];
      ctx.strokeStyle = "rgba(232, 200, 120, 0.35)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function locked() {
    return phase === "LOCK" || phase === "HUNT" || phase === "RESULT";
  }

  function drawFocusDiorama() {
    if (focusBlend < 0.02) return;
    const s = byId[slotId];
    const a = Math.min(1, focusBlend);
    ctx.save();
    ctx.fillStyle = `rgba(4, 3, 6, ${0.88 * a})`;
    ctx.fillRect(0, 0, vw, vh);
    const pw = Math.min(vw * 0.88, 360);
    const ph = 300;
    const px = (vw - pw) / 2;
    const py = (vh - ph) / 2 - 20;
    ctx.fillStyle = `rgba(20, 16, 14, ${a})`;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = `rgba(138, 115, 68, ${0.8 * a})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    const fx = px + 24, fy = py + 20, fw = pw - 48, fh = 120;
    for (let i = 0; i < 3; i++) {
      drawPainting(fx + i * (fw / 3 + 6), fy, fw / 3 - 8, fh, i, "", false);
    }
    const hx = px + pw * s.wall - 20;
    let silX = hx + offsetQ * 14;
    let silY = py + 160;
    let sh = 100;
    let sw = 36;
    if (pose % 4 === 1) silX -= 16;
    if (pose % 4 === 2) silX += 16;
    if (pose % 4 === 3) { sh = 72; silY += 24; sw = 40; }
    let alpha = phase === "HUNT" && flashT <= 0 ? 0.4 : 0.88;
    if (flashT > 0) alpha = 0.95;
    ctx.fillStyle = `rgba(100, 96, 92, ${alpha * a})`;
    ctx.fillRect(silX, silY, sw, sh);
    const grd = ctx.createRadialGradient(vw / 2, vh * 0.35, 10, vw / 2, vh * 0.4, vh * 0.55);
    grd.addColorStop(0, `rgba(255, 240, 210, ${0.12 * a})`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, vw, vh);
    ctx.fillStyle = `rgba(232, 200, 120, ${0.85 * a})`;
    ctx.font = '500 11px "DM Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(s.label.toUpperCase() + " · " + s.kind, vw / 2, py + ph + 28);
    ctx.textAlign = "left";
    ctx.restore();
  }

  function drawJoystick() {
    if (phase === "LOBBY" || phase === "RESULT") return;
    const cx = 78, cy = vh - 78;
    const r = 56;
    ctx.fillStyle = "rgba(10, 9, 12, 0.45)";
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(201, 169, 98, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    const kx = cx + move.x * 36;
    const ky = cy + move.y * 36;
    ctx.fillStyle = "rgba(210, 180, 120, 0.9)";
    ctx.beginPath();
    ctx.arc(kx, ky, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  const SECTORS = [
    { id: "prev", a: Math.PI * 0.75 },
    { id: "next", a: Math.PI * 0.25 },
    { id: "poseL", a: Math.PI },
    { id: "poseR", a: 0 },
    { id: "lock", a: Math.PI * 1.5 },
  ];

  function drawRadial() {
    if (phase !== "PREP" || locked()) return;
    const cx = vw - 88;
    const cy = vh - 88;
    const R = 72;
    if (radial.on) {
      ctx.fillStyle = "rgba(8, 7, 10, 0.55)";
      ctx.beginPath();
      ctx.arc(cx, cy, R + 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(201, 169, 98, 0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
      SECTORS.forEach((sec) => {
        const sx = cx + Math.cos(sec.a) * 48;
        const sy = cy + Math.sin(sec.a) * 48;
        const hi = radial.pick === sec.id;
        ctx.fillStyle = hi ? "rgba(201, 169, 98, 0.35)" : "rgba(30, 26, 34, 0.95)";
        ctx.beginPath();
        ctx.arc(sx, sy, 26, 0, Math.PI * 2);
        ctx.fill();
      });
      if (radial.pick) {
        ctx.strokeStyle = "rgba(232, 200, 120, 0.5)";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(radial.x, radial.y);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "rgba(20, 18, 24, 0.5)";
      ctx.beginPath();
      ctx.arc(cx, cy, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(201, 169, 98, 0.4)";
      ctx.stroke();
      ctx.fillStyle = "rgba(200, 180, 140, 0.7)";
      ctx.font = '500 10px "DM Sans"';
      ctx.textAlign = "center";
      ctx.fillText("HOLD", cx, cy + 4);
      ctx.textAlign = "left";
    }
  }

  function pickSector(cx, cy, x, y) {
    const dx = x - cx, dy = y - cy;
  if (Math.hypot(dx, dy) < 28) return "";
    let ang = Math.atan2(dy, dx);
    let best = "", bd = 1e9;
    SECTORS.forEach((s) => {
      let d = Math.abs(Math.atan2(Math.sin(ang - s.a), Math.cos(ang - s.a)));
      if (d < bd) { bd = d; best = s.id; }
    });
    return bd < 0.65 ? best : "";
  }

  function applySector(id) {
    if (!id) return;
    if (id === "prev") neighbor(-1);
    if (id === "next") neighbor(1);
    if (id === "poseL") { pose = (pose + 3) % 4; }
    if (id === "poseR") { pose = (pose + 1) % 4; }
    if (id === "lock") lockAndHunt();
  }

  function neighbor(dir) {
    const ns = byId[slotId].n.filter((id) => byId[id]);
    if (!ns.length) return;
    neighborIdx = (neighborIdx + dir + ns.length * 8) % ns.length;
    slotId = ns[neighborIdx];
    player.x = byId[slotId].wx;
    player.y = byId[slotId].wy;
    cam.tz = 1.45;
  }

  function setPhase(p) {
    phase = p;
    $("phase").textContent = { LOBBY: "Waiting", PREP: "Find your frame", LOCK: "Hold still", HUNT: "Curator hunts", RESULT: "Round end" }[p] || p;
    $("lobby").classList.toggle("hidden", p !== "LOBBY");
    $("result").classList.toggle("hidden", p !== "RESULT");
    $("hint").classList.toggle("hidden", p !== "PREP" && p !== "HUNT");
    if (p === "PREP") $("hint").textContent = "Drag left stick · Hold bottom-right wheel to adjust hide";
    if (p === "HUNT") $("hint").textContent = "Stay out of the spotlight";
  }

  function startRound() {
    pose = 0; offsetQ = 0; neighborIdx = 0; flashT = 0;
    slotId = pickSlot();
    player.x = byId[slotId].wx;
    player.y = byId[slotId].wy;
    bot.x = 60; bot.y = 320;
    timeLeft = 20;
    focusBlend = 0;
    cam.tz = 1.5;
    setPhase("PREP");
  }

  function lockAndHunt() {
    setPhase("LOCK");
    setTimeout(() => {
      timeLeft = 72;
      setPhase("HUNT");
      cam.tz = 1.05;
    }, 700);
  }

  function endRound(caught) {
    $("resultTitle").textContent = caught ? "Caught in the beam" : "You survived";
    $("resultSub").textContent = caught ? "The Curator found your silhouette." : "Closing time — you win.";
    setPhase("RESULT");
  }

  function updateCam(dt) {
    const s = byId[slotId];
    let tx = player.x, ty = player.y - 40;
    if (phase === "PREP") { tx = s.wx; ty = s.wy - 60; }
  if (phase === "HUNT") tx = player.x * 0.65 + bot.x * 0.35;
    cam.x += (tx - cam.x) * Math.min(1, dt * 4);
    cam.y += (ty - cam.y) * Math.min(1, dt * 4);
    cam.z += (cam.tz - cam.z) * Math.min(1, dt * 3);
    const targetFocus = phase === "PREP" || (flashT > 0 && phase === "HUNT") ? 1 : 0;
    focusBlend += (targetFocus - focusBlend) * Math.min(1, dt * 6);
  }

  function tick(ts) {
    const dt = Math.min(0.032, (ts - lastT) / 1000 || 0);
    lastT = ts;
    if (phase === "PREP") {
      timeLeft -= dt;
      if (timeLeft <= 0) lockAndHunt();
    }
    if (phase === "HUNT") {
      timeLeft -= dt;
      if (timeLeft <= 0) endRound(false);
      const s = byId[slotId];
      const dx = s.wx - bot.x, dy = s.wy - bot.y;
      const d = Math.hypot(dx, dy) || 1;
      bot.beam = Math.atan2(dy, dx);
      const sp = 95 * dt;
      bot.x += (dx / d) * sp;
      bot.y += (dy / d) * sp;
      if (d < 42) {
        flashT = 0.8;
        if (flashT > 0.5) setTimeout(() => endRound(true), 500);
      }
    }
    if (flashT > 0) flashT -= dt;
    if ((phase === "PREP" || phase === "HUNT") && (move.x || move.y)) {
      const sp = (phase === "HUNT" ? 140 : 100) * dt;
      player.x = Math.max(40, Math.min(WORLD.w - 40, player.x + move.x * sp / cam.z));
      player.y = Math.max(220, Math.min(WORLD.h - 20, player.y + move.y * sp / cam.z));
    }
    updateCam(dt);
    $("timer").textContent = String(Math.ceil(Math.max(0, timeLeft)));

    ctx.fillStyle = "#08070a";
    ctx.fillRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);
    drawMuseum();
    drawWorldEntities();
    ctx.restore();
    drawFocusDiorama();
    drawJoystick();
    drawRadial();
    requestAnimationFrame(tick);
  }

  // Pointer: joystick left, radial right
  let joyId = null, joyCX = 78, joyCY = () => vh - 78;

  canvas.addEventListener("pointerdown", (e) => {
    if (phase === "LOBBY" || phase === "RESULT") return;
    const rx = vw - 88, ry = vh - 88;
    if (e.clientX > vw * 0.45 && e.clientY > vh * 0.45) {
      radial.on = true;
      radial.ox = rx; radial.oy = ry;
      radial.x = e.clientX; radial.y = e.clientY;
      radial.pick = pickSector(rx, ry, e.clientX, e.clientY);
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (e.clientX < vw * 0.45) {
      joyId = e.pointerId;
      joyCX = 78;
      canvas.setPointerCapture(e.pointerId);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const rx = vw - 88, ry = vh - 88;
    if (radial.on) {
      radial.x = e.clientX; radial.y = e.clientY;
      radial.pick = pickSector(rx, ry, e.clientX, e.clientY);
      return;
    }
    if (e.pointerId === joyId) {
      const dx = e.clientX - joyCX, dy = e.clientY - joyCY();
      const l = Math.hypot(dx, dy);
      const m = Math.min(l, 56) / 56;
      move.x = l < 8 ? 0 : (dx / l) * m;
      move.y = l < 8 ? 0 : (dy / l) * m;
    }
  });

  function endPtr(e) {
    if (radial.on) {
      applySector(radial.pick);
      radial.on = false;
      radial.pick = "";
    }
    if (e.pointerId === joyId) {
      joyId = null;
      move.x = move.y = 0;
    }
  }
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);

  $("room").textContent = "ROOM " + randCode();
  $("play").onclick = startRound;
  $("again").onclick = startRound;
  addEventListener("resize", () => { resize(); joyCY = () => vh - 78; });
  resize();
  setPhase("LOBBY");
  requestAnimationFrame(tick);
})();
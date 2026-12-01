/* Palco 2D com visão de cima (estilo RPG 16-bit).
   Mapas gerados a partir de uma "receita" (bioma, elementos, densidades, objetos),
   com grama e flores balançando, água animada, sombras de nuvens, clima, luz e escuridão,
   personagens que respiram, andam, atacam, e efeitos de combate. */
(function () {
  const W = 320, H = 192, T = 16;

  /* ---------- utilidades ---------- */
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function hashStr(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const isHex = c => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function shade(hex, amt) {
    const n = parseInt(String(hex).replace("#", "").slice(0, 6), 16) || 0;
    const f = v => clamp(Math.round(v + amt * 255), 0, 255);
    return "#" + ((1 << 24) + (f((n >> 16) & 255) << 16) + (f((n >> 8) & 255) << 8) + f(n & 255)).toString(16).slice(1);
  }
  function mk(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.imageSmoothingEnabled = false; return [c, x]; }
  // Bordas nítidas (pixel art) + contorno escuro
  function crisp(c, outline) {
    const x = c.getContext("2d");
    const d = x.getImageData(0, 0, c.width, c.height); const a = d.data;
    for (let i = 3; i < a.length; i += 4) a[i] = a[i] < 110 ? 0 : 255;
    x.putImageData(d, 0, 0);
    if (!outline) return c;
    const [o, ox] = mk(c.width, c.height);
    const [sil, sx] = mk(c.width, c.height);
    sx.drawImage(c, 0, 0); sx.globalCompositeOperation = "source-in"; sx.fillStyle = outline; sx.fillRect(0, 0, c.width, c.height);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ox.drawImage(sil, dx, dy);
    ox.drawImage(c, 0, 0);
    return o;
  }
  function circle(x, cx, cy, r, color) { x.fillStyle = color; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }
  function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

  /* ---------- biomas ---------- */
  const BIOMES = {
    grass: { ground: "#5c9e3e", ground2: "#4f8f36", light: "#78bb4c", dark: "#3e7230", path: "#c09a5e", path2: "#a8824a", water: "#3b80c6", shore: "#d8c48a", leaf: "#2f6e2e", leaf2: "#43913a", leafH: "#6cbf4c", trunk: "#6b4528", rock: "#8d93a2", flowers: ["#f4f1e8", "#f2c84b", "#e86a8a", "#9b7bea"], outdoor: true, trees: "oak" },
    forest: { ground: "#3f7a34", ground2: "#376c2e", light: "#5a9a40", dark: "#2a5524", path: "#8a6a42", path2: "#73563a", water: "#2f6a9a", shore: "#a8935f", leaf: "#1f4f26", leaf2: "#2e6a30", leafH: "#4d9440", trunk: "#5a3a22", rock: "#7a8090", flowers: ["#f4f1e8", "#c58af0", "#f2c84b"], outdoor: true, trees: "mix" },
    village: { ground: "#64a444", ground2: "#57943c", light: "#80c050", dark: "#447a32", path: "#c9a46a", path2: "#b08c56", water: "#3b80c6", shore: "#d8c48a", leaf: "#2f6e2e", leaf2: "#43913a", leafH: "#6cbf4c", trunk: "#6b4528", rock: "#8d93a2", flowers: ["#f4f1e8", "#f2c84b", "#e86a8a"], outdoor: true, trees: "oak" },
    snow: { ground: "#e4edf5", ground2: "#d3e0ec", light: "#f8fbff", dark: "#b4c6d8", path: "#c8d4e0", path2: "#b0bfcf", water: "#6aa4d4", shore: "#ffffff", leaf: "#2e5a4a", leaf2: "#3d7060", leafH: "#ffffff", trunk: "#5a3a22", rock: "#8a95a8", flowers: ["#9be7ff"], outdoor: true, trees: "pine" },
    desert: { ground: "#e2b56c", ground2: "#d6a75c", light: "#f0cb88", dark: "#bf8f4a", path: "#cf9e58", path2: "#b8884a", water: "#3aa0b8", shore: "#f2d8a0", leaf: "#4f8a3a", leaf2: "#5fa046", leafH: "#86c25a", trunk: "#8a6a3a", rock: "#b0784a", flowers: ["#e86a8a", "#f2c84b"], outdoor: true, trees: "cactus" },
    swamp: { ground: "#4c5f3a", ground2: "#425434", light: "#627a48", dark: "#33442a", path: "#6e6040", path2: "#5a4e34", water: "#3a5a46", shore: "#4a5a3a", leaf: "#2c3f26", leaf2: "#3a5230", leafH: "#5a7a40", trunk: "#4a3a2a", rock: "#6a7068", flowers: ["#b7ff6a", "#c58af0"], outdoor: true, trees: "dead" },
    beach: { ground: "#e8d29a", ground2: "#dcc48a", light: "#f6e4b4", dark: "#c8b07a", path: "#d8be84", path2: "#c4a870", water: "#2f95c8", shore: "#ffffff", leaf: "#2f7a3a", leaf2: "#3f9a46", leafH: "#6cc85a", trunk: "#8a6a3a", rock: "#a0a4ae", flowers: ["#f2c84b"], outdoor: true, trees: "palm" },
    cave: { ground: "#3b3644", ground2: "#332f3c", light: "#4a4456", dark: "#26222e", path: "#433d4e", path2: "#3a3444", water: "#24456a", shore: "#4a4456", wallTop: "#17141c", wallFace: "#3e3848", rock: "#5a5468", flowers: ["#6ad7ff", "#b7ff6a"], enclosed: true, trees: "none" },
    dungeon: { ground: "#4a4652", ground2: "#423e4a", light: "#5a5662", dark: "#34303c", path: "#524e5a", path2: "#46424e", water: "#2a4a5a", shore: "#5a5662", wallTop: "#141218", wallFace: "#433e4c", rock: "#6a6474", flowers: [], enclosed: true, tiles: true, trees: "none" },
    interior: { ground: "#8a5a34", ground2: "#7c5030", light: "#9e6a40", dark: "#5e3c22", path: "#9a3a3a", path2: "#7a2a2a", water: "#3b80c6", shore: "#8a5a34", wallTop: "#2a1a10", wallFace: "#7a5236", rock: "#8a8f9e", flowers: [], enclosed: true, planks: true, trees: "none" },
    temple: { ground: "#8e93a2", ground2: "#80859a", light: "#a4a9b8", dark: "#686d7c", path: "#8a2a3a", path2: "#6e1f2e", water: "#3a7ab0", shore: "#a4a9b8", wallTop: "#22242c", wallFace: "#5e6274", rock: "#9aa0ae", flowers: [], enclosed: true, tiles: true, trees: "none" },
    volcano: { ground: "#3e2c2a", ground2: "#352523", light: "#4e3834", dark: "#261a18", path: "#4a3430", path2: "#3e2a26", water: "#ff6a1a", shore: "#5a2a1a", wallTop: "#120c0a", wallFace: "#3e2a26", rock: "#5a4440", flowers: [], enclosed: true, lava: true, trees: "none" }
  };
  const BIOME_ALIAS = { floresta: "forest", campo: "grass", planicie: "grass", vila: "village", aldeia: "village", cidade: "village", neve: "snow", gelo: "snow", deserto: "desert", pantano: "swamp", praia: "beach", caverna: "cave", masmorra: "dungeon", taverna: "interior", loja: "interior", templo: "temple", castelo: "temple", vulcao: "volcano" };

  /* ---------- objetos pré-desenhados ---------- */
  const objCache = new Map();
  function objImg(key, w, h, draw, outline = "#14121c") {
    if (objCache.has(key)) return objCache.get(key);
    const [c, x] = mk(w, h); draw(x, w, h);
    const out = crisp(c, outline); objCache.set(key, out); return out;
  }
  function treeImg(P, variant, seed) {
    const r = rng(seed + 1);
    return objImg(`tree:${variant}:${P.leaf}:${seed % 4}`, 34, 40, x => {
      if (variant === "pine") {
        x.fillStyle = P.trunk; x.fillRect(15, 32, 4, 7);
        for (let i = 0; i < 4; i++) { const w = 14 - i * 3, y = 28 - i * 7; x.fillStyle = P.leaf; x.beginPath(); x.moveTo(17 - w, y + 4); x.lineTo(17, y - 8); x.lineTo(17 + w, y + 4); x.closePath(); x.fill(); x.fillStyle = P.leaf2; x.beginPath(); x.moveTo(17 - w + 3, y + 2); x.lineTo(17, y - 7); x.lineTo(19, y + 2); x.closePath(); x.fill(); if (P.leafH === "#ffffff") { x.fillStyle = "#ffffff"; x.fillRect(17 - w + 2, y + 1, w, 2); } }
      } else if (variant === "dead") {
        x.strokeStyle = P.trunk; x.lineWidth = 3; x.beginPath(); x.moveTo(17, 39); x.lineTo(17, 18); x.lineTo(10, 8); x.moveTo(17, 22); x.lineTo(26, 12); x.moveTo(17, 28); x.lineTo(9, 22); x.stroke();
        x.fillStyle = P.leaf2; for (let i = 0; i < 8; i++) x.fillRect(6 + r() * 22 | 0, 6 + r() * 16 | 0, 2, 3);
      } else if (variant === "palm") {
        x.fillStyle = P.trunk; for (let i = 0; i < 8; i++) x.fillRect(15 + Math.round(Math.sin(i / 2) * 1.5), 14 + i * 3, 4, 3);
        x.fillStyle = P.leaf; for (const [dx, dy] of [[-12, -2], [12, -2], [-9, 6], [9, 6], [0, -8]]) { x.beginPath(); x.ellipse(17 + dx / 1.6, 12 + dy / 1.6, 10, 3, Math.atan2(dy, dx), 0, 7); x.fill(); }
        x.fillStyle = P.leafH; x.fillRect(14, 10, 6, 3); circle(x, 15, 14, 2, "#7a4f2c");
      } else if (variant === "cactus") {
        x.fillStyle = P.leaf; x.fillRect(14, 12, 7, 27); x.fillRect(7, 18, 4, 10); x.fillRect(7, 26, 8, 3); x.fillRect(24, 14, 4, 10); x.fillRect(20, 22, 8, 3);
        x.fillStyle = P.leafH; x.fillRect(15, 13, 2, 25); x.fillStyle = "#f2c84b"; x.fillRect(16, 10, 3, 2);
      } else {
        x.fillStyle = P.trunk; x.fillRect(14, 28, 6, 11); x.fillStyle = shade(P.trunk, -0.1); x.fillRect(14, 36, 2, 3);
        circle(x, 17, 18, 13, P.leaf); circle(x, 10, 20, 7, P.leaf); circle(x, 24, 20, 7, P.leaf);
        circle(x, 15, 14, 9, P.leaf2); circle(x, 22, 17, 7, P.leaf2); circle(x, 10, 17, 5, P.leaf2);
        circle(x, 13, 10, 4, P.leafH); circle(x, 19, 9, 3, P.leafH);
        x.fillStyle = shade(P.leaf, -0.08); for (let i = 0; i < 14; i++) { const a = r() * Math.PI, rr = 9 + r() * 4; x.fillRect(17 + Math.cos(a) * rr | 0, 20 + Math.sin(a) * rr * 0.8 | 0, 2, 1); }
        x.fillStyle = shade(P.leafH, 0.1); for (let i = 0; i < 6; i++) x.fillRect(9 + r() * 12 | 0, 8 + r() * 8 | 0, 1, 1);
        if (P.leafH === "#ffffff") { x.fillStyle = "#ffffff"; x.fillRect(8, 8, 16, 3); }
        if (r() > 0.6) { x.fillStyle = "#d0403a"; x.fillRect(9, 18, 2, 2); x.fillRect(22, 13, 2, 2); }
      }
    });
  }
  function rockImg(P, big, seed) {
    const w = big ? 22 : 12, h = big ? 18 : 10;
    return objImg(`rock:${P.rock}:${big}:${seed % 3}`, w, h, x => {
      x.fillStyle = shade(P.rock, -0.15); x.beginPath(); x.ellipse(w / 2, h / 2 + 1, w / 2 - 1, h / 2 - 1, 0, 0, 7); x.fill();
      x.fillStyle = P.rock; x.beginPath(); x.ellipse(w / 2 - 1, h / 2 - 1, w / 2 - 2, h / 2 - 2.5, 0, 0, 7); x.fill();
      x.fillStyle = shade(P.rock, 0.15); x.fillRect(w / 4 | 0, 2, w / 3 | 0, 2);
      if (big) { x.fillStyle = shade(P.rock, -0.2); x.fillRect(w / 2 + 2, h / 2, 1, 4); x.fillRect(w / 2 + 2, h / 2 + 3, 4, 1); }
      if (seed % 2 && P.light) { x.fillStyle = P.leaf || P.light; x.fillRect(2, h - 4, 3, 2); }
    });
  }
  function bushImg(P, seed) {
    return objImg(`bush:${P.leaf}:${seed % 3}`, 18, 14, x => {
      circle(x, 9, 8, 6, P.leaf); circle(x, 5, 9, 4, P.leaf); circle(x, 13, 9, 4, P.leaf);
      circle(x, 8, 6, 4, P.leaf2); circle(x, 7, 4, 2, P.leafH);
      if (seed % 3 === 0) { x.fillStyle = "#d0403a"; x.fillRect(5, 8, 2, 2); x.fillRect(11, 6, 2, 2); x.fillRect(9, 10, 2, 2); }
    });
  }
  function houseImg(seed) {
    const r = rng(seed);
    const roof = ["#a8453a", "#3f6aa8", "#7a5a3a", "#5a7a3a"][Math.floor(r() * 4)];
    return objImg(`house:${roof}`, 52, 52, x => {
      x.fillStyle = "#d8c8a4"; x.fillRect(4, 30, 44, 20);
      x.fillStyle = "#b8a684"; x.fillRect(4, 46, 44, 4);
      x.fillStyle = "#5a3a22"; x.fillRect(22, 36, 9, 14); x.fillStyle = "#f2c84b"; x.fillRect(28, 43, 1, 2);
      x.fillStyle = "#3a5a7a"; x.fillRect(8, 36, 8, 7); x.fillRect(37, 36, 8, 7); x.fillStyle = "#f2d27a"; x.fillRect(9, 37, 3, 2); x.fillRect(38, 37, 3, 2);
      x.fillStyle = "#5a3a22"; x.fillRect(11, 36, 1, 7); x.fillRect(40, 36, 1, 7);
      x.fillStyle = roof; x.beginPath(); x.moveTo(0, 32); x.lineTo(6, 4); x.lineTo(46, 4); x.lineTo(52, 32); x.closePath(); x.fill();
      x.fillStyle = shade(roof, -0.12); for (let y = 8; y < 32; y += 5) x.fillRect(2, y, 48, 1);
      x.fillStyle = shade(roof, 0.12); x.fillRect(6, 4, 40, 2);
      x.fillStyle = "#6a6a72"; x.fillRect(36, 0, 6, 9); x.fillStyle = "#4a4a52"; x.fillRect(36, 0, 6, 2);
    });
  }

  /* ---------- objetos animados (props) ---------- */
  const LIGHTS = { tocha: 52, lampiao: 44, vela: 26, fogueira: 74, lareira: 70, portal: 70, cristal: 44, cogumelo: 28, caldeirao: 36, altar: 40, fonte: 26, runa: 26 };
  const LIGHT_COLOR = { tocha: "#ffb347", lampiao: "#ffd27a", vela: "#ffd27a", fogueira: "#ff9a3c", lareira: "#ff9a3c", caldeirao: "#7dff8a", altar: "#ffe6a0", fonte: "#9be7ff", runa: "#9be7ff", cristal: "#6ad7ff", cogumelo: "#b7ff6a", portal: "#8a5cff" };

  function drawProp(x, p, t, stage) {
    const px = Math.round(p.px), py = Math.round(p.py);
    const c = p.color;
    const fl = Math.sin(t * 13 + px) * 0.5 + Math.sin(t * 7.3 + py) * 0.5;
    x.save(); x.translate(px, py);
    const sh = (w, h = 3) => { x.fillStyle = "rgba(0,0,0,.28)"; x.beginPath(); x.ellipse(0, 0, w, h, 0, 0, 7); x.fill(); };
    switch (p.type) {
      case "tocha": case "lampiao":
        sh(4, 2); x.fillStyle = "#4a3020"; x.fillRect(-1, -14, 3, 14); x.fillStyle = "#2a1a10"; x.fillRect(-2, -15, 5, 2);
        x.fillStyle = "#ff7a1a"; x.fillRect(-2, -21 - fl | 0, 5, 6 + fl | 0); x.fillStyle = "#ffd23f"; x.fillRect(-1, -19 - fl | 0, 3, 4 + fl | 0);
        if (stage && Math.random() < 0.06) stage.bursts.push({ x: px, y: py - 20, vx: (Math.random() - 0.5) * 6, vy: -18, life: 0, max: 0.6, color: "#ffb347", grav: 0 });
        break;
      case "vela": x.fillStyle = "#f4f1e8"; x.fillRect(-1, -6, 3, 6); x.fillStyle = "#ffd23f"; x.fillRect(0, -9 - (fl > 0 ? 1 : 0), 1, 3); break;
      case "fogueira": case "lareira":
        if (p.type === "lareira") { x.fillStyle = "#4b4450"; x.fillRect(-16, -26, 32, 26); x.fillStyle = "#2a2430"; x.fillRect(-16, -26, 32, 4); x.fillStyle = "#14101a"; x.fillRect(-10, -16, 20, 16); }
        else { sh(10, 4); x.fillStyle = "#6a6a72"; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.fillRect(Math.cos(a) * 9 - 1 | 0, Math.sin(a) * 4 - 1 | 0, 3, 2); } }
        x.fillStyle = "#5a3a22"; x.fillRect(-7, -3, 14, 3); x.fillRect(-4, -5, 3, 5); x.fillRect(2, -5, 3, 5);
        for (let i = 0; i < 5; i++) { const fh = 6 + Math.sin(t * 11 + i * 1.7) * 3 + (i % 2) * 3; x.fillStyle = i % 2 ? "#ffd23f" : "#ff7a1a"; x.fillRect(-6 + i * 2.6 | 0, -3 - fh | 0, 3, fh | 0); }
        x.fillStyle = "#fff4c0"; x.fillRect(-1, -7 - (fl > 0 ? 2 : 0), 2, 3);
        if (stage && Math.random() < 0.15) stage.bursts.push({ x: px + (Math.random() - 0.5) * 8, y: py - 10, vx: (Math.random() - 0.5) * 8, vy: -20 - Math.random() * 15, life: 0, max: 0.9, color: Math.random() > 0.5 ? "#ffb347" : "#ff6a2a", grav: 0 });
        break;
      case "portal": {
        const pc = c || "#8a5cff";
        sh(16, 5);
        x.globalAlpha = 0.35 + Math.sin(t * 3) * 0.1; x.fillStyle = pc; x.beginPath(); x.ellipse(0, 0, 15, 5, 0, 0, 7); x.fill(); x.globalAlpha = 1;
        x.fillStyle = "#4b4556"; x.fillRect(-15, -30, 4, 30); x.fillRect(11, -30, 4, 30); x.fillRect(-16, -34, 32, 5);
        x.fillStyle = "#6a6478"; x.fillRect(-16, -34, 32, 2);
        for (let i = 0; i < 5; i++) { x.strokeStyle = i % 2 ? pc : shade(pc, 0.3); x.globalAlpha = 0.85 - i * 0.12; x.lineWidth = 1; x.beginPath(); x.ellipse(0, -15, Math.max(1, 9 - i * 1.5 + Math.sin(t * 3 + i) * 0.8), Math.max(1, 13 - i * 2 + Math.sin(t * 2 + i)), 0, 0, 7); x.stroke(); }
        x.globalAlpha = 0.5; x.fillStyle = shade(pc, -0.25); x.beginPath(); x.ellipse(0, -15, 5, 8, 0, 0, 7); x.fill(); x.globalAlpha = 1;
        for (let i = 0; i < 10; i++) { const a = t * 2.4 + i * 0.63; x.fillStyle = i % 2 ? "#ffffff" : pc; x.fillRect(Math.cos(a) * 10 | 0, -15 + Math.sin(a) * 14 | 0, 1, 1); }
        if (stage && Math.random() < 0.2) stage.bursts.push({ x: px + (Math.random() - 0.5) * 18, y: py - Math.random() * 28, vx: 0, vy: -10, life: 0, max: 0.8, color: pc, grav: 0 });
        break;
      }
      case "cristal": { const cc = c || "#6ad7ff"; sh(7, 2); x.fillStyle = shade(cc, -0.25); x.beginPath(); x.moveTo(5, -9); x.lineTo(9, -4); x.lineTo(6, 0); x.lineTo(3, -4); x.closePath(); x.fill(); x.fillStyle = cc; x.beginPath(); x.moveTo(0, -16); x.lineTo(4, -6); x.lineTo(0, 0); x.lineTo(-4, -6); x.closePath(); x.fill(); x.fillStyle = shade(cc, 0.35); x.fillRect(-1, -13, 1, 7); x.fillStyle = shade(cc, -0.15); x.beginPath(); x.moveTo(-5, -7); x.lineTo(-8, -3); x.lineTo(-5, 0); x.lineTo(-3, -3); x.closePath(); x.fill(); if (Math.sin(t * 2 + px) > 0.95) { x.fillStyle = "#fff"; x.fillRect(-1, -15, 1, 1); x.fillRect(-2, -14, 3, 1); } break; }
      case "cogumelo": { const cc = c || "#b7ff6a"; x.fillStyle = "#e8e2cc"; x.fillRect(-1, -5, 2, 5); x.fillStyle = cc; x.globalAlpha = 0.75 + Math.sin(t * 3 + px) * 0.25; x.fillRect(-4, -8, 8, 3); x.fillRect(-2, -9, 4, 1); x.globalAlpha = 1; x.fillStyle = "#e8e2cc"; x.fillRect(5, -3, 2, 3); x.fillStyle = cc; x.fillRect(4, -5, 4, 2); break; }
      case "escada": x.fillStyle = "#14101a"; x.fillRect(-10, -10, 20, 14); for (let i = 0; i < 4; i++) { x.fillStyle = shade("#6a6478", -i * 0.08); x.fillRect(-10, -10 + i * 3, 20, 2); } break;
      case "porta": x.fillStyle = "#3a3544"; x.fillRect(-10, -26, 20, 26); x.fillStyle = c || "#6b4528"; x.fillRect(-8, -24, 16, 24); x.fillStyle = "#4a3020"; x.fillRect(-8, -17, 16, 1); x.fillRect(-8, -8, 16, 1); x.fillStyle = "#f2c84b"; x.fillRect(4, -12, 2, 2); break;
      case "bau": sh(8, 2); x.fillStyle = "#14121c"; x.fillRect(-8, -11, 16, 11); x.fillStyle = c || "#9a6430"; x.fillRect(-7, -10, 14, 9); x.fillStyle = shade(c || "#9a6430", 0.15); x.fillRect(-7, -10, 14, 3); x.fillStyle = "#c9a43a"; x.fillRect(-7, -7, 14, 1); x.fillRect(-1, -8, 2, 3); if (Math.sin(t * 2.5 + px) > 0.97) { x.fillStyle = "#fff"; x.fillRect(5, -10, 1, 1); } break;
      case "altar": sh(14, 4); x.fillStyle = c || "#8a8fa3"; x.fillRect(-13, -12, 26, 12); x.fillStyle = shade(c || "#8a8fa3", 0.15); x.fillRect(-14, -15, 28, 4); x.fillStyle = "#ffe6a0"; x.globalAlpha = 0.6 + fl * 0.2; x.fillRect(-1, -21, 3, 5); x.globalAlpha = 1; break;
      case "estatua": sh(8, 3); x.fillStyle = shade(c || "#9aa0ae", -0.15); x.fillRect(-8, -6, 16, 6); x.fillStyle = c || "#9aa0ae"; x.fillRect(-4, -26, 8, 20); x.fillRect(-3, -32, 6, 6); x.fillRect(-8, -24, 4, 10); x.fillRect(4, -24, 4, 10); x.fillStyle = shade(c || "#9aa0ae", 0.15); x.fillRect(-3, -26, 2, 18); break;
      case "poco": sh(11, 4); x.fillStyle = "#7a7682"; x.beginPath(); x.ellipse(0, -5, 10, 6, 0, 0, 7); x.fill(); x.fillStyle = "#1a2a3a"; x.beginPath(); x.ellipse(0, -6, 6, 3.5, 0, 0, 7); x.fill(); x.fillStyle = "#4a3020"; x.fillRect(-10, -20, 2, 15); x.fillRect(8, -20, 2, 15); x.fillStyle = "#8b4a2a"; x.fillRect(-12, -23, 24, 4); break;
      case "placa": sh(5, 2); x.fillStyle = "#5a3a22"; x.fillRect(-1, -12, 2, 12); x.fillStyle = c || "#b08350"; x.fillRect(-8, -16, 16, 8); x.fillStyle = "#5a3a22"; x.fillRect(-6, -14, 12, 1); x.fillRect(-6, -11, 8, 1); break;
      case "barril": sh(6, 2); x.fillStyle = "#14121c"; x.fillRect(-6, -13, 12, 13); x.fillStyle = c || "#8a5a2b"; x.fillRect(-5, -12, 10, 11); x.fillStyle = "#4a4a52"; x.fillRect(-5, -10, 10, 1); x.fillRect(-5, -4, 10, 1); x.fillStyle = shade(c || "#8a5a2b", 0.15); x.fillRect(-5, -12, 10, 2); break;
      case "mesa": sh(14, 4); x.fillStyle = c || "#7a4f2c"; x.fillRect(-13, -12, 26, 9); x.fillStyle = shade(c || "#7a4f2c", 0.12); x.fillRect(-13, -12, 26, 2); x.fillStyle = "#4a3020"; x.fillRect(-12, -3, 2, 3); x.fillRect(10, -3, 2, 3); x.fillStyle = "#e8e2cc"; x.fillRect(-6, -14, 4, 3); x.fillStyle = "#c9a43a"; x.fillRect(4, -14, 3, 3); break;
      case "balcao": sh(26, 4); x.fillStyle = c || "#6b4528"; x.fillRect(-26, -14, 52, 14); x.fillStyle = shade(c || "#6b4528", 0.15); x.fillRect(-27, -16, 54, 3); x.fillStyle = "#d0403a"; x.fillRect(-18, -20, 4, 5); x.fillStyle = "#5fd0c9"; x.fillRect(-10, -19, 3, 4); x.fillStyle = "#f2c84b"; x.fillRect(12, -18, 5, 3); x.fillStyle = "#7b4fc4"; x.fillRect(4, -20, 3, 5); break;
      case "lapide": sh(6, 2); x.fillStyle = c || "#8a8f9e"; x.fillRect(-5, -12, 10, 12); x.beginPath(); x.arc(0, -12, 5, Math.PI, 0); x.fill(); x.fillStyle = "#4b4f5e"; x.fillRect(-1, -14, 2, 8); x.fillRect(-3, -12, 6, 2); break;
      case "caldeirao": sh(9, 3); x.fillStyle = "#2a2a30"; x.beginPath(); x.arc(0, -6, 8, 0, Math.PI); x.fill(); x.fillRect(-9, -8, 18, 3); x.fillStyle = c || "#7dff8a"; x.fillRect(-7, -8, 14, 2); for (let i = 0; i < 3; i++) { const b = ((t * 16 + i * 7) % 18); x.globalAlpha = 1 - b / 18; x.fillRect(-4 + i * 4, -10 - b | 0, 2, 2); } x.globalAlpha = 1; break;
      case "teia": x.strokeStyle = "rgba(230,230,240,.55)"; x.lineWidth = 1; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(0, -10); x.lineTo(Math.cos(i * 1.05) * 14, -10 + Math.sin(i * 1.05) * 10); x.stroke(); } for (let rr = 4; rr < 14; rr += 4) { x.beginPath(); x.ellipse(0, -10, rr, rr * 0.7, 0, 0, 7); x.stroke(); } break;
      case "ossos": x.fillStyle = "#e8e2cc"; x.fillRect(-7, -2, 9, 2); x.fillRect(-8, -3, 2, 4); x.fillRect(1, -3, 2, 4); x.fillRect(4, -5, 5, 5); x.fillStyle = "#14121c"; x.fillRect(5, -3, 1, 1); x.fillRect(7, -3, 1, 1); break;
      case "fonte": sh(16, 5); x.fillStyle = "#8a8fa3"; x.beginPath(); x.ellipse(0, -4, 15, 7, 0, 0, 7); x.fill(); x.fillStyle = c || "#4a90d0"; x.beginPath(); x.ellipse(0, -5, 12, 5, 0, 0, 7); x.fill(); x.fillStyle = "#a4a9b8"; x.fillRect(-2, -18, 4, 13); for (let i = 0; i < 8; i++) { const ph = (t * 1.2 + i / 8) % 1; x.fillStyle = "#cfefff"; x.fillRect(Math.cos(i) * 9 * ph | 0, -18 + ph * 13 + ph * ph * 4 | 0, 1, 2); } break;
      case "carroca": sh(18, 4); x.fillStyle = "#7a4f2c"; x.fillRect(-18, -16, 30, 10); x.fillStyle = "#a97945"; x.fillRect(-18, -16, 30, 2); circle(x, -12, -5, 5, "#3a2a1a"); circle(x, 6, -5, 5, "#3a2a1a"); x.fillStyle = "#a97945"; x.fillRect(12, -10, 12, 2); break;
      case "estante": x.fillStyle = c || "#6b4528"; x.fillRect(-12, -30, 24, 30); x.fillStyle = "#2a1a10"; for (let k = 0; k < 3; k++) x.fillRect(-10, -28 + k * 9, 20, 7); for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) { x.fillStyle = ["#d0403a", "#5fd0c9", "#7b4fc4", "#f2c84b", "#6cbf4a"][(i + k) % 5]; x.fillRect(-9 + i * 4, -27 + k * 9, 3, 6); } break;
      case "alavanca": { sh(5, 2); x.fillStyle = "#4a4652"; x.fillRect(-5, -4, 10, 4); const on = p.on ? 1 : -1; x.strokeStyle = "#8a8f9e"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -3); x.lineTo(on * 5, -11); x.stroke(); x.fillStyle = "#d0403a"; x.fillRect(on * 5 - 1, -13, 3, 3); break; }
      case "runa": { sh(7, 2); x.fillStyle = "#5a5f70"; x.fillRect(-6, -18, 12, 18); x.fillStyle = "#6e7486"; x.fillRect(-6, -18, 12, 3); const g = 0.5 + Math.sin(t * 2 + px) * 0.5; x.fillStyle = c || "#6ad7ff"; x.globalAlpha = 0.4 + g * 0.6; x.fillRect(-2, -14, 4, 1); x.fillRect(-1, -14, 1, 8); x.fillRect(-3, -10, 6, 1); x.fillRect(1, -8, 2, 2); x.globalAlpha = 1; break; }
      case "placa_pressao": x.fillStyle = "#5a5662"; x.fillRect(-7, -4, 14, 7); x.fillStyle = p.on ? "#3a3640" : "#6e6a78"; x.fillRect(-6, -3, 12, 5); break;
      case "arvore": { const img = treeImg(BIOMES.grass, "oak", px + py); x.drawImage(img, -17 + Math.round(Math.sin(t * 1.3 + px) * 0.6), -38); break; }
      default: sh(7, 2); x.fillStyle = c || "#8a8f9e"; x.fillRect(-6, -8, 12, 8); x.fillStyle = shade(c || "#8a8f9e", 0.18); x.fillRect(-5, -9, 9, 2);
    }
    x.restore();
  }

  /* ---------- gerador de mapa ---------- */
  const ARENA = { x0: 50, x1: 290, y0: 70, y1: 168 }; // área livre para os personagens
  const inArena = (x, y) => x > ARENA.x0 && x < ARENA.x1 && y > ARENA.y0 && y < ARENA.y1;

  function generate(recipe) {
    const biomeKey = BIOMES[recipe.biome] ? recipe.biome : (BIOME_ALIAS[recipe.biome] || "grass");
    const P = { ...BIOMES[biomeKey] };
    const pal = recipe.palette || {};
    for (const k of ["ground", "ground2", "light", "dark", "path", "water", "leaf", "leaf2", "leafH", "wallFace", "rock"]) if (isHex(pal[k])) P[k] = pal[k];
    const R = rng(hashStr(recipe.id || JSON.stringify(recipe).slice(0, 300)));
    const feats = new Set((recipe.features || []).map(String));
    const dens = Object.assign({ trees: P.outdoor ? 0.6 : 0, rocks: 0.4, flowers: P.outdoor ? 0.5 : 0, grass: P.outdoor ? 0.7 : 0 }, recipe.density || {});
    const [base, bx] = mk(W, H);
    const [mask, mx] = mk(W, H);
    const blocked = [];
    const isBlocked = (x, y, r) => blocked.some(b => Math.hypot(b.x - x, b.y - y) < b.r + r);
    const objs = [];

    // chão
    bx.fillStyle = P.ground; bx.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { bx.fillStyle = P.ground2; bx.beginPath(); bx.ellipse(R() * W, R() * H, 10 + R() * 26, 6 + R() * 14, R() * 3, 0, 7); bx.fill(); }
    if (P.tiles) for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) { bx.fillStyle = (x / T + y / T) % 2 ? P.ground : P.ground2; bx.fillRect(x, y, T, T); bx.fillStyle = P.dark; bx.fillRect(x, y, T, 1); bx.fillRect(x, y, 1, T); bx.fillStyle = P.light; bx.fillRect(x + 1, y + 1, T - 2, 1); if (R() > 0.85) { bx.fillStyle = P.dark; bx.fillRect(x + 4 + R() * 6 | 0, y + 5 + R() * 6 | 0, 3, 1); } }
    if (P.planks) for (let y = 0; y < H; y += 8) { bx.fillStyle = (y / 8) % 2 ? P.ground : P.ground2; bx.fillRect(0, y, W, 8); bx.fillStyle = P.dark; bx.fillRect(0, y, W, 1); for (let x = ((y / 8) % 3) * 22; x < W; x += 66) bx.fillRect(x, y, 1, 8); bx.fillStyle = P.light; for (let k = 0; k < 6; k++) bx.fillRect(R() * W | 0, y + 3, 4, 1); }
    for (let i = 0; i < 900; i++) { bx.fillStyle = R() > 0.5 ? P.light : P.dark; bx.fillRect(R() * W | 0, R() * H | 0, 1, 1); }
    if (biomeKey === "cave" || biomeKey === "volcano") for (let i = 0; i < 18; i++) { bx.strokeStyle = P.dark; bx.lineWidth = 1; bx.beginPath(); let x = R() * W, y = R() * H; bx.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - 0.5) * 16; y += (R() - 0.5) * 10; bx.lineTo(x, y); } bx.stroke(); }
    if (biomeKey === "desert" || biomeKey === "beach") for (let i = 0; i < 30; i++) { bx.strokeStyle = P.dark; bx.globalAlpha = 0.35; bx.beginPath(); const y = R() * H, x = R() * W; bx.moveTo(x, y); bx.quadraticCurveTo(x + 12, y - 3, x + 24, y); bx.stroke(); bx.globalAlpha = 1; }

    // caminhos
    const curve = (ctx, pts) => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); } ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); };
    const stroke = (pts, w, color) => { bx.strokeStyle = color; bx.lineWidth = w; bx.lineCap = "round"; bx.lineJoin = "round"; curve(bx, pts); bx.stroke(); };
    const wobble = (x0, y0, x1, y1, n, amp) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; const j = i && i < n; return [x0 + (x1 - x0) * k + (j ? (R() - 0.5) * amp : 0), y0 + (y1 - y0) * k + (j ? (R() - 0.5) * amp : 0)]; });
    const paths = [];
    if (feats.has("path") || feats.has("road_cross") || biomeKey === "village") paths.push(wobble(-10, 122 + (R() - 0.5) * 24, W + 10, 116 + (R() - 0.5) * 24, 6, 18));
    if (feats.has("road_cross") || (biomeKey === "village" && R() > 0.4)) paths.push(wobble(160 + (R() - 0.5) * 50, -10, 160 + (R() - 0.5) * 50, H + 10, 5, 18));
    if (feats.has("carpet")) { bx.fillStyle = P.path; bx.fillRect(W / 2 - 14, 30, 28, H); bx.fillStyle = "#c9a43a"; bx.fillRect(W / 2 - 14, 30, 2, H); bx.fillRect(W / 2 + 12, 30, 2, H); bx.fillStyle = P.path2; for (let y = 36; y < H; y += 12) bx.fillRect(W / 2 - 4, y, 8, 4); }
    for (const pts of paths) { stroke(pts, 26, shade(P.path, -0.14)); stroke(pts, 22, P.path); stroke(pts, 9, P.path2); }
    for (const pts of paths) for (let i = 0; i < 80; i++) { const s = pts[Math.floor(R() * (pts.length - 1))]; bx.fillStyle = R() > 0.5 ? shade(P.path, 0.12) : shade(P.path, -0.2); bx.fillRect(s[0] + (R() - 0.5) * 50 | 0, s[1] + (R() - 0.5) * 14 | 0, R() > 0.8 ? 2 : 1, 1); }

    // água / lava
    const water = [];
    const lavaish = !!(P.lava || feats.has("lava"));
    if (feats.has("river")) water.push({ pts: wobble(70 + R() * 180, -10, 70 + R() * 180, H + 10, 5, 50), w: 24 });
    if (feats.has("lake") || biomeKey === "swamp") { const lx = R() > 0.5 ? 46 + R() * 30 : 250 + R() * 30, ly = R() > 0.5 ? 48 : 160; water.push({ ellipse: [lx, ly, 32 + R() * 14, 16 + R() * 8] }); if (biomeKey === "swamp") water.push({ ellipse: [W - lx, H - ly + 10, 26, 13] }); }
    if (feats.has("sea") || biomeKey === "beach") water.push({ rect: [0, 0, W, 34 + R() * 8] });
    if (lavaish) water.push({ ellipse: [R() > 0.5 ? 42 : 278, 152, 36, 18] }, { pts: wobble(-10, 46, W + 10, 50, 4, 10), w: 12 });
    const waterColor = lavaish ? "#ff6a1a" : P.water;
    const fillWater = (ctx, color, grow) => { ctx.fillStyle = color; ctx.strokeStyle = color; for (const w of water) { if (w.pts) { ctx.lineWidth = w.w + grow * 2; ctx.lineCap = "round"; curve(ctx, w.pts); ctx.stroke(); } else if (w.ellipse) { const [a, b, c2, d] = w.ellipse; ctx.beginPath(); ctx.ellipse(a, b, c2 + grow, d + grow, 0, 0, 7); ctx.fill(); } else if (w.rect) { const [a, b, c2, d] = w.rect; ctx.fillRect(a, b, c2, d + grow); } } };
    if (water.length) {
      fillWater(bx, lavaish ? "#5a2a1a" : P.shore, 4);
      fillWater(bx, shade(waterColor, -0.14), 1);
      fillWater(bx, waterColor, 0);
      fillWater(mx, "#ffffff", 0);
      for (const w of water) { for (const s of (w.pts || [])) blocked.push({ x: s[0], y: s[1], r: w.w / 2 + 6 }); if (w.ellipse) blocked.push({ x: w.ellipse[0], y: w.ellipse[1], r: Math.max(w.ellipse[2], w.ellipse[3]) + 4 }); if (w.rect) for (let x = 0; x < W; x += 20) blocked.push({ x, y: w.rect[3] / 2, r: w.rect[3] / 2 + 6 }); }
      const river = water.find(w => w.pts && w.w > 20);
      if (river && paths.length) { const ry = paths[0][3] ? paths[0][3][1] : 120; const rx = river.pts.reduce((a, p) => Math.abs(p[1] - ry) < Math.abs(a[1] - ry) ? p : a)[0]; bx.fillStyle = "#5a3a22"; bx.fillRect(rx - 21, ry - 10, 42, 20); bx.fillStyle = "#a97945"; for (let k = -19; k < 20; k += 4) bx.fillRect(rx + k, ry - 9, 3, 18); bx.fillStyle = "#7a4f2c"; bx.fillRect(rx - 21, ry - 10, 42, 2); bx.fillRect(rx - 21, ry + 8, 42, 2); }
    }

    // paredes (lugares fechados)
    if (P.enclosed) {
      const wallH = 30;
      const rough = biomeKey === "cave" || biomeKey === "volcano";
      const topEdge = x => rough ? wallH + Math.sin(x / 23 + 1) * 4 + Math.sin(x / 9) * 2 : wallH;
      for (let x = 0; x < W; x++) { const e = topEdge(x) | 0; bx.fillStyle = P.wallTop; bx.fillRect(x, 0, 1, e - 14); bx.fillStyle = P.wallFace; bx.fillRect(x, e - 14, 1, 14); bx.fillStyle = shade(P.wallFace, 0.1); bx.fillRect(x, e - 14, 1, 1); bx.fillStyle = shade(P.wallFace, -0.18); bx.fillRect(x, e - 1, 1, 2); }
      if (!rough) { bx.fillStyle = shade(P.wallFace, -0.12); for (let y = wallH - 14, k = 0; y < wallH; y += 5, k++) { bx.fillRect(0, y, W, 1); for (let x = k % 2 ? 0 : 8; x < W; x += 16) bx.fillRect(x, y, 1, 5); } }
      else for (let i = 0; i < 70; i++) { bx.fillStyle = R() > 0.5 ? shade(P.wallFace, 0.08) : shade(P.wallFace, -0.1); bx.fillRect(R() * W | 0, wallH - 13 + R() * 10 | 0, 3 + R() * 6 | 0, 2); }
      bx.fillStyle = P.wallTop; bx.fillRect(0, 0, 8, H); bx.fillRect(W - 8, 0, 8, H); bx.fillRect(0, H - 6, W, 6);
      bx.fillStyle = P.wallFace; bx.fillRect(8, wallH - 2, 2, H - wallH - 4); bx.fillRect(W - 10, wallH - 2, 2, H - wallH - 4); bx.fillRect(0, H - 8, W, 2);
      if (biomeKey === "interior") for (const wx of [70, 250]) { bx.fillStyle = "#2a1a10"; bx.fillRect(wx - 9, 13, 18, 13); bx.fillStyle = "#9ad0f0"; bx.fillRect(wx - 7, 15, 14, 9); bx.fillStyle = "#cfeaff"; bx.fillRect(wx - 6, 16, 4, 2); bx.fillStyle = "#2a1a10"; bx.fillRect(wx - 1, 15, 2, 9); bx.fillRect(wx - 7, 19, 14, 1); }
      const g = bx.createLinearGradient(0, wallH, 0, wallH + 10); g.addColorStop(0, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)"); bx.fillStyle = g; bx.fillRect(0, wallH, W, 10);
      for (let x = 0; x < W; x += 8) blocked.push({ x, y: 18, r: 15 });
      if (feats.has("rooms")) { const cx = 90 + R() * 140; bx.fillStyle = P.wallTop; bx.fillRect(cx, wallH, 12, 34); bx.fillStyle = P.wallFace; bx.fillRect(cx, wallH + 26, 12, 10); blocked.push({ x: cx + 6, y: wallH + 18, r: 18 }); }
      if (feats.has("chasm")) { const cx = R() > 0.5 ? 42 : 276; bx.fillStyle = "#050308"; bx.beginPath(); bx.ellipse(cx, 152, 30, 14, 0, 0, 7); bx.fill(); bx.fillStyle = shade(P.ground, -0.25); bx.beginPath(); bx.ellipse(cx, 148, 30, 9, 0, Math.PI, 0); bx.fill(); blocked.push({ x: cx, y: 152, r: 30 }); }
    }

    // casas e cercas
    if (feats.has("houses") || biomeKey === "village") {
      const n = 2 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) { const hx = 34 + i * (250 / n) + R() * 20, hy = 56; if (isBlocked(hx, hy, 20)) continue; objs.push({ kind: "img", img: houseImg(hashStr(recipe.id + i)), x: hx, y: hy, ox: 26, oy: 52 }); blocked.push({ x: hx, y: hy - 12, r: 30 }); bx.fillStyle = "rgba(0,0,0,.25)"; bx.fillRect(hx - 22, hy - 3, 48, 5); }
    }
    if (feats.has("fence") || biomeKey === "village") for (let fx = 10; fx < W - 10; fx += 8) { if (fx > 120 && fx < 200) continue; objs.push({ kind: "fence", x: fx, y: 186 }); }

    // vegetação e rochas
    const place = (count, r, fn, edgeBias) => {
      for (let i = 0, tries = 0; i < count && tries < count * 14; tries++) {
        const x = 8 + R() * (W - 16), y = (P.enclosed ? 40 : 14) + R() * (H - (P.enclosed ? 50 : 18));
        if (inArena(x, y) && R() < edgeBias) continue;
        if (isBlocked(x, y, r)) continue;
        blocked.push({ x, y, r }); fn(x, y); i++;
      }
    };
    if (P.trees !== "none") {
      const nTrees = Math.round(dens.trees * (biomeKey === "forest" ? 30 : 18));
      place(nTrees, 11, (x, y) => { const v = P.trees === "mix" ? (R() > 0.4 ? "oak" : "pine") : P.trees; objs.push({ kind: "tree", img: treeImg(P, v, (x * 7 + y) | 0), x, y, ox: 17, oy: 38, ph: R() * 6 }); bx.fillStyle = "rgba(0,0,0,.22)"; bx.beginPath(); bx.ellipse(x + 3, y, 12, 5, 0, 0, 7); bx.fill(); }, 0.97);
      if (P.trees !== "cactus") place(Math.round(dens.trees * 10), 7, (x, y) => objs.push({ kind: "img", img: bushImg(P, (x + y) | 0), x, y, ox: 9, oy: 13 }), 0.9);
    }
    place(Math.round(dens.rocks * (P.enclosed ? 14 : 8)), 8, (x, y) => { const big = R() > 0.55; objs.push({ kind: "img", img: rockImg(P, big, (x * 3 + y) | 0), x, y, ox: big ? 11 : 6, oy: big ? 16 : 9 }); }, 0.9);
    if (biomeKey === "cave" || biomeKey === "volcano") place(10, 6, (x, y) => objs.push({ kind: "stalag", x, y, h: 8 + R() * 10 }), 0.95);
    if (biomeKey === "swamp") { const w = water.find(w => w.ellipse); if (w) for (let i = 0; i < 10; i++) { const [a, b, c2, d] = w.ellipse; const ang = R() * 6.28, rr = R() * 0.8; objs.push({ kind: "lily", x: a + Math.cos(ang) * c2 * rr, y: b + Math.sin(ang) * d * rr, flat: true }); } }

    // grama animada e flores
    const md = mx.getImageData(0, 0, W, H).data;
    const onGround = (x, y) => md[((y | 0) * W + (x | 0)) * 4 + 3] === 0 && !blocked.some(b => Math.hypot(b.x - x, b.y - y) < b.r * 0.7) && !(P.enclosed && y < 38);
    const nearPath = (x, y) => paths.some(pts => pts.some(s => Math.abs(s[0] - x) < 34 && Math.abs(s[1] - y) < 13));
    const tufts = [], flowers = [];
    for (let i = 0; i < dens.grass * 300; i++) { const x = R() * W, y = 10 + R() * (H - 10); if (!onGround(x, y) || nearPath(x, y)) continue; tufts.push({ x: x | 0, y: y | 0, h: 3 + (R() * 3 | 0), c: R() > 0.5 ? P.light : P.dark, ph: x * 0.07 + R() }); }
    for (let i = 0; i < dens.flowers * 60; i++) { const x = R() * W, y = 12 + R() * (H - 12); if (!onGround(x, y) || !P.flowers.length || nearPath(x, y)) continue; flowers.push({ x: x | 0, y: y | 0, c: P.flowers[Math.floor(R() * P.flowers.length)], ph: R() * 6 }); }

    // objetos da receita
    const props = [];
    for (const p of (recipe.props || []).slice(0, 12)) {
      const px = clamp(p.x ?? R(), 0.05, 0.95) * W;
      let py = clamp(p.y ?? (P.enclosed ? 0.3 : 0.3), P.enclosed ? 0.24 : 0.1, 0.95) * H;
      if ((p.type === "tocha" || p.type === "lampiao") && P.enclosed && p.y == null) py = 44;
      props.push({ ...p, px, py });
    }
    return { P, biome: biomeKey, base, mask: md, tufts, flowers, objs, props, particles: recipe.particles || (P.outdoor ? "leaves" : "dust"), darkness: clamp(Number(recipe.darkness) || 0, 0, 0.92), tint: recipe.tint, outdoor: !!P.outdoor, lavaish, hasWater: water.length > 0 };
  }

  function makeAmbient(kind) {
    const n = { fireflies: 22, rain: 120, snow: 80, embers: 30, dust: 40, fog: 7, bubbles: 14, leaves: 14, sparkles: 26 }[kind] || 0;
    return Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.4 + Math.random(), p: Math.random() * 6.28 }));
  }

  /* ---------- palco ---------- */
  class Stage {
    constructor(canvas) {
      this.cv = canvas; this.x = canvas.getContext("2d");
      canvas.width = W; canvas.height = H; this.x.imageSmoothingEnabled = false;
      this.map = null; this.recipe = null; this.ambient = []; this.bursts = []; this.splashes = [];
      this.entities = new Map(); this.floats = []; this.projectiles = []; this.title = null;
      this.fade = 0; this.fadeDir = 0; this.shake = 0; this.flashScreen = 0; this.t = 0; this.last = performance.now();
      [this.dark] = mk(W, H);
      this.vignette = (() => { const [c, x] = mk(W, H); const g = x.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.42)"); x.fillStyle = g; x.fillRect(0, 0, W, H); return c; })();
      this.clouds = Array.from({ length: 3 }, (_, i) => ({ x: i * 130, y: 30 + i * 55, r: 50 + i * 12 }));
      this.onClickThing = null;
      canvas.addEventListener("click", e => this._click(e));
      const loop = now => { try { this._frame(now); } catch (e) { console.error(e); } requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    async setScene(recipe, { instant = false, title = "", sub = "" } = {}) {
      if (!recipe) return;
      if (!instant) { this.fadeDir = 1; await wait(280); }
      this.recipe = recipe; this.map = generate(recipe); this.ambient = makeAmbient(this.map.particles); this.bursts = [];
      for (const e of [...this.entities.values()]) { if (e.side === "hero") { e.x = -12 - Math.random() * 24; e.y = e.ay; e.tx = null; } else this.entities.delete(e.id); }
      if (!instant) this.fadeDir = -1; else this.fade = 0;
      if (title) this.title = { text: title, sub, born: this.t + 0.25 };
    }
    upgradeScene(recipe) { this.recipe = recipe; this.map = generate(recipe); this.ambient = makeAmbient(this.map.particles); }
    showTitle(text, sub = "") { this.title = { text, sub, born: this.t }; }

    _anchorHero(i, n) { if (n === 1) return [104, 126]; return ([[100, 124], [78, 108], [80, 144], [122, 104], [122, 146]][i]) || [90, 124]; }
    _anchorFoe(i, n, hostile) {
      if (!hostile) return ([[178, 88], [208, 84], [148, 86], [238, 90]][i % 4]);
      if (n === 1) return [228, 122];
      return [[224, 120], [250, 100], [248, 144], [204, 104], [204, 142], [274, 122], [274, 88], [274, 158]][i % 8];
    }

    setHeroes(list) {
      const ids = new Set();
      list.forEach((h, i) => {
        ids.add(h.id);
        const [ax, ay] = this._anchorHero(i, list.length);
        let e = this.entities.get(h.id);
        if (!e) { e = { id: h.id, side: "hero", alpha: 1, x: -14 - i * 12, y: ay, face: 1, ph: Math.random() * 6, next: 0 }; this.entities.set(h.id, e); }
        Object.assign(e, { name: h.name, spr: h.spr, scale: 1, ax, ay, hp: h.hp, maxHp: h.maxHp, active: !!h.active });
        e.down = h.hp !== undefined && h.hp <= 0;
      });
      for (const [id, e] of this.entities) if (e.side === "hero" && !ids.has(id)) this.entities.delete(id);
    }

    syncEntities(list) {
      const keep = new Set();
      const visible = list.filter(e => e.hp == null || e.hp > 0 || e.hostile === false);
      const hostiles = visible.filter(e => e.hostile !== false), friends = visible.filter(e => e.hostile === false);
      const assign = (arr, hostile) => arr.forEach((e, i) => {
        keep.add(e.id);
        let ent = this.entities.get(e.id);
        const spr = window.Sprites.creature(e.kind || "monstro");
        const [ax, ay] = this._anchorFoe(i, arr.length, hostile);
        if (!ent) { ent = { id: e.id, side: "foe", alpha: hostile ? 1 : 0, x: hostile ? W + 14 + i * 10 : ax, y: ay, face: -1, ph: Math.random() * 6, next: 0 }; this.entities.set(e.id, ent); if (hostile) window.Sfx && Sfx.play("spawn"); }
        Object.assign(ent, { name: e.name, kind: e.kind, spr, scale: spr.scale || 1, ax, ay, hp: e.hp, maxHp: e.maxHp, hostile });
      });
      assign(hostiles, true); assign(friends, false);
      for (const [id, ent] of this.entities) if (ent.side === "foe" && !keep.has(id) && !ent.dying) ent.dying = this.t;
    }
    refreshSprites() { for (const e of this.entities.values()) if (e.kind) { const s = window.Sprites.creature(e.kind); e.spr = s; e.scale = s.scale || 1; } }

    _h(e) { return e.spr ? e.spr.img.height * e.scale : 16; }
    float(id, text, color = "#fff", big = false) { const e = this.entities.get(id); if (!e) return; this.floats.push({ x: e.x, y: e.y - this._h(e) - 2, text: String(text), color, big, born: this.t }); }
    burst(x, y, color, n = 10, speed = 40, grav = 60) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = speed * (0.4 + Math.random()); this.bursts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, life: 0, max: 0.4 + Math.random() * 0.4, color, grav }); } }

    async attack(attId, tgtId, style = "melee") {
      const a = this.entities.get(attId), b = this.entities.get(tgtId);
      if (!a || !b) return;
      a.face = b.x >= a.x ? 1 : -1;
      if (style === "melee") { window.Sfx && Sfx.play("swing"); a.lunge = { start: this.t, dx: b.x - a.x, dy: b.y - a.y }; await wait(230); }
      else {
        window.Sfx && Sfx.play(style === "magic" || style === "fire" ? "magic" : "arrow");
        this.projectiles.push({ x0: a.x + a.face * 6, y0: a.y - this._h(a) * 0.55, x1: b.x, y1: b.y - this._h(b) * 0.5, start: this.t, dur: 0.38, style });
        await wait(390);
      }
    }
    hurt(id, amount, crit) {
      const e = this.entities.get(id); if (!e) return;
      e.hurtAt = this.t; this.shake = crit ? 6 : 2.5; if (crit) this.flashScreen = 0.45;
      this.burst(e.x, e.y - this._h(e) * 0.5, crit ? "#ffd23f" : "#ff6b5e", crit ? 18 : 9, crit ? 60 : 40);
      this.float(id, (crit ? "CRÍTICO! " : "") + "-" + amount, crit ? "#ffd23f" : "#ff6b5e", crit);
    }
    miss(id) { const e = this.entities.get(id); if (e) e.dodge = this.t; this.float(id, "errou", "#c6cbe0"); }
    heal(id, amount) { const e = this.entities.get(id); if (!e) return; e.healAt = this.t; this.float(id, typeof amount === "number" ? "+" + amount : String(amount), "#6cf08f"); for (let i = 0; i < 12; i++) this.bursts.push({ x: e.x + (Math.random() - 0.5) * 12, y: e.y - Math.random() * 6, vx: 0, vy: -20 - Math.random() * 20, life: 0, max: 0.8, color: i % 2 ? "#6cf08f" : "#d8ffe0", grav: 0 }); }
    kill(id) { const e = this.entities.get(id); if (e && !e.dying) e.dying = this.t; }
    glow(id, color = "#ffd23f") { const e = this.entities.get(id); if (!e) return; for (let i = 0; i < 26; i++) this.bursts.push({ x: e.x + (Math.random() - 0.5) * 16, y: e.y, vx: (Math.random() - 0.5) * 6, vy: -30 - Math.random() * 40, life: 0, max: 1, color, grav: 0 }); }
    puzzleFx() { for (const p of (this.map ? this.map.props : [])) if (["runa", "altar", "portal", "alavanca", "placa_pressao", "estatua"].includes(p.type)) { p.on = true; this.burst(p.px, p.py - 10, "#9be7ff", 16, 30, -10); } }

    _click(ev) {
      if (!this.onClickThing || !this.map) return;
      const r = this.cv.getBoundingClientRect();
      const mxp = (ev.clientX - r.left) / r.width * W, myp = (ev.clientY - r.top) / r.height * H;
      for (const e of this.entities.values()) { if (e.side === "hero" || !e.spr || e.dying) continue; const w = e.spr.img.width * e.scale, h = this._h(e); if (Math.abs(mxp - e.x) < w / 2 + 3 && myp > e.y - h - 3 && myp < e.y + 4) return this.onClickThing({ type: "entity", id: e.id, name: e.name }); }
      for (const p of this.map.props) if (Math.abs(mxp - p.px) < 14 && myp > p.py - 30 && myp < p.py + 6) return this.onClickThing({ type: "prop", name: p.name || p.type });
    }

    _updateEntity(e, dt, combat) {
      if (this.t > e.next && !e.lunge && !e.down) {
        const r = combat ? 4 : (e.side === "hero" ? 12 : 8);
        e.tx = e.ax + (Math.random() - 0.5) * r * 2; e.ty = e.ay + (Math.random() - 0.5) * r;
        e.next = this.t + 2 + Math.random() * 4;
      }
      if (e.tx == null || Math.abs(e.x - e.ax) > 28) { e.tx = e.ax; e.ty = e.ay; }
      const dx = e.tx - e.x, dy = e.ty - e.y, dist = Math.hypot(dx, dy);
      const speed = Math.abs(e.x - e.ax) > 28 ? 70 : 18;
      e.moving = dist > 0.8 && !e.down;
      if (e.moving) { const k = Math.min(1, speed * dt / dist); e.x += dx * k; e.y += dy * k; if (Math.abs(dx) > 0.3) e.face = dx > 0 ? 1 : -1; e.walk = (e.walk || 0) + dt; }
      else if (combat) { let best = null, bd = 1e9; for (const o of this.entities.values()) if (o.side !== e.side && !o.dying && (o.side === "hero" || o.hostile)) { const d = Math.abs(o.x - e.x); if (d < bd) { bd = d; best = o; } } if (best) e.face = best.x > e.x ? 1 : -1; }
    }

    _drawEntity(x, e) {
      const t = this.t;
      if (!e.spr) return;
      if (e.alpha < 1) e.alpha = Math.min(1, e.alpha + 0.04);
      let alpha = e.alpha == null ? 1 : e.alpha;
      let ox = 0, oy = 0;
      if (e.lunge) { const k = (t - e.lunge.start) / 0.3; if (k > 1) e.lunge = null; else { const s = Math.sin(k * Math.PI) * 0.45; ox = e.lunge.dx * s; oy = e.lunge.dy * s; } }
      if (e.hurtAt && t - e.hurtAt < 0.3) ox += Math.sin((t - e.hurtAt) * 70) * 2;
      if (e.dodge && t - e.dodge < 0.35) ox -= Math.sin((t - e.dodge) / 0.35 * Math.PI) * 6 * (e.face || 1);
      if (e.dying) { const k = (t - e.dying) / 0.7; if (k > 1) { this.burst(e.x, e.y - 6, "#d8d0e8", 14, 30, -10); this.entities.delete(e.id); return; } alpha *= 1 - k; }
      const img = (e.hurtAt && t - e.hurtAt < 0.12) || (e.dying && (t * 20 | 0) % 2) ? e.spr.white : e.spr.img;
      const w = img.width * e.scale, h = img.height * e.scale;
      const breathe = Math.sin(t * 2.6 + e.ph) > 0.2 ? 1 : 0;
      const bob = e.moving ? ((e.walk * 9 | 0) % 2) : 0;
      const sx = Math.round(e.x + ox), sy = Math.round(e.y + oy);
      x.globalAlpha = 0.32 * alpha; x.fillStyle = "#000"; x.beginPath(); x.ellipse(sx, sy, Math.max(4, w * 0.32), 2.5, 0, 0, 7); x.fill();
      if (e.side === "hero" && e.active && !e.down) { x.globalAlpha = 0.55 + Math.sin(t * 4) * 0.25; x.strokeStyle = "#f2b84b"; x.lineWidth = 1; x.beginPath(); x.ellipse(sx, sy, w * 0.42 + 1, 3.5, 0, 0, 7); x.stroke(); }
      x.globalAlpha = alpha;
      x.save();
      if (e.down) { x.translate(sx, sy - 3); x.rotate(Math.PI / 2); x.drawImage(img, -h / 2, -w / 2, w, h); }
      else {
        x.translate(sx, sy - bob);
        const natural = e.side === "hero" ? 1 : -1;
        if ((e.face || natural) !== natural) x.scale(-1, 1);
        x.drawImage(img, -w / 2, -h + breathe, w, h - breathe);
      }
      x.restore();
      if (e.healAt && t - e.healAt < 0.6) { x.globalAlpha = 0.35 * (1 - (t - e.healAt) / 0.6); x.fillStyle = "#6cf08f"; x.beginPath(); x.ellipse(sx, sy - h / 2, w / 2 + 2, h / 2 + 2, 0, 0, 7); x.fill(); }
      x.globalAlpha = 1;
      if (e.side === "foe" && e.hostile && e.maxHp && !e.dying) {
        const bw = Math.max(14, Math.round(w * 0.8)), bx = sx - (bw >> 1), by = sy - h - 5;
        const k = clamp(e.hp / e.maxHp, 0, 1);
        x.fillStyle = "#14121c"; x.fillRect(bx - 1, by - 1, bw + 2, 4);
        x.fillStyle = "#4a1c1c"; x.fillRect(bx, by, bw, 2);
        x.fillStyle = k > 0.5 ? "#6cd06c" : k > 0.25 ? "#e8c040" : "#e2544b"; x.fillRect(bx, by, Math.round(bw * k), 2);
      }
    }

    _frame(now) {
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
      const x = this.x, t = this.t, M = this.map;
      if (!M) return;
      x.save();
      if (this.shake > 0) { x.translate(Math.round((Math.random() - 0.5) * this.shake), Math.round((Math.random() - 0.5) * this.shake)); this.shake = Math.max(0, this.shake - dt * 22); }
      x.drawImage(M.base, 0, 0);

      // brilho na água / lava
      if (M.hasWater) {
        for (let i = 0; i < 90; i++) {
          const px = ((i * 47 + t * (M.lavaish ? 3 : 8) * (i % 3 + 1)) % W) | 0, py = (i * 29 + (i % 5) * 7) % H | 0;
          if (M.mask[(py * W + px) * 4 + 3] === 0) continue;
          const ph = Math.sin(t * 2 + i);
          x.globalAlpha = M.lavaish ? 0.75 : 0.22 + ph * 0.18;
          x.fillStyle = M.lavaish ? (ph > 0 ? "#ffd23f" : "#ff9a3c") : "#ffffff";
          x.fillRect(px, py, ph > 0.5 ? 4 : 2, 1);
        }
        x.globalAlpha = 1;
      }

      // grama e flores ao vento
      const wind = Math.sin(t * 0.7) * 0.6 + 0.5;
      for (const g of M.tufts) {
        const sw = Math.round(Math.sin(t * 2.2 + g.ph) * wind * 1.4);
        x.fillStyle = g.c;
        x.fillRect(g.x, g.y - g.h + 1, 1, g.h);
        x.fillRect(g.x - 2 + (sw > 0 ? 1 : 0), g.y - g.h + 2, 1, g.h - 1);
        x.fillRect(g.x + 2 + sw, g.y - g.h + 2, 1, g.h - 2);
        x.fillRect(g.x + sw, g.y - g.h, 1, 1);
      }
      for (const f of M.flowers) {
        const sw = Math.round(Math.sin(t * 2 + f.ph) * wind);
        x.fillStyle = M.P.dark; x.fillRect(f.x, f.y - 3, 1, 3);
        x.fillStyle = f.c; x.fillRect(f.x - 1 + sw, f.y - 5, 3, 2); x.fillRect(f.x + sw, f.y - 6, 1, 1);
        x.fillStyle = "#f2c84b"; x.fillRect(f.x + sw, f.y - 5, 1, 1);
      }

      const combat = [...this.entities.values()].some(o => o.side === "foe" && o.hostile && !o.dying);
      for (const e of this.entities.values()) this._updateEntity(e, dt, combat);

      // profundidade por y
      const drawables = [];
      for (const o of M.objs) drawables.push({ y: o.flat ? -1 : o.y, o });
      for (const p of M.props) drawables.push({ y: p.py, p });
      for (const e of this.entities.values()) drawables.push({ y: e.y, e });
      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) {
        if (d.e) { this._drawEntity(x, d.e); continue; }
        if (d.p) { drawProp(x, d.p, t, this); continue; }
        const o = d.o;
        if (o.kind === "tree") { const sw = Math.round(Math.sin(t * 1.4 + o.ph) * wind * 0.8); x.drawImage(o.img, 0, 26, 34, 14, Math.round(o.x - o.ox), Math.round(o.y - o.oy + 26), 34, 14); x.drawImage(o.img, 0, 0, 34, 26, Math.round(o.x - o.ox + sw), Math.round(o.y - o.oy), 34, 26); }
        else if (o.kind === "img") x.drawImage(o.img, Math.round(o.x - o.ox), Math.round(o.y - o.oy));
        else if (o.kind === "fence") { x.fillStyle = "#14121c"; x.fillRect(o.x - 1, o.y - 11, 4, 11); x.fillStyle = "#a97945"; x.fillRect(o.x, o.y - 10, 2, 10); x.fillStyle = "#7a4f2c"; x.fillRect(o.x - 3, o.y - 8, 8, 2); x.fillRect(o.x - 3, o.y - 4, 8, 2); }
        else if (o.kind === "stalag") { x.fillStyle = "#14121c"; x.beginPath(); x.moveTo(o.x - 5, o.y); x.lineTo(o.x, o.y - o.h - 1); x.lineTo(o.x + 5, o.y); x.fill(); x.fillStyle = M.P.rock; x.beginPath(); x.moveTo(o.x - 4, o.y); x.lineTo(o.x, o.y - o.h); x.lineTo(o.x + 4, o.y); x.fill(); x.fillStyle = shade(M.P.rock, 0.15); x.fillRect(o.x - 1 | 0, o.y - o.h + 3 | 0, 1, o.h - 4 | 0); }
        else if (o.kind === "lily") { x.fillStyle = "#4a8a3a"; x.beginPath(); x.ellipse(o.x, o.y + Math.sin(t + o.x) * 0.5, 4, 2, 0, 0.4, 6.0); x.fill(); if ((o.x | 0) % 3 === 0) { x.fillStyle = "#f4a0c0"; x.fillRect(o.x | 0, o.y - 1 | 0, 2, 1); } }
      }

      // projéteis
      this.projectiles = this.projectiles.filter(p => {
        const k = (t - p.start) / p.dur; if (k > 1) return false;
        const px = p.x0 + (p.x1 - p.x0) * k, py = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * (p.style === "arrow" ? 8 : 3);
        if (p.style === "arrow") { const a = Math.atan2(p.y1 - p.y0, p.x1 - p.x0); x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = "#e8e2cc"; x.fillRect(-6, 0, 10, 1); x.fillStyle = "#b9c2cc"; x.fillRect(4, -1, 2, 3); x.fillStyle = "#d0403a"; x.fillRect(-7, -1, 2, 3); x.restore(); }
        else { const c1 = p.style === "fire" ? "#ff7a1a" : "#9be7ff", c2 = p.style === "fire" ? "#ffd23f" : "#ffffff"; x.fillStyle = c1; x.fillRect(px - 2 | 0, py - 2 | 0, 5, 5); x.fillStyle = c2; x.fillRect(px - 1 | 0, py - 1 | 0, 3, 3); this.bursts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, life: 0, max: 0.3, color: c1, grav: 0 }); }
        return true;
      });

      // partículas de efeito
      this.bursts = this.bursts.filter(b => { b.life += dt; if (b.life > b.max) return false; b.vy += b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; x.globalAlpha = 1 - b.life / b.max; x.fillStyle = b.color; x.fillRect(b.x | 0, b.y | 0, 1, 1); return true; });
      if (this.bursts.length > 400) this.bursts.splice(0, this.bursts.length - 400);
      x.globalAlpha = 1;

      // sombras de nuvens
      if (M.outdoor && M.darkness < 0.3) { x.fillStyle = "rgba(10,20,30,.07)"; for (const c of this.clouds) { c.x += dt * 5; if (c.x - c.r > W) c.x = -c.r * 2; x.beginPath(); x.ellipse(c.x, c.y, c.r, c.r * 0.45, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(c.x + c.r * 0.5, c.y + 8, c.r * 0.6, c.r * 0.3, 0, 0, 7); x.fill(); } }

      this._ambient(x, dt);

      // luz e escuridão
      if (M.darkness > 0.02) {
        const d = this.dark.getContext("2d");
        d.globalCompositeOperation = "source-over"; d.clearRect(0, 0, W, H);
        d.fillStyle = `rgba(6,5,16,${M.darkness})`; d.fillRect(0, 0, W, H);
        d.globalCompositeOperation = "destination-out";
        const lights = [];
        for (const p of M.props) if (LIGHTS[p.type]) lights.push([p.px, p.py - 10, LIGHTS[p.type] * (1 + Math.sin(t * 9 + p.px) * 0.04), p.color || LIGHT_COLOR[p.type]]);
        for (const e of this.entities.values()) if (e.side === "hero") lights.push([e.x, e.y - 8, 38 + Math.sin(t * 7 + e.ph) * 1.5, null]);
        for (const [lx, ly, lr] of lights) { const g = d.createRadialGradient(lx, ly, 2, lx, ly, lr); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.6, "rgba(0,0,0,.7)"); g.addColorStop(1, "rgba(0,0,0,0)"); d.fillStyle = g; d.beginPath(); d.arc(lx, ly, lr, 0, 7); d.fill(); }
        x.drawImage(this.dark, 0, 0);
        x.globalCompositeOperation = "lighter";
        for (const [lx, ly, lr, lc] of lights) { if (!lc) continue; const g = x.createRadialGradient(lx, ly, 1, lx, ly, lr * 0.7); g.addColorStop(0, lc + "38"); g.addColorStop(1, lc + "00"); x.fillStyle = g; x.fillRect(lx - lr, ly - lr, lr * 2, lr * 2); }
        x.globalCompositeOperation = "source-over";
      }
      if (isHex(M.tint)) { x.globalAlpha = 0.14; x.fillStyle = M.tint; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
      x.drawImage(this.vignette, 0, 0);

      // números flutuantes
      x.textAlign = "center"; x.textBaseline = "bottom";
      this.floats = this.floats.filter(f => {
        const k = (t - f.born) / 1.3; if (k > 1) return false;
        x.font = `${f.big ? 11 : 8}px 'Pixelify Sans', monospace`;
        x.globalAlpha = 1 - Math.max(0, k - 0.6) * 2.5;
        const yy = f.y - k * 16;
        x.fillStyle = "#14121c"; x.fillText(f.text, f.x + 1, yy + 1); x.fillStyle = f.color; x.fillText(f.text, f.x, yy);
        x.globalAlpha = 1; return true;
      });

      // nome do local
      if (this.title) {
        const k = (t - this.title.born) / 2.8;
        if (k > 1) this.title = null;
        else if (k > 0) {
          const a = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
          const hh = this.title.sub ? 36 : 26;
          x.globalAlpha = a * 0.75; x.fillStyle = "#0a0a12"; x.fillRect(0, H / 2 - 18, W, hh);
          x.globalAlpha = a; x.fillStyle = "#f2b84b"; x.fillRect(W / 2 - 70, H / 2 - 18, 140, 1); x.fillRect(W / 2 - 70, H / 2 - 18 + hh - 1, 140, 1);
          x.font = "12px 'Pixelify Sans', monospace"; x.fillStyle = "#14121c"; x.fillText(this.title.text, W / 2 + 1, H / 2 + 1); x.fillStyle = "#fff4d8"; x.fillText(this.title.text, W / 2, H / 2);
          if (this.title.sub) { x.font = "8px 'Pixelify Sans', monospace"; x.fillStyle = "#c6cbe0"; x.fillText(this.title.sub, W / 2, H / 2 + 12); }
          x.globalAlpha = 1;
        }
      }

      if (this.flashScreen > 0) { x.globalAlpha = this.flashScreen; x.fillStyle = "#fff6c8"; x.fillRect(0, 0, W, H); x.globalAlpha = 1; this.flashScreen = Math.max(0, this.flashScreen - dt * 2); }
      if (this.fadeDir) { this.fade = clamp(this.fade + this.fadeDir * dt * 4, 0, 1); if (this.fade === 0 && this.fadeDir < 0) this.fadeDir = 0; }
      if (this.fade > 0) { x.globalAlpha = this.fade; x.fillStyle = "#000"; x.fillRect(-10, -10, W + 20, H + 20); x.globalAlpha = 1; }
      x.restore();
    }

    _ambient(x, dt) {
      const kind = this.map.particles, t = this.t;
      for (const q of this.ambient) {
        switch (kind) {
          case "fireflies": { q.x += Math.sin(t * 0.8 + q.p) * 0.2; q.y += Math.cos(t * 0.6 + q.p) * 0.15; const fx = ((q.x % W) + W) % W | 0, fy = ((q.y % H) + H) % H | 0; const a = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.8 + q.p)); x.fillStyle = "#e9ff8a"; x.globalAlpha = a * 0.25; x.fillRect(fx - 1, fy - 1, 3, 3); x.globalAlpha = a; x.fillRect(fx, fy, 1, 1); break; }
          case "rain": q.y += 190 * dt * q.v; q.x -= 40 * dt; if (q.y > H) { if (Math.random() < 0.6) this.splashes.push({ x: q.x, y: 30 + Math.random() * (H - 30), born: t }); q.y = -6; q.x = Math.random() * (W + 60); } x.globalAlpha = 0.45; x.fillStyle = "#a9c6e8"; x.fillRect(q.x | 0, q.y | 0, 1, 4); break;
          case "snow": q.y += 14 * dt * q.v; q.x += Math.sin(t + q.p) * 0.3; if (q.y > H) q.y = -2; x.globalAlpha = 0.85; x.fillStyle = "#ffffff"; x.fillRect(q.x | 0, q.y | 0, q.v > 1 ? 2 : 1, q.v > 1 ? 2 : 1); break;
          case "embers": q.y -= 14 * dt * q.v; q.x += Math.sin(t * 2 + q.p) * 0.3; if (q.y < 0) { q.y = H; q.x = Math.random() * W; } x.globalAlpha = 0.75; x.fillStyle = q.v > 0.9 ? "#ffb347" : "#ff6a2a"; x.fillRect(q.x | 0, q.y | 0, 1, 1); break;
          case "dust": q.x += 4 * dt * q.v; q.y += Math.sin(t + q.p) * 0.05; if (q.x > W) q.x = 0; x.globalAlpha = 0.3; x.fillStyle = "#e8e0d0"; x.fillRect(q.x | 0, q.y | 0, 1, 1); break;
          case "fog": q.x += 6 * dt * q.v; if (q.x > W + 70) q.x = -70; x.globalAlpha = 0.09; x.fillStyle = "#d8e0d8"; x.beginPath(); x.ellipse(q.x, q.y, 70, 16, 0, 0, 7); x.fill(); break;
          case "bubbles": q.y -= 10 * dt * q.v; if (q.y < 0) q.y = H; x.globalAlpha = 0.5; x.strokeStyle = "#bfefff"; x.strokeRect(q.x | 0, q.y | 0, 2, 2); break;
          case "leaves": q.y += 10 * dt * q.v; q.x += Math.sin(t + q.p) * 0.6 + 0.3; if (q.y > H || q.x > W + 4) { q.y = -4; q.x = Math.random() * W - 40; } x.globalAlpha = 0.9; x.fillStyle = q.v > 0.9 ? "#d9a33a" : "#8fbf4a"; x.fillRect(q.x | 0, q.y | 0, 2, 1); if (Math.sin(t * 4 + q.p) > 0) x.fillRect(q.x | 0, (q.y | 0) + 1, 1, 1); break;
          case "sparkles": x.globalAlpha = Math.max(0, Math.sin(t * 3 + q.p)); x.fillStyle = "#fff6c8"; x.fillRect(q.x | 0, q.y | 0, 1, 1); break;
        }
      }
      if (kind === "rain") this.splashes = this.splashes.filter(s => { const k = (t - s.born) / 0.25; if (k > 1) return false; x.globalAlpha = 0.6 * (1 - k); x.fillStyle = "#cfe0f5"; x.fillRect(s.x - 1 - k * 2 | 0, s.y | 0, 1, 1); x.fillRect(s.x + 1 + k * 2 | 0, s.y | 0, 1, 1); x.fillRect(s.x | 0, s.y - 1 - k * 2 | 0, 1, 1); return true; });
      x.globalAlpha = 1;
    }
  }

  /* ---------- receitas prontas ---------- */
  const PRESETS = {
    floresta: { biome: "forest", features: ["path"], density: { trees: 0.8, rocks: 0.3, flowers: 0.5, grass: 0.8 }, props: [], particles: "leaves", darkness: 0 },
    floresta_noite: { biome: "forest", features: [], density: { trees: 0.8, rocks: 0.3, flowers: 0.3, grass: 0.7 }, props: [{ type: "fogueira", x: 0.5, y: 0.6 }], particles: "fireflies", darkness: 0.55, tint: "#2a3a8a" },
    campo: { biome: "grass", features: ["path"], density: { trees: 0.4, rocks: 0.3, flowers: 0.8, grass: 0.9 }, props: [], particles: "leaves", darkness: 0 },
    caverna: { biome: "cave", features: [], density: { rocks: 0.7 }, props: [{ type: "tocha", x: 0.12 }, { type: "cristal", x: 0.88, y: 0.5, color: "#6ad7ff" }, { type: "cristal", x: 0.92, y: 0.82, color: "#c58af0" }], particles: "dust", darkness: 0.62 },
    vila: { biome: "village", features: ["path", "houses", "fence"], density: { trees: 0.3, rocks: 0.2, flowers: 0.7, grass: 0.6 }, props: [{ type: "poco", x: 0.5, y: 0.4 }, { type: "placa", x: 0.32, y: 0.5 }, { type: "barril", x: 0.88, y: 0.42 }], particles: "leaves", darkness: 0 },
    masmorra: { biome: "dungeon", features: ["rooms"], density: { rocks: 0.3 }, props: [{ type: "tocha", x: 0.2 }, { type: "tocha", x: 0.8 }, { type: "ossos", x: 0.6, y: 0.86 }, { type: "bau", x: 0.92, y: 0.42 }], particles: "dust", darkness: 0.55 },
    taverna: { biome: "interior", features: [], density: { rocks: 0 }, props: [{ type: "balcao", x: 0.6, y: 0.3 }, { type: "lareira", x: 0.12, y: 0.25 }, { type: "mesa", x: 0.26, y: 0.84 }, { type: "mesa", x: 0.8, y: 0.86 }, { type: "barril", x: 0.92, y: 0.3 }, { type: "vela", x: 0.26, y: 0.8 }], particles: "embers", darkness: 0.18 },
    loja: { biome: "interior", features: [], density: { rocks: 0 }, props: [{ type: "balcao", x: 0.55, y: 0.32 }, { type: "estante", x: 0.12, y: 0.3 }, { type: "estante", x: 0.88, y: 0.3 }, { type: "barril", x: 0.92, y: 0.84 }, { type: "bau", x: 0.08, y: 0.84 }], particles: "dust", darkness: 0.1 },
    estrada: { biome: "grass", features: ["road_cross"], density: { trees: 0.35, rocks: 0.4, flowers: 0.4, grass: 0.7 }, props: [{ type: "placa", x: 0.62, y: 0.46 }, { type: "carroca", x: 0.2, y: 0.4 }], particles: "leaves", darkness: 0 },
    pantano: { biome: "swamp", features: [], density: { trees: 0.5, rocks: 0.2, flowers: 0.3, grass: 0.6 }, props: [{ type: "cogumelo", x: 0.2, y: 0.85 }, { type: "cogumelo", x: 0.8, y: 0.3 }], particles: "fog", darkness: 0.25, tint: "#4a6a3a" },
    montanha: { biome: "snow", features: [], density: { trees: 0.5, rocks: 0.6, flowers: 0, grass: 0 }, props: [], particles: "snow", darkness: 0 },
    castelo: { biome: "temple", features: ["carpet"], density: { rocks: 0 }, props: [{ type: "tocha", x: 0.25 }, { type: "tocha", x: 0.75 }, { type: "estatua", x: 0.08, y: 0.5 }, { type: "estatua", x: 0.92, y: 0.5 }], particles: "dust", darkness: 0.3 },
    praia: { biome: "beach", features: [], density: { trees: 0.3, rocks: 0.3, flowers: 0, grass: 0.2 }, props: [], particles: "none", darkness: 0 },
    deserto: { biome: "desert", features: [], density: { trees: 0.3, rocks: 0.4, flowers: 0.1, grass: 0.1 }, props: [{ type: "ossos", x: 0.7, y: 0.88 }], particles: "dust", darkness: 0 },
    templo: { biome: "temple", features: ["carpet"], density: { rocks: 0.2 }, props: [{ type: "altar", x: 0.5, y: 0.3 }, { type: "tocha", x: 0.15 }, { type: "tocha", x: 0.85 }, { type: "runa", x: 0.1, y: 0.8 }, { type: "runa", x: 0.9, y: 0.8 }], particles: "sparkles", darkness: 0.35 },
    vulcao: { biome: "volcano", features: ["lava"], density: { rocks: 0.5 }, props: [], particles: "embers", darkness: 0.3, tint: "#8a2a1a" },
    rio: { biome: "grass", features: ["river", "path"], density: { trees: 0.5, rocks: 0.4, flowers: 0.6, grass: 0.8 }, props: [], particles: "leaves", darkness: 0 }
  };
  const KEYWORDS = [
    ["caverna", "caverna"], ["gruta", "caverna"], ["mina", "caverna"], ["tunel", "caverna"], ["covil", "caverna"],
    ["masmorra", "masmorra"], ["calabouco", "masmorra"], ["prisao", "masmorra"], ["cripta", "masmorra"], ["esgoto", "masmorra"], ["catacumba", "masmorra"],
    ["taverna", "taverna"], ["estalagem", "taverna"], ["hospedaria", "taverna"],
    ["loja", "loja"], ["ferreiro", "loja"], ["boticario", "loja"], ["botica", "loja"], ["mercado", "vila"],
    ["vila", "vila"], ["aldeia", "vila"], ["cidade", "vila"], ["praca", "vila"], ["vilarejo", "vila"],
    ["estrada", "estrada"], ["caminho", "estrada"], ["encruzilhada", "estrada"],
    ["rio", "rio"], ["ponte", "rio"], ["riacho", "rio"],
    ["pantano", "pantano"], ["brejo", "pantano"], ["lamacal", "pantano"],
    ["montanha", "montanha"], ["neve", "montanha"], ["gelo", "montanha"], ["congelad", "montanha"],
    ["castelo", "castelo"], ["fortaleza", "castelo"], ["torre", "castelo"], ["salao", "castelo"], ["trono", "castelo"],
    ["praia", "praia"], ["porto", "praia"], ["ilha", "praia"], ["litoral", "praia"],
    ["deserto", "deserto"], ["dunas", "deserto"], ["oasis", "deserto"],
    ["templo", "templo"], ["santuario", "templo"], ["ruina", "templo"], ["ruinas", "templo"], ["capela", "templo"],
    ["vulcao", "vulcao"], ["lava", "vulcao"], ["forja", "vulcao"],
    ["noite", "floresta_noite"], ["acampamento", "floresta_noite"], ["floresta", "floresta"], ["bosque", "floresta"], ["mata", "floresta"], ["campo", "campo"], ["clareira", "campo"]
  ];
  function guessPreset(text) {
    const strip = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const words = strip(text).split(/[^a-z]+/).filter(Boolean);
    for (const [k, v] of KEYWORDS) if (words.some(w => w === k || (k.length >= 4 && w.startsWith(k)))) return v;
    return "campo";
  }

  const PROP_TYPES = ["tocha", "lampiao", "vela", "fogueira", "lareira", "portal", "cristal", "cogumelo", "porta", "escada", "bau", "altar", "estatua", "poco", "placa", "barril", "mesa", "balcao", "lapide", "caldeirao", "teia", "ossos", "fonte", "carroca", "estante", "arvore", "alavanca", "runa", "placa_pressao"];
  const FEATURES = ["path", "road_cross", "river", "lake", "sea", "lava", "houses", "fence", "rooms", "chasm", "carpet"];
  const PARTICLES = ["none", "fireflies", "rain", "snow", "embers", "dust", "fog", "bubbles", "leaves", "sparkles"];

  function sanitizeRecipe(r, id) {
    if (!r || typeof r !== "object") return null;
    const biome = BIOMES[r.biome] ? r.biome : (BIOME_ALIAS[r.biome] || "grass");
    const out = { id: String(id || r.id || "cena"), biome, features: (Array.isArray(r.features) ? r.features : []).filter(f => FEATURES.includes(f)).slice(0, 6), density: {}, props: [], particles: PARTICLES.includes(r.particles) ? r.particles : "none", darkness: clamp(Number(r.darkness) || 0, 0, 0.92), tint: isHex(r.tint) ? r.tint : undefined, palette: {} };
    for (const k of ["trees", "rocks", "flowers", "grass"]) if (r.density && r.density[k] != null) out.density[k] = clamp(Number(r.density[k]) || 0, 0, 1);
    if (r.palette && typeof r.palette === "object") for (const [k, v] of Object.entries(r.palette)) if (isHex(v)) out.palette[k] = v;
    for (const p of (Array.isArray(r.props) ? r.props : []).slice(0, 12)) if (p && PROP_TYPES.includes(p.type)) out.props.push({ type: p.type, x: clamp(Number(p.x ?? 0.5), 0, 1), y: p.y != null ? clamp(Number(p.y), 0, 1) : undefined, color: isHex(p.color) ? p.color : undefined, name: p.name ? String(p.name).slice(0, 40) : undefined });
    return out;
  }

  window.Scene = { Stage, PRESETS, guessPreset, sanitizeRecipe, BIOMES: Object.keys(BIOMES), PROP_TYPES, FEATURES, PARTICLES, W, H };
})();

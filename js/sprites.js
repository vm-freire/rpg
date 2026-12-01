/* Sprites em pixel art desenhados a partir de mapas de caracteres.
   Cada sprite tem 16 colunas; linhas menores são completadas com transparente. */
(function () {
  const PAL = {
    k: "#14121c", s: "#f0c49b", S: "#c98f66", h: "#5a3a22", H: "#d9c27a",
    w: "#f4f1e8", m: "#b9c2cc", M: "#7d8792", n: "#7a4f2c", l: "#a97945",
    g: "#6cbf4a", G: "#3f7d34", r: "#d0403a", R: "#8f2525", y: "#f2c84b",
    o: "#ec8a33", p: "#7b4fc4", P: "#4d2f86", B: "#e8e2cc", e: "#ff4b3e",
    c: "#5fd0c9", C: "#2f8f8f", d: "#8a8f9e", D: "#4b4f5e", b: "#3a6fb8",
    t: "#2c2f3d", u: "#9be7ff", v: "#c7e86b", z: "#5b6e48"
  };

  // Paletas por classe: a = armadura principal, b = detalhe
  const CLASS_COLORS = {
    guerreiro: { a: "#9aa4b1", b: "#c0392b", h: "#5a3a22" },
    patrulheiro: { a: "#4f7d3a", b: "#8a5a2b", h: "#a5652a" },
    mago: { a: "#4d3fa0", b: "#e6c35c", h: "#d8d8d8" },
    ladino: { a: "#3b3f4c", b: "#7d2f3a", h: "#1f1a17" },
    clerigo: { a: "#e9e4d0", b: "#d9a93a", h: "#7b4a2a" },
    bardo: { a: "#b8457a", b: "#f2c84b", h: "#c47a2c" }
  };

  const S = {};

  S.hero = [
    "................",
    "......hhhh......",
    ".....hhhhhh.....",
    ".....hsssskh....",
    ".....ssskssk....",
    ".....ssssss.....",
    "......ssSs......",
    "....aaaaaaaa....",
    "...saaabbaaas...",
    "...saaabbaaas...",
    "...s.aaaaaa.s...",
    ".....nnnnnn.....",
    ".....aa..aa.....",
    ".....aa..aa.....",
    ".....nn..nn.....",
    "....nnn..nnn...."
  ];
  S.heroHatMago = [
    ".......bb.......",
    "......aaaa......",
    "....aaaaaaaaa..."
  ];
  S.heroHood = [
    "......aaaa......",
    ".....aaaaaa.....",
    "....aaaaaaaa...."
  ];

  // Armas (desenhadas na mão direita do herói)
  S.w_espada = ["......m", ".....m.", "....m..", "...m...", "y.m....", ".yy....", "n.y....", "n......"];
  S.w_arco = ["..n.", ".n.w", "n..w", "n..w", "n..w", "n..w", ".n.w", "..n."];
  S.w_cajado = [".c.", "cuc", ".c.", ".n.", ".n.", ".n.", ".n.", ".n.", ".n."];
  S.w_adaga = ["...m", "..m.", ".m..", "yy..", "n..."];
  S.w_maca = [".mm.", "mMMm", "mMMm", ".mm.", "..n.", "..n.", "..n."];
  S.w_alaude = ["..n", ".n.", "ll.", "lkl", "ll."];

  S.goblin = [
    "................",
    "................",
    "................",
    "..g.........g...",
    "..gg.gggggg.gg..",
    "...gggggggggg...",
    "....geggggeg....",
    "....gggkkggg....",
    ".....gwgwgg.....",
    "....nnnnnnnn....",
    "...gnnnnnnnng...",
    "...g.nnnnnn.g...",
    ".....nnnnnn.....",
    ".....gg..gg.....",
    ".....gg..gg.....",
    "....kgg..ggk...."
  ];
  S.slime = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "......cccc......",
    "....cccccccc....",
    "...ccwwccccccc..",
    "..ccwcccccccccc.",
    "..cckkcccckkccc.",
    "..cckkcccckkccc.",
    "..cccccccccccccc",
    "..ccccckkkccccc.",
    "...CCCCCCCCCCCC.",
    "....CCCCCCCCCC.."
  ];
  S.esqueleto = [
    "................",
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BkBBkB.....",
    ".....BkBBkB.....",
    "......BBBB......",
    "......BkkB......",
    "....BBBBBBBB....",
    "...B..BBBB..B...",
    "...B.BBBBBB.B...",
    "...B..BBBB..B...",
    "......BBBB......",
    ".....BB..BB.....",
    ".....B....B.....",
    ".....B....B.....",
    "....BB....BB...."
  ];
  S.lobo = [
    "................",
    "................",
    "................",
    "................",
    "..d.d...........",
    "..dddd..........",
    ".deddd..........",
    "kdddddddddddd...",
    "..dddddddddddd.d",
    "...ddddddddddddd",
    "...dddddddddddd.",
    "...dd.dd..dd.dd.",
    "...dd.dd..dd.dd.",
    "...D..D...D..D..",
    "................",
    "................"
  ];
  S.orc = [
    "................",
    ".....GGGGGG.....",
    "....GGGGGGGG....",
    "....GeGGGGeG....",
    "....GGGGGGGG....",
    "....GwGkkGwG....",
    ".....GGGGGG.....",
    "...nnnnnnnnnn...",
    "..GnnMMnnMMnnG..",
    "..GnnnnnnnnnnG..",
    "..GG.nnnnnn.GG..",
    ".....DDDDDD.....",
    ".....GG..GG.....",
    ".....GG..GG.....",
    ".....nn..nn.....",
    "....nnn..nnn...."
  ];
  S.aranha = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "......DDDD......",
    "....DDDDDDDD....",
    "D..DDDDDDDDDD..D",
    ".D.DDrDDDDrDD.D.",
    "..DDDDDDDDDDDD..",
    ".D.DDDDDDDDDD.D.",
    "D...DDDDDDDD...D",
    "...D..DDDD..D...",
    "..D..........D..",
    ".D............D.",
    "................"
  ];
  S.morcego = [
    "................",
    "................",
    "................",
    "................",
    "p.....pp.....p..",
    "pp...pppp...pp..",
    "ppp..pepe..ppp..",
    "pppppppppppppp..",
    ".pppppppppppp...",
    "..ppp.pppp.ppp..",
    "...p...pp...p...",
    "................",
    "................",
    "................",
    "................",
    "................"
  ];
  S.bandido = [
    "................",
    "......DDDD......",
    ".....DDDDDD.....",
    ".....DsssDD.....",
    ".....ssksks.....",
    ".....rrrrrr.....",
    "......rrrr......",
    "....DDDDDDDD....",
    "...sDDDnnDDDs...",
    "...sDDDnnDDDs...",
    "...s.DDDDDD.s...",
    ".....nnnnnn.....",
    ".....DD..DD.....",
    ".....DD..DD.....",
    ".....nn..nn.....",
    "....nnn..nnn...."
  ];
  S.zumbi = [
    "................",
    "......zzzz......",
    ".....vvvvvv.....",
    ".....vkvvkv.....",
    ".....vvvvvv.....",
    ".....vvkkvv.....",
    "......vvvv......",
    "....dddddddd....",
    "vvvvdddRdddd....",
    "....ddddddRd....",
    "....dddddddd....",
    ".....nnnnnn.....",
    ".....dd..dd.....",
    ".....dd..vv.....",
    ".....vv..vv.....",
    "....vvv..vvv...."
  ];
  S.dragao = [
    "................",
    "..r.r...........",
    "..rrrr......r...",
    ".reyrr.....rr...",
    "rrrrrrr...rrrr..",
    "wwrrrrrr.rrrrrr.",
    "..rrrrrrrrrrrrr.",
    "...rrrooooorrrr.",
    "...rrooooooorrrr",
    "..rrroooooooorrr",
    "..rr.ooooooo.rr.",
    "....rrrrrrrrr..r",
    "....rr.....rr.rr",
    "....rr.....rr.r.",
    "...RRR....RRR...",
    "................"
  ];
  S.mercador = [
    "................",
    ".....nnnnnn.....",
    "....nnnnnnnn....",
    ".....sssskk.....",
    ".....ssksks.....",
    ".....BBBBBB.....",
    "......BBBB......",
    "....yyyyyyyy....",
    "...syyyrryyys...",
    "...syyyyyyyys...",
    "...syyyyyyyys...",
    "....yyyyyyyy....",
    "....yyyyyyyy....",
    "....yyyyyyyy....",
    ".....nn..nn.....",
    "....nnn..nnn...."
  ];
  S.aldeao = [
    "................",
    "................",
    "......hhhh......",
    ".....hhhhhh.....",
    ".....ksssks.....",
    ".....ssssss.....",
    "......ssss......",
    "....llllllll....",
    "...slllnnllls...",
    "...slllllllls...",
    "...s.llllll.s...",
    ".....nnnnnn.....",
    ".....bb..bb.....",
    ".....bb..bb.....",
    ".....nn..nn.....",
    "....nnn..nnn...."
  ];
  S.guarda = [
    "......mmmm......",
    ".....mmmmmm.....",
    ".....mkkkkm.....",
    ".....mssssm.....",
    ".....ssksks.....",
    "......ssss......",
    "....bbbbbbbb....",
    "...mbbbyybbbm...",
    "...mbbbbbbbbm...",
    "...s.bbbbbb.s...",
    ".....nnnnnn.....",
    ".....mm..mm.....",
    ".....mm..mm.....",
    ".....mm..mm.....",
    ".....nn..nn.....",
    "....nnn..nnn...."
  ];
  S.cultista = [
    "......PPPP......",
    ".....PPPPPP.....",
    "....PPPPPPPP....",
    "....PPkkkkPP....",
    "....PPkekePP....",
    "....PPkkkkPP....",
    ".....PPPPPP.....",
    "....pppppppp....",
    "...ppppyypppp...",
    "...pppppppppp...",
    "...s.pppppp.s...",
    "....pppppppp....",
    "....pppppppp....",
    "....pppppppp....",
    "....pppppppp....",
    "...PPPPPPPPPP..."
  ];
  S.rato = [
    "................", "................", "................", "................",
    "................", "................", "................", "................",
    "................", "...dd...........", "..dddddddd......", ".edddddddddd....",
    "kddddddddddd...d", "..dddddddddd..d.", "...d.d..d.d.ddd.", "................"
  ];
  S.bau = [
    "................", "................", "................", "................",
    "................", "................", "....nnnnnnnn....", "...nllllllllln..",
    "..nlllllllllln..", "..nnnnnyynnnnn..", "..nllllyyllll n.", "..nllllllllll n.",
    "..nllllllllllln.", "..nnnnnnnnnnnn..", "................", "................"
  ];
  S.monstro = [
    "................",
    "................",
    "....r......r....",
    "....rr....rr....",
    "....pppppppp....",
    "...pppppppppp...",
    "...ppyppppypp...",
    "...pppppppppp...",
    "...ppwpwpwpwp...",
    "....pppppppp....",
    "..pppppppppppp..",
    ".pp.pppppppp.pp.",
    ".p..pppppppp..p.",
    "....pp....pp....",
    "....pp....pp....",
    "...ppp....ppp..."
  ];

  // Tamanho relativo (multiplicador de escala) por tipo
  const SCALE = { orc: 1.35, dragao: 2.4, lobo: 1.15, slime: 1, morcego: 0.9, aranha: 1.1, rato: 0.8, bau: 1 };

  // Aliases para nomes que o Mestre pode usar
  const ALIAS = {
    goblin: "goblin", goblins: "goblin", kobold: "goblin",
    lobo: "lobo", wolf: "lobo", cao: "lobo", warg: "lobo",
    esqueleto: "esqueleto", skeleton: "esqueleto", morto_vivo: "zumbi",
    slime: "slime", gosma: "slime", geleia: "slime",
    orc: "orc", ogro: "orc", troll: "orc",
    aranha: "aranha", spider: "aranha",
    morcego: "morcego", bat: "morcego",
    bandido: "bandido", ladrao: "bandido", assassino: "bandido", pirata: "bandido",
    zumbi: "zumbi", zombie: "zumbi", carnical: "zumbi",
    dragao: "dragao", dragon: "dragao", wyvern: "dragao", serpente: "dragao",
    mercador: "mercador", vendedor: "mercador", lojista: "mercador", taverneiro: "mercador",
    aldeao: "aldeao", camponesa: "aldeao", campones: "aldeao", crianca: "aldeao", npc: "aldeao",
    guarda: "guarda", cavaleiro: "guarda", soldado: "guarda",
    cultista: "cultista", mago_npc: "cultista", bruxa: "cultista", necromante: "cultista", feiticeiro: "cultista",
    rato: "rato", ratazana: "rato",
    bau: "bau", tesouro: "bau",
    monstro: "monstro", demonio: "monstro", criatura: "monstro"
  };

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z_]/g, "_");
  }
  const custom = new Map(); // sprites gerados pelo Ateliê
  function resolveKind(kind) {
    const k = norm(kind);
    if (custom.has(k)) return k;
    if (S[k]) return k;
    if (ALIAS[k]) return ALIAS[k];
    for (const key of Object.keys(ALIAS)) if (k.includes(key)) return ALIAS[key];
    return "monstro";
  }

  const cache = new Map();
  function render(rows, pal) {
    const w = Math.max(...rows.map(r => r.length));
    const h = rows.length;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const x = c.getContext("2d");
    for (let j = 0; j < h; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === "." || ch === " ") continue;
        const col = pal[ch] || PAL[ch];
        if (!col) continue;
        x.fillStyle = col;
        x.fillRect(i, j, 1, 1);
      }
    }
    return c;
  }
  function flash(src) {
    const c = document.createElement("canvas");
    c.width = src.width; c.height = src.height;
    const x = c.getContext("2d");
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function heroSprite(cls) {
    const key = "hero:" + cls;
    if (cache.has(key)) return cache.get(key);
    const col = CLASS_COLORS[cls] || CLASS_COLORS.guerreiro;
    let rows = S.hero.slice();
    if (cls === "mago") rows = S.heroHatMago.concat(rows.slice(3)), rows[3] = "....aaaaaaaaa...";
    if (cls === "ladino" || cls === "patrulheiro") rows = S.heroHood.concat(rows.slice(3));
    const pal = { a: col.a, b: col.b, h: col.h };
    const base = render(rows, pal);
    const weaponKey = { guerreiro: "w_espada", patrulheiro: "w_arco", mago: "w_cajado", ladino: "w_adaga", clerigo: "w_maca", bardo: "w_alaude" }[cls] || "w_espada";
    const wpn = render(S[weaponKey], pal);
    const c = document.createElement("canvas");
    c.width = 22; c.height = 16;
    const x = c.getContext("2d");
    x.drawImage(base, 0, 0);
    const wy = weaponKey === "w_cajado" ? 3 : weaponKey === "w_arco" ? 5 : 4;
    x.drawImage(wpn, 13, wy);
    const out = { img: c, white: flash(c) };
    cache.set(key, out);
    return out;
  }

  // Valida e desenha um sprite vindo do Ateliê: {palette:{c:"#hex"}, rows:[...], scale}
  function fromData(data) {
    if (!data || !Array.isArray(data.rows) || !data.rows.length) return null;
    const pal = {};
    for (const [ch, col] of Object.entries(data.palette || {})) {
      if (typeof ch === "string" && ch.length === 1 && ch !== "." && /^#[0-9a-fA-F]{3,8}$/.test(String(col))) pal[ch] = col;
    }
    const rows = data.rows.slice(0, 32).map(r => String(r).slice(0, 32));
    const w = Math.max(...rows.map(r => r.length));
    if (w < 4 || rows.length < 4) return null;
    const padded = rows.map(r => r.padEnd(w, "."));
    const safePal = new Proxy(pal, { get: (t, k) => t[k] || null });
    const img = render(padded, safePal);
    return { img, white: flash(img), scale: Math.max(0.6, Math.min(3, Number(data.scale) || 1)) };
  }
  function register(kind, data) {
    const k = norm(kind);
    const spr = fromData(data);
    if (!spr) return false;
    custom.set(k, data);
    cache.set(k, { ...spr, kind: k });
    return true;
  }
  function hasCustom(kind) { return custom.has(norm(kind)); }

  function creature(kind) {
    const k = resolveKind(kind);
    if (cache.has(k)) return cache.get(k);
    const img = render(S[k], {});
    const out = { img, white: flash(img), scale: SCALE[k] || 1, kind: k };
    cache.set(k, out);
    return out;
  }

  window.Sprites = { heroSprite, creature, resolveKind, fromData, register, hasCustom, norm, EXAMPLE: S.goblin, CLASS_COLORS, KINDS: Object.keys(S).filter(k => !k.startsWith("w_") && !k.startsWith("hero")) };
})();

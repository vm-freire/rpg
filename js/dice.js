/* Rolagem de dados: parser de notação (2d6+3, 4d6kh3, 1d20) e bandeja animada. */
(function () {
  function rnd(sides) {
    if (window.crypto && crypto.getRandomValues) {
      const a = new Uint32Array(1);
      const lim = Math.floor(0x100000000 / sides) * sides;
      do { crypto.getRandomValues(a); } while (a[0] >= lim);
      return (a[0] % sides) + 1;
    }
    return Math.floor(Math.random() * sides) + 1;
  }

  // Aceita "2d6+3", "d20", "4d6kh3", "1d8+1d6+2", "5"
  function parse(expr) {
    const s = String(expr || "").toLowerCase().replace(/\s+/g, "");
    if (!s) return null;
    const terms = [];
    const re = /([+-]?)(\d*)d(\d+)(k[hl]\d+)?|([+-]?)(\d+)/g;
    let m, consumed = 0;
    while ((m = re.exec(s))) {
      if (m.index !== consumed) return null;
      consumed = re.lastIndex;
      if (m[3]) {
        const count = Math.min(parseInt(m[2] || "1", 10), 40);
        const sides = parseInt(m[3], 10);
        if (!sides || sides > 1000) return null;
        let keep = null;
        if (m[4]) keep = { mode: m[4][1], n: parseInt(m[4].slice(2), 10) };
        terms.push({ type: "dice", sign: m[1] === "-" ? -1 : 1, count, sides, keep });
      } else {
        terms.push({ type: "flat", sign: m[5] === "-" ? -1 : 1, value: parseInt(m[6], 10) });
      }
    }
    if (consumed !== s.length || !terms.length) return null;
    return terms;
  }

  // Rola uma expressão. crit=true dobra a quantidade de dados.
  function roll(expr, opts = {}) {
    const terms = parse(expr);
    if (!terms) return { total: 0, dice: [], flat: 0, expr: String(expr), valid: false };
    const dice = [];
    let total = 0, flat = 0;
    for (const t of terms) {
      if (t.type === "flat") { flat += t.sign * t.value; total += t.sign * t.value; continue; }
      const count = opts.crit ? t.count * 2 : t.count;
      const vals = [];
      for (let i = 0; i < count; i++) vals.push(rnd(t.sides));
      let kept = vals.map((v, i) => ({ v, i, kept: true }));
      if (t.keep) {
        const sorted = kept.slice().sort((a, b) => t.keep.mode === "h" ? b.v - a.v : a.v - b.v);
        const keepIdx = new Set(sorted.slice(0, t.keep.n).map(x => x.i));
        kept = kept.map(x => ({ ...x, kept: keepIdx.has(x.i) }));
      }
      for (const k of kept) {
        dice.push({ sides: t.sides, value: k.v, kept: k.kept, sign: t.sign });
        if (k.kept) total += t.sign * k.v;
      }
    }
    return { total, dice, flat, expr: String(expr), valid: true };
  }

  function average(expr) {
    const terms = parse(expr); if (!terms) return 0;
    return terms.reduce((a, t) => a + (t.type === "flat" ? t.sign * t.value : t.sign * (t.keep ? t.keep.n : t.count) * (t.sides + 1) / 2), 0);
  }

  // Forma do dado (polígono em SVG) por número de lados
  const SHAPES = {
    2: "circle",
    4: "50,6 94,88 6,88",
    6: "12,12 88,12 88,88 12,88",
    8: "50,4 94,50 50,96 6,50",
    10: "50,4 92,40 74,94 26,94 8,40",
    12: "50,4 88,22 96,62 70,94 30,94 4,62 12,22",
    20: "50,3 92,27 92,73 50,97 8,73 8,27",
    100: "50,4 92,40 74,94 26,94 8,40"
  };
  const COLORS = { 2: "#d9b44a", 4: "#5fd38a", 6: "#e7e3d4", 8: "#6aa8ff", 10: "#c58af0", 12: "#f08a5d", 20: "#e2544b", 100: "#c58af0" };

  function dieSvg(sides, value, state) {
    const shape = SHAPES[sides] || SHAPES[6];
    const fill = COLORS[sides] || "#e7e3d4";
    const dark = sides === 6 || sides === 2;
    const body = shape === "circle"
      ? `<circle cx="50" cy="50" r="44" fill="${fill}" stroke="#14121c" stroke-width="5"/>`
      : `<polygon points="${shape}" fill="${fill}" stroke="#14121c" stroke-width="5" stroke-linejoin="round"/>`;
    const label = sides === 2 ? (value === 1 ? "I" : "II") : String(value);
    const fs = label.length > 2 ? 26 : 34;
    return `<svg viewBox="0 0 100 100" class="die-svg ${state || ""}" aria-hidden="true">${body}<text x="50" y="${sides === 4 ? 70 : 60}" text-anchor="middle" font-size="${fs}" font-family="'Pixelify Sans', monospace" font-weight="700" fill="${dark ? "#14121c" : "#14121c"}">${label}</text></svg>`;
  }

  /* Mostra a bandeja com animação e devolve o resultado.
     req: {label, dice, mod, dc, adv, explain} */
  function animateRoll(container, rollResult, opts = {}) {
    return new Promise(resolve => {
      container.innerHTML = "";
      const tray = document.createElement("div");
      tray.className = "dice-row";
      container.appendChild(tray);
      const els = rollResult.dice.map(d => {
        const el = document.createElement("div");
        el.className = "die";
        el.innerHTML = dieSvg(d.sides, rnd(d.sides));
        tray.appendChild(el);
        return el;
      });
      const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      const frames = reduce ? 1 : 14;
      let f = 0;
      window.Sfx && Sfx.play("diceShake");
      const tick = () => {
        f++;
        if (f < frames) {
          rollResult.dice.forEach((d, i) => {
            els[i].innerHTML = dieSvg(d.sides, rnd(d.sides));
            els[i].style.transform = `rotate(${(Math.random() * 60 - 30).toFixed(0)}deg) translateY(${(Math.random() * -14).toFixed(0)}px)`;
          });
          setTimeout(tick, 45 + f * 6);
        } else {
          rollResult.dice.forEach((d, i) => {
            let st = d.kept ? "" : "dropped";
            if (d.sides === 20 && d.kept && d.value === 20) st += " nat20";
            if (d.sides === 20 && d.kept && d.value === 1) st += " nat1";
            els[i].innerHTML = dieSvg(d.sides, d.value, st);
            els[i].style.transform = "";
            els[i].classList.add("landed");
          });
          window.Sfx && Sfx.play("diceLand");
          setTimeout(resolve, opts.hold ?? 350);
        }
      };
      setTimeout(tick, 60);
    });
  }

  window.Dice = { roll, parse, average, rnd, animateRoll, dieSvg };
})();

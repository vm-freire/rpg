/* Regras do sistema "Lâmina & Dado": um d20 simplificado, fácil de explicar à mesa. */
(function () {
  const ATTRS = ["FOR", "DES", "CON", "INT", "SAB", "CAR"];
  const ATTR_NAMES = { FOR: "Força", DES: "Destreza", CON: "Constituição", INT: "Inteligência", SAB: "Sabedoria", CAR: "Carisma" };
  const ATTR_HELP = {
    FOR: "Golpes corpo a corpo, levantar, empurrar, quebrar.",
    DES: "Arcos, adagas, esquivar, furtividade, reflexos.",
    CON: "Pontos de vida e resistência a veneno e cansaço.",
    INT: "Magia arcana, conhecimento, investigar pistas.",
    SAB: "Percepção, intuição, magia divina, sobrevivência.",
    CAR: "Persuadir, enganar, intimidar, negociar preços."
  };

  const RACES = {
    humano: { name: "Humano", bonus: { FOR: 1, DES: 1, CON: 1, INT: 1, SAB: 1, CAR: 1 }, trait: "Versátil: +1 em todos os atributos." },
    elfo: { name: "Elfo", bonus: { DES: 2, SAB: 1 }, trait: "Visão no escuro e vantagem para notar coisas escondidas." },
    anao: { name: "Anão", bonus: { CON: 2, FOR: 1 }, trait: "Resistente a veneno; nunca se perde no subterrâneo." },
    halfling: { name: "Halfling", bonus: { DES: 2, CAR: 1 }, trait: "Sortudo: um 1 natural pode ser rolado de novo, 1x por dia." },
    meio_orc: { name: "Meio-Orc", bonus: { FOR: 2, CON: 1 }, trait: "Fúria: ao cair a 0 PV, fica com 1 PV (1x por dia)." },
    tiefling: { name: "Tiefling", bonus: { CAR: 2, INT: 1 }, trait: "Resistente a fogo; conhece um truque de chamas." }
  };

  const CLASSES = {
    guerreiro: { name: "Guerreiro", hitDie: 10, main: "FOR", ac: 16, armor: "Cota de malha", weapon: { name: "Espada longa", dice: "1d8", attr: "FOR", style: "melee" }, resources: [{ name: "Segundo Fôlego", max: 1, desc: "Recupera 1d10+nível PV" }], pitch: "Linha de frente. Muita vida, armadura pesada, bate forte.", startItems: [["Escudo de madeira", 1, "item"], ["Poção de Cura", 1, "consumivel"]] },
    patrulheiro: { name: "Patrulheiro", hitDie: 10, main: "DES", ac: 14, armor: "Couro batido", weapon: { name: "Arco longo", dice: "1d8", attr: "DES", style: "arrow" }, resources: [{ name: "Marca do Caçador", max: 2, desc: "+1d6 de dano no alvo marcado" }], pitch: "Arqueiro e rastreador. Ataca de longe, sobrevive na natureza.", startItems: [["Flechas", 20, "item"], ["Adaga", 1, "arma"], ["Poção de Cura", 1, "consumivel"]] },
    mago: { name: "Mago", hitDie: 6, main: "INT", ac: 12, armor: "Manto", weapon: { name: "Raio de Fogo", dice: "1d10", attr: "INT", style: "fire" }, resources: [{ name: "Mísseis Mágicos", max: 3, desc: "3 dardos de 1d4+1, nunca erram" }, { name: "Escudo Arcano", max: 2, desc: "+5 CA contra um ataque" }], pitch: "Frágil, mas resolve problemas com magia. Muito útil fora do combate.", startItems: [["Grimório", 1, "item"], ["Cajado", 1, "arma"], ["Poção de Cura", 1, "consumivel"]] },
    ladino: { name: "Ladino", hitDie: 8, main: "DES", ac: 14, armor: "Couro", weapon: { name: "Adagas gêmeas", dice: "1d6", attr: "DES", style: "melee" }, resources: [{ name: "Ataque Furtivo", max: 99, desc: "+2d6 de dano quando o alvo está distraído" }], pitch: "Furtivo e esperto. Abre fechaduras, desarma armadilhas, golpes certeiros.", startItems: [["Ferramentas de ladrão", 1, "item"], ["Capa escura", 1, "item"], ["Poção de Cura", 1, "consumivel"]] },
    clerigo: { name: "Clérigo", hitDie: 8, main: "SAB", ac: 16, armor: "Brunea e escudo", weapon: { name: "Maça", dice: "1d6", attr: "FOR", style: "melee" }, resources: [{ name: "Curar Ferimentos", max: 3, desc: "Cura 1d8+SAB PV" }, { name: "Luz Sagrada", max: 2, desc: "2d8 radiante, ótimo contra mortos-vivos" }], pitch: "Guerreiro da fé. Cura, protege e expulsa mortos-vivos.", startItems: [["Símbolo sagrado", 1, "item"], ["Poção de Cura", 2, "consumivel"]] },
    bardo: { name: "Bardo", hitDie: 8, main: "CAR", ac: 13, armor: "Gibão de couro", weapon: { name: "Rapieira", dice: "1d8", attr: "DES", style: "melee" }, resources: [{ name: "Inspiração", max: 3, desc: "Some 1d6 a uma rolagem" }, { name: "Canção do Sono", max: 1, desc: "Põe inimigos fracos para dormir" }], pitch: "Carismático. Conversa, engana, inspira e encanta.", startItems: [["Alaúde", 1, "item"], ["Roupas finas", 1, "item"], ["Poção de Cura", 1, "consumivel"]] }
  };

  // Talentos: escolha 1 de 3 a cada nível
  const TALENTS = {
    geral: [
      { id: "robusto", name: "Robusto", desc: "+5 PV máximos.", mods: { hp: 5 } },
      { id: "alerta", name: "Alerta", desc: "+2 em iniciativa e percepção; difícil de surpreender.", mods: { perc: 2 } },
      { id: "sortudo", name: "Sortudo", desc: "1x por descanso, role de novo qualquer d20.", mods: {} },
      { id: "carismatico", name: "Língua de Prata", desc: "Vantagem para negociar; lojas cobram 10% menos.", mods: { discount: 0.1 } }
    ],
    guerreiro: [
      { id: "ataque_extra", name: "Ataque Poderoso", desc: "+2 de dano corpo a corpo.", mods: { dmg_melee: 2 } },
      { id: "defesa", name: "Estilo Defensivo", desc: "+1 na CA.", mods: { ac: 1 } },
      { id: "surto", name: "Surto de Ação", desc: "1x por descanso, faça uma ação extra no turno.", mods: {}, resource: { name: "Surto de Ação", max: 1 } }
    ],
    patrulheiro: [
      { id: "tiro_certeiro", name: "Tiro Certeiro", desc: "+2 para acertar com arcos.", mods: { atk_ranged: 2 } },
      { id: "companheiro", name: "Companheiro Animal", desc: "Um lobo leal luta ao seu lado.", mods: {} },
      { id: "tiro_duplo", name: "Tiro Duplo", desc: "+1 uso de Marca do Caçador e dispara 2 flechas.", mods: {}, resourceBoost: "Marca do Caçador" }
    ],
    mago: [
      { id: "bola_fogo", name: "Bola de Fogo", desc: "8d6 de fogo numa área (1x por descanso).", mods: {}, resource: { name: "Bola de Fogo", max: 1 } },
      { id: "mente_afiada", name: "Mente Afiada", desc: "+1 uso de Mísseis Mágicos e +1 em magias.", mods: { atk_spell: 1 }, resourceBoost: "Mísseis Mágicos" },
      { id: "piscar", name: "Passo Nebuloso", desc: "Teleporta-se 9 metros (2x por descanso).", mods: {}, resource: { name: "Passo Nebuloso", max: 2 } }
    ],
    ladino: [
      { id: "esquiva", name: "Esquiva Sobrenatural", desc: "Corta pela metade o dano de um ataque (1x por combate).", mods: {}, resource: { name: "Esquiva", max: 1 } },
      { id: "mao_leve", name: "Mão Leve", desc: "+3 para furtar, abrir fechaduras e desarmar.", mods: { skill: 3 } },
      { id: "veneno", name: "Lâmina Envenenada", desc: "+1d4 de dano de veneno nos ataques.", mods: { dmg_melee: 2 } }
    ],
    clerigo: [
      { id: "cura_maior", name: "Cura Abençoada", desc: "Curas restauram +2 PV e +1 uso de Curar Ferimentos.", mods: {}, resourceBoost: "Curar Ferimentos" },
      { id: "armadura_fe", name: "Armadura da Fé", desc: "+1 na CA.", mods: { ac: 1 } },
      { id: "expulsar", name: "Expulsar Mortos-Vivos", desc: "Mortos-vivos fogem de você (1x por descanso).", mods: {}, resource: { name: "Expulsar", max: 1 } }
    ],
    bardo: [
      { id: "zombaria", name: "Zombaria Cruel", desc: "Insulto mágico: 1d6 psíquico e desvantagem no inimigo.", mods: {} },
      { id: "versatil", name: "Pau pra Toda Obra", desc: "+1 em todos os testes de perícia.", mods: { skill: 1 } },
      { id: "inspira_mais", name: "Inspiração Maior", desc: "+2 usos de Inspiração.", mods: {}, resourceBoost: "Inspiração", boost: 2 }
    ]
  };

  const XP_TABLE = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000];

  const CATALOG = [
    { id: "pocao_cura", name: "Poção de Cura", price: 50, kind: "consumivel", desc: "Cura 2d4+2 PV.", effect: { type: "heal", dice: "2d4+2" } },
    { id: "pocao_maior", name: "Poção de Cura Maior", price: 150, kind: "consumivel", desc: "Cura 4d4+4 PV.", effect: { type: "heal", dice: "4d4+4" } },
    { id: "antidoto", name: "Antídoto", price: 40, kind: "consumivel", desc: "Remove veneno.", effect: { type: "cure", condition: "envenenado" } },
    { id: "tocha", name: "Tocha", price: 2, kind: "item", desc: "Ilumina por 1 hora." },
    { id: "corda", name: "Corda (15 m)", price: 5, kind: "item", desc: "Para escalar e amarrar." },
    { id: "racao", name: "Ração de viagem", price: 3, kind: "consumivel", desc: "Comida para um dia." },
    { id: "flechas", name: "Flechas", price: 5, kind: "item", desc: "Feixe de 20." },
    { id: "bomba", name: "Frasco de Fogo", price: 60, kind: "consumivel", desc: "Arremesse: 2d6 de fogo.", effect: { type: "damage", dice: "2d6" } }
  ];

  const mod = v => Math.floor((Number(v || 10) - 10) / 2);
  const fmt = n => (n >= 0 ? "+" : "") + n;
  const prof = level => 2 + Math.floor((Math.max(1, level) - 1) / 4);

  function talentList(sheet) {
    const all = [...TALENTS.geral, ...(TALENTS[sheet.class] || [])];
    return (sheet.talents || []).map(id => all.find(t => t.id === id)).filter(Boolean);
  }
  function sumMods(sheet, key) { return talentList(sheet).reduce((a, t) => a + (t.mods[key] || 0), 0); }

  function finalAttrs(sheet) {
    const base = sheet.attrs || {};
    const r = RACES[sheet.race];
    const out = {};
    for (const a of ATTRS) out[a] = (Number(base[a]) || 10) + (r && sheet.applyRace !== false ? (r.bonus[a] || 0) : 0) + ((sheet.attrBonus || {})[a] || 0);
    return out;
  }

  function derived(sheet) {
    const cls = CLASSES[sheet.class];
    const A = finalAttrs(sheet);
    const level = sheet.level || 1;
    const p = prof(level);
    const out = { attrs: A, mods: {}, prof: p, level };
    for (const a of ATTRS) out.mods[a] = mod(A[a]);
    if (!cls) { out.ac = 10 + out.mods.DES; out.maxHp = 8 + out.mods.CON; return out; }
    const dexCap = sheet.class === "guerreiro" || sheet.class === "clerigo" ? 0 : (cls.ac >= 14 ? 2 : 99);
    out.ac = cls.ac + Math.min(out.mods.DES, dexCap) + sumMods(sheet, "ac");
    out.maxHp = Math.max(1, (sheet.hpRolls || []).reduce((a, b) => a + b, cls.hitDie) + out.mods.CON * level + sumMods(sheet, "hp"));
    const w = cls.weapon;
    const ranged = w.style === "arrow";
    const spell = w.style === "fire" || w.style === "magic";
    out.attack = { name: w.name, bonus: out.mods[w.attr] + p + (ranged ? sumMods(sheet, "atk_ranged") : 0) + (spell ? sumMods(sheet, "atk_spell") : 0), damage: w.dice + (spell ? "" : fmtMod(out.mods[w.attr] + (!ranged && !spell ? sumMods(sheet, "dmg_melee") : 0))), style: w.style, attr: w.attr };
    out.spellDC = 8 + p + out.mods[cls.main];
    out.discount = sumMods(sheet, "discount");
    return out;
  }
  function fmtMod(n) { return n ? (n > 0 ? "+" + n : String(n)) : ""; }

  function newSheet() {
    return { name: "", race: "", class: "", attrs: { FOR: 10, DES: 10, CON: 10, INT: 10, SAB: 10, CAR: 10 }, attrBonus: {}, level: 1, xp: 0, hp: 0, hpRolls: [], gold: 0, inventory: [], talents: [], resources: [], conditions: [], appearance: "", backstory: "", personality: "", alignment: "", pendingLevels: 0 };
  }

  // Aplica a classe: equipamento inicial, recursos, PV cheios
  function initClass(sheet) {
    const cls = CLASSES[sheet.class]; if (!cls) return;
    if (!sheet.classInitialized) {
      sheet.inventory = sheet.inventory || [];
      const add = (name, qty, kind, extra = {}) => { const it = sheet.inventory.find(i => i.name === name); if (it) it.qty += qty; else sheet.inventory.push({ name, qty, kind, ...extra }); };
      add(cls.weapon.name, 1, "arma", { desc: `${cls.weapon.dice} de dano (${cls.weapon.attr})` });
      add(cls.armor, 1, "armadura", { desc: `CA base ${cls.ac}` });
      for (const [n, q, k] of cls.startItems) { const cat = CATALOG.find(c => c.name === n); add(n, q, k, cat ? { desc: cat.desc, effect: cat.effect } : {}); }
      sheet.resources = cls.resources.map(r => ({ name: r.name, max: r.max, cur: r.max, desc: r.desc }));
      if (!sheet.gold) sheet.gold = 15 + Dice.roll("3d10").total;
      sheet.classInitialized = true;
    }
    sheet.hp = derived(sheet).maxHp;
  }

  function xpToNext(sheet) { return XP_TABLE[Math.min(sheet.level || 1, XP_TABLE.length - 1)]; }

  // Quantos níveis o herói pode subir agora
  function checkLevel(sheet) {
    let pending = 0, lvl = sheet.level || 1;
    while (lvl + pending < XP_TABLE.length && sheet.xp >= XP_TABLE[lvl + pending]) pending++;
    sheet.pendingLevels = pending;
    return pending;
  }

  function talentOptions(sheet) {
    const pool = [...(TALENTS[sheet.class] || []), ...TALENTS.geral].filter(t => !(sheet.talents || []).includes(t.id));
    // escolha estável por nível
    const seed = (sheet.level || 1) * 7 + (sheet.name || "").length;
    const out = [];
    const cls = pool.filter(t => (TALENTS[sheet.class] || []).includes(t));
    const gen = pool.filter(t => TALENTS.geral.includes(t));
    if (cls.length) out.push(cls[seed % cls.length]);
    if (cls.length > 1) out.push(cls[(seed + 1) % cls.length]);
    if (gen.length) out.push(gen[seed % gen.length]);
    return [...new Set(out)].slice(0, 3);
  }

  // Aplica um nível: pontos de atributo, PV rolado e talento
  function applyLevelUp(sheet, { attrPoints, hpRoll, talentId }) {
    const before = derived(sheet).maxHp;
    sheet.level = (sheet.level || 1) + 1;
    sheet.attrBonus = sheet.attrBonus || {};
    for (const [a, v] of Object.entries(attrPoints || {})) if (ATTRS.includes(a) && v > 0) sheet.attrBonus[a] = (sheet.attrBonus[a] || 0) + v;
    sheet.hpRolls = sheet.hpRolls || [];
    sheet.hpRolls.push(Math.max(1, hpRoll));
    if (talentId) {
      sheet.talents = sheet.talents || [];
      sheet.talents.push(talentId);
      const t = [...TALENTS.geral, ...(TALENTS[sheet.class] || [])].find(x => x.id === talentId);
      if (t && t.resource) sheet.resources.push({ name: t.resource.name, max: t.resource.max, cur: t.resource.max, desc: t.desc });
      if (t && t.resourceBoost) { const r = sheet.resources.find(x => x.name === t.resourceBoost); if (r) { r.max += t.boost || 1; r.cur += t.boost || 1; } }
    }
    // recursos de classe crescem a cada 2 níveis
    if (sheet.level % 2 === 1) for (const r of sheet.resources) if (r.max < 50) { r.max += 1; r.cur += 1; }
    const after = derived(sheet).maxHp;
    sheet.hp = Math.min(after, (sheet.hp || 0) + (after - before));
    checkLevel(sheet);
  }

  window.Rules = { ATTRS, ATTR_NAMES, ATTR_HELP, RACES, CLASSES, TALENTS, CATALOG, XP_TABLE, mod, fmt, prof, derived, finalAttrs, newSheet, initClass, xpToNext, checkLevel, talentOptions, applyLevelUp, talentList };
})();

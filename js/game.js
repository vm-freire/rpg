/* Lâmina & Dado — fluxo do jogo, interface, legendas, voz, saves. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const R = window.Rules, S = window.Sprites, D = window.Dice;
  const norm = s => S.norm(s).replace(/_+/g, "_").replace(/^_|_$/g, "");

  /* ---------------- Configurações ---------------- */
  const DEFAULTS = { voice: true, sfx: true, tier: "default", rate: 1 };
  const settings = (() => { try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem("ld_settings") || "{}")); } catch { return { ...DEFAULTS }; } })();
  function saveSettings() { try { localStorage.setItem("ld_settings", JSON.stringify(settings)); } catch {} }
  Sfx.setEnabled(settings.sfx);

  const caps = { sample: null, tts: null, dict: null, db: null, user: null, uid: null };
  const atelier = new GM.Atelier();
  let state = null, stage = null, busy = false, abortCtl = null;
  let sheetView = { hero: null, mode: "sheet", lu: null };

  /* ---------------- Armazenamento ---------------- */
  const Store = {
    col() { return caps.db && caps.uid ? caps.db.collection("data/users/" + caps.uid) : null; },
    async list() {
      const out = new Map();
      try { const idx = JSON.parse(localStorage.getItem("ld_index") || "{}"); for (const [id, m] of Object.entries(idx)) out.set(id, { id, ...m, local: true }); } catch {}
      const c = this.col();
      if (c) {
        try { const snap = await c.get(); for (const d of snap.docs) { if (!d.id.startsWith("camp_")) continue; const v = d.data() || {}; out.set(d.id.slice(5), { id: d.id.slice(5), ...(v.meta || {}), size: (v.json || "").length }); } } catch (e) { console.warn("lista", e); }
      }
      return [...out.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    },
    async load(id) {
      const c = this.col();
      if (c) { try { const d = await c.doc("camp_" + id).get(); if (d.exists) return JSON.parse(d.data().json); } catch (e) { console.warn(e); } }
      try { const raw = localStorage.getItem("ld_camp_" + id); if (raw) return JSON.parse(raw); } catch {}
      return null;
    },
    meta(st) { return { title: st.title || "Campanha sem nome", heroes: st.party.map(h => h.sheet.name || h.player || h.id), mode: st.mode, updatedAt: st.updatedAt, createdAt: st.createdAt, level: Math.max(...st.party.map(h => h.sheet.level || 1)) }; },
    _chain: Promise.resolve(),
    save(st) {
      st.updatedAt = Date.now();
      const json = JSON.stringify(st);
      const meta = this.meta(st);
      try { localStorage.setItem("ld_camp_" + st.id, json); const idx = JSON.parse(localStorage.getItem("ld_index") || "{}"); idx[st.id] = meta; localStorage.setItem("ld_index", JSON.stringify(idx)); } catch {}
      const c = this.col();
      if (c) this._chain = this._chain.then(() => c.doc("camp_" + st.id).set({ meta, json })).catch(e => console.warn("save", e));
      return this._chain;
    },
    async remove(id) {
      try { localStorage.removeItem("ld_camp_" + id); const idx = JSON.parse(localStorage.getItem("ld_index") || "{}"); delete idx[id]; localStorage.setItem("ld_index", JSON.stringify(idx)); } catch {}
      const c = this.col();
      if (c) { try { await c.doc("camp_" + id).delete(); } catch (e) { console.warn(e); } }
      // libera os retratos dos heróis dessa campanha
      if (caps.db) for (let i = 1; i <= 5; i++) caps.db.doc("biblioteca_sprites/" + norm(`heroi_${id}_p${i}`)).delete().catch(() => {});
    }
  };
  let saveTimer = null;
  function autosave() { if (!state) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => Store.save(state), 1200); }

  /* ---------------- Estado ---------------- */
  function newState({ count, names, createMode, themeHint, options }) {
    const id = (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).toLowerCase();
    const party = Array.from({ length: count }, (_, i) => ({ id: "p" + (i + 1), player: (names[i] || "").trim().slice(0, 30), sheet: R.newSheet(), spriteKey: null, spriteReady: false, loc: "taverna" }));
    return { v: 2, id, title: "", theme: "", themeHint, options: options || {}, mode: "tema", createMode, party, turn: "p1", entities: [], locations: { taverna: { id: "taverna", name: "Taverna do Javali Dourado", desc: "taverna aconchegante onde a aventura começa" } }, view: "taverna", puzzle: null, scene: { id: "taverna", desc: "taverna aconchegante" }, memory: "", turns: [], log: [], shop: null, pendingRolls: null, suggestions: [], notes: [], createdAt: Date.now(), updatedAt: Date.now() };
  }
  const heroLabel = h => h ? (h.sheet.name || h.player || ("Herói " + h.id.slice(1))) : "";
  function heroById(id) {
    if (!state) return null;
    const p = state.party;
    if (id === undefined || id === null || id === "" || ["heroi", "player", "jogador", "herói"].includes(String(id).toLowerCase())) return p.find(h => h.id === state.turn) || p[0];
    const n = norm(id);
    return p.find(h => h.id === id) || p.find(h => norm(h.sheet.name) === n || norm(h.player) === n) || p.find(h => h.sheet.name && n.includes(norm(h.sheet.name))) || null;
  }
  function entityById(id) {
    if (!state || id == null) return null;
    const n = norm(id);
    return state.entities.find(e => e.id === id) || state.entities.find(e => norm(e.id) === n || norm(e.name) === n) || state.entities.find(e => norm(e.name).includes(n) || n.includes(norm(e.name))) || null;
  }
  const activeHero = () => heroById(state.turn);

  function heroSpr(h) {
    if (h.spriteKey && S.hasCustom(h.spriteKey)) { const c = S.creature(h.spriteKey); return { img: c.img, white: c.white }; }
    return S.heroSprite(h.sheet.class || "guerreiro");
  }
  function refreshHeroes() {
    if (!stage || !state) return;
    stage.setHeroes(state.party.filter(h => !h.loc || h.loc === state.view).map(h => { const d = R.derived(h.sheet); return { id: h.id, name: heroLabel(h), spr: heroSpr(h), hp: h.sheet.class ? h.sheet.hp : d.maxHp, maxHp: d.maxHp, active: state.party.length > 1 && h.id === state.turn }; }));
  }
  const visibleEntities = () => state.entities.filter(e => !e.loc || e.loc === state.view);
  function syncStage() { stage.syncEntities(visibleEntities()); refreshHeroes(); }
  const locName = id => (state.locations && state.locations[id] && state.locations[id].name) || prettify(id);
  const prettify = id => String(id || "").replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  function recipeFor(id, desc) {
    let recipe = atelier.getScene(id) || (Scene.PRESETS[id] ? { ...Scene.PRESETS[id], id } : null);
    if (!recipe) { recipe = { ...Scene.PRESETS[Scene.guessPreset(id + " " + (desc || ""))], id }; atelier.request({ type: "scene", key: id, desc: desc || id, priority: true }); }
    return recipe;
  }
  // Mostra um lugar (câmera): troca o mapa, os heróis e as criaturas visíveis
  async function showLocation(id, { title, sub, instant } = {}) {
    if (!id) return;
    const changed = state.view !== id || !stage.recipe || stage.recipe.id !== id;
    state.view = id;
    const L = state.locations[id] || { id, name: prettify(id), desc: "" };
    state.scene = { id, desc: L.desc };
    if (changed) { stage.entities.clear(); await stage.setScene(recipeFor(id, L.desc), { instant, title: title || L.name, sub: sub || "" }); }
    else if (title) stage.showTitle(title, sub || "");
    syncStage();
  }

  /* ---------------- Interface: crônica ---------------- */
  function addLog(entry, { save = true } = {}) {
    if (!state) return;
    state.log.push(entry);
    if (state.log.length > 160) state.log.splice(0, state.log.length - 160);
    renderLogEntry(entry);
    if (save) autosave();
  }
  function renderLogEntry(e) {
    const log = $("log");
    const el = document.createElement("div");
    el.className = "msg " + e.t + (e.cls ? " " + e.cls : "");
    if (e.t === "gm") el.innerHTML = `<span class="tag">MESTRE</span>${esc(e.text).replace(/\n/g, "<br>")}`;
    else if (e.t === "npc") el.innerHTML = `<span class="tag">${esc(e.who)}</span>“${esc(e.text)}”`;
    else if (e.t === "player") el.innerHTML = `<span class="tag">${esc(e.who || "Você")}</span>${esc(e.text)}`;
    else if (e.t === "help") el.innerHTML = `<span class="tag">CONSELHO DO MESTRE</span>${esc(e.text).replace(/\n/g, "<br>")}`;
    else el.textContent = e.text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function renderLog() { $("log").innerHTML = ""; for (const e of state.log) renderLogEntry(e); }
  const sys = (text, cls) => addLog({ t: "sys", text, cls });

  function renderChips() {
    const box = $("chips"); box.innerHTML = "";
    for (const s of (state && state.suggestions || []).slice(0, 4)) {
      const b = document.createElement("button"); b.className = "chip"; b.textContent = s;
      b.onclick = () => { $("input").value = s; send(); };
      box.appendChild(b);
    }
    if (state) {
      const h = document.createElement("button"); h.className = "chip help"; h.textContent = "Pedir ajuda ao Mestre";
      h.onclick = () => askHelp($("input").value.trim() || (state.mode === "criacao" ? "O que eu posso fazer para deixar minha ficha melhor? Me explique as opções." : "O que eu posso fazer agora? Quais as minhas melhores opções com a minha ficha?"));
      box.appendChild(h);
    }
  }
  function renderTurn() {
    const h = activeHero();
    if (!h) { $("turnOf").textContent = ""; return; }
    const who = state.party.length > 1 ? `Vez de ${h.player && h.sheet.name ? h.player + " · " : ""}${heroLabel(h)}` : "";
    $("turnOf").textContent = who;
    $("input").placeholder = state.party.length > 1 ? `O que ${heroLabel(h)} faz? Escreva ou fale…` : "Escreva sua ação ou resposta…";
  }
  function renderHUD() {
    const hud = $("hud"); hud.innerHTML = "";
    if (!state) return;
    for (const h of state.party) {
      const d = R.derived(h.sheet);
      const max = d.maxHp || 1, hp = h.sheet.class ? h.sheet.hp : max;
      const el = document.createElement("div");
      el.className = "hud-hero" + (h.id === state.turn ? " active" : "");
      const away = h.loc && h.loc !== state.view ? `<span class="away">em ${esc(locName(h.loc))}</span>` : "";
      el.innerHTML = `<span class="nm">${esc(heroLabel(h))}</span>${away}${h.sheet.class ? `<span class="bar"><i style="width:${clamp(hp / max * 100, 0, 100)}%"></i></span><span>${hp}/${max}</span><span class="hud-gold">${h.sheet.gold} po</span>` : `<span style="color:var(--muted)">criando…</span>`}`;
      hud.appendChild(el);
    }
    const pending = state.party.some(h => h.sheet.pendingLevels > 0);
    $("btnSheet").classList.toggle("pulse", pending);
    $("btnShop").hidden = !state.shop;
    $("campTitle").textContent = state.title || "";
    refreshHeroes();
  }
  function toast(text, ms = 2600) { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); }

  /* ---------------- Legendas e narrador ---------------- */
  const NPC_VOICES = ["airy", "glassy", "rounded"];
  const voiceFor = who => NPC_VOICES[[...String(who)].reduce((a, c) => a + c.charCodeAt(0), 0) % NPC_VOICES.length];
  function splitPages(text, max = 230) {
    const sentences = String(text).replace(/\s+/g, " ").trim().match(/[^.!?…]+[.!?…]+["”»)]*\s*|[^.!?…]+$/g) || [];
    const pages = []; let cur = "";
    for (const s of sentences) { if ((cur + s).length > max && cur) { pages.push(cur.trim()); cur = ""; } cur += s; }
    if (cur.trim()) pages.push(cur.trim());
    return pages;
  }
  let captionCtl = null;
  function showCaptions(items) {
    // items: [{who, text, voice}] — cada um vira uma ou mais páginas
    const pages = [];
    for (const it of items) for (const p of splitPages(it.text)) pages.push({ who: it.who, text: p, voice: it.voice });
    if (!pages.length) return Promise.resolve();
    const box = $("captions");
    const useVoice = settings.voice && caps.tts;
    return new Promise(resolve => {
      let i = 0, typing = null, done = false;
      const finish = () => { if (done) return; done = true; box.hidden = true; box.onclick = null; captionCtl = null; resolve(); };
      const draw = (k, typed) => {
        const p = pages[k];
        box.innerHTML = `${p.who ? `<span class="who">${esc(p.who)}</span>` : ""}<span class="tx"></span>${pages.length > 1 ? `<span class="pg">${k + 1}/${pages.length}</span>` : ""}${useVoice ? "" : `<span class="next">${k < pages.length - 1 ? "▸ continuar" : "▸ fechar"}</span>`}`;
        const tx = box.querySelector(".tx");
        if (!typed) { tx.textContent = p.text; return; }
        let n = 0; clearInterval(typing);
        typing = setInterval(() => { n += 2; tx.textContent = p.text.slice(0, n); if (n >= p.text.length) { clearInterval(typing); typing = null; } }, 18);
      };
      box.hidden = false;
      if (useVoice) {
        const lines = pages.map((p, k) => ({ text: p.text, voice: p.voice || "buttery", language: "pt-BR", id: "l" + k }));
        draw(0, false);
        const offLine = caps.tts.onLine ? caps.tts.onLine(({ id }) => { const k = Number(String(id || "").slice(1)); if (!isNaN(k) && k < pages.length) draw(k, false); }) : null;
        box.onclick = () => { caps.tts.stop().catch(() => {}); };
        captionCtl = { skip: () => caps.tts.stop().catch(() => {}) };
        caps.tts.speak(lines, { rate: settings.rate, language: "pt-BR" }).catch(e => {
          if (e && (e.code === "not_granted")) { settings.voice = false; saveSettings(); renderVoiceBtn(); toast("Narrador desligado nesta página. Legendas continuam."); }
        }).finally(() => { if (offLine) offLine(); setTimeout(finish, 500); });
      } else {
        const advance = () => {
          if (typing) { clearInterval(typing); typing = null; box.querySelector(".tx").textContent = pages[i].text; return; }
          i++; Sfx.play("page");
          if (i >= pages.length) finish(); else draw(i, true);
        };
        box.onclick = advance;
        captionCtl = { skip: advance };
        draw(0, true);
      }
    });
  }
  document.addEventListener("keydown", e => {
    if (!captionCtl) return;
    const inField = /TEXTAREA|INPUT|SELECT/.test(document.activeElement && document.activeElement.tagName);
    if (inField && $("input").value.trim()) return;
    if (e.key === "Enter" || e.key === " ") { if (inField && e.key === " ") return; e.preventDefault(); captionCtl.skip(); }
  });

  /* ---------------- Turno com o Mestre ---------------- */
  function pushUser(content) {
    const last = state.turns[state.turns.length - 1];
    if (last && last.role === "user") last.content += "\n\n" + content; else state.turns.push({ role: "user", content });
    while (state.turns.length > 28) state.turns.shift();
    while (state.turns.length && state.turns[0].role !== "user") state.turns.shift();
  }
  function takeNotes() { const n = state.notes || []; state.notes = []; return n.length ? "[RESULTADOS DA PÁGINA] " + n.join(" ") + "\n" : ""; }

  function send() {
    const input = $("input");
    const text = input.value.trim();
    if (!text || busy || !state) return;
    input.value = ""; autoGrow();
    if (captionCtl) { captionCtl.skip(); }
    let prefix = "";
    if (state.pendingRolls && state.pendingRolls.some(r => !r.done)) { prefix = "[O jogador deixou de lado as rolagens pedidas e fez outra coisa] "; state.pendingRolls = null; renderRolls(); }
    const h = activeHero();
    const who = state.party.length > 1 ? `${heroLabel(h)}${h.player && h.sheet.name ? " (" + h.player + ")" : ""}` : (heroLabel(h) || "Você");
    addLog({ t: "player", who, text });
    const tag = state.party.length > 1 ? `[${h.id} · ${heroLabel(h)}] ` : "";
    pushUser(takeNotes() + prefix + tag + text);
    callGM();
  }
  function sendSystem(content, logText) {
    if (!state) return;
    if (logText) sys(logText);
    pushUser(takeNotes() + content);
    callGM();
  }

  async function callGM() {
    if (busy) return;
    busy = true; setBusy(true);
    state.suggestions = []; renderChips();
    const live = document.createElement("div"); live.className = "msg gm";
    live.innerHTML = `<span class="tag">MESTRE</span><span class="thinking">pensando</span>`;
    $("log").appendChild(live); $("log").scrollTop = $("log").scrollHeight;
    abortCtl = new AbortController();
    let res;
    try {
      res = await GM.askGM(state, atelier.library(), state.turns, {
        signal: abortCtl.signal, tier: settings.tier,
        onNarration: t => { live.innerHTML = `<span class="tag">MESTRE</span>${esc(t)}`; $("log").scrollTop = $("log").scrollHeight; }
      });
    } catch (e) {
      live.remove();
      busy = false; setBusy(false);
      if (e && e.code === "cancelled") return;
      const msg = {
        not_granted: "Você não autorizou o Claude a mestrar nesta página. Recarregue e permita para jogar.",
        rate_limited: "O Mestre precisa de um fôlego (limite de uso). Espere um pouco e tente de novo.",
        unavailable: "O Mestre só funciona com o jogo aberto dentro do Claude (claude.ai ou app).",
        invalid_json: "O Mestre se embananou nas anotações. Tente de novo."
      }[e && e.code] || "Algo deu errado ao falar com o Mestre. Tente de novo.";
      const el = document.createElement("div"); el.className = "msg err"; el.textContent = msg;
      if (!e || e.code !== "not_granted") { const b = document.createElement("button"); b.textContent = "Tentar de novo"; b.onclick = () => { el.remove(); callGM(); }; el.appendChild(b); }
      $("log").appendChild(el); $("log").scrollTop = $("log").scrollHeight;
      return;
    }
    live.remove();
    try { await handleResponse(res); } catch (e) { console.error(e); sys("Houve um problema ao aplicar a jogada do Mestre.", "bad"); }
    busy = false; setBusy(false);
    autosave();
  }
  function setBusy(b) { $("btnSend").disabled = b; }

  const MODES = ["tema", "criacao", "aventura", "fim"];
  async function handleResponse(res) {
    const actor = state.turn;
    const narr = typeof res.narracao === "string" ? res.narracao.trim() : "";
    const falas = (Array.isArray(res.falas) ? res.falas : []).filter(f => f && f.texto).slice(0, 4).map(f => ({ quem: String(f.quem || "NPC").slice(0, 40), texto: String(f.texto).slice(0, 500) }));
    const compact = { narracao: narr, falas, rolagens: res.rolagens, efeitos: res.efeitos, vez: res.vez, modo: res.modo, cena: res.cena && res.cena.id };
    state.turns.push({ role: "assistant", content: JSON.stringify(compact).slice(0, 6000) });

    if (typeof res.titulo === "string" && res.titulo.trim()) state.title = res.titulo.trim().slice(0, 80);
    if (typeof res.memoria === "string" && res.memoria.trim()) state.memory = res.memoria.trim().slice(0, 1600);
    const prevMode = state.mode;
    if (MODES.includes(res.modo)) state.mode = res.modo;

    let fichas = res.fichas || res.ficha;
    if (fichas && !Array.isArray(fichas)) fichas = [fichas];
    for (const f of (fichas || []).slice(0, 5)) applySheetPatch(f);

    let gh = res.gerar_heroi;
    if (typeof gh === "string") gh = [{ id: actor, descricao: gh }];
    else if (gh && !Array.isArray(gh)) gh = [gh];
    for (const g of (gh || []).slice(0, 5)) requestHeroSprite(heroById(g.id) || heroById(actor), String(g.descricao || g.desc || ""));

    let sceneId = null;
    if (res.cena && (res.cena.id || res.cena.descricao)) sceneId = changeScene(res.cena);
    if (Array.isArray(res.remover)) for (const id of res.remover) { const e = entityById(id); if (e) { stage.kill(e.id); state.entities = state.entities.filter(x => x !== e); } }
    if (Array.isArray(res.criaturas)) upsertEntities(res.criaturas, sceneId || (activeHero() && activeHero().loc) || state.view);

    const prevTurn = state.turn;
    if (res.vez && heroById(res.vez) && res.vez !== "heroi") state.turn = heroById(res.vez).id;
    // câmera: mostra o lugar de quem age agora
    const ah = activeHero();
    const target = (ah && ah.loc) || sceneId || state.view;
    if (target !== state.view || (sceneId && sceneId === target && stage.recipe && stage.recipe.id !== target)) {
      const switching = state.turn !== prevTurn && state.party.length > 1;
      await showLocation(target, { title: switching ? `Vez de ${heroLabel(ah)}` : locName(target), sub: switching ? locName(target) : "" });
    } else {
      if (state.turn !== prevTurn && state.party.length > 1 && ah) stage.showTitle(`Vez de ${heroLabel(ah)}`, "");
      syncStage();
    }
    if (res.enigma && typeof res.enigma === "object") applyPuzzle(res.enigma);
    else if (state.puzzle && state.puzzle.resolvido) { state.puzzle = null; renderPuzzle(); }

    if (narr) addLog({ t: "gm", text: narr }, { save: false });
    for (const f of falas) addLog({ t: "npc", who: f.quem, text: f.texto }, { save: false });
    renderHUD(); renderTurn();

    // entrou na aventura: garante fichas completas e retratos
    if (state.mode === "aventura" && prevMode !== "aventura") {
      for (const h of state.party) { if (h.sheet.class && !h.sheet.classInitialized) R.initClass(h.sheet); if (!h.spriteKey && h.sheet.class) requestHeroSprite(h, h.sheet.appearance || ""); }
      renderHUD();
    }

    const capP = showCaptions([{ who: "", text: narr, voice: "buttery" }, ...falas.map(f => ({ who: f.quem, text: f.texto, voice: voiceFor(f.quem) }))]);
    await sleep(450);
    await applyEffects(Array.isArray(res.efeitos) ? res.efeitos : [], actor);

    if (res.loja && Array.isArray(res.loja.itens) && res.loja.itens.length) {
      state.shop = { nome: String(res.loja.nome || "Loja").slice(0, 60), itens: res.loja.itens.slice(0, 10).map(sanitizeShopItem).filter(Boolean), bought: [] };
    } else if (res.loja === null || (res.cena && state.shop)) state.shop = res.loja ? state.shop : null;
    if (res.preparar) {
      for (const c of (res.preparar.cenas || []).slice(0, 2)) if (c && (c.id || c.descricao)) atelier.request({ type: "scene", key: c.id || c.descricao, desc: c.descricao || c.id });
      for (const c of (res.preparar.criaturas || []).slice(0, 3)) if (c && c.tipo) { const k = norm(c.tipo); if (S.resolveKind(k) !== k) atelier.request({ type: "sprite", key: k, desc: c.descricao || c.tipo, big: /drag|gigant|colos|chefe|titã|tita/i.test(c.tipo + " " + (c.descricao || "")) }); }
    }
    renderHUD();
    await capP;

    let rolls = Array.isArray(res.rolagens) ? res.rolagens.slice(0, 6).map(sanitizeRoll).filter(Boolean) : [];
    if (!rolls.length && state.mode === "criacao" && state.createMode === "auto" && !state.autoRolled) {
      rolls = state.party.map(h => ({ quem: h.id, rotulo: `Atributos de ${heroLabel(h)}`, tipo: "atributos", dados: "4d6kh3", vezes: 6, mod: 0, explicacao: "Seis rolagens de 4d6. Em cada uma, o menor dado é descartado e os outros três são somados. O Mestre vai distribuir os valores pela classe ideal.", done: false }));
      state.autoRolled = true;
    }
    state.pendingRolls = rolls.length ? rolls : null;
    renderRolls();
    state.suggestions = (Array.isArray(res.sugestoes) ? res.sugestoes : []).slice(0, 4).map(s => String(s).slice(0, 80));
    renderChips();
    if (state.shop && res.loja) openShop();
    if (state.mode === "fim" && prevMode !== "fim") { Sfx.play("levelup"); sys("Fim da história! A campanha fica salva no início para relembrar.", "gold"); }
  }

  function sanitizeShopItem(it) {
    if (!it || !it.nome) return null;
    const ef = it.efeito || {};
    return { nome: String(it.nome).slice(0, 50), preco: Math.max(0, Math.round(Number(it.preco) || 0)), descricao: String(it.descricao || "").slice(0, 140), categoria: String(it.categoria || "item"), efeito: ef && (ef.tipo || ef.type) ? { tipo: String(ef.tipo || ef.type), dados: String(ef.dados || ef.dice || "") } : null };
  }
  function sanitizeRoll(r) {
    if (!r) return null;
    const dados = String(r.dados || "1d20").replace(/\s+/g, "");
    if (!D.parse(dados)) return null;
    return { quem: r.quem || state.turn, rotulo: String(r.rotulo || "Rolagem").slice(0, 80), tipo: String(r.tipo || "teste"), dados, mod: Math.round(Number(r.mod) || 0), explica_mod: String(r.explica_mod || "").slice(0, 80), cd: r.cd != null && !isNaN(Number(r.cd)) ? Math.round(Number(r.cd)) : (r.tipo === "morte" ? 10 : null), alvo: r.alvo || null, vantagem: ["vantagem", "desvantagem"].includes(r.vantagem) ? r.vantagem : "normal", explicacao: String(r.explicacao || "").slice(0, 400), vezes: clamp(Math.round(Number(r.vezes) || 1), 1, 6), done: false };
  }

  function normKey(val, dict) {
    if (!val) return "";
    const n = norm(val);
    if (dict[n]) return n;
    for (const [k, v] of Object.entries(dict)) if (norm(v.name) === n) return k;
    for (const [k, v] of Object.entries(dict)) if (n.includes(k) || n.includes(norm(v.name))) return k;
    return "";
  }
  function applySheetPatch(f) {
    if (!f || typeof f !== "object") return;
    const h = heroById(f.id) || (state.party.length === 1 ? state.party[0] : activeHero());
    if (!h) return;
    const s = h.sheet;
    const str = (v, n) => String(v).slice(0, n);
    if (f.name) s.name = str(f.name, 40);
    if (f.race) { const k = normKey(f.race, R.RACES); if (k) s.race = k; }
    let classChanged = false;
    if (f.class) { const k = normKey(f.class, R.CLASSES); if (k && k !== s.class) { if (s.classInitialized) { s.classInitialized = false; s.inventory = []; s.resources = []; s.gold = 0; } s.class = k; classChanged = true; } }
    if (f.attrs && typeof f.attrs === "object") for (const a of R.ATTRS) if (f.attrs[a] != null && !isNaN(Number(f.attrs[a]))) s.attrs[a] = clamp(Math.round(Number(f.attrs[a])), 3, 20);
    for (const k of ["appearance", "backstory", "personality", "alignment"]) if (f[k]) s[k] = str(f[k], 700);
    if (s.class && (classChanged || !s.classInitialized)) R.initClass(s);
    else if (s.class && state.mode !== "aventura") s.hp = R.derived(s).maxHp;
    if (sheetModalOpen()) renderSheet();
  }

  function requestHeroSprite(h, desc) {
    if (!h) return;
    const s = h.sheet;
    const cls = R.CLASSES[s.class];
    const full = `${desc || s.appearance || "aventureiro"}. ${R.RACES[s.race] ? R.RACES[s.race].name : ""} ${cls ? cls.name + " segurando " + cls.weapon.name : ""}`.trim();
    if (desc) s.appearance = s.appearance || desc.slice(0, 700);
    h.spriteKey = norm(`heroi_${state.id}_${h.id}`);
    h.spriteReady = false;
    // força redesenho se já existia (aparência mudou)
    atelier.sprites.delete(h.spriteKey);
    atelier.request({ type: "sprite", key: h.spriteKey, desc: full, hero: true, priority: true, heroId: h.id });
  }

  // Registra o lugar e move os heróis indicados; devolve o id do lugar
  function changeScene(c) {
    const id = norm(c.id || c.nome || c.descricao || "cena").slice(0, 60) || "cena";
    const desc = String(c.descricao || "").slice(0, 400);
    const L = state.locations[id] || { id };
    L.name = String(c.nome || L.name || prettify(id)).slice(0, 50);
    if (desc) L.desc = desc;
    state.locations[id] = L;
    if (!atelier.getScene(id) && !Scene.PRESETS[id]) atelier.request({ type: "scene", key: id, desc: (L.name + ". " + (L.desc || "")).trim(), priority: true });
    let movers = Array.isArray(c.herois) && c.herois.length ? c.herois.map(heroById).filter(Boolean) : state.party;
    for (const h of movers) h.loc = id;
    if (state.shop) state.shop = null;
    // limpa lugares vazios antigos (sem heróis) para não acumular
    const used = new Set(state.party.map(h => h.loc));
    const keys = Object.keys(state.locations);
    if (keys.length > 12) for (const k of keys) if (!used.has(k) && k !== id) { delete state.locations[k]; state.entities = state.entities.filter(e => e.loc !== k); if (Object.keys(state.locations).length <= 10) break; }
    return id;
  }

  function upsertEntities(list, defLoc) {
    for (const c of list.slice(0, 8)) {
      if (!c || !(c.id || c.nome)) continue;
      const id = String(c.id || norm(c.nome)).slice(0, 30);
      let e = state.entities.find(x => x.id === id);
      const kind = norm(c.tipo || c.nome || "monstro").slice(0, 50) || "monstro";
      if (e) {
        if (c.nome) e.name = String(c.nome).slice(0, 40);
        if (c.hostil != null) e.hostile = c.hostil !== false;
        if (c.ca != null) e.ac = clamp(Math.round(Number(c.ca) || e.ac), 1, 40);
        if (c.pv_atual != null) e.hp = clamp(Math.round(Number(c.pv_atual)), 0, e.maxHp);
        if (c.local) e.loc = norm(c.local);
        continue;
      }
      const hp = clamp(Math.round(Number(c.pv) || 10), 1, 999);
      e = { id, name: String(c.nome || kind).slice(0, 40), kind, hp, maxHp: hp, ac: clamp(Math.round(Number(c.ca) || 12), 1, 40), hostile: c.hostil !== false, desc: String(c.descricao || "").slice(0, 200), loc: c.local ? norm(c.local) : defLoc };
      state.entities.push(e);
      if (S.resolveKind(kind) !== kind) atelier.request({ type: "sprite", key: kind, desc: `${e.name}: ${e.desc || kind}`, big: /drag|gigant|colos|chefe|titã|tita/i.test(kind + " " + e.desc), priority: true });
    }
    if (state.entities.length > 16) state.entities = state.entities.slice(-16);
  }

  /* ---------------- Efeitos ---------------- */
  const styleOf = (h, eff) => { const s = eff.estilo || (h && R.derived(h.sheet).attack ? R.derived(h.sheet).attack.style : "melee"); return ["arrow", "fire", "magic", "melee"].includes(s) ? s : "melee"; };

  async function quickDice(label, roll, resText, cls, hold = 900) {
    const ov = $("diceOverlay");
    $("diceLabel").textContent = label; $("diceRes").textContent = ""; $("diceRes").className = "res"; $("diceSub").textContent = "";
    ov.hidden = false;
    await D.animateRoll($("diceTray"), roll, { hold: 150 });
    $("diceRes").textContent = resText; $("diceRes").className = "res " + (cls || "");
    await sleep(hold);
    ov.hidden = true;
  }

  function damageHero(h, amount, crit) {
    const d = R.derived(h.sheet);
    h.sheet.hp = clamp((h.sheet.hp || 0) - amount, 0, d.maxHp);
    stage.hurt(h.id, amount, crit); Sfx.play(crit ? "crit" : "hurt");
    if (h.sheet.hp <= 0 && !h.sheet.conditions.includes("caído")) { h.sheet.conditions.push("caído"); sys(`${heroLabel(h)} caiu inconsciente!`, "bad"); state.notes.push(`${heroLabel(h)} está com 0 PV (caído).`); }
  }
  function healHero(h, amount) {
    const d = R.derived(h.sheet);
    h.sheet.hp = clamp((h.sheet.hp || 0) + amount, 0, d.maxHp);
    if (h.sheet.hp > 0) h.sheet.conditions = h.sheet.conditions.filter(c => c !== "caído");
    stage.heal(h.id, amount); Sfx.play("heal");
  }

  async function applyEffects(list, actorId) {
    const actor = heroById(actorId);
    for (const raw of list.slice(0, 12)) {
      if (!raw || typeof raw !== "object") continue;
      const tipo = norm(raw.tipo || raw.type);
      try {
        if (tipo === "dano") {
          const ent = entityById(raw.alvo);
          const hero = ent ? null : heroById(raw.alvo);
          const dice = String(raw.dados || raw.dano || "1d6");
          const crit = !!raw.critico;
          const roll = D.roll(dice, { crit });
          if (!roll.valid) continue;
          const amt = Math.max(0, roll.total);
          const label = String(raw.rotulo || "Dano");
          if (ent) {
            const att = heroById(raw.atacante) || actor;
            if (att) await stage.attack(att.id, ent.id, styleOf(att, raw));
            await quickDice(`${label} em ${ent.name}`, roll, `${amt} de dano${crit ? " (crítico!)" : ""}`, crit ? "crit" : "bad", 700);
            ent.hp = Math.max(0, ent.hp - amt);
            stage.hurt(ent.id, amt, crit); Sfx.play(crit ? "crit" : "hit");
            syncStage();
            sys(`${label}: ${amt} de dano em ${ent.name} (${ent.hp}/${ent.maxHp} PV).`);
            if (ent.hp <= 0) {
              await sleep(250); stage.kill(ent.id); Sfx.play("death");
              sys(`${ent.name} foi derrotado!`, "good");
              state.notes.push(`${ent.name} (${ent.id}) foi derrotado.`);
              state.entities = state.entities.filter(x => x !== ent);
            } else state.notes.push(`${ent.name} ficou com ${ent.hp}/${ent.maxHp} PV.`);
          } else if (hero) {
            await quickDice(`${label} em ${heroLabel(hero)}`, roll, `${amt} de dano`, "bad", 650);
            damageHero(hero, amt, crit);
            sys(`${heroLabel(hero)} sofreu ${amt} de dano (${hero.sheet.hp} PV).`, "bad");
          }
        } else if (tipo === "ataque_inimigo") {
          const ent = entityById(raw.atacante);
          const hero = heroById(raw.alvo) || actor || state.party[0];
          if (!hero) continue;
          const bonus = Math.round(Number(raw.bonus) || 0);
          const ac = R.derived(hero.sheet).ac;
          if (ent) await stage.attack(ent.id, hero.id, raw.estilo === "arrow" || raw.estilo === "magic" || raw.estilo === "fire" ? raw.estilo : "melee");
          const d20 = D.roll("1d20");
          const nat = d20.dice[0].value, total = nat + bonus;
          const crit = nat === 20, hit = crit || (nat !== 1 && total >= ac);
          const who = ent ? ent.name : String(raw.atacante || "Inimigo");
          await quickDice(`${who} ataca ${heroLabel(hero)}: ${nat} ${bonus >= 0 ? "+" : "−"} ${Math.abs(bonus)} = ${total} contra CA ${ac}`, d20, crit ? "Crítico!" : hit ? "Acertou" : "Errou", crit ? "crit" : hit ? "bad" : "ok", 650);
          if (hit) {
            const dmg = D.roll(String(raw.dano || "1d6"), { crit });
            const amt = Math.max(0, dmg.total);
            await quickDice(`${raw.rotulo || "Dano"} de ${who}`, dmg, `${amt} de dano`, "bad", 600);
            damageHero(hero, amt, crit);
            sys(`${who} acertou ${heroLabel(hero)} (${total} contra CA ${ac}): ${amt} de dano. ${heroLabel(hero)} tem ${hero.sheet.hp} PV.`, "bad");
            state.notes.push(`${who} acertou ${heroLabel(hero)} com ${total} contra CA ${ac} e causou ${amt} de dano (PV ${hero.sheet.hp}).`);
          } else {
            stage.miss(hero.id); Sfx.play("fail");
            sys(`${who} errou ${heroLabel(hero)} (${total} contra CA ${ac}).`);
            state.notes.push(`${who} errou o ataque em ${heroLabel(hero)} (${total} contra CA ${ac}).`);
          }
        } else if (tipo === "cura") {
          const hero = heroById(raw.alvo) || actor; if (!hero) continue;
          const roll = raw.dados ? D.roll(String(raw.dados)) : null;
          const amt = roll && roll.valid ? roll.total : Math.round(Number(raw.valor) || 0);
          if (roll && roll.valid) await quickDice(`Cura em ${heroLabel(hero)}`, roll, `+${amt} PV`, "ok", 600);
          healHero(hero, amt);
          sys(`${heroLabel(hero)} recuperou ${amt} PV (${hero.sheet.hp}).`, "good");
        } else if (tipo === "ouro") {
          const hero = heroById(raw.heroi || raw.alvo) || actor; if (!hero) continue;
          const v = Math.round(Number(raw.valor) || 0);
          hero.sheet.gold = Math.max(0, hero.sheet.gold + v);
          Sfx.play("coin"); stage.float(hero.id, (v >= 0 ? "+" : "") + v + " po", "#f2c84b");
          sys(`${heroLabel(hero)} ${v >= 0 ? "ganhou" : "gastou"} ${Math.abs(v)} peças de ouro (${hero.sheet.gold} po).`, "gold");
        } else if (tipo === "item") {
          const hero = heroById(raw.heroi || raw.alvo) || actor; if (!hero) continue;
          const qtd = Math.round(Number(raw.qtd ?? 1)) || 1;
          const name = String(raw.nome || "Item").slice(0, 50);
          changeItem(hero, name, qtd, raw);
          Sfx.play("item");
          sys(qtd > 0 ? `${heroLabel(hero)} recebeu: ${name}${qtd > 1 ? " x" + qtd : ""}.` : `${heroLabel(hero)} perdeu: ${name}.`, qtd > 0 ? "gold" : "");
        } else if (tipo === "xp") {
          const v = Math.round(Number(raw.valor) || 0); if (!v) continue;
          const targets = raw.heroi && heroById(raw.heroi) ? [heroById(raw.heroi)] : state.party;
          for (const h of targets) {
            h.sheet.xp = Math.max(0, (h.sheet.xp || 0) + v);
            if (h.sheet.class && R.checkLevel(h.sheet) > 0) { Sfx.play("levelup"); stage.float(h.id, "NÍVEL!", "#ffd23f", true); toast(`${heroLabel(h)} pode subir de nível! Abra a Ficha.`, 4000); }
          }
          sys(`+${v} XP ${targets.length > 1 ? "para o grupo" : "para " + heroLabel(targets[0])}.`, "gold");
        } else if (tipo === "recurso") {
          const hero = heroById(raw.heroi) || actor; if (!hero) continue;
          const n = norm(raw.nome);
          const r = hero.sheet.resources.find(x => norm(x.name) === n) || hero.sheet.resources.find(x => norm(x.name).includes(n) || n.includes(norm(x.name)));
          if (r) { r.cur = clamp(r.cur + Math.round(Number(raw.valor) || -1), 0, r.max); sys(`${r.name}: ${r.cur}/${r.max}.`); }
        } else if (tipo === "condicao") {
          const hero = heroById(raw.heroi || raw.alvo) || actor; if (!hero) continue;
          const n = String(raw.nome || "").toLowerCase().slice(0, 30); if (!n) continue;
          const on = raw.ativa !== false;
          hero.sheet.conditions = hero.sheet.conditions.filter(c => c !== n);
          if (on) hero.sheet.conditions.push(n);
          sys(`${heroLabel(hero)}: ${on ? "agora está " + n : "não está mais " + n}.`, on ? "bad" : "good");
        } else if (tipo === "descanso") {
          for (const h of state.party) { if (!h.sheet.class) continue; h.sheet.hp = R.derived(h.sheet).maxHp; for (const r of h.sheet.resources) r.cur = r.max; h.sheet.conditions = h.sheet.conditions.filter(c => c !== "caído"); stage.heal(h.id, "descanso"); }
          Sfx.play("heal"); sys("O grupo descansou: PV e habilidades restaurados.", "good");
        } else if (tipo === "som") Sfx.play(String(raw.nome || ""));
      } catch (e) { console.warn("efeito", raw, e); }
      renderHUD();
      await sleep(180);
    }
  }
  function changeItem(hero, name, qtd, info = {}) {
    const inv = hero.sheet.inventory;
    const it = inv.find(i => norm(i.name) === norm(name));
    if (qtd > 0) {
      if (it) it.qty += qtd;
      else {
        const ef = info.efeito || info.effect;
        inv.push({ name, qty: qtd, kind: String(info.categoria || info.kind || "item"), desc: String(info.descricao || info.desc || "").slice(0, 140), effect: ef && (ef.tipo || ef.type) ? { type: String(ef.tipo || ef.type), dice: String(ef.dados || ef.dice || "") } : undefined });
      }
    } else if (it) { it.qty += qtd; if (it.qty <= 0) inv.splice(inv.indexOf(it), 1); }
  }

  /* ---------------- Rolagens pedidas ---------------- */
  function rollNeed(r) {
    if (r.tipo === "atributos") return null;
    let cd = r.cd;
    if (cd == null && r.tipo === "ataque") { const e = entityById(r.alvo); if (e) cd = e.ac; }
    return cd;
  }
  function renderRolls() {
    const box = $("rolls"); box.innerHTML = "";
    const list = state && state.pendingRolls; if (!list) return;
    list.forEach((r, i) => {
      const h = heroById(r.quem);
      const cd = rollNeed(r);
      const card = document.createElement("div"); card.className = "roll-card";
      const isD20 = /^1d20$/.test(r.dados);
      const need = cd != null && isD20 ? cd - r.mod : null;
      const advTxt = r.vantagem === "vantagem" ? " com vantagem (2d20, fica o maior)" : r.vantagem === "desvantagem" ? " com desvantagem (2d20, fica o menor)" : "";
      card.innerHTML = `
        ${state.party.length > 1 && h ? `<span class="who-tag">${esc(heroLabel(h))}${h.player ? " · " + esc(h.player) : ""}</span>` : ""}
        <h4>${esc(r.rotulo)}</h4>
        ${r.explicacao ? `<p>${esc(r.explicacao)}</p>` : ""}
        <div class="roll-math"><span>${esc(r.vezes > 1 ? r.vezes + "× " : "")}${esc(r.dados)}${r.mod ? (r.mod > 0 ? " + " : " − ") + Math.abs(r.mod) : ""}${esc(advTxt)}</span>${r.explica_mod ? `<span>(${esc(r.explica_mod)})</span>` : ""}${cd != null ? `<span>contra ${r.tipo === "ataque" ? "CA" : "CD"} ${cd}</span>` : ""}${need != null ? `<span class="need">precisa tirar ${clamp(need, 2, 20)}+ no dado${need > 20 ? " (só com 20 natural)" : ""}</span>` : ""}${isD20 && r.tipo === "ataque" ? `<span class="need">20 natural = crítico</span>` : ""}</div>
        ${r.done ? `<div class="done" style="color:${r.result.crit ? "#ffd23f" : r.result.success === false ? "var(--blood)" : "var(--heal)"}">${esc(r.result.summary)}</div>` : `<button class="btn-roll" data-i="${i}">Rolar ${esc(r.dados.replace(/^1d/, "d"))}</button>`}`;
      box.appendChild(card);
    });
    const pending = list.filter(r => !r.done).length;
    if (pending > 1) {
      const all = document.createElement("button"); all.className = "btn-roll"; all.textContent = `Rolar todas (${pending})`;
      all.onclick = async () => { all.disabled = true; for (let i = 0; i < list.length; i++) if (!list[i].done) await doRoll(i, true); finishRolls(); };
      box.appendChild(all);
    }
    box.querySelectorAll("button[data-i]").forEach(b => b.onclick = async () => { b.disabled = true; await doRoll(Number(b.dataset.i)); finishRolls(); });
  }
  let rolling = false;
  async function doRoll(i, fast) {
    const r = state.pendingRolls && state.pendingRolls[i];
    if (!r || r.done || rolling) return;
    rolling = true;
    Sfx.unlock();
    const h = heroById(r.quem);
    let expr = r.dados;
    if (r.vantagem !== "normal" && /^1d20$/.test(expr)) expr = r.vantagem === "vantagem" ? "2d20kh1" : "2d20kl1";
    const ov = $("diceOverlay");
    $("diceLabel").textContent = (state.party.length > 1 && h ? heroLabel(h) + ": " : "") + r.rotulo;
    $("diceRes").textContent = ""; $("diceRes").className = "res"; $("diceSub").textContent = "";
    ov.hidden = false;
    if (r.vezes > 1) {
      const rolls = Array.from({ length: r.vezes }, () => D.roll(expr));
      const combined = { dice: rolls.flatMap(x => x.dice), total: 0 };
      await D.animateRoll($("diceTray"), combined, { hold: 200 });
      const totals = rolls.map(x => x.total);
      $("diceRes").textContent = totals.join(" · "); $("diceRes").className = "res ok";
      Sfx.play("success");
      r.result = { totals, summary: `Resultados: ${totals.join(", ")}`, success: null };
      r.done = true;
    } else {
      const roll = D.roll(expr);
      await D.animateRoll($("diceTray"), roll, { hold: 150 });
      const kept20 = roll.dice.find(d => d.sides === 20 && d.kept);
      const nat = kept20 ? kept20.value : null;
      const total = roll.total + r.mod;
      const cd = rollNeed(r);
      let success = cd != null ? total >= cd : null;
      const crit = nat === 20 && /^\d*d20/.test(expr);
      const fumble = nat === 1 && /^\d*d20/.test(expr);
      if (crit && success !== null) success = true;
      if (fumble && success !== null) success = false;
      const diceTxt = roll.dice.map(d => d.kept ? d.value : `(${d.value})`).join(", ");
      const resLine = `${total}` + (cd != null ? (success ? " · SUCESSO" : " · FALHA") : "");
      $("diceRes").textContent = (crit ? "20 NATURAL! " : fumble ? "1 natural… " : "") + resLine;
      $("diceRes").className = "res " + (crit ? "crit" : success === false || fumble ? "bad" : "ok");
      $("diceSub").textContent = `dados [${diceTxt}]${r.mod ? (r.mod > 0 ? " + " : " − ") + Math.abs(r.mod) : ""}${cd != null ? ` contra ${r.tipo === "ataque" ? "CA" : "CD"} ${cd}` : ""}`;
      Sfx.play(crit ? "crit" : fumble ? "fumble" : success === false ? "fail" : "success");
      if (crit) stage.flashScreen = 0.4;
      r.result = { total, dice: diceTxt, nat, success, crit, fumble, cd, summary: `${crit ? "Crítico! " : fumble ? "Falha crítica. " : ""}Total ${total}${cd != null ? (success ? " — sucesso" : " — falha") : ""} (dados ${diceTxt}${r.mod ? (r.mod > 0 ? " +" : " ") + r.mod : ""})` };
      r.done = true;
    }
    await sleep(fast ? 900 : 1300);
    ov.hidden = true;
    rolling = false;
    renderRolls();
    autosave();
  }
  function finishRolls() {
    const list = state.pendingRolls;
    if (!list || list.some(r => !r.done)) return;
    const lines = list.map(r => {
      const h = heroById(r.quem);
      const who = state.party.length > 1 && h ? ` [${h.id} · ${heroLabel(h)}]` : "";
      if (r.vezes > 1) return `- ${r.rotulo}${who}: ${r.vezes}× ${r.dados} = ${r.result.totals.join(", ")}`;
      const res = r.result;
      return `- ${r.rotulo}${who}: ${r.dados}${r.vantagem !== "normal" ? " com " + r.vantagem : ""} → dados [${res.dice}]${r.mod ? (r.mod > 0 ? " + " + r.mod : " − " + Math.abs(r.mod)) : ""} = ${res.total}${res.cd != null ? ` contra ${r.tipo === "ataque" ? "CA" : "CD"} ${res.cd} → ${res.success ? "SUCESSO" : "FALHA"}` : ""}${res.crit ? " — 20 NATURAL, CRÍTICO!" : ""}${res.fumble ? " — 1 NATURAL, falha crítica" : ""}${r.alvo ? ` (alvo: ${r.alvo})` : ""}`;
    });
    state.pendingRolls = null; renderRolls();
    sendSystem("[ROLAGENS]\n" + lines.join("\n"), "Dados rolados: " + list.map(r => r.result.summary).join(" | "));
  }

  /* ---------------- Enigmas ---------------- */
  function applyPuzzle(p) {
    const old = state.puzzle && state.puzzle.id === p.id ? state.puzzle : null;
    if (p.resolvido && !old && !p.texto) return;
    const pz = {
      id: String(p.id || (old && old.id) || "enigma").slice(0, 40),
      titulo: String(p.titulo || (old && old.titulo) || "Enigma").slice(0, 80),
      texto: String(p.texto || (old && old.texto) || "").slice(0, 900),
      pistas: Array.isArray(p.pistas) ? p.pistas.slice(0, 10).map(x => String(x).slice(0, 200)) : (old ? old.pistas : []),
      tarefas: Array.isArray(p.tarefas) ? p.tarefas.slice(0, 6).map((t, i) => ({ descricao: String(t.descricao || t).slice(0, 160), quem: (t.quem && heroById(t.quem) || {}).id || (old && old.tarefas[i] && old.tarefas[i].quem) || null })) : (old ? old.tarefas : []),
      max: Math.max(0, Math.round(Number(p.tentativas_max ?? (old && old.max) ?? 3))),
      tentativas: Math.max(0, Math.round(Number(p.tentativas ?? (old && old.tentativas) ?? 0))),
      resolvido: !!p.resolvido
    };
    const newClue = old && pz.pistas.length > old.pistas.length;
    state.puzzle = pz;
    if (pz.resolvido && (!old || !old.resolvido)) { Sfx.play("levelup"); stage.puzzleFx(); for (const h of state.party) stage.glow(h.id, "#9be7ff"); toast("Enigma resolvido!", 3500); sys(`Enigma resolvido: ${pz.titulo}!`, "gold"); }
    else if (!old) { Sfx.play("magic"); sys(`Novo enigma: ${pz.titulo}.`, "gold"); }
    else if (newClue) { Sfx.play("item"); toast("Nova pista no cartão do enigma."); }
    renderPuzzle();
  }
  function renderPuzzle() {
    const box = $("puzzle"); const pz = state && state.puzzle;
    if (!pz) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const heroes = state.party;
    box.innerHTML = `
      <div class="pz-head"><span class="pz-eyebrow">${pz.resolvido ? "Enigma resolvido" : "Enigma"}</span><h3>${esc(pz.titulo)}</h3>${pz.max ? `<span class="pz-tries">Tentativas ${pz.tentativas}/${pz.max}</span>` : ""}</div>
      <blockquote>${esc(pz.texto).replace(/\n/g, "<br>")}</blockquote>
      ${pz.pistas.length ? `<div class="pz-sec"><b>Pistas</b><ul>${pz.pistas.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>` : ""}
      ${pz.tarefas.length ? `<div class="pz-sec"><b>Tarefas</b><ul class="pz-tasks">${pz.tarefas.map((t, i) => `<li><span>${esc(t.descricao)}</span>${heroes.length > 1 ? `<select data-task="${i}" aria-label="Quem faz esta tarefa"><option value="">quem faz?</option>${heroes.map(h => `<option value="${h.id}" ${t.quem === h.id ? "selected" : ""}>${esc(heroLabel(h))}</option>`).join("")}</select>` : ""}</li>`).join("")}</ul></div>` : ""}
      ${pz.resolvido ? "" : `<div class="pz-answer"><input id="pzInput" placeholder="Resposta do enigma…" aria-label="Resposta do enigma" maxlength="200"><button class="btn-roll" id="pzSend">Responder</button><button class="chip help" id="pzHint">Pedir pista</button></div>`}`;
    box.querySelectorAll("[data-task]").forEach(sel => sel.onchange = () => {
      const t = pz.tarefas[Number(sel.dataset.task)]; t.quem = sel.value || null;
      const h = heroById(t.quem);
      if (h) state.notes.push(`No enigma, ${heroLabel(h)} ficou com a tarefa: ${t.descricao}.`);
      autosave();
    });
    const send1 = () => { const v = $("pzInput").value.trim(); if (!v || busy) return; const h = activeHero(); addLog({ t: "player", who: heroLabel(h) + " responde", text: v }); pushUser(takeNotes() + `[RESPOSTA AO ENIGMA "${pz.titulo}"] ${state.party.length > 1 ? "(" + h.id + " · " + heroLabel(h) + ") " : ""}${v}`); callGM(); };
    const sb = $("pzSend"); if (sb) sb.onclick = send1;
    const inp = $("pzInput"); if (inp) inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); send1(); } };
    const hb = $("pzHint"); if (hb) hb.onclick = () => { if (busy) return; const h = activeHero(); sendSystem(`[PEDIDO DE PISTA] ${heroLabel(h)} pede uma pista para o enigma "${pz.titulo}".`, `${heroLabel(h)} pediu uma pista.`); };
  }

  /* ---------------- Ajuda ---------------- */
  async function askHelp(question) {
    if (!state) return;
    const h = activeHero();
    addLog({ t: "player", who: (heroLabel(h) || "Você") + " pergunta", text: question });
    $("input").value = "";
    const el = renderLogEntry({ t: "help", text: "…" });
    try {
      const text = await GM.askHelp(question, { sheet: h.sheet });
      el.remove(); addLog({ t: "help", text });
    } catch (e) { el.remove(); sys(e && e.code === "unavailable" ? "A ajuda do Mestre só funciona dentro do Claude." : "Não consegui pedir ajuda agora. Tente de novo.", "bad"); }
  }

  /* ---------------- Ficha ---------------- */
  const sheetModalOpen = () => !$("sheetModal").hidden;
  function openSheet(heroId, mode = "sheet") {
    if (!state) return;
    sheetView.hero = heroId || sheetView.hero || state.turn;
    if (!heroById(sheetView.hero)) sheetView.hero = state.party[0].id;
    sheetView.mode = mode;
    $("sheetModal").hidden = false;
    renderSheet();
    Sfx.play("page");
  }
  function closeSheet() { $("sheetModal").hidden = true; sheetView.lu = null; sheetView.mode = "sheet"; }

  function drawPortrait(canvas, h) {
    const spr = heroSpr(h);
    const x = canvas.getContext("2d"); canvas.width = 32; canvas.height = 32;
    x.imageSmoothingEnabled = false; x.clearRect(0, 0, 32, 32);
    const w = spr.img.width, hh = spr.img.height, k = Math.min(30 / w, 30 / hh);
    x.drawImage(spr.img, (32 - w * k) / 2, (32 - hh * k) / 2, w * k, hh * k);
  }

  function renderSheet() {
    const card = $("sheetCard");
    const h = heroById(sheetView.hero); if (!h) return;
    const s = h.sheet;
    const tabs = state.party.length > 1 ? `<div class="party-tabs">${state.party.map(p => `<button data-h="${p.id}" class="${p.id === h.id ? "on" : ""}">${esc(heroLabel(p))}${p.sheet.pendingLevels > 0 ? " ★" : ""}</button>`).join("")}</div>` : "";
    if (sheetView.mode === "levelup" && s.pendingLevels > 0) { card.innerHTML = `<button class="x" id="sheetX" aria-label="Fechar">×</button>${tabs}` + levelUpHtml(h); bindSheet(h); return; }
    const d = R.derived(s);
    const cls = R.CLASSES[s.class], race = R.RACES[s.race];
    const next = R.xpToNext(s), prevXp = R.XP_TABLE[(s.level || 1) - 1] || 0;
    const xpPct = clamp(((s.xp - prevXp) / Math.max(1, next - prevXp)) * 100, 0, 100);
    const attrs = R.ATTRS.map(a => `<div class="attr" title="${esc(R.ATTR_HELP[a])}"><div class="ab">${R.ATTR_NAMES[a]}</div><div class="md">${R.fmt(d.mods[a])}</div><span class="vl">${d.attrs[a]}</span><span class="hint">${esc(R.ATTR_HELP[a])}</span></div>`).join("");
    const inv = s.inventory.length ? s.inventory.map((it, i) => `<li><span>${esc(it.name)}${it.qty > 1 ? " ×" + it.qty : ""}${it.desc ? `<br><small>${esc(it.desc)}</small>` : ""}</span>${(it.kind === "consumivel" && it.effect) ? `<button class="use" data-use="${i}">Usar</button>` : ""}</li>`).join("") : `<li><small>Mochila vazia.</small></li>`;
    const res = (s.resources || []).map(r => `<li><span>${esc(r.name)}<br><small>${esc(r.desc || "")}</small></span><span class="pips">${r.max > 10 ? `${r.cur}/${r.max}` : Array.from({ length: r.max }, (_, k) => `<i class="${k < r.cur ? "on" : ""}"></i>`).join("")}</span></li>`).join("") || `<li><small>Nenhuma.</small></li>`;
    const tal = R.talentList(s).map(t => `<li><span>${esc(t.name)}<br><small>${esc(t.desc)}</small></span></li>`).join("") || `<li><small>Escolhidos ao subir de nível.</small></li>`;
    card.innerHTML = `
      <button class="x" id="sheetX" aria-label="Fechar">×</button>
      ${tabs}
      <div class="sheet-head">
        <div class="portrait"><canvas id="portrait"></canvas></div>
        <div>
          <h2>${esc(s.name || "Herói sem nome")}</h2>
          <div class="sub-line">${esc(race ? race.name : "raça a definir")} · ${esc(cls ? cls.name : "classe a definir")} · Nível ${s.level || 1}${h.player ? ` · jogado por ${esc(h.player)}` : ""}</div>
          ${cls ? `<div class="xp">Experiência: ${s.xp} / ${next}<div class="track"><i style="width:${xpPct}%"></i></div></div>` : ""}
          ${h.spriteKey && !h.spriteReady && !S.hasCustom(h.spriteKey) ? `<div class="xp"><em>O Ateliê está pintando o retrato…</em></div>` : ""}
        </div>
      </div>
      ${s.pendingLevels > 0 ? `<div class="lvl-banner"><strong>Pronto para o nível ${(s.level || 1) + 1}!</strong><button class="wax" id="btnLevelUp">Subir de nível</button></div>` : ""}
      <div class="sheet-grid">
        <div>
          <h3>Atributos</h3>
          <div class="attrs">${attrs}</div>
          ${race ? `<p class="prose" style="margin-top:10px"><b>${esc(race.name)}:</b> ${esc(race.trait)}</p>` : ""}
          ${cls ? `<p class="prose"><b>${esc(cls.name)}:</b> ${esc(cls.pitch)}</p>` : ""}
        </div>
        <div>
          <h3>Combate</h3>
          <div class="stats">
            <div class="stat hp"><b>${cls ? s.hp : "—"}/${d.maxHp}</b><span>Vida</span></div>
            <div class="stat"><b>${d.ac}</b><span>Armadura</span></div>
            <div class="stat"><b>${R.fmt(d.prof)}</b><span>Proficiência</span></div>
            ${d.attack ? `<div class="stat"><b>${R.fmt(d.attack.bonus)}</b><span>Ataque</span></div><div class="stat"><b style="font-size:17px">${esc(d.attack.damage)}</b><span>Dano</span></div><div class="stat"><b>${d.spellDC}</b><span>CD magia</span></div>` : ""}
          </div>
          ${d.attack ? `<p class="prose"><b>Arma:</b> ${esc(d.attack.name)} — rola d20 ${R.fmt(d.attack.bonus)} para acertar e ${esc(d.attack.damage)} de dano.</p>` : ""}
          ${s.conditions.length ? `<p class="prose"><b>Condições:</b> ${esc(s.conditions.join(", "))}</p>` : ""}
          <h3>Habilidades</h3><ul class="list">${res}</ul>
          <h3 style="margin-top:12px">Talentos</h3><ul class="list">${tal}</ul>
        </div>
        <div>
          <h3>Mochila</h3>
          <ul class="list">${inv}</ul>
          <p class="gold-line" style="margin-top:8px">${s.gold} peças de ouro</p>
        </div>
        <div>
          <h3>Quem é</h3>
          ${s.appearance ? `<p class="prose"><b>Aparência:</b> ${esc(s.appearance)}</p>` : ""}
          ${s.personality ? `<p class="prose"><b>Personalidade:</b> ${esc(s.personality)}</p>` : ""}
          ${s.backstory ? `<p class="prose"><b>História:</b> ${esc(s.backstory)}</p>` : ""}
          ${!s.appearance && !s.backstory ? `<p class="prose"><em>Converse com o Mestre para contar quem é este herói.</em></p>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button class="wax ghost" id="btnAdvice">Pedir conselho sobre a ficha</button>
            ${s.class ? `<button class="wax ghost" id="btnRedraw">Redesenhar retrato</button>` : ""}
          </div>
        </div>
      </div>`;
    drawPortrait($("portrait"), h);
    bindSheet(h);
  }

  function bindSheet(h) {
    const card = $("sheetCard");
    $("sheetX").onclick = closeSheet;
    card.querySelectorAll("[data-h]").forEach(b => b.onclick = () => { sheetView.hero = b.dataset.h; sheetView.mode = "sheet"; sheetView.lu = null; renderSheet(); });
    const lu = $("btnLevelUp"); if (lu) lu.onclick = () => { sheetView.mode = "levelup"; sheetView.lu = { heroId: h.id, points: {}, left: 2, hpRoll: null, talent: null }; renderSheet(); };
    const adv = $("btnAdvice"); if (adv) adv.onclick = () => { closeSheet(); state.turn = h.id; renderTurn(); askHelp(`Analise a ficha de ${heroLabel(h)} e me diga o que posso fazer para melhorar e jogar melhor com ela.`); };
    const rd = $("btnRedraw"); if (rd) rd.onclick = () => { requestHeroSprite(h, h.sheet.appearance); toast("O Ateliê vai pintar um novo retrato."); renderSheet(); };
    card.querySelectorAll("[data-use]").forEach(b => b.onclick = () => useItem(h, Number(b.dataset.use)));
    bindLevelUp(h);
  }

  function useItem(h, idx) {
    const it = h.sheet.inventory[idx]; if (!it || !it.effect) return;
    const t = norm(it.effect.type);
    if (t === "heal" || t === "cura") {
      const roll = D.roll(it.effect.dice || "2d4+2");
      const amt = roll.valid ? roll.total : 5;
      healHero(h, amt);
      changeItem(h, it.name, -1);
      sys(`${heroLabel(h)} usou ${it.name}: +${amt} PV (${h.sheet.hp}).`, "good");
      state.notes.push(`${heroLabel(h)} usou ${it.name} e recuperou ${amt} PV.`);
      renderHUD(); renderSheet(); autosave();
      if (state.entities.some(e => e.hostile && e.hp > 0)) { closeSheet(); sendSystem(`[AÇÃO] ${heroLabel(h)} usou ${it.name} durante o combate.`); }
    } else {
      closeSheet();
      changeItem(h, it.name, -1);
      $("input").value = `Uso ${it.name}`; send();
    }
  }

  function levelUpHtml(h) {
    const s = h.sheet, lu = sheetView.lu, cls = R.CLASSES[s.class];
    const fin = R.finalAttrs(s);
    const attrs = R.ATTRS.map(a => { const add = lu.points[a] || 0; const v = fin[a] + add; return `<div class="lu-attr"><b>${a}</b><button data-minus="${a}" ${add ? "" : "disabled"} aria-label="Tirar ponto de ${a}">−</button><span class="v">${v} <small>(${R.fmt(R.mod(v))})</small></span><button data-plus="${a}" ${lu.left && v < 20 ? "" : "disabled"} aria-label="Pôr ponto em ${a}">+</button></div>`; }).join("");
    const opts = R.talentOptions(s);
    const conMod = R.mod(fin.CON + (lu.points.CON || 0));
    return `
      <h2>${esc(heroLabel(h))} sobe para o nível ${(s.level || 1) + 1}</h2>
      <p class="prose">Três passos: distribua pontos de atributo, role sua vida nova e escolha um talento.</p>
      <div class="lu-step"><h3>1. Pontos de atributo (${lu.left} restantes)</h3>
        <p class="prose">Cada 2 pontos num atributo aumentam o modificador em +1. O atributo principal de ${esc(cls.name)} é <b>${R.ATTR_NAMES[cls.main]}</b>.</p>
        <div class="lu-attrs">${attrs}</div></div>
      <div class="lu-step"><h3>2. Vida nova</h3>
        <div class="lu-die"><div id="luTray"></div>
        ${lu.hpRoll ? `<p class="prose"><b>Rolou ${lu.hpRoll}</b> no d${cls.hitDie} ${conMod ? (conMod > 0 ? "+ " : "− ") + Math.abs(conMod) + " (Constituição)" : ""} = <b>+${Math.max(1, lu.hpRoll + conMod)} PV máximos</b></p>` : `<button class="wax" id="luRoll">Rolar d${cls.hitDie}</button><p class="prose">Role o dado de vida da sua classe e some a Constituição.</p>`}</div></div>
      <div class="lu-step"><h3>3. Talento</h3><div class="talents">${opts.map(t => `<button class="talent ${lu.talent === t.id ? "on" : ""}" data-tal="${t.id}"><b>${esc(t.name)}</b>${esc(t.desc)}</button>`).join("")}</div></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="wax" id="luOk" ${lu.left === 0 && lu.hpRoll && (lu.talent || !opts.length) ? "" : "disabled"}>Confirmar nível ${(s.level || 1) + 1}</button><button class="wax ghost" id="luBack">Voltar à ficha</button></div>`;
  }
  function bindLevelUp(h) {
    const lu = sheetView.lu; if (!lu || sheetView.mode !== "levelup") return;
    const card = $("sheetCard");
    card.querySelectorAll("[data-plus]").forEach(b => b.onclick = () => { if (lu.left > 0) { lu.points[b.dataset.plus] = (lu.points[b.dataset.plus] || 0) + 1; lu.left--; Sfx.play("click"); renderSheet(); } });
    card.querySelectorAll("[data-minus]").forEach(b => b.onclick = () => { const a = b.dataset.minus; if (lu.points[a]) { lu.points[a]--; lu.left++; Sfx.play("click"); renderSheet(); } });
    card.querySelectorAll("[data-tal]").forEach(b => b.onclick = () => { lu.talent = b.dataset.tal; Sfx.play("click"); renderSheet(); });
    const rb = $("luRoll"); if (rb) rb.onclick = async () => { rb.disabled = true; const cls = R.CLASSES[h.sheet.class]; const roll = D.roll("1d" + cls.hitDie); await D.animateRoll($("luTray"), roll, { hold: 400 }); lu.hpRoll = roll.total; Sfx.play("success"); renderSheet(); };
    const back = $("luBack"); if (back) back.onclick = () => { sheetView.mode = "sheet"; renderSheet(); };
    const ok = $("luOk"); if (ok) ok.onclick = () => {
      const s = h.sheet; const before = R.derived(s).maxHp;
      R.applyLevelUp(s, { attrPoints: lu.points, hpRoll: lu.hpRoll, talentId: lu.talent });
      const after = R.derived(s).maxHp;
      const t = R.talentList(s).slice(-1)[0];
      Sfx.play("levelup"); stage.float(h.id, "NÍVEL " + s.level + "!", "#ffd23f", true);
      const pts = Object.entries(lu.points).filter(([, v]) => v).map(([a, v]) => `${a} +${v}`).join(", ");
      sys(`${heroLabel(h)} chegou ao nível ${s.level}! ${pts ? pts + "; " : ""}PV máx ${before} → ${after}${t ? "; talento: " + t.name : ""}.`, "gold");
      state.notes.push(`[NÍVEL] ${heroLabel(h)} subiu para o nível ${s.level}: ${pts || "sem atributos"}, PV máx ${after}${t ? ", talento " + t.name + " (" + t.desc + ")" : ""}.`);
      sheetView.lu = s.pendingLevels > 0 ? { heroId: h.id, points: {}, left: 2, hpRoll: null, talent: null } : null;
      sheetView.mode = s.pendingLevels > 0 ? "levelup" : "sheet";
      renderHUD(); renderSheet(); autosave();
    };
  }

  /* ---------------- Loja ---------------- */
  let shopBuyer = null;
  function openShop() {
    if (!state || !state.shop) return;
    shopBuyer = shopBuyer && heroById(shopBuyer) ? shopBuyer : state.turn;
    $("shopModal").hidden = false; renderShop();
  }
  function renderShop() {
    const sh = state.shop, card = $("shopCard"); if (!sh) return;
    const h = heroById(shopBuyer) || state.party[0];
    const disc = R.derived(h.sheet).discount || 0;
    card.innerHTML = `
      <button class="x" id="shopX" aria-label="Fechar">×</button>
      <h2>${esc(sh.nome)}</h2>
      ${state.party.length > 1 ? `<div class="party-tabs" style="margin-top:10px">${state.party.map(p => `<button data-b="${p.id}" class="${p.id === h.id ? "on" : ""}">${esc(heroLabel(p))} · ${p.sheet.gold} po</button>`).join("")}</div>` : ""}
      <p class="gold-line">${esc(heroLabel(h))} tem ${h.sheet.gold} peças de ouro${disc ? ` · desconto de ${Math.round(disc * 100)}%` : ""}</p>
      <div class="shop-items">${sh.itens.map((it, i) => { const price = Math.ceil(it.preco * (1 - disc)); return `<div class="shop-item"><div><b>${esc(it.nome)}</b><br><span class="prose">${esc(it.descricao)}</span></div><div style="display:grid;gap:4px;justify-items:end"><span class="price">${price} po</span><button class="wax" data-buy="${i}" ${h.sheet.gold >= price ? "" : "disabled"}>Comprar</button></div></div>`; }).join("")}</div>
      ${sh.bought.length ? `<p class="prose" style="margin-top:10px"><b>Na sacola:</b> ${esc(sh.bought.map(b => b.who + ": " + b.item).join("; "))}</p>` : ""}
      <div style="margin-top:12px"><button class="wax" id="shopDone">${sh.bought.length ? "Concluir compras" : "Sair da loja"}</button></div>`;
    $("shopX").onclick = closeShop; $("shopDone").onclick = closeShop;
    card.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { shopBuyer = b.dataset.b; renderShop(); });
    card.querySelectorAll("[data-buy]").forEach(b => b.onclick = () => {
      const it = sh.itens[Number(b.dataset.buy)]; const price = Math.ceil(it.preco * (1 - disc));
      if (h.sheet.gold < price) return;
      h.sheet.gold -= price;
      changeItem(h, it.nome, 1, { categoria: it.categoria, descricao: it.descricao, efeito: it.efeito });
      sh.bought.push({ who: heroLabel(h), item: it.nome, price });
      Sfx.play("coin"); renderShop(); renderHUD(); autosave();
    });
  }
  function closeShop() {
    $("shopModal").hidden = true;
    const sh = state && state.shop; if (!sh || !sh.bought.length) return;
    const list = sh.bought.map(b => `${b.who} comprou ${b.item} por ${b.price} po`).join("; ");
    sh.bought = [];
    sendSystem(`[LOJA] ${list}.`, `Compras: ${list}.`);
  }

  /* ---------------- Ateliê: eventos ---------------- */
  atelier.on(ev => {
    if (ev.type === "queue") {
      const chip = $("atelierChip");
      if (atelier.current) {
        const what = atelier.current.type === "scene" ? "cenário" : atelier.current.hero ? "retrato" : "criatura";
        const name = String(atelier.current.desc || atelier.current.key).split(/[.:]/)[0].slice(0, 40);
        chip.innerHTML = `<span class="dot"></span>Ateliê pintando ${what}: ${esc(name)}${atelier.queue.length ? ` (+${atelier.queue.length})` : ""}`;
        chip.hidden = false;
      } else chip.hidden = true;
    } else if (ev.type === "scene") {
      if (state && state.scene && state.scene.id === ev.key) stage.upgradeScene(ev.recipe);
    } else if (ev.type === "sprite") {
      if (!state) return;
      if (ev.hero) {
        const h = state.party.find(p => p.spriteKey === ev.key);
        if (h) { h.spriteReady = true; refreshHeroes(); sys(`O Ateliê terminou o retrato de ${heroLabel(h)}.`, "gold"); if (sheetModalOpen()) renderSheet(); autosave(); }
      } else stage.refreshSprites();
    } else if (ev.type === "library") { if (stage) stage.refreshSprites(); }
  });

  /* ---------------- Voz (ditado) ---------------- */
  function setupDictation() {
    const d = caps.dict; if (!d) return;
    const btn = $("btnMic"); btn.hidden = false;
    d.onState(({ state: st, reason }) => {
      btn.classList.toggle("rec", st !== "idle");
      if (st === "idle") { $("partial").hidden = true; if (reason === "unavailable") btn.hidden = true; }
    });
    d.onPartial(({ text }) => { $("partial").hidden = !text; $("partial").textContent = text; });
    d.onFinal(({ text }) => { const i = $("input"); i.value = i.value ? i.value + text : text.replace(/^\s+/, ""); autoGrow(); });
    btn.onclick = () => {
      if (d.active()) { d.stop().catch(() => {}); return; }
      if (caps.tts) caps.tts.stop().catch(() => {});
      d.start({ language: "pt-BR" }).catch(e => {
        if (e && e.code === "not_granted") { btn.hidden = true; toast("Microfone recusado. Você pode continuar escrevendo."); }
        else if (e && e.code === "unavailable") d.start().catch(() => { btn.hidden = true; });
        else if (e && e.code !== "stopped" && e.code !== "dismissed") toast("Não consegui ouvir agora. Tente de novo ou escreva.");
      });
    };
  }

  /* ---------------- Configurações (UI) ---------------- */
  function renderVoiceBtn() {
    const b = $("btnVoice");
    b.hidden = !caps.tts;
    b.classList.toggle("on", !!settings.voice);
    b.title = settings.voice ? "Narrador ligado (legendas avançam com a voz)" : "Só legendas (clique para avançar)";
    b.querySelector(".tx").textContent = settings.voice ? "Narrador" : "Só legenda";
  }
  function settingsHtml() {
    return `
      <h2>Configurações</h2>
      ${caps.tts ? `<div class="toggle"><span>Narrador por voz<small>Desligado: só legendas, que avançam quando você clicar ou apertar Enter.</small></span><button class="switch" role="switch" aria-checked="${!!settings.voice}" data-set="voice" aria-label="Narrador por voz"></button></div>` : `<p class="empty">Narração por voz indisponível aqui; as legendas avançam ao clicar.</p>`}
      <div class="toggle"><span>Efeitos sonoros<small>Dados, golpes, moedas, magias.</small></span><button class="switch" role="switch" aria-checked="${!!settings.sfx}" data-set="sfx" aria-label="Efeitos sonoros"></button></div>
      ${caps.tts ? `<div class="field"><label for="setRate">Velocidade da narração</label><select id="setRate"><option value="0.85">Calma</option><option value="1">Normal</option><option value="1.15">Rápida</option><option value="1.3">Bem rápida</option></select></div>` : ""}
      <div class="field"><label for="setTier">Estilo do Mestre</label><select id="setTier"><option value="quick">Ágil: responde rápido</option><option value="default">Equilibrado (recomendado)</option><option value="complex">Caprichado: mais criativo, mais lento</option></select></div>
      <p class="empty">Biblioteca do Ateliê: ${atelier.scenes.size} cenários e ${[...atelier.sprites.keys()].filter(k => !k.startsWith("heroi_")).length} criaturas desenhadas.</p>`;
  }
  function bindSettings(root) {
    root.querySelectorAll("[data-set]").forEach(b => b.onclick = () => {
      const k = b.dataset.set; settings[k] = !settings[k]; saveSettings();
      b.setAttribute("aria-checked", String(!!settings[k]));
      if (k === "sfx") Sfx.setEnabled(settings.sfx);
      if (k === "voice") { renderVoiceBtn(); if (!settings.voice && caps.tts) caps.tts.stop().catch(() => {}); }
    });
    const r = root.querySelector("#setRate"); if (r) { r.value = String(settings.rate); r.onchange = () => { settings.rate = Number(r.value); saveSettings(); }; }
    const t = root.querySelector("#setTier"); if (t) { t.value = settings.tier; t.onchange = () => { settings.tier = t.value; saveSettings(); }; }
  }
  function renderStartSettings() { const box = $("settingsBox"); box.innerHTML = settingsHtml(); bindSettings(box); }

  /* ---------------- Menu ---------------- */
  function openMenu() {
    const card = $("menuCard");
    card.innerHTML = `
      <h2>${esc(state ? state.title || "Campanha" : "Menu")}</h2>
      ${state && state.memory ? `<div class="field"><span class="lab">O que o Mestre lembra</span><p style="margin:0;color:var(--muted);font-size:15px">${esc(state.memory)}</p></div>` : ""}
      <button class="btn-main" id="mSave">Salvar agora</button>
      <button class="tb-btn" id="mHome" style="justify-content:center;padding:10px">Voltar às campanhas</button>
      <div class="settings">${settingsHtml()}</div>
      <button class="tb-btn" id="mEnd" style="justify-content:center;padding:10px;color:var(--blood)">Encerrar e apagar esta campanha</button>
      <button class="tb-btn" id="mClose" style="justify-content:center;padding:10px">Fechar</button>`;
    $("menuModal").hidden = false;
    bindSettings(card);
    $("mClose").onclick = () => $("menuModal").hidden = true;
    $("mSave").onclick = async () => { await Store.save(state); toast("Campanha salva."); };
    $("mHome").onclick = async () => { $("menuModal").hidden = true; await goHome(); };
    const end = $("mEnd");
    end.onclick = async () => {
      if (!end.dataset.confirm) { end.dataset.confirm = "1"; end.textContent = "Tem certeza? Clique de novo para apagar"; return; }
      const id = state.id; state = null; $("menuModal").hidden = true;
      await Store.remove(id); toast("Campanha encerrada e apagada."); await goHome(true);
    };
  }

  /* ---------------- Tela inicial ---------------- */
  let startCfg = { count: 1, createMode: "conversa", enigmas: "muitos", publico: "livre" };
  function renderNames() {
    const box = $("pNames"); const old = [...box.querySelectorAll("input")].map(i => i.value);
    box.innerHTML = "";
    for (let i = 0; i < startCfg.count; i++) { const inp = document.createElement("input"); inp.id = "pName" + i; inp.placeholder = `Jogador ${i + 1}`; inp.value = old[i] || ""; inp.maxLength = 30; inp.setAttribute("aria-label", `Nome do jogador ${i + 1}`); box.appendChild(inp); }
    $("pCount").textContent = startCfg.count;
  }
  async function refreshSaves() {
    const box = $("saves");
    const list = await Store.list();
    box.innerHTML = "";
    if (!list.length) { box.innerHTML = `<p class="empty">Nenhuma campanha ainda. Comece uma ao lado.</p>`; return; }
    for (const m of list.slice(0, 30)) {
      const el = document.createElement("div"); el.className = "save";
      const when = m.updatedAt ? new Date(m.updatedAt).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      const modeTxt = { tema: "escolhendo o tema", criacao: "criando fichas", aventura: "em aventura", fim: "concluída" }[m.mode] || "";
      el.innerHTML = `<div style="min-width:0"><b>${esc(m.title || "Campanha sem nome")}</b><small>${esc((m.heroes || []).join(", "))}${m.level ? " · nível " + m.level : ""}</small><small>${esc(modeTxt)} · ${esc(when)}${m.size ? " · " + Math.ceil(m.size / 1024) + " KB" : ""}</small></div><div class="acts"><button class="play">Continuar</button><button class="del">Encerrar</button></div>`;
      el.querySelector(".play").onclick = () => loadCampaign(m.id);
      const del = el.querySelector(".del");
      del.onclick = async () => {
        if (!del.classList.contains("confirm")) { del.classList.add("confirm"); del.textContent = "Apagar?"; setTimeout(() => { del.classList.remove("confirm"); del.textContent = "Encerrar"; }, 4000); return; }
        await Store.remove(m.id); toast("Campanha apagada."); refreshSaves();
      };
      box.appendChild(el);
    }
  }
  async function goHome(skipSave) {
    if (state && !skipSave) await Store.save(state);
    if (abortCtl) abortCtl.abort();
    if (caps.tts) caps.tts.stop().catch(() => {});
    state = null; busy = false; setBusy(false);
    $("start").hidden = false; renderStartSettings(); refreshSaves();
  }
  function enterGame() {
    for (const id of [...stage.entities.keys()]) if (String(id).startsWith("demo")) stage.entities.delete(id);
    $("start").hidden = true;
    // campanhas antigas: garante lugares
    state.locations = state.locations || {};
    state.options = state.options || {};
    const sc = state.scene || { id: "taverna" };
    if (!state.locations[sc.id]) state.locations[sc.id] = { id: sc.id, name: prettify(sc.id), desc: sc.desc || "" };
    for (const h of state.party) if (!h.loc) h.loc = sc.id;
    for (const e of state.entities) if (!e.loc) e.loc = sc.id;
    if (!state.view) state.view = (activeHero() && activeHero().loc) || sc.id;
    renderLog(); renderChips(); renderTurn(); renderRolls(); renderPuzzle(); renderVoiceBtn();
    stage.entities.clear();
    showLocation(state.view, { instant: true, title: locName(state.view) });
    for (const h of state.party) if (h.spriteKey && !S.hasCustom(h.spriteKey) && h.sheet.class) requestHeroSprite(h, h.sheet.appearance);
    renderHUD();
  }
  async function loadCampaign(id) {
    const st = await Store.load(id);
    if (!st) { toast("Não encontrei essa campanha."); refreshSaves(); return; }
    st.notes = st.notes || []; st.entities = st.entities || []; st.turns = st.turns || []; st.log = st.log || [];
    state = st; Sfx.unlock();
    enterGame();
    if (state.turns.length && state.turns[state.turns.length - 1].role === "user") sys("A última jogada ficou sem resposta. Envie de novo ou continue.");
    else sys("Campanha retomada.");
  }
  function newCampaign() {
    Sfx.unlock();
    const names = [...$("pNames").querySelectorAll("input")].map(i => i.value);
    state = newState({ count: startCfg.count, names, createMode: startCfg.createMode, themeHint: $("themeHint").value.trim().slice(0, 200), options: { enigmas: startCfg.enigmas, publico: startCfg.publico } });
    enterGame();
    const heroes = state.party.map(h => `${h.id}${h.player ? " (jogador " + h.player + ")" : ""}`).join(", ");
    sendSystem(`[INÍCIO] Nova campanha com ${state.party.length} herói(s): ${heroes}. Criação das fichas: ${state.createMode === "auto" ? "AUTOMÁTICA (a página rola os atributos)" : "CONVERSANDO"}. Enigmas: ${state.options.enigmas}. Público: ${state.options.publico === "turma" ? "turma escolar com professor" : "livre"}. Todos começam na taverna. ${state.themeHint ? "Ideia de tema do grupo: " + state.themeHint + "." : "O grupo ainda não tem ideia de tema."} Dê as boas-vindas, explique em poucas palavras como funciona (escrever ou falar a ação, o Mestre pede rolagens e explica o que precisa tirar) e comece a conversa sobre o tema.`, "Campanha criada. Chamando o Mestre…");
    Store.save(state);
  }
  function drawPreview() {
    const c = $("startPreview"), x = c.getContext("2d");
    x.imageSmoothingEnabled = false;
    const g = x.createLinearGradient(0, 0, 0, 100); g.addColorStop(0, "#1a1530"); g.addColorStop(1, "#3a2c40"); x.fillStyle = g; x.fillRect(0, 0, 320, 100);
    for (let i = 0; i < 40; i++) { x.fillStyle = "rgba(255,255,255," + (0.3 + Math.random() * 0.6) + ")"; x.fillRect(Math.random() * 320 | 0, Math.random() * 50 | 0, 1, 1); }
    x.fillStyle = "#2a2232"; x.fillRect(0, 84, 320, 16); x.fillStyle = "#3a2f44"; x.fillRect(0, 84, 320, 2);
    const fire = { x: 160 }; x.fillStyle = "#5a3a22"; x.fillRect(fire.x - 8, 80, 16, 4); x.fillStyle = "#ff7a1a"; x.fillRect(fire.x - 5, 70, 10, 10); x.fillStyle = "#ffd23f"; x.fillRect(fire.x - 2, 73, 4, 7);
    const glow = x.createRadialGradient(fire.x, 76, 2, fire.x, 76, 70); glow.addColorStop(0, "rgba(255,160,60,.35)"); glow.addColorStop(1, "rgba(255,160,60,0)"); x.fillStyle = glow; x.fillRect(0, 0, 320, 100);
    ["guerreiro", "mago", "patrulheiro"].forEach((k, i) => { const s = S.heroSprite(k).img; x.drawImage(s, 40 + i * 30, 84 - 32, s.width * 2, 32); });
    ["goblin", "esqueleto", "slime", "dragao"].forEach((k, i) => { const sp = S.creature(k), sc = 2 * (k === "dragao" ? 1.6 : 1); x.drawImage(sp.img, 196 + i * 26, 84 - 16 * sc, 16 * sc, 16 * sc); });
  }

  /* ---------------- Entrada ---------------- */
  function autoGrow() { const i = $("input"); i.style.height = "auto"; i.style.height = Math.min(140, i.scrollHeight) + "px"; }

  function bindUI() {
    $("btnSend").onclick = send;
    $("input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if ($("input").value.trim()) send(); else if (captionCtl) captionCtl.skip(); } });
    $("input").addEventListener("input", autoGrow);
    $("btnSheet").onclick = () => openSheet(state && state.turn);
    $("btnShop").onclick = openShop;
    $("btnMenu").onclick = () => state ? openMenu() : null;
    $("btnVoice").onclick = () => { settings.voice = !settings.voice; saveSettings(); renderVoiceBtn(); if (!settings.voice && caps.tts) caps.tts.stop().catch(() => {}); toast(settings.voice ? "Narrador ligado." : "Só legendas: clique na legenda ou Enter para avançar."); };
    $("pMinus").onclick = () => { startCfg.count = Math.max(1, startCfg.count - 1); renderNames(); };
    $("pPlus").onclick = () => { startCfg.count = Math.min(5, startCfg.count + 1); renderNames(); };
    for (const [boxId, key] of [["createMode", "createMode"], ["optEnigmas", "enigmas"], ["optPublico", "publico"]]) $(boxId).querySelectorAll("button").forEach(b => b.onclick = () => { startCfg[key] = b.dataset.v; $(boxId).querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); });
    $("btnNew").onclick = newCampaign;
    for (const id of ["sheetModal", "shopModal", "menuModal"]) $(id).addEventListener("click", e => { if (e.target.id === id) { if (id === "shopModal") closeShop(); else if (id === "sheetModal") closeSheet(); else $(id).hidden = true; } });
    document.addEventListener("keydown", e => { if (e.key === "Escape") { if (!$("shopModal").hidden) closeShop(); else if (!$("sheetModal").hidden) closeSheet(); else $("menuModal").hidden = true; } });
    stage.onClickThing = thing => { if (!state) return; const i = $("input"); i.value = thing.type === "entity" ? `Eu me aproximo de ${thing.name} e ` : `Examino ${thing.name.replace(/_/g, " ")}`; i.focus(); autoGrow(); Sfx.play("click"); };
  }

  async function boot(hotData) {
    stage = new Scene.Stage($("stage"));
    stage.setScene({ ...Scene.PRESETS.taverna, id: "taverna" }, { instant: true });
    stage.setHeroes(["guerreiro", "mago", "patrulheiro"].map((k, i) => ({ id: "demo" + i, name: k, spr: S.heroSprite(k) })));
    bindUI(); renderNames(); drawPreview(); renderStartSettings(); renderVoiceBtn();
    const use = n => (window.claude && typeof claude.use === "function") ? claude.use(n).catch(() => null) : Promise.resolve(null);
    const [sample, tts, dict, db, user] = await Promise.all([use("sample"), use("tts"), use("dictation"), use("db"), use("user")]);
    Object.assign(caps, { sample, tts, dict, db, user });
    if (user) { try { caps.uid = await user.id(); } catch { caps.uid = null; } }
    if (!sample) { const n = $("notice"); n.hidden = false; n.textContent = "O Mestre (Claude) só responde com o jogo aberto dentro do Claude, no claude.ai ou no app. Aqui você ainda pode ver as campanhas salvas neste navegador."; }
    if (!caps.uid) settings.cloud = false;
    setupDictation(); renderVoiceBtn(); renderStartSettings();
    await atelier.init(db);
    renderStartSettings();
    await refreshSaves();
    if (hotData && hotData.campId) loadCampaign(hotData.campId);
  }

  // Preserva a campanha aberta quando a página é atualizada
  try { window.claude?.hot?.snapshot?.(() => ({ campId: state ? state.id : null })); } catch {}
  window.addEventListener("pagehide", () => { if (state) Store.save(state); });
  const hot = window.claude?.hot;
  if (hot && hot.ready) hot.ready(boot); else boot(hot?.data ?? {});
})();

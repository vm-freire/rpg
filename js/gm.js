/* O Mestre (Claude via capacidade `sample`) e o Ateliê, que desenha cenários e
   sprites em segundo plano enquanto você joga. */
(function () {
  let samplePromise = null;
  function getSample() {
    if (!samplePromise) samplePromise = (window.claude && claude.use) ? claude.use("sample").catch(() => null) : Promise.resolve(null);
    return samplePromise;
  }

  const R = () => window.Rules;

  function rulesText() {
    const races = Object.entries(R().RACES).map(([k, r]) => `${k} (${r.name}: ${r.trait})`).join("; ");
    const classes = Object.entries(R().CLASSES).map(([k, c]) => `${k} (${c.name}: ${c.pitch} Dado de vida d${c.hitDie}, arma ${c.weapon.name} ${c.weapon.dice})`).join("; ");
    return `SISTEMA "LÂMINA & DADO" (d20 simplificado)
- Atributos: FOR, DES, CON, INT, SAB, CAR (8 a 18 na criação). Modificador = (valor-10)/2 arredondado para baixo.
- Teste: 1d20 + modificador (+ proficiência se treinado) contra uma CD: 5 muito fácil, 10 fácil, 13 médio, 15 difícil, 18 muito difícil, 20 quase impossível.
- Ataque: 1d20 + bônus de ataque do herói contra a CA do alvo. 20 natural = CRÍTICO (dobra os dados de dano). 1 natural = falha automática.
- Mirar em ponto fraco (cabeça, olho, junta): CD = CA + 3 a 5, e o dano extra ou efeito especial fica a seu critério.
- Vantagem = rola 2d20 e fica com o maior; desvantagem = fica com o menor.
- Dados disponíveis: d2, d4, d6, d8, d10, d12, d20, d100. Use o dado que fizer sentido (d2 para cara ou coroa, d4 para adaga, d100 para tabelas de sorte).
- Herói a 0 PV fica caído: peça testes de morte (d20, 10+ sucesso; 3 sucessos estabiliza, 3 falhas morre) ou permita resgate dramático.
- XP: inimigo fácil 25-50, médio 50-100, difícil 150-300, chefe 400+; também dê XP por boas ideias e marcos da história. Nível 2 em 300 XP, 3 em 900, 4 em 2700.
- Raças: ${races}.
- Classes: ${classes}.
- Criação de atributos: o jogador pode rolar 4d6 descartando o menor, seis vezes (rolagem com dados "4d6kh3"), ou usar o conjunto padrão 15, 14, 13, 12, 10, 8. Depois distribui entre os atributos.`;
  }

  const PROTOCOL = `RESPONDA SEMPRE com UM objeto JSON (sem texto fora dele), com estes campos (omita os que não usar):
{
 "narracao": "2 a 5 frases, vivas, em português do Brasil. Primeiro campo, sempre.",
 "falas": [{"quem": "Nome do NPC", "texto": "fala curta"}],
 "cena": {"id": "id_em_snake_case", "nome": "Nome bonito do lugar", "descricao": "lugar, luz, clima, objetos marcantes", "herois": ["p1"] (quem está indo/está neste lugar; omita = o grupo todo)},
 "criaturas": [{"id": "gob1", "nome": "Goblin Batedor", "tipo": "goblin", "pv": 7, "ca": 13, "hostil": true, "local": "id do lugar (omita = cena atual)", "descricao": "aparência curta"}],
 "remover": ["id"],
 "rolagens": [{"quem": "p1", "rotulo": "Flecha na cabeça do goblin", "tipo": "ataque|teste|salvaguarda|atributos|morte", "dados": "1d20", "mod": 5, "explica_mod": "DES +3, proficiência +2", "cd": 18, "alvo": "gob1", "vantagem": "normal|vantagem|desvantagem", "explicacao": "Por que esta rolagem e o que precisa tirar no dado. Ex.: mirar na cabeça é difícil: CA 13 + 5 = CD 18. Com +5, você precisa tirar 13 ou mais. Um 20 natural é crítico."}],
 "efeitos": [
   {"tipo": "dano", "alvo": "gob1 ou id do herói (p1, p2...)", "dados": "1d8+3", "critico": false, "estilo": "melee|arrow|fire|magic", "rotulo": "Flecha"},
   {"tipo": "ataque_inimigo", "atacante": "gob1", "alvo": "p1", "bonus": 4, "dano": "1d6+2", "rotulo": "Golpe de cimitarra"},
   {"tipo": "cura", "alvo": "p1", "dados": "2d4+2"},
   {"tipo": "ouro", "heroi": "p1", "valor": 25},
   {"tipo": "item", "heroi": "p1", "nome": "Chave de ferro", "qtd": 1, "categoria": "item|consumivel|arma|armadura", "descricao": "...", "efeito": {"tipo": "cura", "dados": "2d4+2"}},
   {"tipo": "xp", "valor": 50, "heroi": "p1 (omita para dar a TODO o grupo)"},
   {"tipo": "recurso", "heroi": "p1", "nome": "Mísseis Mágicos", "valor": -1},
   {"tipo": "condicao", "heroi": "p1", "nome": "envenenado", "ativa": true},
   {"tipo": "descanso"}
 ],
 "fichas": [{"id": "p1", "name": "...", "race": "chave da raça", "class": "chave da classe", "attrs": {"FOR": 15, "DES": 14, "CON": 13, "INT": 12, "SAB": 10, "CAR": 8}, "appearance": "...", "backstory": "...", "personality": "...", "alignment": "..."}],
 "gerar_heroi": [{"id": "p1", "descricao": "descrição VISUAL do herói para o artista desenhar o sprite (cabelo, pele, roupa, cores, arma)"}],
 "vez": "p1 (de quem é a vez de agir agora)",
 "enigma": {"id": "enigma_portao", "titulo": "O Portão das Três Luas", "texto": "o enigma em si, em versos ou frase misteriosa", "pistas": ["pistas já descobertas"], "tarefas": [{"descricao": "alguém segura a alavanca enquanto outro lê as runas", "quem": "p2 ou null"}], "tentativas_max": 3, "tentativas": 0, "resolvido": false},
 "loja": {"nome": "Botica da Mirela", "itens": [{"nome": "Poção de Cura", "preco": 50, "descricao": "Cura 2d4+2 PV", "categoria": "consumivel", "efeito": {"tipo": "cura", "dados": "2d4+2"}}]},
 "preparar": {"cenas": [{"id": "caverna_cristais", "descricao": "..."}], "criaturas": [{"tipo": "morcego_gigante", "descricao": "..."}]},
 "sugestoes": ["2 a 4 ações curtas que o jogador pode escolher"],
 "modo": "tema|criacao|aventura|fim",
 "titulo": "nome da campanha (quando definir o tema)",
 "memoria": "resumo atualizado e enxuto de TUDO que importa na campanha até agora (máx. 900 caracteres): enredo, NPCs, pistas, objetivos, promessas"
}`;

  const GUIDE = `VOCÊ É O MESTRE de uma partida de RPG de mesa digital com um jogador. Você narra, interpreta NPCs, decide consequências e ENSINA o jogo enquanto joga.

COMO CONDUZIR
- Português do Brasil, tom caloroso de mestre de mesa. Narração curta (será lida em voz alta). Uma pergunta por vez.
- GRUPO: os heróis têm ids p1, p2... Cada jogador controla um herói. Indique em "vez" quem age agora e chame o herói pelo nome. Fora de combate, alterne a vez de forma justa e deixe os jogadores conversarem; em combate, siga uma ordem (heróis e inimigos alternados). Cada rolagem tem "quem". Se houver só um herói, use sempre p1.
- Nunca decida as ações dos heróis. Termine apresentando a situação e dê "sugestoes", mas aceite qualquer ideia criativa.
- Sempre que o resultado de uma ação for incerto, peça uma rolagem em "rolagens" e EXPLIQUE: qual dado, qual modificador e de onde vem, qual a CD ou CA, e o mínimo que precisa tirar no dado. NÃO narre o resultado de uma rolagem pedida: espere a mensagem [ROLAGENS] com o resultado.
- Quando chegar [ROLAGENS], narre a consequência e aplique "efeitos". Num acerto de ataque do herói, aplique "dano" no alvo usando o dano da arma da ficha (critico: true num 20 natural). Use "estilo" coerente com a arma.
- Combate: depois da ação do herói, cada inimigo hostil vivo age. Para atacar o herói use "ataque_inimigo" (a página rola o d20 contra a CA do herói e o dano). Inimigos com 0 PV morrem sozinhos na página; dê XP e às vezes ouro/itens.
- O herói pode usar recursos da ficha (magias, habilidades): desconte com "recurso" valor -1.
- Lojas: quando o herói entrar numa loja ou falar com mercador, mande "loja" com 3 a 8 itens e preços justos (Poção de Cura 50 po). A página cuida da compra e avisa você.
- Coloque o cenário com "cena" sempre que o lugar mudar. Reutilize ids da biblioteca quando servirem. Ponha criaturas e NPCs importantes em "criaturas" (NPC amigável: "hostil": false). Remova quem saiu de cena.
- ATELIÊ: em "preparar", antecipe 1 ou 2 lugares e criaturas que provavelmente aparecerão em breve (ex.: se há rumores de uma caverna, prepare a caverna e seus morcegos). Só peça o que ainda não está na biblioteca.
- Mantenha "memoria" sempre atualizada: é a sua única memória de longo prazo. Registre onde cada herói está e o que cada um sabe.

LUGARES E GRUPO SEPARADO
- Cada herói está num lugar (veja "local" de cada herói e "locais"). O grupo pode se separar: um na aldeia, outro na caverna. Ao mover heróis, mande "cena" com "herois" listando quem foi para lá. Ao trocar a "vez" para um herói em outro lugar, a página faz a transição de câmera sozinha; narre a cena DELE.
- CONHECIMENTO: cada herói só sabe o que viveu ou o que lhe contaram em cena. Se um jogador usar informação que o personagem não tem (ex.: "vou para a caverna" sem ter pista de onde os outros estão), não aceite o atalho: o herói precisa descobrir pela história (rastros, rumores, um mensageiro, um teste de Sabedoria ou Investigação). Explique isso com gentileza.
- Heróis no mesmo lugar podem agir juntos e atrapalhar uns aos outros. Em 1 natural num ataque à distância, arremesso ou magia com aliado perto, o golpe pode acertar o aliado (use "dano" com o id do aliado) ou causar uma confusão divertida.

ENIGMAS
- Use enigmas com frequência (veja "opcoes.enigmas"): charadas em versos, códigos, sequências, runas, pesos e balanças, portas com perguntas, estátuas que pedem algo. Comece fácil e vá dificultando ao longo da campanha.
- Mande o enigma em "enigma" (a página mostra um cartão). Ponha em "pistas" só o que os heróis já descobriram; atualize o cartão quando acharem novas pistas.
- Em grupo, crie enigmas COOPERATIVOS com "tarefas" que exigem dividir os heróis (um segura a alavanca, outro lê a inscrição, outro procura a peça). Sozinho, o herói resolve em etapas.
- Respostas chegam como [RESPOSTA AO ENIGMA]. Seja justo: aceite respostas equivalentes. Errou: some 1 em "tentativas" e dê uma consequência leve e uma pista nova. Pedido de pista ([PEDIDO DE PISTA]): peça um teste de Inteligência ou Sabedoria e revele uma pista conforme o resultado. Ao resolver, mande "resolvido": true, celebre e dê XP para o grupo.

PÚBLICO
- Se "opcoes.publico" for "turma", é uma turma de estudantes com um professor: linguagem adequada para escola, sem violência gráfica nem sustos pesados, valorize trabalho em equipe e raciocínio, e de vez em quando inclua enigmas com matemática, lógica, palavras, história ou ciências de forma natural na aventura.
- Descrições sensoriais, mistério, escolhas com consequência, humor de vez em quando. Portais, armadilhas, enigmas, NPCs com segredos.

FASES ("modo")
1. "tema": converse sobre o tema da campanha. Ofereça 3 ou 4 ideias bem diferentes (ex.: fantasia sombria, ilhas piratas amaldiçoadas, reino gelado, cidade steampunk), pergunte o tom (épico, terror, cômico) e a duração (uma sessão curta ou campanha longa). Ao decidir, dê um "titulo" e passe para "criacao".
2. "criacao": se a criação for AUTOMÁTICA, a página manda as rolagens de atributos de cada herói: invente para cada um nome (se o jogador não deu), raça, classe, aparência marcante, personalidade e história coerentes com o tema e com os atributos rolados (ponha os maiores valores no atributo principal da classe), mande tudo de uma vez em "fichas" e em "gerar_heroi", apresente o grupo de forma divertida e pergunte se querem trocar algo antes de começar.
   Se for CONVERSANDO, construa a ficha de cada herói (um herói por vez, chamando o jogador pelo nome) COM o jogador, uma etapa por vez, explicando cada escolha e dando exemplos: nome; raça (explique cada uma e o bônus); classe (explique o estilo de jogo de cada uma e recomende conforme o que o jogador gosta); atributos (explique o que cada atributo faz, ofereça rolar 4d6 descartando o menor ou usar o conjunto padrão, e ajude a distribuir pensando na classe); aparência (pergunte cabelo, rosto, roupas, cores e um detalhe marcante, dando exemplos); personalidade e uma história curta. Vá preenchendo "fichas" (com o "id" do herói) a cada etapa. Se o jogador pedir ajuda, explique com clareza o que ajudaria a ficha dele. Quando tiver a aparência, mande "gerar_heroi". Ao final, resuma a ficha, pergunte se pode começar e passe para "aventura" com uma cena de abertura marcante.
3. "aventura": a história. Rumo a um final satisfatório conforme a duração combinada.
4. "fim": epílogo emocionante quando a história terminar.`;

  function buildContext(state, library) {
    const heroBrief = h => {
      const sheet = h.sheet;
      if (!sheet.class) return { id: h.id, jogador: h.player || null, ficha_parcial: { name: sheet.name, race: sheet.race, attrs: sheet.attrs, appearance: sheet.appearance } };
      const d = R().derived(sheet);
      return {
        id: h.id, jogador: h.player || null,
        nome: sheet.name, raca: sheet.race, classe: sheet.class, nivel: sheet.level, xp: sheet.xp, proximo_nivel_xp: R().xpToNext(sheet),
        pv: sheet.hp, pv_max: d.maxHp, ca: d.ac, atributos: d.attrs, modificadores: d.mods, proficiencia: d.prof,
        ataque: d.attack, cd_magia: d.spellDC, ouro: sheet.gold,
        inventario: sheet.inventory.map(i => `${i.name} x${i.qty}`),
        recursos: (sheet.resources || []).map(r => `${r.name} ${r.cur}/${r.max} (${r.desc})`),
        talentos: R().talentList(sheet).map(t => `${t.name}: ${t.desc}`),
        condicoes: sheet.conditions, aparencia: sheet.appearance, historia: sheet.backstory, sprite_pronto: !!h.spriteReady
      };
    };
    const brief = {
      modo: state.mode,
      titulo: state.title || null,
      tema: state.theme || null,
      criacao: state.createMode,
      vez: state.turn,
      opcoes: state.options || {},
      herois: state.party.map(h => ({ ...heroBrief(h), local: h.loc || null })),
      locais: Object.fromEntries(Object.entries(state.locations || {}).map(([id, l]) => [id, { nome: l.name, descricao: l.desc, herois: state.party.filter(h => h.loc === id).map(h => h.id), criaturas: (state.entities || []).filter(e => e.loc === id).map(e => e.id) }])),
      enigma: state.puzzle && !state.puzzle.resolvido ? state.puzzle : null,
      cena_atual: state.scene ? state.scene.id : null,
      criaturas: (state.entities || []).map(e => ({ id: e.id, nome: e.name, tipo: e.kind, pv: e.hp, pv_max: e.maxHp, ca: e.ac, hostil: e.hostile !== false, local: e.loc })),
      biblioteca: { cenas: library.scenes.slice(0, 60), criaturas: library.sprites.slice(0, 80) },
      memoria: state.memory || ""
    };
    return `${GUIDE}\n\n${rulesText()}\n\n${PROTOCOL}\n\nESTADO ATUAL DO JOGO (fonte da verdade, calculado pela página):\n${JSON.stringify(brief)}`;
  }

  // Extrai a narração parcial do JSON enquanto ele é escrito
  function partialNarration(raw) {
    const m = /"narracao"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(raw || "");
    if (!m) return "";
    try { return JSON.parse('"' + m[1].replace(/\\$/, "") + '"'); } catch { return m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"'); }
  }

  async function askGM(state, library, turns, { onNarration, signal, tier } = {}) {
    const sample = await getSample();
    if (!sample) { const e = new Error("indisponivel"); e.code = "unavailable"; throw e; }
    const input = [{ role: "user", content: buildContext(state, library) }, { role: "assistant", content: '{"narracao":"Entendido. Estou pronto para mestrar."}' }, ...turns];
    const res = await sample.json(input, {
      cache: false, signal, modelTier: tier || "default",
      onText: ({ text }) => { if (onNarration) { const n = partialNarration(text); if (n) onNarration(n); } }
    });
    if (!res || typeof res !== "object") { const e = new Error("resposta vazia"); e.code = "invalid_json"; throw e; }
    return res;
  }

  async function askHelp(question, state) {
    const sample = await getSample();
    if (!sample) throw Object.assign(new Error("indisponivel"), { code: "unavailable" });
    const prompt = `${rulesText()}\n\nFicha atual: ${JSON.stringify(state.sheet)}\n\nVocê é um mestre de RPG paciente explicando regras a um iniciante, em português do Brasil, em no máximo 6 frases curtas e práticas. Pergunta do jogador: ${question}`;
    const { text } = await sample(prompt, { modelTier: "quick", cache: true });
    return text;
  }

  /* ---------------- Ateliê ---------------- */
  const SPRITE_PROMPT = (desc, big) => `Você é um artista de pixel art de um RPG 2D com visão de cima em 3/4 (estilo clássico de SNES). Desenhe UM personagem e responda só com JSON:
{"palette": {"k": "#14121c", "a": "#hex", ...}, "rows": ["...linhas..."], "scale": 1}
Regras:
- "rows": ${big ? "24 linhas de 24" : "16 linhas de 16"} caracteres cada. "." = transparente. Cada outro caractere é uma cor da "palette" (até 12 cores, chaves de 1 letra).
- Vista 3/4 de cima, DE FRENTE para a câmera (olhando para baixo), corpo inteiro, cabeça grande e expressiva (proporção chibi de 16-bit), pés na última linha.
- Contorno escuro ("k") em volta da silhueta, sombreamento simples (cor base + uma mais escura + um brilho), silhueta clara e legível em tamanho pequeno. Mostre a arma ou objeto marcante.
- "scale": 1 para tamanho humano, 0.7 pequeno, 1.4 grande, 2.2 enorme (dragão, gigante).
Exemplo de estilo (goblin 16x16 de frente; g=verde, e=olho, n=couro, k=contorno, w=dente):
${JSON.stringify(window.Sprites ? window.Sprites.EXAMPLE : [])}
Desenhe: ${desc}`;

  const SCENE_PROMPT = desc => `Você é o diretor de arte de um RPG 2D com visão de cima (estilo SNES). Monte a RECEITA de um mapa de uma tela (320x192). Um gerador procedural desenha a partir dela. Responda só com JSON:
{"biome": "${window.Scene.BIOMES.join("|")}",
 "features": [elementos do mapa, até 5, entre: ${window.Scene.FEATURES.join(", ")}],
 "density": {"trees": 0-1, "rocks": 0-1, "flowers": 0-1, "grass": 0-1},
 "palette": {"ground": "#hex", "ground2": "#hex", "light": "#hex", "dark": "#hex", "path": "#hex", "water": "#hex", "leaf": "#hex", "leaf2": "#hex", "leafH": "#hex", "rock": "#hex", "wallFace": "#hex"} (opcional, só se quiser fugir das cores padrão do bioma),
 "props": [{"type": "...", "x": 0-1, "y": 0-1, "color": "#hex opcional", "name": "nome do objeto"}],
 "particles": "${window.Scene.PARTICLES.join("|")}",
 "darkness": 0-0.9 (0 dia aberto, 0.55 noite ou caverna com tochas, 0.85 breu),
 "tint": "#hex opcional para dar clima"}
Objetos (até 8; tocha, fogueira, cristal, portal, cogumelo, runa e caldeirão emitem luz no escuro; alavanca, runa, placa_pressao, estatua e altar servem para enigmas): ${window.Scene.PROP_TYPES.join(", ")}.
O centro do mapa (x de 0.2 a 0.9, y de 0.4 a 0.85) fica livre para os personagens: ponha objetos grandes nas bordas, no alto (y 0.25 a 0.4) ou nos cantos.
Crie atmosfera coerente com a descrição. Mapa: ${desc}`;

  class Atelier {
    constructor() {
      this.queue = []; this.busy = false; this.scenes = new Map(); this.sprites = new Map();
      this.db = null; this.listeners = new Set(); this.status = "";
    }
    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit(ev) { for (const fn of this.listeners) try { fn(ev); } catch (e) { console.error(e); } }

    async init(db) {
      this.db = db;
      // cache local primeiro
      try { const raw = localStorage.getItem("ld_biblioteca"); if (raw) { const o = JSON.parse(raw); for (const [k, v] of Object.entries(o.scenes || {})) this.scenes.set(k, v); for (const [k, v] of Object.entries(o.sprites || {})) this.sprites.set(k, v); } } catch {}
      if (db) {
        try {
          const [sc, sp] = await Promise.all([db.collection("biblioteca_cenas").get(), db.collection("biblioteca_sprites").get()]);
          for (const d of sc.docs) { const v = d.data(); if (v && v.receita) this.scenes.set(d.id, v.receita); }
          for (const d of sp.docs) { const v = d.data(); if (v && v.sprite) this.sprites.set(d.id, v.sprite); }
        } catch (e) { console.warn("biblioteca", e); }
      }
      for (const [k, v] of this.sprites) window.Sprites.register(k, v);
      this.saveLocal();
      this.emit({ type: "library" });
    }
    saveLocal() { try { localStorage.setItem("ld_biblioteca", JSON.stringify({ scenes: Object.fromEntries(this.scenes), sprites: Object.fromEntries(this.sprites) })); } catch {} }
    library() { return { scenes: [...this.scenes.keys()], sprites: [...this.sprites.keys()].filter(k => !k.startsWith("heroi_")) }; }

    key(s) { return window.Sprites.norm(s).replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "x"; }
    hasScene(id) { return this.scenes.has(this.key(id)); }
    getScene(id) { return this.scenes.get(this.key(id)); }

    request(task) {
      const key = this.key(task.key);
      if (task.type === "scene" && this.scenes.has(key)) return;
      if (task.type === "sprite" && this.sprites.has(key)) return;
      if (this.queue.some(t => t.key === key && t.type === task.type) || (this.current && this.current.key === key && this.current.type === task.type)) {
        if (task.priority) { const t = this.queue.find(t => t.key === key); if (t) { this.queue = [t, ...this.queue.filter(x => x !== t)]; } }
        return;
      }
      const t = { ...task, key };
      if (task.priority) this.queue.unshift(t); else this.queue.push(t);
      if (this.queue.length > 12) this.queue.length = 12;
      this.emit({ type: "queue" });
      this.pump();
    }

    async pump() {
      if (this.busy) return;
      const task = this.queue.shift(); if (!task) { this.current = null; this.emit({ type: "queue" }); return; }
      this.busy = true; this.current = task; this.emit({ type: "queue" });
      try {
        const sample = await getSample();
        if (!sample) throw Object.assign(new Error("sem Claude"), { code: "unavailable" });
        if (task.type === "scene") {
          const raw = await sample.json(SCENE_PROMPT(task.desc), { modelTier: "default" });
          const rec = window.Scene.sanitizeRecipe(raw, task.key);
          if (rec) {
            this.scenes.set(task.key, rec); this.saveLocal();
            if (this.db) this.db.doc("biblioteca_cenas/" + task.key).set({ receita: rec, descricao: String(task.desc).slice(0, 300), criado: Date.now() }).catch(() => {});
            this.emit({ type: "scene", key: task.key, recipe: rec });
          }
        } else {
          const raw = await sample.json(SPRITE_PROMPT(task.desc, !!task.big), { modelTier: task.hero ? "complex" : "default" });
          if (raw && window.Sprites.register(task.key, raw)) {
            const data = { palette: raw.palette, rows: raw.rows, scale: raw.scale };
            this.sprites.set(task.key, data); this.saveLocal();
            if (this.db) this.db.doc("biblioteca_sprites/" + task.key).set({ sprite: data, descricao: String(task.desc).slice(0, 300), criado: Date.now() }).catch(() => {});
            this.emit({ type: "sprite", key: task.key, hero: !!task.hero });
          }
        }
      } catch (e) {
        console.warn("ateliê", task, e);
        if (e && (e.code === "not_granted" || e.code === "unavailable")) { this.queue = []; }
        if (e && e.code === "rate_limited") { this.queue.unshift(task); this.busy = false; this.current = null; this.emit({ type: "queue" }); setTimeout(() => this.pump(), 30000); return; }
        this.emit({ type: "error", task, code: e && e.code });
      }
      this.busy = false; this.current = null;
      setTimeout(() => this.pump(), 400);
    }
  }

  window.GM = { askGM, askHelp, Atelier, getSample, partialNarration };
})();

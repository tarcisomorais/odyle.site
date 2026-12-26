// A home do Odyle: o mapa do mundo com os fatos publicados nas últimas 24 h, em
// destaque, e o Vale Saber de cada hora, lidos do dados.json que o comando
// `odyle site` grava. O "não lido" fica no navegador de cada leitor.

const NS = "http://www.w3.org/2000/svg", MIN = 60e3, HORA = 3600e3, DIA = 24 * HORA;
const FUSO = "America/Sao_Paulo", SEM_PAIS = "sem-pais", CHAVE = "odyle-lidos";
const P = {};
window.PAISES.forEach(p => { if (p.a2) P[p.a2] = p; });
const nomePais = new Intl.DisplayNames(["pt-BR"], { type: "region" });

const ROTULOS = {
  favoravel: { curto: "potencialmente favorável", cor: "#5fd0a8" },
  desfavoravel: { curto: "potencialmente desfavorável", cor: "#f0766a" },
  mista: { curto: "mista", cor: "#b79cff" },
  ambigua: { curto: "ambígua", cor: "#e8d27a" },
  dependente_de_desdobramentos: { curto: "depende de desdobramentos", cor: "#7fb6f5" },
  neutra: { curto: "nenhuma nova", cor: "#8f9bb8" }
};
const NIVEL = { fonte_primaria: "fonte primária", fonte_vigiada_que_relata: "fonte que relata" };
const AVISO = { origem_nao_identificada: "origem não identificada", inconsistencia: "inconsistência" };
const LIGACAO = { confirmacao: "Confirma", desmentido: "Desmente" };
const JANELA = { "5m": "5 min", "15m": "15 min", "30m": "30 min", "1h": "1 h", "4h": "4 h", "24h": "24 h" };
// O pregão de cada praça na hora local, em dias úteis: o navegador converte pelo
// fuso, e o horário de verão entra sozinho. A B3 fecha junto com Nova York
// (18:00 de Brasília no inverno americano, 17:00 no verão).
const PRACAS = [
  { nome: "Tóquio", lat: 35.7, lon: 139.7, de: [9, "Asia/Tokyo"], ate: [15.5, "Asia/Tokyo"], cor: "#7fb6f5" },
  { nome: "Londres", lat: 51.5, lon: -0.1, de: [8, "Europe/London"], ate: [16.5, "Europe/London"], cor: "#b79cff" },
  { nome: "Nova York", lat: 40.7, lon: -74.0, de: [9.5, "America/New_York"], ate: [16, "America/New_York"], cor: "#5fd0a8" },
  { nome: "São Paulo", lat: -23.5, lon: -46.6, de: [10, "America/Sao_Paulo"], ate: [16, "America/New_York"], cor: "#ef8fb8" }
];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const horaBR = ms => new Date(ms).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const diaBR = ms => new Date(ms).toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" });
const horaCheia = ms => new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" }).format(ms);
const dataBR = ms => new Date(ms).toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
function duracao(ms) {
  const min = Math.max(0, Math.round(ms / MIN));
  if (min < 60) return min + " min";
  const h = Math.floor(min / 60);
  if (h < 48) return h + " h" + (min % 60 && h < 6 ? " " + (min % 60) + " min" : "");
  return Math.floor(h / 24) + " dias";
}
const sinal = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2).replace(".", ",") + "%";
// A primeira aparição com a precisão que ela tem, como no rodapé do alerta.
function quando(h) {
  const t = Date.parse(h.instante);
  if (h.precisao_segundos >= 86400) { const [a, m, d] = h.instante.slice(0, 10).split("-"); return `${d}/${m}/${a}, só o dia`; }
  if (h.precisao_segundos > 60) return `${dataBR(t)}, entre ${horaBR(t)} e ${horaBR(t + h.precisao_segundos * 1000)}`;
  return `${dataBR(t)}, ${horaBR(t)}`;
}

let dados = null, lidos = new Set(JSON.parse(localStorage.getItem(CHAVE) || "[]"));
const salvar = () => localStorage.setItem(CHAVE, JSON.stringify([...lidos]));
const fatos = () => (dados ? dados.fatos : []).filter(f => Date.now() - Date.parse(f.deteccao) <= DIA);
const paisDe = f => f.pais || SEM_PAIS;
const nomeDe = id => id === SEM_PAIS ? "Internacional" : nomePais.of(id);
function porPais() {
  const m = {};
  fatos().forEach(f => { const p = paisDe(f); (m[p] ||= { total: 0, novos: 0, fatos: [] }); m[p].total++; if (!lidos.has(f.id)) m[p].novos++; m[p].fatos.push(f); });
  return m;
}
const util = ms => { const d = new Date(ms).getUTCDay(); return d !== 0 && d !== 6; };
// Quanto o relógio do fuso está à frente do UTC no instante dado.
function adiante(tz, ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(ms).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / MIN) * MIN;
}
// A abertura e o fechamento da praça no dia civil que começa em `dia` (meia-noite UTC).
function janela(p, dia) {
  const em = ([h, tz]) => { const t = dia + h * HORA; return t - adiante(tz, t); };
  return [em(p.de), em(p.ate)];
}
function estado(p, agora) {
  const d0 = Math.floor(agora / DIA) * DIA;
  for (let i = -1; i < 6; i++) {
    if (!util(d0 + i * DIA)) continue;
    const [a, f] = janela(p, d0 + i * DIA);
    if (agora >= a && agora < f) return { aberta: true, texto: "aberta, fecha em " + duracao(f - agora) };
    if (a > agora) return { aberta: false, texto: "fechada, abre em " + duracao(a - agora) };
  }
}

const svg = document.getElementById("mapa"), lado = document.getElementById("lado");
const el = (n, a = {}, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
const gPaises = el("g"), gNoite = el("path", { class: "noite" }), gMarcas = el("g");
svg.append(gPaises, gNoite, gMarcas);
const nos = {};
window.PAISES.forEach(p => {
  const c = el("path", { class: "pais", d: p.d });
  if (p.a2) { c.append(el("title", {}, nomePais.of(p.a2))); c.addEventListener("click", () => { if (porPais()[p.a2]) abrirPais(p.a2); }); nos[p.a2] = c; }
  gPaises.append(c);
});

let vb, paisAberto = null, fatoAberto = null;
function pintar() {
  const agora = Date.now(), m = porPais(), k = vb[2] / svg.getBoundingClientRect().width;
  for (const id in nos) { const i = m[id]; nos[id].setAttribute("class", "pais" + (i ? (i.novos ? " novo" : " tem") : "") + (id === paisAberto ? " aberto" : "")); }
  // Noite: do terminador até o polo que está no escuro.
  const d = new Date(agora), dia = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / DIA;
  const decl = -23.44 * Math.cos(2 * Math.PI / 365 * (dia + 10)) * Math.PI / 180, lonSol = -((agora % DIA) / HORA - 12) * 15;
  let t = ""; for (let lon = -180; lon <= 180; lon += 2) t += (lon === -180 ? "M" : "L") + lon + " " + (-Math.atan(-Math.cos((lon - lonSol) * Math.PI / 180) / Math.tan(decl)) * 180 / Math.PI).toFixed(1);
  gNoite.setAttribute("d", t + (decl < 0 ? "L180 -90L-180 -90Z" : "L180 90L-180 90Z"));
  gMarcas.replaceChildren();
  PRACAS.forEach(p => {
    const e = estado(p, agora);
    gMarcas.append(el("circle", { cx: p.lon, cy: -p.lat, r: 3.5 * k, fill: e.aberta ? p.cor : "var(--bg)", stroke: p.cor, "stroke-width": 1.4 * k, "pointer-events": "none" }));
    // O nome vai à esquerda do ponto quando não cabe à direita (Tóquio no celular).
    const aEsquerda = p.lon + 7 * k + p.nome.length * 6.2 * k > vb[0] + vb[2];
    if (k < .5 || !paisAberto) gMarcas.append(el("text", { class: "praca-nome", x: p.lon + (aEsquerda ? -7 : 7) * k, y: -p.lat - 6 * k, "font-size": 10 * k, "text-anchor": aEsquerda ? "end" : "start" }, p.nome));
  });
  Object.entries(m).forEach(([id, i]) => {
    // A fonte sem país fica em Internacional, num selo fixo no canto do mapa.
    const intl = id === SEM_PAIS, p = intl ? { cx: vb[0] + 22 * k, cy: vb[1] + vb[3] - 22 * k } : P[id];
    if (!p) return;
    if (intl) gMarcas.append(el("text", { class: "praca-nome", x: p.cx + 18 * k, y: p.cy + 4 * k, "font-size": 10 * k }, "Internacional"));
    const g = el("g", { class: "selo" + (intl ? " intl" : "") + (i.novos ? "" : " lido"), tabindex: 0, role: "button", "aria-label": `${nomeDe(id)}: ${i.total} fatos, ${i.novos} não lidos` });
    const r = Math.max(11, 8 + 2.2 * String(i.novos || i.total).length) * k;
    g.append(el("circle", { cx: p.cx, cy: p.cy, r }), el("text", { x: p.cx, y: p.cy + 4 * k, "font-size": 11.5 * k }, i.novos || i.total));
    g.addEventListener("click", () => abrirPais(id)); g.addEventListener("keydown", e => { if (e.key === "Enter") abrirPais(id); });
    gMarcas.append(g);
  });
  document.getElementById("relogio").textContent = `${diaBR(agora)}, ${horaBR(agora)} (Brasília)` + (dados ? ` · dados de ${horaBR(Date.parse(dados.gerado_em))}` : "");
  pintarFaixa();
}

// Aproximar o mapa do país escolhido, mantendo a proporção da tela.
function irPara(alvo) {
  const de = vb.slice(), t0 = performance.now(), dur = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650;
  (function passo(t) {
    const p = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - p, 3);
    vb = de.map((v, i) => v + (alvo[i] - v) * e); svg.setAttribute("viewBox", vb.join(" ")); pintar();
    if (p < 1) requestAnimationFrame(passo);
  })(t0);
}
function quadro(p) {
  const r = svg.getBoundingClientRect(), prop = r.width / r.height, [x1, y1, x2, y2] = p.bb;
  let w = (x2 - x1) * 1.7, h = (y2 - y1) * 1.7; if (w / h < prop) w = h * prop; else h = w / prop;
  w = Math.max(w, 60); h = w / prop;
  return [(x1 + x2) / 2 - w / 2, (y1 + y2) / 2 - h / 2, w, h];
}
function mundo() { const r = svg.getBoundingClientRect(), h = 360 * r.height / r.width; return [-180, -9 - h / 2, 360, h]; }
const enquadrar = () => paisAberto && P[paisAberto] ? quadro(P[paisAberto]) : mundo();

function abrirPais(id) { paisAberto = id; fatoAberto = null; painel(); irPara(enquadrar()); if (innerWidth <= 860) lado.scrollIntoView({ behavior: "smooth", block: "start" }); }
function voltar() { paisAberto = null; fatoAberto = null; painel(); irPara(mundo()); }

function painel() {
  if (!dados) { lado.innerHTML = `<p class="vazio">Não foi possível ler os dados agora. A página tenta de novo a cada minuto.</p>`; return; }
  const m = porPais();
  if (paisAberto && !m[paisAberto]) { paisAberto = null; fatoAberto = null; irPara(mundo()); }
  if (!paisAberto) {
    const ordem = Object.entries(m).sort((a, b) => (a[0] === SEM_PAIS) - (b[0] === SEM_PAIS) || b[1].novos - a[1].novos || b[1].total - a[1].total);
    const novos = ordem.reduce((s, [, i]) => s + i.novos, 0), n = fatos().length;
    lado.innerHTML = `<div class="cab"><p>Últimas 24 h</p><h1>${novos ? novos + (novos === 1 ? " fato não lido" : " fatos não lidos") : n ? "Tudo lido" : "Nenhum fato"}</h1>
      <p>${n ? `${n} ${n === 1 ? "fato publicado" : "fatos publicados"}. Toque num país para ver os fatos dele.` : "Nenhum fato publicado nas últimas 24 h."}</p></div>` +
      ordem.map(([id, i]) => `<button class="item-pais" data-pais="${id}"><span>${esc(nomeDe(id))}</span><small>${i.total} ${i.total === 1 ? "fato" : "fatos"}${i.novos ? ` · <b>${i.novos} não ${i.novos === 1 ? "lido" : "lidos"}</b>` : ""}</small></button>`).join("") +
      `<p class="nota">Cada fato fica no país da fonte que o publicou; o de uma fonte sem país, como as que repassam o que circula nas redes, fica em Internacional. O que você já leu fica guardado neste navegador.</p>` +
      valeSaber() + soNoSite();
    lado.querySelectorAll("[data-pais]").forEach(b => b.addEventListener("click", () => abrirPais(b.dataset.pais)));
    return;
  }
  const i = m[paisAberto];
  lado.innerHTML = `<div class="cab"><button class="voltar" id="voltar">← Mundo</button><h1>${esc(nomeDe(paisAberto))}</h1>
    <p>${i.total} ${i.total === 1 ? "fato" : "fatos"} nas últimas 24 h${i.novos ? ` · ${i.novos} não ${i.novos === 1 ? "lido" : "lidos"}` : " · tudo lido"}</p>
    ${i.novos ? `<div class="acoes"><button class="botao" id="ler-tudo">Marcar tudo como lido</button></div>` : ""}</div>` +
    i.fatos.map(f => {
      const r = ROTULOS[f.rotulo];
      return `<button class="fato${lidos.has(f.id) ? " lido" : ""}${f.id === fatoAberto ? " aberto" : ""}" data-id="${esc(f.id)}" aria-expanded="${f.id === fatoAberto}"><i class="marca-nl"></i><time>${horaBR(Date.parse(f.deteccao))}</time>
        <span><span class="t">${esc(f.titulo)}</span><span class="f">${r ? `<i class="ponto" style="background:${r.cor}"></i>` : ""}${esc(f.nome_da_fonte)}${r ? " · " + r.curto : ""}</span></span></button>` + (f.id === fatoAberto ? boletim(f) : "");
    }).join("") + valeSaberDoPais(paisAberto) + soNoSite(paisAberto);
  document.getElementById("voltar").addEventListener("click", voltar);
  document.getElementById("ler-tudo")?.addEventListener("click", () => { i.fatos.forEach(f => lidos.add(f.id)); salvar(); painel(); pintar(); });
  lado.querySelectorAll("[data-id]").forEach(b => b.addEventListener("click", () => { fatoAberto = fatoAberto === b.dataset.id ? null : b.dataset.id; if (fatoAberto) { lidos.add(fatoAberto); salvar(); } painel(); pintar(); }));
}

// O boletim em blocos, na ordem do alerta (docs/publicacao.md).
const bloco = (nome, itens) => itens && itens.length ? `<h3>${nome}</h3><ul>${itens.map(i => `<li>${esc(i)}</li>`).join("")}</ul>` : "";
function boletim(f) {
  const b = f.blocos, r = ROTULOS[f.rotulo];
  let s = b ? `<h1>${esc(f.titulo)}</h1>${b.tema ? `<p class="tema">${esc(b.tema)}</p>` : ""}` : `<p class="enunciado">${esc(f.titulo)}</p>`;
  s += f.avisos.map(a => `<p class="aviso"><b>Aviso, ${AVISO[a.tipo] || esc(a.tipo)}:</b> ${esc(a.texto)}</p>`).join("");
  s += f.ligacoes.map(l => { const t = Date.parse(l.primeira_aparicao); return `<p class="ligacao"><b>${LIGACAO[l.tipo]}:</b> ${esc(l.titulo)} (${diaBR(t)}, ${horaBR(t)})</p>`; }).join("");
  if (f.expectativa) s += bloco("O que se esperava", [`${f.expectativa.linha} (fonte: ${f.expectativa.fonte}; veículo: ${f.expectativa.veiculo})`]);
  if (b) s += bloco("O que aconteceu", b.o_que_aconteceu) + bloco("Por que importa", b.por_que_importa) + bloco("O que não sabemos", b.o_que_nao_sabemos) + bloco("O que monitorar", b.o_que_monitorar);
  if (f.mercado.length) s += `<h3>O Bitcoin depois do fato</h3><div class="janelas">${f.mercado.map(j => `<span class="janela">${JANELA[j.janela] || esc(j.janela)} <b>${sinal(j.variacao_pct)}</b></span>`).join("")}</div>`;
  s += `<p class="rodape"><span>Fonte: <a href="${esc(f.documento)}" target="_blank" rel="noopener">${esc(f.nome_da_fonte)}</a> (${NIVEL[f.nivel_de_origem] || ""}) · ${quando(f.primeira_aparicao)}</span>`;
  if (f.fontes_que_relataram > 1) s += `<span>Relatado por ${f.fontes_que_relataram} fontes vigiadas</span>`;
  if (r) s += `<span class="impl"><i class="ponto" style="background:${r.cor}"></i>Implicação para o Bitcoin: ${r.curto}</span>`;
  s += `<a class="pagina" href="fatos/${encodeURIComponent(f.id)}.html" target="_blank" rel="noopener">Página completa do fato →</a>`;
  return `<article class="boletim">${s}</p></article>`;
}

// O Vale Saber: as notícias que não pediram alerta, hora a hora, como saíram no
// grupo; as do ativo por último, no bloco Moedas (docs/publicacao.md).
const horas = () => (dados && dados.vale_saber ? dados.vale_saber : []).filter(h => Date.now() - Date.parse(h.hora) <= DIA + HORA);
const noticia = n => `<a class="vs-item" href="${esc(n.endereco)}" target="_blank" rel="noopener"><time>${horaBR(Date.parse(n.deteccao))}</time><span><span class="t">${esc(n.linha)}</span><span class="f">${esc(n.nome_da_fonte)} · ${esc(nomeDe(n.pais || SEM_PAIS))}</span></span></a>`;
function valeSaber() {
  const hs = horas();
  let s = `<section class="vs"><div class="vs-cab"><h2>Vale Saber</h2><p>As notícias que não pediram alerta, hora a hora, como saíram no grupo.</p></div>`;
  if (!hs.length) return s + `<p class="vazio">Nenhum Vale Saber nas últimas 24 h.</p></section>`;
  hs.forEach(h => {
    const t = Date.parse(h.hora), mercado = h.noticias.filter(n => n.classe !== "do_ativo"), moedas = h.noticias.filter(n => n.classe === "do_ativo");
    s += `<h3 class="vs-hora">${diaBR(t)}, das ${horaCheia(t)}h às ${horaCheia(t + HORA)}h</h3>` + mercado.map(noticia).join("") +
      (moedas.length ? `<h4 class="vs-moedas">Moedas</h4>` + moedas.map(noticia).join("") : "");
  });
  return s + `</section>`;
}
function valeSaberDoPais(id) {
  const ns = horas().flatMap(h => h.noticias).filter(n => (n.pais || SEM_PAIS) === id);
  if (!ns.length) return "";
  return `<section class="vs"><div class="vs-cab"><h2>Vale Saber</h2><p>${ns.length} ${ns.length === 1 ? "notícia" : "notícias"} de fontes ${id === SEM_PAIS ? "sem país" : "deste país"} nas últimas 24 h.</p></div>` + ns.map(noticia).join("") + `</section>`;
}
// As notícias que ficam só no site (docs/distribuicao.md), das últimas 24 h.
function soNoSite(id) {
  const ns = (dados && dados.so_no_site || []).filter(n => !id || (n.pais || SEM_PAIS) === id);
  if (!ns.length) return "";
  return `<section class="vs"><div class="vs-cab"><h2>Só no site</h2><p>De menor alcance: não foram ao grupo.</p></div>` + ns.map(noticia).join("") + `</section>`;
}

function pintarFaixa() {
  const agora = Date.now(), alvo = document.getElementById("faixa"), W = alvo.getBoundingClientRect().width, estreito = W < 520;
  const esq = estreito ? 0 : 236, ini = agora - DIA, ate = agora + 6 * HORA, x = t => esq + (t - ini) / (ate - ini) * (W - esq), L = 20, yf = PRACAS.length * L + 12, H = yf + 26;
  let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Sessões de mercado e fatos das últimas 24 horas">`;
  PRACAS.forEach((p, i) => {
    const y = i * L + 10, e = estado(p, agora);
    s += estreito ? `<text x="0" y="${y - 5}" font-size="9">${p.nome}</text>` : `<text x="0" y="${y + 4}"><tspan fill="var(--papel)">${p.nome}</tspan> · ${e.texto}</text>`;
    s += `<line x1="${esq}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--linha)"/>`;
    for (let d = Math.floor(ini / DIA) * DIA - DIA; d < ate; d += DIA) { const [a0, f0] = janela(p, d), a = Math.max(ini, a0), f = Math.min(ate, f0); if (util(d) && f > a) s += `<line x1="${x(a)}" x2="${x(f)}" y1="${y}" y2="${y}" stroke="${p.cor}" stroke-width="5" stroke-linecap="round" opacity="${agora >= a && agora < f ? 1 : .5}"/>`; }
  });
  if (!estreito) s += `<text x="0" y="${yf + 4}"><tspan fill="var(--papel)">Fatos publicados</tspan></text>`;
  s += `<line x1="${esq}" x2="${W}" y1="${yf}" y2="${yf}" stroke="var(--linha)"/>`;
  for (let t = Math.ceil(ini / (6 * HORA)) * 6 * HORA; t <= ate; t += 6 * HORA) if (x(t) >= 18 && x(t) <= W - 18) s += `<text x="${x(t)}" y="${H - 1}" text-anchor="middle">${horaBR(t)}</text>`;
  fatos().forEach(f => { const lido = lidos.has(f.id); s += `<circle cx="${x(Date.parse(f.deteccao))}" cy="${yf}" r="${lido ? 3.5 : 5}" fill="${lido ? "#7f8bbd" : "var(--farol)"}"/>`; });
  s += `<line x1="${x(agora)}" x2="${x(agora)}" y1="-4" y2="${yf + 9}" stroke="var(--farol)" stroke-width="1.5"/><text x="${x(agora) + 5}" y="-1" style="fill:var(--farol)">agora</text></svg>`;
  alvo.innerHTML = s;
}

// A vigília: as fontes do catálogo pelo nome (as duas do BLS são uma), cada uma
// com a consulta mais recente.
let vez = 0;
function vigilia() {
  const alvo = document.getElementById("vigilia-texto");
  if (!dados) { alvo.textContent = ""; return; }
  const porNome = new Map();
  dados.fontes.forEach(f => { const c = porNome.get(f.nome); if (!c || (f.ultima_consulta && (!c.consulta || f.ultima_consulta.instante > c.consulta.instante))) porNome.set(f.nome, { consulta: f.ultima_consulta }); });
  const nomes = [...porNome.keys()];
  if (!nomes.length) { alvo.textContent = ""; return; }
  const nome = nomes[vez++ % nomes.length], c = porNome.get(nome).consulta;
  const quanto = c ? duracao(Date.now() - Date.parse(c.instante)) : null;
  alvo.textContent = `${nomes.length} fontes em vigília · ${nome}: ` + (!c ? "sem consulta registrada" : c.ok ? `consultada há ${quanto}` : `a última consulta falhou, há ${quanto}`);
}

async function carregar() {
  try {
    const r = await fetch("dados.json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    dados = await r.json();
    // O que saiu dos dados não precisa mais ficar guardado.
    const ids = new Set(dados.fatos.map(f => f.id));
    lidos = new Set([...lidos].filter(id => ids.has(id))); salvar();
  } catch (e) {
    // Fica com os dados que já tinha; sem nenhum, o painel avisa.
  }
  painel(); pintar(); vigilia();
}

vb = mundo(); svg.setAttribute("viewBox", vb.join(" "));
addEventListener("resize", () => { vb = enquadrar(); svg.setAttribute("viewBox", vb.join(" ")); pintar(); });
carregar();
setInterval(carregar, MIN);
setInterval(pintar, 30e3);
setInterval(vigilia, 2300);

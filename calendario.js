// A área do calendário: um mês por vez, em blocos de semana, de segunda a domingo,
// nos horários de Brasília, lida do calendario.json que o comando `odyle site` grava. Antes do
// horário marcado, a expectativa registrada; depois, a que valia, o resultado e o
// Bitcoin nas janelas já fechadas (docs/publicacao.md).

const MIN = 60e3, FUSO = "America/Sao_Paulo";
const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const JANELA = { "5m": "5 min", "15m": "15 min", "30m": "30 min", "1h": "1 h", "4h": "4 h", "24h": "24 h" };

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const sinal = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2).replace(".", ",") + "%";
const horaBR = ms => new Date(ms).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const diaBR = ms => new Date(ms).toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" });
// Os dias do calendário são AAAA-MM-DD, já em Brasília.
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: FUSO });
const somar = (dia, n) => { const d = new Date(dia + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dm = dia => dia.slice(8, 10) + "/" + dia.slice(5, 7);
const nomeDoDia = dia => DIAS[(new Date(dia + "T12:00:00Z").getUTCDay() + 6) % 7];
// A primeira aparição com a precisão que ela tem, como na home.
function quando(h) {
  const t = Date.parse(h.instante);
  if (h.precisao_segundos >= 86400) return `${dm(h.instante.slice(0, 10))}, só o dia`;
  if (h.precisao_segundos > 60) return `${diaBR(t)}, entre ${horaBR(t)} e ${horaBR(t + h.precisao_segundos * 1000)}`;
  return `${diaBR(t)}, ${horaBR(t)}`;
}

const alvo = document.getElementById("agenda");
let cal = null, vista = null;

// Os meses do arquivo, AAAA-MM, do primeiro ao último, sem buraco.
function meses() {
  const s = cal.semanas, out = [];
  let m = s[0].segunda.slice(0, 7);
  const fim = somar(s[s.length - 1].segunda, 6).slice(0, 7);
  while (m <= fim) {
    out.push(m);
    const [a, n] = m.split("-").map(Number);
    m = n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, "0")}`;
  }
  return out;
}

// O mês de hoje; com o arquivo atrasado, o mais próximo dele.
function corrente() {
  const h = hoje().slice(0, 7), ms = meses();
  const k = ms.indexOf(h);
  return k >= 0 ? k : h < ms[0] ? 0 : ms.length - 1;
}

const expectativa = (e, titulo) => e
  ? `<h4>${titulo}</h4><p>${esc(e.linha)} <span class="fonte">(fonte: ${esc(e.fonte)}; veículo: ${esc(e.veiculo)})</span></p>`
  : `<p class="estado">Sem expectativa registrada.</p>`;

function evento(e) {
  let s = `<h3>${esc(e.nome)}</h3>`;
  const passou = e.horario && Date.parse(e.horario) <= Date.now();
  if (!e.horario) s += `<p class="estado">Marcado só com o dia.</p>`;
  else if (!passou) s += expectativa(e.expectativa, "O que se espera");
  else {
    s += expectativa(e.expectativa, "O que se esperava");
    const r = e.resultado;
    if (!r) s += `<p class="estado">Sem resultado publicado.</p>`;
    else {
      s += `<h4>Resultado</h4><p><a href="${esc(r.documento)}" target="_blank" rel="noopener">${esc(r.titulo)}</a> <span class="fonte">(${esc(r.nome_da_fonte)} · ${quando(r.primeira_aparicao)})</span></p>`;
      if (r.mercado.length) s += `<h4>O Bitcoin depois do resultado</h4><div class="janelas">${r.mercado.map(j => `<span class="janela">${JANELA[j.janela] || esc(j.janela)} <b>${sinal(j.variacao_pct)}</b></span>`).join("")}</div>`;
    }
  }
  if (e.previa) s += `<p class="estado">Prévia publicada em ${diaBR(Date.parse(e.previa))}, ${horaBR(Date.parse(e.previa))}.</p>`;
  return `<article class="evento${passou ? " passou" : ""}"><span class="quando">${e.hora || "sem hora"}</span><div>${s}</div></article>`;
}

function desenhar() {
  if (!cal || !cal.semanas.length) { alvo.innerHTML = `<p class="vazio">Não foi possível ler o calendário agora. A página tenta de novo a cada minuto.</p>`; return; }
  const ms = meses();
  if (vista == null) vista = ms[corrente()];
  const k = ms.indexOf(vista), atual = k === corrente(), h = hoje();
  const [ano, mes] = vista.split("-").map(Number);
  let total = 0;
  // Um bloco por semana com algo marcado no mês; da semana que atravessa o mês, só os dias dele.
  const blocos = cal.semanas.map(sem => {
    const entradas = sem.entradas.filter(e => e.dia.slice(0, 7) === vista);
    if (!entradas.length) return "";
    total += entradas.length;
    const dom = somar(sem.segunda, 6);
    const de = sem.segunda.slice(0, 7) === vista ? sem.segunda : vista + "-01";
    const ate = dom.slice(0, 7) === vista ? dom : somar(somar(dom, 1 - Number(dom.slice(8, 10))), -1);
    const dias = [];
    entradas.forEach(e => { const d = dias[dias.length - 1]; if (d && d.dia === e.dia) d.entradas.push(e); else dias.push({ dia: e.dia, entradas: [e] }); });
    return `<section class="semana"><h2>Semana de ${de.slice(8, 10)} a ${dm(ate)}${sem.segunda <= h && h <= dom ? " · esta semana" : ""}</h2>` +
      dias.map(d => `<section class="dia"><h3>${nomeDoDia(d.dia)} ${dm(d.dia)}</h3>${d.entradas.map(evento).join("")}</section>`).join("") + `</section>`;
  }).join("");
  alvo.innerHTML = `<div class="cab"><p>${atual ? "Este mês · " : ""}${ano}</p><h1>${MESES[mes - 1]}</h1>
    <p>${total ? `${total} ${total === 1 ? "acontecimento marcado" : "acontecimentos marcados"}` : "Nada marcado neste mês."}</p>
    <div class="acoes"><button class="botao" id="antes"${k === 0 ? " disabled" : ""}>← Anterior</button><button class="botao" id="esta"${atual ? " disabled" : ""}>Este mês</button><button class="botao" id="depois"${k === ms.length - 1 ? " disabled" : ""}>Seguinte →</button></div></div>` +
    blocos +
    `<p class="nota">O calendário mostra quando o mercado pode se mover. A lista é mantida à mão, a partir dos calendários oficiais.</p>`;
  document.getElementById("antes").addEventListener("click", () => { vista = ms[k - 1]; desenhar(); });
  document.getElementById("esta").addEventListener("click", () => { vista = ms[corrente()]; desenhar(); });
  document.getElementById("depois").addEventListener("click", () => { vista = ms[k + 1]; desenhar(); });
}

async function carregar() {
  try {
    const r = await fetch("calendario.json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    cal = await r.json();
    // O mês que o leitor olha continua o mesmo quando o arquivo muda.
    if (vista != null && cal.semanas.length && !meses().includes(vista)) vista = null;
  } catch (e) {
    // Fica com o calendário que já tinha; sem nenhum, a página avisa.
  }
  desenhar();
}

carregar();
setInterval(carregar, MIN);

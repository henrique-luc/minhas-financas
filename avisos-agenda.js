// O que o Windows mostra da Agenda ao ligar o computador (usado pelo main.js). Aqui não entra
// nada do Electron, para os testes automáticos conseguirem rodar.
//
// Quem monta a lista é a tela (avisosDoComputador, em src/lib/agenda.js), porque os dados ficam
// com ela: [{ de, dt, t, v }] = a partir de que dia avisa, o dia, o nome e o valor já escrito.
// Ela fica guardada em agenda.json, na pasta de dados do programa.

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const DEPOIS = 3; // por quantos dias continua avisando o que passou do dia
const CABEM = 3; // quantos entram no texto, fora o do título

// Só aceita o que tem a forma certa, e no tamanho certo.
function limpar(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((x) => x && DIA.test(x.de) && DIA.test(x.dt) && typeof x.t === "string" && x.t.trim())
    .slice(0, 300)
    .map((x) => ({ de: x.de, dt: x.dt, t: x.t.trim().slice(0, 80), v: typeof x.v === "string" ? x.v.slice(0, 30) : "" }));
}

const diasAte = (dt, hoje) => Math.round((Date.parse(dt) - Date.parse(hoje)) / 864e5);

function quando(n, dt) {
  if (n === 0) return "Hoje";
  if (n === 1) return "Amanhã";
  if (n === -1) return "Ontem";
  return n > 0 ? `Em ${n} dias` : `Dia ${+dt.slice(8)}`;
}

// O texto da notificação do dia `hoje` ("AAAA-MM-DD"): { title, body }, ou null se não há nada.
function textoDoAviso(lista, hoje) {
  const l = limpar(lista)
    .map((x) => ({ ...x, n: diasAte(x.dt, hoje) }))
    .filter((x) => x.de <= hoje && x.n >= -DEPOIS)
    // Hoje, amanhã e os próximos dias; o que já passou fica por último
    .sort((a, b) => (a.n < 0) - (b.n < 0) || Math.abs(a.n) - Math.abs(b.n));
  if (!l.length) return null;
  const linha = (x) => `${quando(x.n, x.dt)}: ${x.t}${x.v ? ", " + x.v : ""}`;
  const resto = l.slice(1);
  const body = resto.slice(0, CABEM).map(linha);
  if (resto.length > CABEM) body.push(`E mais ${resto.length - CABEM} na Agenda.`);
  return { title: linha(l[0]), body: body.length ? body.join("\n") : "Clique para abrir o Coffree." };
}

module.exports = { limpar, textoDoAviso };

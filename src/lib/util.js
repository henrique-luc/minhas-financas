// Funções pequenas usadas no app inteiro: datas, meses, dinheiro e contas.

export const MN = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// Formas de pagamento que não são cartão.
export const CASH = ['Pix', 'Débito', 'Boleto', 'Dinheiro'];
export const CORES_PAGAMENTO = { Pix: '#12a36a', 'Débito': '#64748b', Boleto: '#b45309', Dinheiro: '#15803d' };
// Cores sugeridas para cartões novos (cartao-1…7 do design system Coffree). Os cartões já criados mantêm a cor salva.
export const PALETA = ['#2457D6', '#7A3FC4', '#0F7B6C', '#B23E0C', '#C2185B', '#4A5568', '#2A1A12'];

/** Valor em reais: 1234.5 -> "R$ 1.234,50" */
export function R(v) {
  return (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Valor sem centavos, para previsões: -568.2 -> "− R$ 568" */
export function R0(v) {
  const n = Math.round(v || 0);
  return (n < 0 ? '− ' : '') + Math.abs(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}

/** Data -> "AAAA-MM-DD" (no fuso do computador) */
export function fd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function hoje() {
  return fd(new Date());
}

/** Mês atual, "AAAA-MM" */
export function mesAtual() {
  return hoje().slice(0, 7);
}

/** "AAAA-MM-DD" -> "DD/MM" */
export function br(s) {
  const p = s.split('-');
  return p[2] + '/' + p[1];
}

/**
 * Confere o ano de uma data "AAAA-MM-DD" digitada. O campo de data aceita "26"
 * e grava o ano 0026: vira 2026. Devolve '' se o ano não fizer sentido.
 */
export function arrumarData(s) {
  const m = /^(\d{4,6})(-\d\d-\d\d)$/.exec(s || '');
  if (!m) return '';
  let a = +m[1];
  if (a >= 20 && a < 100) a += 2000;
  return a >= 2000 && a <= 2100 ? a + m[2] : '';
}

export function sum(a) {
  return a.reduce((x, t) => x + t.v, 0);
}

/** Soma i meses a "AAAA-MM" */
export function addM(m, i) {
  const p = m.split('-').map(Number);
  const d = new Date(p[0], p[1] - 1 + i, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

/** Dia "AAAA-MM-DD" do mês m (dia 31 vira o último dia em meses curtos) */
export function diaNoMes(m, dia) {
  const [y, mo] = m.split('-').map(Number);
  return m + '-' + String(Math.min(dia || 1, new Date(y, mo, 0).getDate())).padStart(2, '0');
}

/** "AAAA-MM" -> "jan/2026" */
export function lbl(m) {
  const p = m.split('-');
  return MN[p[1] - 1].slice(0, 3).toLowerCase() + '/' + p[0];
}

/** Nome do mês de "AAAA-MM" */
export function nomeMes(m) {
  return MN[+m.split('-')[1] - 1];
}

/** "AAAA-MM" -> "dezembro", ou "dezembro de 2025" quando só o nome deixaria dúvida */
export function mesTexto(m) {
  const d = mIdx(m) - mIdx(mesAtual());
  const claro = d >= 0 ? d < 6 : m.slice(0, 4) === mesAtual().slice(0, 4);
  return nomeMes(m).toLowerCase() + (claro ? '' : ' de ' + m.slice(0, 4));
}

/** "AAAA-MM-DD" -> "1º de janeiro" */
export function diaMes(dt) {
  const d = +dt.slice(8);
  return (d === 1 ? '1º' : d) + ' de ' + nomeMes(dt).toLowerCase();
}

/** "AAAA-MM" -> número sequencial do mês */
export function mIdx(m) {
  const p = m.split('-');
  return +p[0] * 12 + +p[1] - 1;
}

/** número sequencial do mês -> "AAAA-MM" */
export function mkm(i) {
  return Math.floor(i / 12) + '-' + String((i % 12) + 1).padStart(2, '0');
}

export function az(a, b) {
  return a.localeCompare(b, 'pt-BR');
}

/** Texto sem acento, minúsculo e sem espaços nas pontas */
export function norm(s) {
  return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Lê um valor digitado. Aceita vírgula, ponto de milhar ("1.234,50") e contas
 * simples: "16+16", "10,50*2".
 * Retorna NaN se não for um valor válido.
 */
export function ev(s) {
  s = String(s).replace(/\s/g, '').replace(/(?<![\d.,])[1-9]\d{0,2}(\.\d{3})+(?![\d.])/g, (x) => x.replace(/\./g, '')).replace(/,/g, '.');
  if (!s || !/^[0-9.+\-*/]+$/.test(s)) return NaN;
  const tm = s.match(/[+-]?[^+-]+/g);
  if (!tm || tm.join('') !== s) return NaN;
  let tot = 0;
  for (let i = 0; i < tm.length; i++) {
    let t = tm[i];
    let sg = 1;
    if (t[0] === '+') t = t.slice(1);
    else if (t[0] === '-') {
      sg = -1;
      t = t.slice(1);
    }
    const q = t.split(/([*/])/);
    let v = parseFloat(q[0]);
    for (let j = 1; j < q.length; j += 2) {
      const n = parseFloat(q[j + 1]);
      v = q[j] === '*' ? v * n : v / n;
    }
    tot += sg * v;
  }
  return isFinite(tot) ? Math.round(tot * 100) / 100 : NaN;
}

/** Se o texto for uma conta ("16+16"), devolve o resultado ("32"); senão, o próprio texto. */
export function resolverConta(texto) {
  const v = ev(texto);
  if (!isNaN(v) && /[+\-*/]/.test(texto.replace(/^-/, ''))) return String(v).replace('.', ',');
  return texto;
}

/** Número -> texto para campo de valor: 12.5 -> "12,5" */
export function valorCampo(v) {
  return v ? String(v).replace('.', ',') : '';
}

/** Letra que dá para ler sobre a cor de fundo: branca ou espresso (a de maior contraste). */
export function letraSobre(cor) {
  const h = String(cor || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return '#fff';
  const lin = (i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  const branco = 1.05 / (L + 0.05);
  const espresso = (L + 0.05) / (0.0136 + 0.05); // luminância do #2A1A12
  return branco >= espresso ? '#fff' : '#2A1A12';
}

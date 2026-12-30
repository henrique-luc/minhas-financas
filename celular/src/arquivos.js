// Os arquivos em que o celular guarda os dados: como são escritos e qual deles vale. Aqui não
// entra nada do Android nem do iPhone, só texto, para os testes automáticos conseguirem rodar.
//
// Cada gravação leva um número, sempre maior que o da anterior, na primeira linha. Os dados vão
// para dois arquivos, um de cada vez: se a bateria acabar no meio de uma gravação, o outro está
// inteiro. O localStorage guarda o mesmo número ao lado dos dados.

export const VAGAS = ['atual-a.txt', 'atual-b.txt'];

/** O texto de uma cópia do Coffree, aberto. null se não dá para usar (a mesma regra do copias.js, no computador). */
export function lerCopia(texto) {
  try {
    const o = JSON.parse(String(texto).replace(/^\uFEFF/, ''));
    return o && Array.isArray(o.tx) && o.tx.every((t) => t && typeof t === 'object') ? o : null;
  } catch {
    return null;
  }
}

/** Uma cópia sem nada anotado não serve para voltar */
export const temConteudo = (o) => !!o && ['tx', 'assin', 'dividas', 'goals', 'lista', 'cards', 'gasFixos', 'entFixas'].some((k) => Array.isArray(o[k]) && o[k].length > 0);

export const embrulhar = (n, texto) => n + '\n' + texto;

/** { n, texto } de um arquivo, ou null se ele não existe, ficou pela metade ou não abre */
export function desembrulhar(conteudo) {
  const i = (conteudo || '').indexOf('\n');
  const n = i > 0 ? Number(conteudo.slice(0, i)) : NaN;
  const texto = i > 0 ? conteudo.slice(i + 1) : '';
  return n > 0 && lerCopia(texto) ? { n, texto } : null;
}

/**
 * Qual gravação vale ao abrir o app: a mais nova que abre. local = { n, texto } do localStorage (texto
 * null = o sistema apagou). No empate fica o localStorage. null = nenhuma serve.
 */
export function escolher(local, arquivos) {
  const l = arquivos.filter(Boolean);
  if (local.texto !== null && lerCopia(local.texto)) l.unshift(local);
  return l.reduce((a, x) => (!a || x.n > a.n ? x : a), null);
}

const dois = (n) => String(n).padStart(2, '0');
const dia = (d) => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());

export const nomeDoDia = (d = new Date()) => 'dia-' + dia(d) + '.json';
/** A cópia de antes de trocar tudo (trazer do computador, voltar para outra cópia) */
export const nomeDeAntes = (d = new Date()) => 'antes-' + dia(d) + '-' + dois(d.getHours()) + 'h' + dois(d.getMinutes()) + 'm' + dois(d.getSeconds()) + '.json';
export const nomeParaLevar = (d = new Date()) => 'coffree-' + dia(d) + '.json';

const FICAM = { dia: 14, antes: 10 };
/** As cópias que já podem sair: só as mais novas de cada tipo ficam */
export function sobrando(nomes) {
  return Object.keys(FICAM).flatMap((tipo) => nomes.filter((n) => n.startsWith(tipo + '-')).sort().reverse().slice(FICAM[tipo]));
}

/** 'dia-2026-12-30.json' -> { dt: '2026-12-30', hora: '', antes: false } */
export function lerNome(nome) {
  const m = /^(dia|antes)-(\d{4}-\d\d-\d\d)(?:-(\d\dh\d\d)m\d\d)?\.json$/.exec(nome);
  return m ? { nome, dt: m[2], hora: m[3] || '', antes: m[1] === 'antes' } : null;
}

/** O que há numa cópia, para comparar com o computador: [[rótulo, quantos]] */
export function contar(o) {
  const n = (k) => (Array.isArray(o[k]) ? o[k].length : 0);
  return [
    ['Lançamentos', n('tx')],
    ['Cartões e vales', n('cards') + n('vales')],
    ['Contas que se repetem', n('gasFixos') + n('entFixas')],
    ['Metas', n('goals')],
    ['Dívidas', n('dividas')],
    ['Assinaturas', n('assin')],
  ];
}

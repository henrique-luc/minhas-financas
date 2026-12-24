// Lista de lançamentos com cabeçalho que ordena ao clicar.
//
// pb (o "formato" da lista):
//   0 = parcelados (com coluna de parcela)
//   1 = entradas / investimentos / dívidas (só descrição, data e valor)
//   2 = gastos (com categoria e pagamento)

import { commit } from '../lib/store.js';
import { ofs, ovs, pc } from '../lib/calc.js';
import { R, br } from '../lib/util.js';
import { useUI } from './contexto.jsx';
import { Chip, Vazio } from './comuns.jsx';
import { apagarLancamento } from '../lib/lixeira.js';
import { TagMeta } from './MetaPecas.jsx';
import { EditarLancamento, SomarValor } from '../dialogos/Lancamentos.jsx';
import Icone from './Icone.jsx';
import { IconeCategoria } from './IconeCategoria.jsx';

export function ordenar(arr, sort) {
  const valor = (t) => {
    const k = sort.k;
    return k === 'v' ? t.v : k === 'c' ? t.c || '' : k === 'pay' ? t.pay || '' : k === 'd' ? t.d : t.date;
  };
  return arr.slice().sort((a, b) => {
    const av = valor(a);
    const bv = valor(b);
    return (av < bv ? -1 : av > bv ? 1 : 0) * sort.d;
  });
}

function Coluna({ rotulo, chave, cls = '' }) {
  const { sort, setSort } = useUI();
  const on = sort.k === chave;
  return (
    <button type="button" className={'hs' + (on ? ' on' : '') + cls} title={'Ordenar por ' + rotulo.toLowerCase()} onClick={() => setSort(chave)}>
      {rotulo}
      {on ? (sort.d === 1 ? ' ▲' : ' ▼') : ''}
    </button>
  );
}

/** Os títulos das colunas, que ordenam ao clicar. Aparecem em qualquer largura (ver "Cartões estreitos" no estilos.css). */
export function CabecalhoLista({ pb }) {
  if (pb === 1) {
    return (
      <div className="row th t2">
        <span className="n"><Coluna rotulo="Descrição" chave="d" /></span>
        <div className="mt"><span className="dt"><Coluna rotulo="Data" chave="date" /></span></div>
        <span className="v"><Coluna rotulo="Valor" chave="v" /></span>
        <span className="ac" />
      </div>
    );
  }
  return (
    <div className={'row th ci ' + (pb === 2 ? 't3' : 't')}>
      <span className="bic" />
      <span className="n">
        <Coluna rotulo="Descrição" chave="d" />
        <Coluna rotulo="Categoria / local" chave="c" cls=" th-ct" />
      </span>
      <div className="mt">
        <span className="dt"><Coluna rotulo="Data" chave="date" /></span>
        <span className="ct"><Coluna rotulo="Categoria / local" chave="c" /></span>
        <span className="pg"><Coluna rotulo="Pagamento" chave="pay" /></span>
        {pb === 0 && <span className="pa">Parcela</span>}
      </div>
      <span className="v"><Coluna rotulo="Valor" chave="v" /></span>
      <span className="ac" />
    </div>
  );
}

export function ListaLancamentos({ arr, pb, vazio = '' }) {
  const { sort } = useUI();
  if (!arr.length) return <Vazio>{vazio}</Vazio>;
  return (
    <>
      <CabecalhoLista pb={pb} />
      {ordenar(arr, sort).map((t) => <Linha key={t.id} t={t} s={pb} />)}
    </>
  );
}

/** Na busca, o que não é gasto não tem categoria: usa o ícone do tipo */
const ICONE_TIPO = { in: 'entrada', inv: 'guardado', divpag: 'dividas' };

export function Linha({ t, s, etiqueta = '' }) {
  const { setTab, abrir, apagou, mudou } = useUI();
  const cor = t.pay ? pc(t.pay) : '';
  const outros = ofs(t);
  const tirou = t.k === 'inv' && t.v < 0; // saiu de uma meta e voltou para o saldo
  const rotulo = t.est ? 'estorno' : etiqueta;
  const excluir = () => {
    const desfazer = apagarLancamento(t.id);
    if (!desfazer) return;
    commit();
    if (desfazer.estornos) mudou('“' + t.d + '” e o estorno dele foram apagados.', desfazer);
    else apagou(t.d || 'Lançamento', desfazer);
  };
  return (
    <div className={'row ' + (s === 1 ? 't2' : s === 2 ? 't3 ci' : 't ci')} style={cor ? { '--c': cor } : undefined}>
      {s !== 1 && <IconeCategoria c={t.c} n={ICONE_TIPO[t.k]} />}
      <span className="n">
        <b>{t.d}{rotulo && <span className={'tag' + (t.est ? ' az' : '')}>{rotulo}</span>}{s === 0 && t.par && <span className="tag tag-par">parcela {t.par}</span>}</b>
        {tirou ? <small>voltou para o saldo do mês</small> : t.k === 'inv' && t.meta && <TagMeta id={t.meta} />}
        {outros.length > 0 && t.est && <small>descontou {outros.map((q) => R(-q.v) + ' do que ' + q.w + ' te deve').join(' e ')}</small>}
        {outros.length > 0 && !t.est && (
          <small>com {outros.map((q) => q.w + ' ' + R(q.v)).join(', ')} (sua parte {R(t.v - ovs(t))})</small>
        )}
        {t.x && t.x.length > 0 && <small>inclui extras: {t.x.map((v) => '+' + R(v)).join(' ')}</small>}
      </span>
      <div className="mt">
        <span className="dt">
          {br(t.date)}
          {/* Ano diferente do mês em que o lançamento está: mostra, porque muda a ordem */}
          {t.m && t.date.slice(0, 4) !== t.m.slice(0, 4) && <small>{t.date.slice(0, 4)}</small>}
        </span>
        {s !== 1 && (
          <>
            <span className="ct">{t.c}</span>
            <span className="pg"><Chip n={t.pay} /></span>
          </>
        )}
        {s === 0 && <span className="pa" title="Parcela">{t.par || ''}</span>}
      </div>
      <span className="v">
        {tirou ? <span className="mt-bom">+ {R(-t.v)}</span> : t.est ? <span className="est-v">− {R(-t.v)}</span> : R(t.v)}
        {s === 0 && t.par && <small className="tt">total {R(t.v * (+t.par.split('/')[1] || 1))}</small>}
      </span>
      <span className="ac">
        {t.as ? (
          <button className="x ed" aria-label="Gerenciar em Assinaturas" title="Gerenciar em Assinaturas" onClick={() => setTab('str')}><Icone n="ir" /></button>
        ) : (
          <>
            <button className="x ed" aria-label="Editar" title="Editar" onClick={() => abrir(<EditarLancamento id={t.id} />)}><Icone n="editar" /></button>
            {s === 1 ? (
              t.k === 'in' ? (
                <button className="x ed" aria-label="Somar valor" title="Somar valor recebido" onClick={() => abrir(<SomarValor id={t.id} />)}>+</button>
              ) : (
                <button className="x ed vz" aria-hidden="true" tabIndex={-1} disabled>+</button>
              )
            ) : null}
            <button className="x del" aria-label="Excluir" title="Excluir" onClick={excluir}><Icone n="excluir" /></button>
          </>
        )}
      </span>
    </div>
  );
}

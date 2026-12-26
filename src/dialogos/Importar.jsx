// Importar o extrato ou a fatura: OFX, CSV, PDF ou print da tela.
// Etapa 1 (aqui): de onde é, qual fatura e o arquivo. Etapa 2 (RevisarImportacao.jsx): conferir e confirmar.
// Nada sai do computador: o arquivo é lido aqui mesmo e não fica guardado.

import { useEffect, useRef, useState } from 'react';
import { S } from '../lib/store.js';
import { formasPagamento } from '../lib/calc.js';
import { CASH, addM, hoje, lbl } from '../lib/util.js';
import { lerArquivos } from '../lib/lerArquivos.js';
import { lerFatura } from '../lib/lerFatura.js';
import { ehVale } from '../lib/vales.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import Icone from '../ui/Icone.jsx';
import { RevisarImportacao } from './RevisarImportacao.jsx';

const ACEITA = '.pdf,.png,.jpg,.jpeg,.webp,.bmp,.gif,.ofx,.csv,.txt';
const MAX_BYTES = 60e6;
const COLAR = /Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';

const QUAL = [
  ['tabela', 'OFX ou CSV', 'O mais certo, quando o banco oferece.'],
  ['arquivo', 'PDF da fatura', 'O texto já está no arquivo, então quase não erra.'],
  ['imagem', 'Print da tela', 'O Coffree reconhece as letras da imagem. Pode errar um número.'],
];

const temArquivo = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');

export function ImportarExtrato() {
  const { ym, toast } = useUI();
  const pays = formasPagamento().filter((n) => !ehVale(n)); // o arquivo é do banco, onde o vale não aparece
  const cartoes = pays.filter((p) => !CASH.includes(p));
  const [pay, setPay] = useState(cartoes.includes(S.defCard) ? S.defCard : cartoes[0] || pays[0] || 'Pix');
  const [mesFatura, setMesFatura] = useState(ym);
  // escolher | senha { arquivos, errada } | lendo { n, total, achei, pdf } | nada | revisar { leitura }
  const [etapa, setEtapa] = useState({ q: 'escolher' });
  const [abrindo, setAbrindo] = useState(false);
  const [sobre, setSobre] = useState(false); // arrastando um arquivo por cima da janela
  const entrada = useRef(null);
  const vez = useRef(0); // cada leitura tem um número: cancelar, ou começar outra, para a anterior
  const cartao = !CASH.includes(pay);

  const parar = () => {
    vez.current++;
    if (window.coffree && window.coffree.pararLeitura) window.coffree.pararLeitura();
  };
  useEffect(() => parar, []);
  const voltar = () => {
    parar();
    setAbrindo(false);
    setEtapa({ q: 'escolher' });
  };

  const entender = (paginas, mes) => lerFatura(paginas, { cartao, mes, hoje: hoje() });
  const doMes = cartao ? mesFatura : ym;

  const ler = async (arquivos, senha) => {
    const eu = ++vez.current;
    const parou = () => vez.current !== eu;
    const pdf = arquivos.some((a) => /\.pdf$/i.test(a.nome));
    setAbrindo(true);
    try {
      const r = await lerArquivos(arquivos, {
        ano: +ym.slice(0, 4),
        senha,
        contar: (paginas) => entender(paginas, doMes).linhas.length,
        andar: (x) => !parou() && setEtapa({ q: 'lendo', pdf, ...x }),
        parou,
      });
      if (parou()) return;
      const nome = arquivos.length === 1 ? arquivos[0].nome : arquivos.length + (r.formato === 'print' ? ' prints' : ' arquivos');
      const leitura = { nome, formato: r.formato, ...(r.paginas ? { paginas: r.paginas, ...entender(r.paginas, doMes) } : { linhas: r.linhas }) };
      setEtapa(leitura.linhas.length ? { q: 'revisar', leitura } : { q: 'nada' });
    } catch (e) {
      if (parou() || e.codigo === 'parou') return;
      if (e.codigo === 'senha' || e.codigo === 'senha-errada') setEtapa({ q: 'senha', arquivos, errada: e.codigo === 'senha-errada' });
      else {
        setEtapa({ q: 'escolher' });
        toast(e.codigo === 'programa' ? 'Print e PDF escaneado só dá para ler no programa instalado.' : e.codigo === 'texto' ? e.message : 'Não consegui ler esse arquivo. Ih, derramou. Tenta de novo?');
      }
    } finally {
      if (!parou()) setAbrindo(false);
    }
  };

  const receber = async (lista) => {
    const files = [...lista];
    if (!files.length) return;
    if (files.some((f) => f.size > MAX_BYTES)) {
      toast('Esse arquivo é grande demais para uma fatura.');
      return;
    }
    let arquivos;
    try {
      arquivos = await Promise.all(files.map(async (f) => ({ nome: f.name || 'Print', bytes: new Uint8Array(await f.arrayBuffer()) })));
    } catch {
      toast('Não consegui abrir. Escolha os arquivos, e não a pasta.');
      return;
    }
    ler(arquivos);
  };

  const colar = async () => {
    if (!window.coffree || !window.coffree.imagemCopiada) {
      toast('Use ' + COLAR + ' para colar aqui.');
      return;
    }
    const png = await window.coffree.imagemCopiada().catch(() => null);
    if (png) ler([{ nome: 'Print colado', bytes: png }]);
    else toast('Não achei um print copiado. Copie a imagem e tente de novo.');
  };

  // Soltar e colar valem na janela inteira, não só no quadro tracejado
  const recebe = etapa.q !== 'revisar' && etapa.q !== 'lendo' && !abrindo;
  const agora = useRef(null);
  agora.current = { recebe, receber };
  useEffect(() => {
    const passar = (e) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = agora.current.recebe ? 'copy' : 'none';
      setSobre(agora.current.recebe);
    };
    const sair = (e) => !e.relatedTarget && setSobre(false);
    const soltar = (e) => {
      setSobre(false);
      if (!temArquivo(e)) return;
      e.preventDefault();
      if (agora.current.recebe) agora.current.receber(e.dataTransfer.files);
    };
    const colou = (e) => {
      if (!agora.current.recebe || !e.clipboardData || !e.clipboardData.files.length) return;
      e.preventDefault();
      agora.current.receber(e.clipboardData.files);
    };
    const l = [['dragover', passar], ['dragleave', sair], ['drop', soltar], ['paste', colou]];
    l.forEach(([n, f]) => window.addEventListener(n, f));
    return () => l.forEach(([n, f]) => window.removeEventListener(n, f));
  }, []);

  const procurar = () => entrada.current.click();
  const seletor = <input ref={entrada} type="file" accept={ACEITA} multiple hidden onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; receber(l); }} />;

  if (etapa.q === 'revisar')
    return (
      <RevisarImportacao
        key={mesFatura}
        leitura={etapa.leitura}
        pay={pay}
        cartao={cartao}
        mesFatura={mesFatura}
        trocarArquivo={voltar}
        trocarMes={(m) => {
          setMesFatura(m);
          setEtapa({ q: 'revisar', leitura: { ...etapa.leitura, ...entender(etapa.leitura.paginas, m) } });
        }}
      />
    );

  if (etapa.q === 'senha') return <Senha errada={etapa.errada} abrindo={abrindo} abrir={(s) => ler(etapa.arquivos, s)} trocar={voltar} />;

  if (etapa.q === 'lendo') {
    const { n, total, achei, pdf } = etapa;
    const um = total === 1;
    return (
      <Dialogo key="lendo" titulo={pdf ? 'Lendo o PDF' : um ? 'Lendo o print' : 'Lendo os prints'} aoCancelar={voltar}>
        <div aria-live="polite">
          <p style={{ margin: '4px 0 12px' }}><b>{um ? 'Reconhecendo as letras' : (pdf ? 'Página ' : 'Print ') + n + ' de ' + total}</b></p>
          <span className="imp-anda" aria-hidden="true"><i style={{ width: ((n - 0.4) / total) * 100 + '%' }} /></span>
          <p className="mu">{achei ? 'Já achei ' + achei + (achei === 1 ? ' compra.' : ' compras.') : 'Leva alguns segundos por imagem.'}</p>
        </div>
      </Dialogo>
    );
  }

  if (etapa.q === 'nada')
    return (
      <Dialogo key="nada" titulo="Não achei compras aqui" botoes={[['Escolher outro', voltar]]}>
        <p style={{ marginTop: 4 }}>Li o arquivo, mas não encontrei linhas com nome e valor. Tente:</p>
        <ul className="imp-dicas">
          <li>um print que mostre os valores inteiros;</li>
          <li>o PDF da fatura, no lugar da foto;</li>
          <li>o OFX ou o CSV, se o banco tiver.</li>
        </ul>
      </Dialogo>
    );

  return (
    <Dialogo key="escolher" titulo="Importar do banco">
      <div className="imp-esc">
        <div className="dupla">
          <label className="fl">
            De onde é o arquivo?
            <select value={pay} onChange={(e) => setPay(e.target.value)}>
              {cartoes.length > 0 && (
                <optgroup label="Fatura de cartão">
                  {cartoes.map((x) => <option key={x}>{x}</option>)}
                </optgroup>
              )}
              <optgroup label="Extrato da conta">
                {CASH.map((x) => <option key={x}>{x}</option>)}
              </optgroup>
            </select>
          </label>
          {cartao ? (
            <label className="fl">
              Fatura de qual mês?
              <select value={mesFatura} onChange={(e) => setMesFatura(e.target.value)}>
                {[...new Set([-2, -1, 0, 1, 2].map((i) => addM(ym, i)).concat(mesFatura))].sort().map((m) => <option key={m} value={m}>{lbl(m)}</option>)}
              </select>
            </label>
          ) : (
            <p className="mu imp-ao-lado">Cada lançamento entra no mês da sua data.</p>
          )}
        </div>
        {seletor}
        <div className={'imp-solta' + (sobre ? ' on' : '')}>
          <h3>{sobre ? 'Pode soltar' : 'Solte a fatura ou o extrato aqui'}</h3>
          <p className="mu">PDF, print da tela, OFX ou CSV. Pode soltar vários prints de uma vez.</p>
          <div className="imp-bts">
            <button type="button" className="btn pri" disabled={abrindo} onClick={procurar}>{abrindo ? 'Abrindo…' : 'Escolher arquivo…'}</button>
            <button type="button" className="btn" disabled={abrindo} onClick={colar}>Colar print</button>
          </div>
          <p className="mu">Copiou o print? {COLAR} também cola.</p>
        </div>
        <h3>Qual é melhor?</h3>
        <ul className="imp-qual">
          {QUAL.map(([icone, nome, porque]) => (
            <li key={nome}>
              <span className="bic"><Icone n={icone} tam={22} /></span>
              <p><b>{nome}</b><span className="mu">{porque}</span></p>
            </li>
          ))}
        </ul>
        <p className="imp-nota">Tudo é lido no seu computador. O arquivo não vai para a internet e não fica guardado no Coffree.</p>
      </div>
    </Dialogo>
  );
}

function Senha({ errada, abrindo, abrir, trocar }) {
  const [senha, setSenha] = useState('');
  const campo = useRef(null);
  useEffect(() => {
    if (errada && !abrindo) campo.current.select();
  }, [errada, abrindo]);
  return (
    <Dialogo key="senha" titulo="Este PDF tem senha" botoes={[[abrindo ? 'Abrindo…' : 'Abrir', () => (senha && !abrindo ? abrir(senha) : campo.current.focus())]]} extra={['Trocar arquivo', trocar]}>
      <label className="fl">
        Senha do PDF
        <input ref={campo} type="password" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} aria-invalid={errada || undefined} />
        <span aria-live="polite">{errada && !abrindo && <small className="imp-aviso">Senha errada. Confira e tente de novo.</small>}</span>
      </label>
      <p className="mu">Muitos bancos usam os primeiros números do seu CPF. O Coffree usa a senha só para abrir e não guarda.</p>
    </Dialogo>
  );
}

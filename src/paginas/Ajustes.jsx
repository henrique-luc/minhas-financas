// Página "Ajustes": seus dados, cartões, categorias e backup.

import { useState } from 'react';
import { S, commit, save, substituirDados } from '../lib/store.js';
import { az } from '../lib/util.js';
import { Dialogo, useUI } from '../ui/contexto.jsx';
import { copiarTexto } from '../ui/comuns.jsx';
import Icone from '../ui/Icone.jsx';

export default function Ajustes() {
  return (
    <>
      <SeusDados />
      <Cartoes />
      <Categorias />
      <Backup />
    </>
  );
}

function SeusDados() {
  const me = S.me || {};
  const salvar = (k) => (e) => {
    S.me = S.me || {};
    S.me[k] = e.target.value.trim();
    commit();
  };
  return (
    <div className="sec">
      <h2>Seus dados</h2>
      <p className="mu hd">
        O nome serve para o app reconhecer você nas assinaturas (se ele estiver na lista de participantes, o app entende que é você e não cobra). A chave Pix entra na mensagem de cobrança.
      </p>
      <div className="form">
        <input className="w3" aria-label="Seu nome" placeholder="Seu nome" defaultValue={me.nome || ''} key={'n' + (me.nome || '')} onBlur={salvar('nome')} />
        <input className="w3" aria-label="Sua chave Pix" placeholder="Sua chave Pix" defaultValue={me.pix || ''} key={'p' + (me.pix || '')} onBlur={salvar('pix')} />
      </div>
    </div>
  );
}

function Cartoes() {
  const { ask, toast } = useUI();
  const [nome, setNome] = useState('');
  const [cor, setCor] = useState('#7A3FC4');

  const adicionar = () => {
    const n = nome.trim();
    if (!n || S.cards.some((c) => c.n === n)) {
      toast('Digite um nome novo para o cartão.');
      return;
    }
    S.cards.push({ n, c: cor });
    setNome('');
    commit();
  };
  const mudarDia = (cartao, campo, valor) => {
    const n = parseInt(valor);
    cartao[campo] = n >= 1 && n <= 31 ? n : null;
    save();
  };

  return (
    <div className="sec">
      <h2>Cartões e cores</h2>
      {S.cards.map((c, i) => {
        const padrao = S.defCard === c.n;
        return (
          <div key={c.n} className="row c" style={{ '--c': c.c }}>
            <div className="d">
              <b>{c.n}</b>
              <div className="m">
                <label>
                  Fecha dia{' '}
                  <input className="dy" type="number" min="1" max="31" inputMode="numeric" defaultValue={c.cl || ''} onChange={(e) => mudarDia(c, 'cl', e.target.value)} />
                </label>
                <label>
                  Vence dia{' '}
                  <input className="dy" type="number" min="1" max="31" inputMode="numeric" defaultValue={c.vc || ''} onChange={(e) => mudarDia(c, 'vc', e.target.value)} />
                </label>
              </div>
            </div>
            <button
              className={'btn sm' + (padrao ? ' pri' : '')}
              onClick={() => {
                S.defCard = padrao ? '' : c.n;
                commit();
              }}
            >
              {padrao ? 'Padrão ✓' : 'Tornar padrão'}
            </button>
            <input
              type="color"
              style={{ width: 56, padding: 2 }}
              value={c.c}
              aria-label="Cor"
              onChange={(e) => {
                c.c = e.target.value;
                commit();
              }}
            />
            <button
              className="x"
              aria-label="Remover"
              onClick={() =>
                ask('Remover este cartão? Os lançamentos continuam, mas ficam sem cor de cartão.', () => {
                  if (S.defCard === c.n) S.defCard = '';
                  S.cards.splice(i, 1);
                  commit();
                })
              }
            >
              <Icone n="excluir" />
            </button>
          </div>
        );
      })}
      <div className="form" style={{ marginTop: 10 }}>
        <input className="w3" aria-label="Nome do novo cartão" placeholder="Nome do novo cartão" value={nome} onChange={(e) => setNome(e.target.value)} />
        <input className="w1" type="color" aria-label="Cor" style={{ width: 56, padding: 2 }} value={cor} onChange={(e) => setCor(e.target.value)} />
        <button className="btn pri" onClick={adicionar}>Adicionar</button>
      </div>
      <p className="mu">Pix, Débito, Boleto e Dinheiro já existem e não contam como cartão.</p>
    </div>
  );
}

function Categorias() {
  const [nova, setNova] = useState('');
  const adicionar = () => {
    const n = nova.trim();
    if (n && S.cats.indexOf(n) < 0) {
      S.cats.push(n);
      S.cats.sort(az);
      setNova('');
      commit();
    }
  };
  return (
    <div className="sec">
      <h2>Categorias e locais</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {S.cats.map((c, i) => (
          <span key={c} className="chip" style={{ background: '#fff', color: 'var(--tx)' }}>
            {c}{' '}
            <button
              className="x"
              style={{ fontSize: 16, padding: '0 0 0 4px' }}
              aria-label="Remover"
              onClick={() => {
                S.cats.splice(i, 1);
                commit();
              }}
            >
              <Icone n="fechar" tam={14} />
            </button>
          </span>
        ))}
      </div>
      <div className="form" style={{ marginTop: 12 }}>
        <input
          className="w3"
          aria-label="Nova categoria ou local"
          placeholder="Nova categoria ou local"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && adicionar()}
        />
        <button className="btn pri w3" onClick={adicionar}>Adicionar</button>
      </div>
    </div>
  );
}

function Backup() {
  const { abrir } = useUI();
  return (
    <div className="sec">
      <h2>Backup e dados</h2>
      <p className="mu hd">
        Seus dados são seus e ficam só neste computador. Tudo é salvo sozinho, e o programa guarda uma cópia de segurança por dia. Use os botões abaixo para guardar uma cópia quando quiser ou para trazer dados de outro lugar.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => abrir(<CopiarBackup />)}>Copiar backup</button>
        <button className="btn sm" onClick={() => abrir(<RestaurarBackup />)}>Restaurar</button>
      </div>
    </div>
  );
}

function CopiarBackup() {
  const { toast } = useUI();
  const texto = JSON.stringify(S);
  return (
    <Dialogo titulo="Backup" botoes={[['Copiar', async () => toast((await copiarTexto(texto)) ? 'Backup copiado.' : 'Selecione o texto e copie.')]]}>
      <p className="mu">Copie o texto abaixo e guarde em um lugar seguro (notas, e-mail). Para voltar, use o botão Restaurar.</p>
      <textarea rows={6} readOnly aria-label="Backup" value={texto} onClick={(e) => e.target.select()} />
    </Dialogo>
  );
}

function RestaurarBackup() {
  const { fechar, toast } = useUI();
  const [texto, setTexto] = useState('');
  const naoLeu = 'Não foi possível ler esse backup. Confira se o texto foi colado inteiro, do começo ao fim.';
  const restaurar = () => {
    if (!texto.trim()) {
      toast('Cole o texto do backup no campo antes de restaurar.');
      return;
    }
    try {
      const o = JSON.parse(texto);
      if (o && Array.isArray(o.tx)) {
        substituirDados(o);
        fechar();
        toast('Backup restaurado. Os dados da tela agora são os do backup.');
      } else toast(naoLeu);
    } catch {
      toast(naoLeu);
    }
  };
  return (
    <Dialogo titulo="Restaurar backup" botoes={[['Restaurar', restaurar]]}>
      <p className="mu">
        Restaurar <b>substitui todos os dados atuais</b> pelos do backup. No programa instalado, as cópias automáticas continuam em Arquivo → Abrir pasta dos backups automáticos, se precisar voltar atrás.
      </p>
      <label className="fl">
        Texto do backup
        <textarea rows={6} aria-label="Backup" placeholder="Cole aqui o texto copiado em Copiar backup" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
    </Dialogo>
  );
}

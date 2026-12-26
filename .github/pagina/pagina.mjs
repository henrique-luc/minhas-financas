// Monta a página de baixar de uma versão (GitHub → Releases): topo, botões, novidades e dúvidas.
//
//   node .github/pagina/pagina.mjs v2.19.0              mostra o texto
//   node .github/pagina/pagina.mjs v2.19.0 --publicar   troca a página no GitHub
//
// Quem roda é o release.yml, quando a versão nasce (ainda sem botões) e de novo quando os instaladores
// ficam prontos. Os botões saem da lista de arquivos da versão: o que não existe não aparece.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { NOVIDADES } from '../../src/lib/novidades.js';

const REPO = 'henrique-luc/minhas-financas';
// As páginas antigas também usam estas imagens: não mudar o nome nem o lugar.
const IMAGENS = `https://raw.githubusercontent.com/${REPO}/main/.github/pagina/`;

// O sistema mínimo é o do Electron: conferir quando ele mudar de versão.
const PROGRAMAS = [
  { nome: 'Windows', arquivo: /\.exe$/, sistema: 'Windows 10 ou 11' },
  { nome: 'Mac com chip Apple', arquivo: /-arm64\.dmg$/, sistema: 'macOS 13 ou mais novo', mac: true },
  { nome: 'Mac com Intel', arquivo: /-x64\.dmg$/, sistema: 'macOS 13 ou mais novo', mac: true },
];

const linha = (celulas) => `| ${celulas.join(' | ')} |`;

function baixar(arquivos) {
  const prontos = PROGRAMAS.map((p) => ({ ...p, a: arquivos.find((a) => p.arquivo.test(a.name)) })).filter((p) => p.a);
  if (!prontos.length) return 'Os instaladores desta versão ainda estão sendo preparados. Volte daqui a alguns minutos.';
  const tabela = [
    linha(prontos.map((p) => p.nome)),
    linha(prontos.map(() => ':---:')),
    linha(prontos.map((p) => `<a href="${p.a.browser_download_url}"><img src="${IMAGENS}baixar.png" width="152" alt="Baixar para ${p.nome}"></a>`)),
    linha(prontos.map((p) => p.sistema)),
    linha(prontos.map((p) => `${Math.round(p.a.size / 1024 / 1024)} MB`)),
  ].join('\n');
  const falta = PROGRAMAS.filter((p) => !prontos.some((q) => q.nome === p.nome));
  if (!falta.length) return tabela;
  const quais = falta.length === 2 && falta.every((p) => p.mac) ? 'Mac' : falta.map((p) => p.nome).join(' e ');
  return `${tabela}\n\nO instalador para ${quais} desta versão ainda não saiu.`;
}

/** O texto da página. `arquivos` é a lista que o GitHub devolve: [{ name, size, browser_download_url }]. */
export function pagina(versao, arquivos = []) {
  const nova = NOVIDADES.find((n) => n.v === versao);
  const partes = [
    `![Coffree: suas finanças no seu computador](${IMAGENS}topo.png)`,
    `## Baixar\n\n${baixar(arquivos)}`,
    '**Já usa o Coffree?** No Windows, ele se atualiza sozinho. No Mac, baixe por aqui e troque o programa antigo pelo novo. Seus dados continuam no lugar.',
  ];
  if (nova) partes.push(`## Novidades da ${versao}\n\n${nova.itens.map((i) => `- **${i.t}:** ${i.d}`).join('\n')}`);
  partes.push(DUVIDAS);
  return partes.join('\n\n') + '\n';
}

const DUVIDAS = `## Dúvidas

<details>
<summary>Apareceu um aviso de programa desconhecido. E agora?</summary>

O Coffree ainda não tem a assinatura paga da Microsoft e da Apple, por isso o aviso aparece na primeira vez.

- **Windows:** clique em **Mais informações** e em **Executar assim mesmo**.
- **Mac:** abra **Ajustes do Sistema → Privacidade e Segurança** e clique em **Abrir Mesmo Assim**.

</details>

<details>
<summary>Como sei qual é o meu Mac?</summary>

Clique no menu da maçã e em **Sobre Este Mac**. Se aparecer **Chip Apple M1**, M2 ou outro M, é o chip Apple. Se aparecer **Processador Intel**, é o Intel.

</details>

<details>
<summary>Para que servem os outros arquivos aqui embaixo?</summary>

O Coffree usa esses arquivos para se atualizar. Você não precisa baixar nenhum deles.

</details>`;

const gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input });

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const tag = process.argv[2] || '';
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Diga a versão, por exemplo: v2.19.0');
  const versao = tag.slice(1);
  // Só entram os que terminaram de subir
  const arquivos = JSON.parse(gh(['api', `repos/${REPO}/releases/tags/${tag}`])).assets.filter((a) => a.state === 'uploaded');
  const texto = pagina(versao, arquivos);
  if (process.argv[3] === '--publicar') {
    gh(['release', 'edit', tag, '--repo', REPO, '--title', `Coffree ${versao}`, '--notes-file', '-'], texto);
    console.log(`Página da ${versao} pronta (${arquivos.length} arquivos).`);
  } else process.stdout.write(texto);
}

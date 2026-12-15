# Coffree (antes "Minhas Finanças") — programa para Windows e macOS

Programa de finanças pessoais instalado no computador, feito com **React** (a interface) e **Electron** (o programa em volta). Ele:

- guarda tudo **no próprio computador** (nada vai para a internet);
- faz **cópias de segurança automáticas** (pouco depois de abrir, a cada 6 horas e ao fechar) e **avisa se uma cópia falhar**;
- guarda **uma cópia dos dados antes de cada atualização**;
- no Windows, pode **lembrar você de abrir o programa** se passar alguns dias sem usar (Ajustes → Seus dados);
- **se atualiza sozinho no Windows** e **avisa quando há versão nova no Mac**.

No PowerShell do Windows, use `npm.cmd` em vez de `npm` (evita o erro de "execução de scripts desabilitada").

---

## Como o projeto está organizado

| Arquivo / pasta | O que é |
| --- | --- |
| `src/` | **O código do app em React.** É aqui que você mexe para mudar o app. |
| `src/paginas/` | Uma página por arquivo: `Mes.jsx`, `Ano.jsx`, `Dividas.jsx`, `Assinaturas.jsx`, `Ajustes.jsx` e as que ainda estão trancadas (`Metas.jsx`, `Compras.jsx`). |
| `src/dialogos/` | As janelas que abrem por cima (editar lançamento, dividir gasto, assinatura…). |
| `src/ui/` | Peças da tela usadas em vários lugares (lista de lançamentos, formulário de novo lançamento…). |
| `src/lib/` | A parte sem tela: `store.js` (onde os dados ficam salvos), `calc.js` (contas do mês, do ano, das assinaturas e das dívidas), `dividas.js`, `entradasFixas.js`, `ajustes.js` (renomear/juntar pessoas e categorias), `util.js` (datas, dinheiro). |
| `src/config.js` | **Páginas trancadas** ("em breve") e a lista de abas. |
| `src/estilos.css` | O visual (cores, botões, quadros). |
| `src/assets/fonts/` | As fontes Fredoka e Inter, embutidas para funcionar sem internet. |
| `testes/` | Testes automáticos das contas (saldo, faturas, divididos, dívidas, ano, dados antigos). |
| `main.js` | O "programa" em volta do app: janela, menus, backups, lembrete e atualizações. |
| `vite.config.mjs` | Configuração do Vite, que transforma o código de `src/` na pasta `app/`. |
| `app/` | **Gerada automaticamente** pelo `npm.cmd run build`. Não edite (e ela não vai para o GitHub). |
| `.github/workflows/release.yml` | Gera os instaladores de Windows e Mac no GitHub e publica a Release. |

## 1. Preparação (uma vez por computador)

1. Tenha o [Node.js](https://nodejs.org) instalado (versão 22 ou mais nova).
2. Na pasta do projeto: `npm.cmd install`

## 2. Mexer no app e testar

```
npm.cmd run dev
```

Abre o app no **navegador** e atualiza sozinho a cada arquivo salvo em `src/`. É o jeito mais rápido de trabalhar. (Os dados ficam separados dos do programa instalado.)

Para testar como **programa** (com menus, backups etc.):

```
npm.cmd start
```

Isso gera a pasta `app/` e abre o programa numa janela. A atualização automática não roda neste modo; só no programa instalado.

### Testes automáticos

```
npm.cmd test
```

Confere as contas do app com dados de mentira. Rode antes de lançar uma versão: o GitHub também roda e **não publica** se algum teste falhar.

### Liberar uma página trancada

Abra `src/config.js` e tire o nome da página da lista `PAGINAS_BLOQUEADAS_NA_VERSAO`. Depois lance uma versão nova.

Para ver as páginas trancadas funcionando sem liberar para todo mundo:

```
$env:VITE_LIBERAR_TUDO="1"; npm.cmd run dev
```

## 3. Lançar uma versão nova

Quem gera e publica os instaladores é o **GitHub**, para Windows e Mac ao mesmo tempo. Você só precisa enviar uma "tag" de versão:

1. Aumente o número da `"version"` no `package.json` (por exemplo, `1.3.0` → `1.3.1`). **Sem aumentar a versão, ninguém é atualizado.**
2. No PowerShell, na pasta do projeto (troque `1.3.1` pela versão nova, igual à do `package.json`):
   ```
   git add .
   git commit -m "versao 1.3.1"
   git tag v1.3.1
   git push origin main --tags
   ```
3. Acompanhe em **GitHub → Actions**. Primeiro rodam os testes; depois saem os instaladores. Em poucos minutos a Release aparece em **GitHub → Releases**.

> Não use o `npm.cmd run publicar` para lançar versões: ele só gera a versão de Windows e pode publicar em duplicidade com o GitHub. Ele continua no `package.json` só como alternativa de emergência.

Para gerar um instalador só para testar no seu computador: `npm.cmd run dist` (Windows) ou `npm.cmd run dist:mac` (num Mac). O instalador fica em `dist/`.

### O que acontece em quem já tem o programa

- **Windows:** o programa verifica sozinho ao abrir (e a cada 4 horas), baixa em segundo plano e pergunta se quer reiniciar para instalar.
- **Mac:** o programa avisa que há versão nova e, em **Baixar agora**, abre a página de download. Basta baixar o `.dmg` certo (`arm64` para Macs com chip Apple M1/M2/M3…, `x64` para Macs com Intel; o aviso do programa já diz qual), abrir e arrastar o programa para **Aplicativos**, substituindo o antigo. (A instalação automática no Mac exige uma assinatura paga da Apple — veja "Avisos de segurança".)
- Nos dois: os dados **não são afetados**. Dá para verificar à mão em **Ajuda → Verificar atualizações**.

## Trazer os seus dados da versão do navegador

1. Na versão antiga (no navegador), clique em **Copiar backup**.
2. No programa instalado, vá em **Ajustes → Backup e dados → Restaurar** e cole o texto.
   - Alternativa: cole o texto num arquivo `.json` e use **Arquivo → Importar backup…**.

## Onde ficam os dados e os backups

- **Windows:** `%APPDATA%\Minhas Finanças` · **Mac:** `~/Library/Application Support/Minhas Finanças`. Atualizar o programa **não** apaga isso. Desde a 2.0 o programa se chama Coffree, mas a pasta continua com o nome antigo de propósito (veja `PASTA_DADOS` no `main.js`).
- O formato dos dados é o mesmo desde a versão 1.0 (chave `fin_v1`). Se um dia mudar, ajuste também `src/lib/store.js` e `main.js`.
- Cópias automáticas: **Arquivo → Abrir pasta dos backups automáticos**. O programa guarda o primeiro backup de cada dia (os últimos 30 dias), um `financas-ultimo.json` (sempre o mais recente) e um `financas-antes-da-X.Y.Z-….json` a cada atualização (os últimos 10). Se uma cópia falhar (disco cheio, sem permissão…), o app avisa no canto da tela e em **Ajustes → Seus dados**.
- Backup manual: **Arquivo → Exportar backup…**
- **Desinstalar** não apaga os dados (configurado assim de propósito).

## Avisos de segurança ao instalar

O programa não tem assinatura digital paga, então os sistemas mostram um aviso na primeira vez:

- **Windows** ("O Windows protegeu o computador"): clique em **Mais informações → Executar assim mesmo**.
- **Mac** ("não pode ser aberto porque é de um desenvolvedor não identificado"): no Finder, clique no programa com o **botão direito → Abrir → Abrir**. Em versões novas do macOS, se não aparecer o botão, vá em **Ajustes do Sistema → Privacidade e Segurança** e clique em **Abrir Mesmo Assim**.

Para tirar esses avisos seria preciso comprar um certificado: no Windows, um certificado de assinatura de código; no Mac, a conta Apple Developer (que também liberaria a atualização automática no Mac).

## Segurança da página

No programa instalado, a página do app só pode usar os próprios arquivos e **não consegue acessar a internet** (regra definida em `vite.config.mjs`). Por isso não use imagens, fontes ou scripts de sites externos no app: coloque os arquivos dentro de `src/assets/`.

## Problemas comuns

- **`npm` bloqueado no PowerShell:** use `npm.cmd`.
- **Não atualiza:** confira se a `version` aumentou, se a tag (`v1.3.1`) bate com ela, se o build em **GitHub → Actions** terminou com sucesso e se a Release está publicada (não como rascunho).
- **A tela do programa fica em branco:** rode `npm.cmd run build` e veja se aparece algum erro.

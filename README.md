# Minhas Finanças — programa para Windows

Este projeto transforma o app de finanças em um programa instalável (`.exe`) que:

- guarda tudo **no próprio computador** (nada vai para a internet);
- faz **uma cópia de segurança automática por dia**;
- **se atualiza sozinho** quando você publica uma versão nova.

> Importante: o conteúdo de `app/index.html` é a versão **limpa** do app (sem os seus dados pessoais). Os seus dados entram depois, por backup (veja o passo 6).

Em todos os comandos abaixo, no PowerShell do Windows, use `npm.cmd` em vez de `npm` (evita o erro de "execução de scripts desabilitada").

---

## 1. Preparação (uma vez só)

1. Tenha o [Node.js](https://nodejs.org) instalado.
2. Crie uma conta no [GitHub](https://github.com) e um **repositório público** chamado `minhas-financas`.
3. Abra o `package.json` e troque `SEU_USUARIO_DO_GITHUB` pelo seu usuário (em `build.publish`).
4. Na pasta do projeto: `npm.cmd install`

## 2. Testar sem instalar

```
npm.cmd start
```

Abre o programa numa janela. (A atualização automática não roda neste modo; só no programa instalado.)

## 3. Gerar o instalador (só para testar)

```
npm.cmd run dist
```

O instalador fica em `dist/` (algo como `Minhas Finanças Setup 1.0.0.exe`). Ao instalar, o Windows pode mostrar o aviso "Windows protegeu o computador" (o programa não tem assinatura digital paga). Clique em **Mais informações → Executar assim mesmo**.

## 4. Publicar a primeira versão (GitHub)

1. Envie o projeto para o seu repositório:
   ```
   git init
   git add .
   git commit -m "primeira versão"
   git branch -M main
   git remote add origin https://github.com/Henrique_Luciano/minhas-financas.git
   git push -u origin main
   ```
   O `.gitignore` já impede que o arquivo `financas.html` (com seus dados pessoais), o `node_modules` e o `dist` sejam enviados. **Repositório público = todo mundo vê o código. Nunca coloque backups nem dados pessoais nele.**
2. No GitHub, crie um **token de acesso** (Settings → Developer settings → Personal access tokens) com permissão de escrita no conteúdo do repositório. Os nomes das telas do GitHub podem mudar.
3. No PowerShell, na pasta do projeto:
   ```
   $env:GH_TOKEN="cole_o_token_aqui"
   npm.cmd run publicar
   ```
   Isso gera o instalador e cria uma "Release" no GitHub com os arquivos necessários (`.exe`, `latest.yml` e `.blockmap`). Quem instalar o programa passa a receber as atualizações dessa Release.

## 5. Lançar uma atualização

1. Altere o app (veja "Como atualizar o conteúdo do app" abaixo).
2. Aumente o número da `"version"` no `package.json` (por exemplo, `1.0.0` → `1.0.1`). **Sem aumentar a versão, ninguém é atualizado.**
3. Rode de novo `npm.cmd run publicar`.

Quem já tem o programa instalado: ele verifica sozinho ao abrir (e a cada 4 horas), baixa em segundo plano e pergunta se quer reiniciar para instalar. Os dados **não são afetados**. Também dá para verificar à mão em **Ajuda → Verificar atualizações**.

## 6. Trazer os seus dados da versão do navegador

1. Na versão antiga (no navegador), clique em **Copiar backup**.
2. No programa instalado, vá em **Ajustes → Backup e dados → Restaurar** e cole o texto.
   - Alternativa: cole o texto num arquivo `.json` e use **Arquivo → Importar backup…**.

## Onde ficam os dados e os backups

- Os dados ficam na pasta de dados do programa, em `%APPDATA%\Minhas Finanças`. Atualizar o programa **não** apaga isso.
- Cópias automáticas: **Arquivo → Abrir pasta dos backups automáticos**. O programa guarda o primeiro backup de cada dia (os últimos 30 dias) e um `financas-ultimo.json`.
- Backup manual: **Arquivo → Exportar backup…**
- **Desinstalar** não apaga os dados (configurado assim de propósito).

## Como atualizar o conteúdo do app

O app completo é um único arquivo HTML. Quando houver uma versão nova dele:

1. Copie o arquivo para a raiz do projeto com o nome `financas.html` (ele **não** vai para o GitHub, por causa do `.gitignore`).
2. Rode `npm.cmd run preparar`. Isso gera de novo o `app/index.html` limpo.
3. Siga o passo 5 (aumentar a versão e publicar).

## Alternativa: hospedar as atualizações fora do GitHub (por exemplo, Cloudflare R2)

Se você preferir manter o código privado, troque o bloco `publish` do `package.json` por:

```json
"publish": [{ "provider": "generic", "url": "https://ENDERECO-PUBLICO-DOS-ARQUIVOS/" }]
```

Depois rode `npm.cmd run dist` e envie para esse endereço, a cada versão, os arquivos de `dist/`: o `.exe`, o `.exe.blockmap` e o `latest.yml`. O endereço precisa permitir download público dos arquivos.

## Problemas comuns

- **`npm` bloqueado no PowerShell:** use `npm.cmd`.
- **Não atualiza:** confira se a `version` aumentou, se a Release/arquivos estão públicos e se o `owner`/`repo` do `package.json` estão certos.
- **Versões das ferramentas:** o `package.json` usa versões que eu conheço, mas não consegui instalar nem testar o build neste ambiente. Se o `npm.cmd install` ou o `dist` reclamar de versão, rode `npm.cmd outdated` e atualize `electron`, `electron-builder` e `electron-updater`.
- **Fonte offline:** o visual usa a fonte Fredoka, baixada da internet. Sem conexão, o programa usa uma fonte parecida do Windows.

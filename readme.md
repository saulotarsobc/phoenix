# Phoenix

Gerenciador Android via ADB para Windows. O Phoenix detecta aparelhos autorizados e coleta métricas diretamente do Android.

## Rodar

Use Node.js 24.18 ou mais recente no Windows.

```powershell
npm ci
npm run dev
```

Ative a depuração USB nas opções do desenvolvedor, conecte o aparelho e aceite a autorização de depuração na tela do Android. Em **Configurações**, selecione um aparelho quando houver mais de um conectado.

```powershell
npm run lint
npm run build
npm run dist
```

O instalador NSIS é gravado em `out/`. `npm run dist:dir` gera a versão descompactada nessa mesma pasta.

## Telas

- **Visão geral** acompanha CPU, RAM, espaço da partição de dados, bateria e processos.
- **Diagnóstico** verifica pressão de memória, espaço, carga, saúde da bateria e estado térmico reportado pelo Android.
- **Processos** mostra a atividade do sistema e permite encerrar apps instalados pelo usuário ativo.
- **Otimizações** ajusta as três escalas de animação do Android. Os perfis agrupam essas escalas.
- **Debloat** inventaria apps instalados e pacotes do sistema do usuário principal, inclusive apps fechados. Apps instalados pelo usuário podem ser desativados ou desinstalados. Os pacotes do sistema têm ações quando pertencem ao catálogo. A desinstalação usa `pm uninstall -k --user 0` para solicitar a preservação dos dados. Para voltar a usar um app instalado pelo usuário após desinstalá-lo, reinstale-o pela fonte original.
- **Histórico** salva medições locais por aparelho e compara duas capturas. Cada medição é uma amostra instantânea.
- **Configurações** seleciona o dispositivo, controla a frequência de coleta e restaura os estados salvos antes de alterações feitas pelo Phoenix.

Os registros de restauração e as capturas ficam em `android.json` na pasta de dados do Phoenix no Windows.

## ADB integrado

Ao abrir Debloat ou Processos, o Phoenix consulta os nomes localizados pelo PackageManager do Android. O leitor `resources/adb/win/labels.jar` roda via `app_process` em um arquivo temporário removido ao final da consulta. Os nomes ficam em memória por até cinco minutos por conexão. Se a consulta falhar, o Phoenix usa o catálogo local ou o identificador do pacote.

`npm run build` executa `npm run build:android` antes do TypeScript e do Vite. Use o segundo comando isoladamente para atualizar o leitor durante o desenvolvimento. Ele compara os hashes de `PackageLabels.java` e `labels.jar` com `backend/android/labels.sha256.json`. Se os arquivos conferirem, o build reutiliza o JAR sem precisar do JDK ou do SDK.

Para recompilar, configure um JDK com suporte a `--release 8` em `JAVA_HOME` ou no PATH e instale Android SDK Platform e Build-Tools. O script procura o SDK em `ANDROID_HOME`, `ANDROID_SDK_ROOT` ou `%LOCALAPPDATA%\Android\Sdk`, nessa ordem. Ao alterar o leitor, versione o Java, o JAR e o JSON juntos.

Usa o ADB 37.0.1 para Windows da [distribuição Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools). O executável, suas DLLs e os avisos de licença ficam em `resources/adb/win`. Na versão empacotada, esses arquivos ficam na pasta de recursos do Electron, fora do ASAR.

[Arquivo de origem da versão 37.0.1](https://dl.google.com/android/repository/platform-tools_r37.0.1-win.zip).

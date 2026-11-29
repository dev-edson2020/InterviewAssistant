# InterviewAssistant

## Autenticação e configuração pública

O Angular usa o Supabase Auth do projeto `interview-assistant`. Para desenvolvimento,
copie `public/auth-config.example.json` para `public/auth-config.local.json` e substitua
o marcador pela publishable key do projeto. O arquivo local é ignorado pelo Git.
Seu conteúdo é servido ao navegador e deve conter somente a URL do projeto e a
publishable key. Mantenha chaves privilegiadas fora dessa configuração.

Execute `npm start` e abra `http://localhost:4200`. O Supabase deve autorizar exatamente
`http://localhost:4200/auth/callback` para os testes de confirmação e recuperação.
Abra os links de e-mail no mesmo navegador que iniciou o fluxo PKCE.

Para conferir a tela inicial, abra `http://localhost:4200/` em uma janela anônima
com o servidor recém-iniciado. A página deve abrir em `/login`. Uma sessão válida
restaurada abre Minhas Preparações. Use **Sair** no cabeçalho para voltar ao login.
Se uma aba antiga continuar mostrando Minhas Preparações sem **Sair**, feche-a e
reabra o endereço exibido no terminal do servidor atual.

Na Vercel, o comando definido em `vercel.json` gera `public/auth-config.local.json`
antes do build Angular. Configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no
ambiente de produção. O arquivo gerado faz parte da saída estática e fica fora do
Git. A Vercel encaminha rotas Angular como `/auth/callback` ao aplicativo. Autorize
no Supabase o callback HTTPS exato para cada domínio aprovado.

Para validar a etapa de autenticação, use duas contas de teste com acesso aos e-mails.
Verifique confirmação, login, recarga, renovação, expiração, recuperação, redefinição,
logout e o bloqueio de links privados. Crie uma preparação com a primeira conta e
confirme que ela não aparece ao entrar com a segunda. Os dados de preparação desta
etapa permanecem em memória.

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Áudio local no Windows

O app envia apenas pedidos feitos no botão **Gerar áudio**. O agente usa Edge TTS pela internet e uma sessão individual
para processar a fila e armazenar o MP3 no bucket privado `interview-audios`. O texto da resposta é enviado ao serviço
Microsoft para síntese. No Windows x64 o instalador reutiliza `audio-agent/.venv`, instala `edge-tts` e não exige Kokoro,
FFmpeg ou modelos locais. O Python portátil, quando necessário, é verificado por SHA-256.

1. Tenha a configuração pública local do Supabase em `public/auth-config.local.json`.
2. Após a migration local ser revisada e aplicada ao ambiente apropriado com autorização, execute
   `./audio-agent/install.ps1` para instalar a dependência Edge no ambiente isolado existente.
   As dependências e arquivos antigos do Kokoro não são removidos.
3. Execute `./audio-agent/start-agent.ps1` e entre com a mesma conta usada no aplicativo. A senha é digitada no
   terminal e o token de renovação fica no Gerenciador de Credenciais do Windows quando disponível. Se precisar
   remover esse token, execute `./audio-agent/start-agent.ps1 -ForgetSession` e informe o e-mail. O agente precisa
   de internet para consultar a fila e enviar os MP3.

O agente consulta periodicamente as vozes brasileiras e publica um catálogo privado com amostras para a conta.
Abra **Configurações**, atualize a lista se necessário, ouça uma amostra e escolha a voz e a velocidade de geração.
A velocidade de reprodução é independente. A mudança vale para as próximas gerações e preserva os áudios existentes.
O padrão é `pt-BR-AntonioNeural` a 0,9×. Não há suporte offline. A biblioteca Edge TTS aceita texto simples;
ela não expõe pausas SSML arbitrárias, portanto as pausas dependem da pontuação e dos parágrafos do texto.

Uma resposta salva pode solicitar áudio no editor ou no player da lista. Cada pedido admite até 3.500 caracteres.
Se o agente estiver desligado, o pedido aguarda até ele voltar. O arquivo já gerado pode ser ouvido em outro
dispositivo com a mesma conta enquanto o computador estiver desligado. As URLs assinadas duram dez minutos.

Uma nova geração preserva versões anteriores no caminho
`usuário/preparação/resposta/tarefa/reserva/audio.mp3`. O identificador da reserva permite recuperar tarefas
interrompidas sem sobrescrever o upload posterior. A fila aceita até dez pedidos ativos por conta e três tentativas
por tarefa. Cada conta tem 350 reservas de até 2 MiB, num total de até 700 MiB.
Tentativas interrompidas também consomem reservas. O armazenamento e o tráfego de reprodução usam a franquia do projeto no Supabase.

Antes da publicação, valide a migration em ambiente isolado e teste com duas contas comuns. Na primeira, solicite
um áudio pelo celular com o agente desligado, reinicie o agente, confirme a chegada do MP3 e reproduza nos dois
dispositivos. Desligue novamente o agente e confirme a reprodução após novo login. Confira que a segunda conta
recebe acesso negado à fila, à vinculação e à emissão de URL assinada dos objetos da primeira. Simule a queda de rede
durante o envio e confirme que o pedido retoma sem criar duas tarefas ativas. A reprodução por URL já assinada
permanece válida até expirar, por isso use contas separadas para pedir uma nova URL durante o teste de isolamento.

## Servidor de desenvolvimento

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

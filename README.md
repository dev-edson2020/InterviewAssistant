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

Em uma futura publicação na Vercel, gere `public/auth-config.local.json` no ambiente de
build, antes do build Angular, a partir de `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`.
Verifique que o arquivo foi copiado para a saída estática e que o host serve o arquivo
JSON e encaminha rotas Angular como `/auth/callback` para o aplicativo. Autorize no
Supabase o callback HTTPS exato para cada domínio aprovado.

Para validar a etapa de autenticação, use duas contas de teste com acesso aos e-mails.
Verifique confirmação, login, recarga, renovação, expiração, recuperação, redefinição,
logout e o bloqueio de links privados. Crie uma preparação com a primeira conta e
confirme que ela não aparece ao entrar com a segunda. Os dados de preparação desta
etapa permanecem em memória.

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Development server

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

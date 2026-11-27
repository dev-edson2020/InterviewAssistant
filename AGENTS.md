# InterviewAssistant

## Estado do projeto

O InterviewAssistant é uma aplicação web em português do Brasil para organizar e praticar respostas de entrevistas por preparação.

- **Implementado.** Listagem e criação de preparações, seleção de respostas em cards, cadastro e edição de respostas e prévia visual do player. Os dados de demonstração e as alterações ficam em memória durante a execução da aplicação.
- **Planejado.** Persistência com Supabase, autenticação, isolamento por usuário e geração, armazenamento e reprodução de áudio. Implemente cada etapa somente quando solicitada e autorizada.
- **Ainda inexistente.** O projeto não contém backend, cliente Supabase, autenticação, migrations, políticas RLS ou buckets. Também não contém persistência no navegador, geração de voz, arquivos de áudio associados às respostas ou reprodução funcional. O manifesto web está presente, sem service worker ou suporte offline implementado.

## Arquitetura e tecnologias

A aplicação é uma SPA Angular inicializada por `bootstrapApplication` em `src/main.ts`. O componente raiz em `src/app` reúne o cabeçalho compartilhado e o `RouterOutlet`. As telas são componentes standalone carregados sob demanda.

- `src/app/preparations`, `src/app/responses` e `src/app/response-editor` contêm as telas de preparações, lista de respostas e editor.
- `src/app/core` contém os modelos, os dados de demonstração e o `InterviewDataService`.
- `src/app/shared` contém o cabeçalho e a prévia do player.
- `src/styles` e `src/styles.scss` contêm os tokens, mixins e estilos compartilhados. `public` contém o manifesto e os recursos visuais.

Versões registradas na auditoria do lockfile:

| Tecnologia | Versão |
| --- | --- |
| Angular, Angular CLI e `@angular/build` | 22.3.0 |
| TypeScript | 6.0.3, alvo ES2022 |
| RxJS e tslib | 7.8.2 e 2.9.1 |
| Sass | 1.108.2, dependência transitiva |
| Vitest e jsdom | 5.1.2 e 31.0.1 |
| Prettier | 3.10.1 |
| npm | 11.17.0, declarado em `packageManager` |

| Rota | Componente e comportamento |
| --- | --- |
| `/` | `Preparations` lista coleções, conta respostas e permite criar uma preparação. |
| `/preparations/:preparationId/responses` | `ResponseList` lista e seleciona respostas, oferece acesso ao editor e passa a seleção à prévia do player. |
| `/preparations/:preparationId/responses/new` | `ResponseEditor` cadastra uma resposta para a preparação. |
| `/preparations/:preparationId/responses/:responseId/edit` | `ResponseEditor` carrega e edita a resposta quando ela existe. |
| `**` | Redireciona caminhos desconhecidos para `/`. |

O `InterviewDataService` inicializa as coleções com dados de demonstração, mantém o estado compartilhado em Angular Signals e centraliza consultas, contagens, criação de preparações e salvamento de respostas. Nas telas, use signals para estado local e `computed` para valores derivados. Preserve o padrão de formulários com `FormsModule` e `ngModel` nos fluxos existentes, incluindo validação de título e resposta e a categoria padrão `Geral`.

## Interface e preservação de comportamento

- Consulte obrigatoriamente o [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) antes de alterar a interface. Preserve a identidade visual e solicite autorização para mudá-la.
- Trabalhe com prioridade mobile-first. Use os breakpoints de 48 e 64 rem do design system, preserve alvos de toque de pelo menos 48 × 48 px e considere áreas seguras, teclado virtual, textos longos e movimento reduzido.
- Em HTML, use elementos semânticos, rótulos acessíveis e foco visível. Preserve navegação por teclado, mensagens de validação e estados vazios.
- Em SCSS, reutilize tokens, mixins e estilos compartilhados. Prefira propriedades lógicas e evite duplicar valores de cor e espaçamento.
- Em TypeScript, reutilize os modelos e serviços existentes, mantenha o estado derivado em `computed` e preserve os contratos usados pelas telas. Introduza componentes, serviços ou abstrações somente quando houver uma responsabilidade distinta.
- Preserve as rotas, validações e fluxos de criação, seleção e edição que a tarefa não solicitar alterar. Mantenha a prévia de áudio identificada como tal enquanto a reprodução estiver indisponível.

## Supabase planejado

- Defina o tratamento dos dados de demonstração e a transição do estado em memória antes de implementar persistência. Mantenha o acesso a dados centralizado no serviço da aplicação.
- Exija uma sessão autenticada para acessar dados pessoais. Vincule preparações e respostas ao usuário autenticado e valide a relação de propriedade entre cada resposta e sua preparação.
- Habilite RLS nas tabelas expostas pela API e aplique políticas de leitura, criação, edição e exclusão por proprietário. Para alterações, valide a propriedade do registro existente e dos dados gravados. Verifique o isolamento com dois usuários distintos e com uma sessão ausente.
- Use buckets privados e políticas de Storage que restrinjam leitura e escrita ao proprietário. Para reprodução, conceda acesso temporário por URL assinada após verificar a autorização. Mantenha chaves privilegiadas e credenciais de provedores exclusivamente no backend.
- Versione as alterações de esquema e de políticas em migrations. Solicite autorização antes de criar ou aplicar migrations e antes de operar em ambientes externos.

## Áudio planejado

- Encaminhe pedidos de geração a um backend seguro. O backend deve autenticar o usuário, verificar a propriedade da resposta, validar o texto e chamar o provedor de síntese com credenciais mantidas no servidor. Nenhum provedor está definido no projeto.
- Gere narração em português do Brasil com voz masculina brasileira, velocidade lenta e pausas naturais entre frases e tópicos. Valide o resultado por escuta antes de considerar o perfil de voz pronto.
- Armazene os arquivos em Storage privado e associe a resposta à chave do objeto e aos metadados necessários. Exiba a disponibilidade com base em uma associação válida. O campo atual `audioAvailable` pertence à prévia de demonstração.
- Habilite reprodução e repetição quando houver uma fonte autorizada. Derive duração, progresso e estado de reprodução da mídia, e trate falhas de carregamento ou expiração de acesso.
- Na substituição, mantenha o áudio anterior disponível até concluir o armazenamento da nova versão e atualizar a associação. Trate falhas e novas tentativas de forma consistente. Exija autorização para operações de exclusão executadas durante a implementação ou manutenção.

## Escopo e validação

- Examine primeiro os arquivos diretamente envolvidos. Prefira alterações pontuais a reescritas e mantenha refatorações fora da tarefa quando forem alheias ao objetivo.
- Trabalhe somente na etapa solicitada. Aguarde autorização para avançar. Solicite autorização antes de instalar, remover ou atualizar dependências, substituir tecnologias ou bibliotecas, executar migrações ou exclusões, ou realizar operações externas.
- Identifique riscos antes de alterar estruturas, rotas, modelos ou contratos. Ao concluir, informe os arquivos modificados, o motivo de cada mudança e as limitações da validação.
- Em implementações autorizadas, valide os fluxos afetados de navegação, criação e edição, incluindo IDs inválidos, listas vazias e o viewport móvel quando aplicável. Use os testes do projeto com Vitest e jsdom e verifique a interface no navegador quando a tarefa permitir.
- Em futuras integrações, valide autenticação, isolamento entre usuários, acesso ao Storage privado e falhas de geração, reprodução e substituição de áudio. Para validação de interface ou mídia, complemente testes automatizados com verificação manual.
- Registre somente resultados reais e informe verificações que ficaram sem execução. Considere que o teste atual do componente raiz ainda procura o título do template original.

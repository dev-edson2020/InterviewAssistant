import { ICON_ASSETS } from './icon-assets';

export interface CardIcon { id: string; label: string; asset: string; }
export interface CardIconCategory { label: string; icons: readonly CardIcon[]; }

const group = (label: string, items: readonly (readonly [string, string, string])[]): CardIconCategory => ({
  label, icons: items.map(([id, name, asset]) => ({ id, label: name, asset })),
});

export const CARD_ICON_CATEGORIES: readonly CardIconCategory[] = [
  group('Linguagens', [
    ['java', 'Java', 'dev/java'], ['csharp', 'C#', 'dev/csharp'], ['javascript', 'JavaScript', 'dev/javascript'],
    ['typescript', 'TypeScript', 'dev/typescript'], ['python', 'Python', 'dev/python'], ['sql', 'SQL', 'lucide/database'],
    ['html', 'HTML', 'dev/html5'], ['css', 'CSS', 'dev/css3'],
  ]),
  group('Backend e frameworks', [
    ['spring', 'Spring', 'dev/spring'], ['spring-boot', 'Spring Boot', 'dev/spring'], ['dotnet', '.NET', 'dev/dot-net'],
    ['aspnet-core', 'ASP.NET Core', 'dev/dotnetcore'], ['blazor', 'Blazor', 'dev/blazor'], ['nodejs', 'Node.js', 'dev/nodejs'],
    ['express', 'Express', 'dev/express'], ['maven', 'Maven', 'dev/maven'], ['gradle', 'Gradle', 'dev/gradle'],
  ]),
  group('Frontend', [
    ['angular', 'Angular', 'dev/angular'], ['react', 'React', 'dev/react'], ['vue', 'Vue.js', 'dev/vuejs'],
    ['bootstrap', 'Bootstrap', 'dev/bootstrap'], ['tailwind', 'Tailwind CSS', 'dev/tailwindcss'], ['mudblazor', 'MudBlazor', 'lucide/layers-2'],
  ]),
  group('Banco de dados', [
    ['postgresql', 'PostgreSQL', 'dev/postgresql'], ['oracle', 'Oracle', 'dev/oracle'], ['sql-server', 'SQL Server', 'dev/microsoftsqlserver'],
    ['mysql', 'MySQL', 'dev/mysql'], ['mongodb', 'MongoDB', 'dev/mongodb'], ['redis', 'Redis', 'dev/redis'],
    ['sqlite', 'SQLite', 'dev/sqlite'], ['supabase', 'Supabase', 'dev/supabase'], ['database', 'Banco de dados', 'lucide/database'],
  ]),
  group('DevOps e Cloud', [
    ['docker', 'Docker', 'dev/docker'], ['kubernetes', 'Kubernetes', 'dev/kubernetes'], ['git', 'Git', 'dev/git'],
    ['github', 'GitHub', 'dev/github'], ['gitlab', 'GitLab', 'dev/gitlab'], ['azure', 'Azure', 'dev/azure'],
    ['azure-devops', 'Azure DevOps', 'dev/azuredevops'], ['aws', 'AWS', 'dev/amazonwebservices'], ['google-cloud', 'Google Cloud', 'dev/googlecloud'],
    ['vercel', 'Vercel', 'dev/vercel'], ['linux', 'Linux', 'dev/linux'], ['jenkins', 'Jenkins', 'dev/jenkins'],
  ]),
  group('Integrações e segurança', [
    ['api', 'APIs REST', 'lucide/network'], ['rabbitmq', 'RabbitMQ', 'dev/rabbitmq'], ['kafka', 'Kafka', 'dev/apachekafka'],
    ['keycloak', 'Keycloak', 'lucide/key-round'], ['oauth', 'OAuth', 'dev/oauth'], ['jwt', 'JWT', 'dev/jwt'],
    ['authentication', 'Autenticação', 'lucide/shield-check'], ['microservices', 'Microsserviços', 'lucide/boxes'], ['websocket', 'WebSocket', 'lucide/radio'],
  ]),
  group('Inteligência Artificial', [
    ['openai', 'OpenAI', 'lucide/brain-circuit'], ['chatgpt', 'ChatGPT', 'lucide/message-square-text'],
    ['langchain', 'LangChain', 'lucide/workflow'], ['langgraph', 'LangGraph', 'lucide/git-branch'], ['hugging-face', 'Hugging Face', 'dev/huggingface'],
    ['generative-ai', 'IA generativa', 'lucide/sparkles'], ['rag', 'RAG', 'lucide/scan-search'], ['llm', 'LLM', 'lucide/cpu'],
    ['ai-agents', 'Agentes de IA', 'lucide/bot'], ['embeddings', 'Embeddings', 'lucide/circuit-board'], ['vector-database', 'Banco vetorial', 'lucide/database'],
  ]),
  group('Entrevistas e assuntos gerais', [
    ['profile', 'Apresentação profissional', 'lucide/user-round'], ['briefcase', 'Experiência', 'lucide/briefcase-business'],
    ['projects', 'Projetos', 'lucide/folder-kanban'], ['education', 'Formação', 'lucide/graduation-cap'], ['layers', 'Arquitetura', 'lucide/layers-2'],
    ['best-practices', 'Boas práticas', 'lucide/list-checks'], ['solid', 'SOLID', 'lucide/boxes'], ['clean-code', 'Clean Code', 'lucide/code-xml'],
    ['testing', 'Testes', 'lucide/test-tubes'], ['debugging', 'Debugging', 'lucide/bug'], ['technical-challenges', 'Desafios técnicos', 'lucide/trophy'],
    ['team', 'Equipe', 'lucide/users-round'], ['agile', 'Metodologias ágeis', 'lucide/workflow'], ['scrum', 'Scrum', 'lucide/kanban'],
    ['communication', 'Comunicação', 'lucide/messages-square'], ['leadership', 'Liderança', 'lucide/megaphone'],
    ['code', 'Código', 'lucide/code-xml'], ['sparkles', 'Geral', 'lucide/sparkles'], ['combined', 'Full stack', 'lucide/layers-2'],
  ]),
];

export const CARD_ICONS = CARD_ICON_CATEGORIES.flatMap(category => category.icons);
const byId = new Map(CARD_ICONS.map(icon => [icon.id, icon]));
const legacyAliases: Readonly<Record<string, string>> = {
  'about-me': 'profile', experience: 'briefcase', 'rest-apis': 'api', teamwork: 'team',
};

export function cardIcon(id: string): CardIcon | undefined { return byId.get(id) ?? byId.get(legacyAliases[id]); }
export function cardIconUrl(id: string): string { return ICON_ASSETS[cardIcon(id)?.asset ?? 'lucide/sparkles']; }

import { Preparation } from '../models/preparation.model';
import { ResponseCard } from '../models/response-card.model';

export const DEMO_PREPARATIONS: Preparation[] = [
  {
    id: 'java-spring-boot',
    title: 'Java + Spring Boot',
    summary: 'Back-end e APIs',
    icon: 'java',
    topics: ['java', 'spring', 'api', 'database', 'docker', 'general'],
  },
  {
    id: 'csharp-dotnet',
    title: 'C# + .NET',
    summary: 'Back-end Microsoft',
    icon: 'dotnet',
    topics: ['dotnet', 'api', 'database', 'docker', 'general'],
  },
  {
    id: 'angular',
    title: 'Angular',
    summary: 'Front-end e interfaces',
    icon: 'angular',
    topics: ['angular', 'api', 'general'],
  },
  {
    id: 'java-spring-angular',
    title: 'Java + Spring Boot + Angular',
    summary: 'Preparação full stack',
    icon: 'combined',
    topics: ['java', 'spring', 'angular', 'api', 'database', 'docker', 'general'],
  },
  {
    id: 'dotnet-angular',
    title: 'C# + .NET + Angular',
    summary: 'Preparação full stack',
    icon: 'combined',
    topics: ['dotnet', 'angular', 'api', 'database', 'docker', 'general'],
  },
];

export const DEMO_RESPONSES: ResponseCard[] = [
  {
    id: 'about-me',
    title: 'Sobre mim',
    category: 'Apresentação',
    answer:
      'Sou formado em Análise e Desenvolvimento de Sistemas e trabalho com desenvolvimento de software. Tenho experiência com Java, Spring Boot, Angular, C#, .NET e bancos de dados. Gosto de entender o problema, colocar a mão no código e buscar uma solução que funcione bem.',
    icon: 'profile',
    audioAvailable: true,
  },
  {
    id: 'experience',
    title: 'Experiência profissional',
    category: 'Trajetória',
    answer:
      'Já trabalhei em empresas e projetos diferentes. Na ITIX, trabalhei com Java, Spring Boot e Angular. Na Engineering, participei de um projeto para a Volvo, com foco em Angular e integração com APIs. Também trabalhei com C# e .NET em projetos para a Unimed e a Ouro Safra.',
    icon: 'briefcase',
    audioAvailable: true,
  },
  {
    id: 'projects',
    title: 'Projetos desenvolvidos',
    category: 'Trajetória',
    answer:
      'Na ITIX, trabalhei em aplicações SaaS e tive contato com Docker, PostgreSQL, RabbitMQ, Keycloak e Flyway. Na Engineering, participei da modernização de um sistema da Volvo. Na Ouro Safra, trabalhei em um sistema de pesagem e classificação de caminhões, integrado a balanças, sensores, cancelas e ao ERP.',
    icon: 'projects',
    audioAvailable: false,
  },
  {
    id: 'java',
    title: 'Java e orientação a objetos',
    category: 'Java',
    answer:
      'Trabalhei com Java na ITIX e na Engineering, usando Spring Boot. A orientação a objetos ajuda a organizar o código em classes com responsabilidades claras. No dia a dia, isso facilita a manutenção, os testes e a evolução das funcionalidades.',
    icon: 'code',
    audioAvailable: true,
  },
  {
    id: 'spring-boot',
    title: 'Spring Boot',
    category: 'Java',
    answer:
      'Usei Spring Boot na ITIX, no desenvolvimento e na manutenção de aplicações SaaS. Ele era usado no back-end para organizar os serviços e disponibilizar APIs para o sistema. Também tive contato com Java e Spring Boot no projeto da Volvo, na Engineering.',
    icon: 'layers',
    audioAvailable: false,
  },
  {
    id: 'dotnet',
    title: 'C# e .NET',
    category: 'C# e .NET',
    answer:
      'Trabalhei com C# e .NET em projetos para a Unimed e a Ouro Safra. Na Unimed, atuei em aplicações e portais com Angular e Oracle. Na Ouro Safra, usei C# e .NET 9 em um sistema agroindustrial de pesagem e classificação de caminhões.',
    icon: 'code',
    audioAvailable: true,
  },
  {
    id: 'rest-apis',
    title: 'APIs REST',
    category: 'Arquitetura',
    answer:
      'Trabalhei com APIs REST tanto no back-end quanto na integração com o Angular. A tela envia uma requisição, a API recebe os dados, executa as regras necessárias e devolve uma resposta, normalmente em JSON. Também trabalhei com manutenção e integração desses serviços.',
    icon: 'api',
    audioAvailable: true,
  },
  {
    id: 'postgresql',
    title: 'PostgreSQL',
    category: 'Dados',
    answer:
      'Usei PostgreSQL na ITIX, inclusive com Docker para subir o banco no ambiente de desenvolvimento e Flyway para controlar as migrações. Também trabalhei com bancos relacionais em outros projetos, fazendo consultas e analisando dados durante a manutenção dos sistemas.',
    icon: 'database',
    audioAvailable: false,
  },
  {
    id: 'docker',
    title: 'Docker',
    category: 'Infraestrutura',
    answer:
      'Na ITIX, usei Docker para executar o PostgreSQL em um container no ambiente de desenvolvimento. Assim, o banco ficava disponível para a aplicação sem precisar instalar o PostgreSQL diretamente na máquina.',
    icon: 'docker',
    audioAvailable: true,
  },
  {
    id: 'angular',
    title: 'Angular e componentes',
    category: 'Front-end',
    answer:
      'Trabalhei com Angular na ITIX e na Engineering. Na Engineering, no projeto da Volvo, desenvolvi e ajustei telas e funcionalidades que consumiam APIs REST. No Angular, os componentes cuidam das partes da tela e os serviços concentram funções compartilhadas e a comunicação com o back-end.',
    icon: 'layers',
    audioAvailable: true,
  },
  {
    id: 'technical-challenges',
    title: 'Desafios técnicos',
    category: 'Colaboração',
    answer:
      'Um desafio que encontrei foi trabalhar em um sistema da Ouro Safra integrado a equipamentos como balanças, sensores, cancelas e leitores de TAG. Era importante que a identificação do caminhão, a pesagem e a liberação acontecessem na ordem correta. Eu analisava o fluxo do sistema e as integrações para localizar e corrigir problemas.',
    icon: 'sparkles',
    audioAvailable: false,
  },
  {
    id: 'teamwork',
    title: 'Experiências com equipes',
    category: 'Colaboração',
    answer:
      'Nos projetos em que participei, trabalhei junto com outras pessoas de desenvolvimento e áreas do cliente. Procuro entender o que precisa ser feito, conversar quando tenho alguma dúvida e acompanhar as tarefas até a entrega. Também utilizava Pull Requests para revisar e acompanhar as alterações.',
    icon: 'team',
    audioAvailable: true,
  },
];

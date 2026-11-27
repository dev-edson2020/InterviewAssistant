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
      'Sou uma pessoa desenvolvedora de software com experiência em criar soluções claras e confiáveis. Gosto de aprender, colaborar com o time e transformar necessidades em entregas úteis.',
    icon: 'profile',
    audioAvailable: true,
  },
  {
    id: 'experience',
    title: 'Experiência profissional',
    category: 'Trajetória',
    answer:
      'Na minha trajetória, trabalhei em produtos e equipes com diferentes desafios. Procuro entender o contexto, dividir o trabalho em etapas e manter a comunicação próxima durante a entrega.',
    icon: 'briefcase',
    audioAvailable: true,
  },
  {
    id: 'projects',
    title: 'Projetos desenvolvidos',
    category: 'Trajetória',
    answer:
      'Nos projetos em que participei, contribui desde a compreensão do problema até a implementação e manutenção. Tenho atenção à qualidade do código, à experiência de uso e à evolução contínua.',
    icon: 'projects',
    audioAvailable: false,
  },
  {
    id: 'java',
    title: 'Java e orientação a objetos',
    category: 'Java',
    answer:
      'Uso Java para desenvolver aplicações organizadas em responsabilidades claras. Conceitos de orientação a objetos ajudam a manter o código coeso, facilitar testes e permitir evolução segura.',
    icon: 'code',
    audioAvailable: true,
  },
  {
    id: 'spring-boot',
    title: 'Spring Boot',
    category: 'Java',
    answer:
      'Com Spring Boot, estruturo serviços e APIs aproveitando a configuração automática do framework. Organizo a aplicação em camadas e mantenho regras de negócio separadas da infraestrutura.',
    icon: 'layers',
    audioAvailable: false,
  },
  {
    id: 'dotnet',
    title: 'C# e .NET',
    category: 'C# e .NET',
    answer:
      'Em C# e .NET, valorizo a tipagem, a organização em serviços e a clareza das dependências. A plataforma oferece recursos sólidos para construir aplicações e APIs que podem ser testadas e mantidas.',
    icon: 'code',
    audioAvailable: true,
  },
  {
    id: 'rest-apis',
    title: 'APIs REST',
    category: 'Arquitetura',
    answer:
      'Ao desenhar uma API REST, mantenho recursos e métodos HTTP consistentes, valido entradas e retorno códigos de status adequados. Também considero documentação, segurança e compatibilidade.',
    icon: 'api',
    audioAvailable: true,
  },
  {
    id: 'postgresql',
    title: 'PostgreSQL',
    category: 'Dados',
    answer:
      'Uso PostgreSQL para persistir dados relacionais com integridade e consultas bem estruturadas. Analiso índices e planos de execução quando preciso melhorar o desempenho.',
    icon: 'database',
    audioAvailable: false,
  },
  {
    id: 'docker',
    title: 'Docker',
    category: 'Infraestrutura',
    answer:
      'Docker ajuda a padronizar ambientes de desenvolvimento e execução. Gosto de manter imagens enxutas e configurações explícitas para reduzir diferenças entre ambientes.',
    icon: 'docker',
    audioAvailable: true,
  },
  {
    id: 'angular',
    title: 'Angular e componentes',
    category: 'Front-end',
    answer:
      'Em Angular, organizo a interface em componentes com responsabilidades bem definidas. Isso facilita a reutilização, a manutenção e a construção de fluxos acessíveis.',
    icon: 'layers',
    audioAvailable: true,
  },
  {
    id: 'technical-challenges',
    title: 'Desafios técnicos',
    category: 'Colaboração',
    answer:
      'Quando encontro um desafio técnico, começo esclarecendo o problema e suas restrições. Depois comparo alternativas, valido a solução em partes e compartilho decisões com o time.',
    icon: 'sparkles',
    audioAvailable: false,
  },
  {
    id: 'teamwork',
    title: 'Experiências com equipes',
    category: 'Colaboração',
    answer:
      'Trabalho bem em equipes que compartilham contexto e feedback com respeito. Procuro ouvir diferentes perspectivas e contribuir para que as decisões e prioridades fiquem claras.',
    icon: 'team',
    audioAvailable: true,
  },
];

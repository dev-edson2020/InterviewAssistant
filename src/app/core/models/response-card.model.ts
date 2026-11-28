export type ResponseIcon =
  | 'profile'
  | 'briefcase'
  | 'projects'
  | 'code'
  | 'api'
  | 'database'
  | 'docker'
  | 'layers'
  | 'team'
  | 'sparkles' | 'angular' | 'spring-boot' | 'dotnet' | 'postgresql' | 'react' | 'typescript' | 'javascript' | 'git';

export interface ResponseCard {
  id: string;
  title: string;
  category: string;
  answer: string;
  icon: ResponseIcon;
  audioAvailable: boolean;
  color?: string | null;
  sort_order?: number | null;
}

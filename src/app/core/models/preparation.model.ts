export type PreparationIcon = 'java' | 'dotnet' | 'angular' | 'combined' | 'spring-boot' | 'docker' | 'postgresql' | 'react' | 'typescript' | 'javascript' | 'git' | 'projects';

export interface Preparation {
  id: string;
  title: string;
  summary: string;
  icon: PreparationIcon;
  topics: string[];
  color?: string | null;
  sort_order?: number | null;
}

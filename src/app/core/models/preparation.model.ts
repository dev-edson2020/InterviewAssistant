export type PreparationIcon = 'java' | 'dotnet' | 'angular' | 'combined';

export interface Preparation {
  id: string;
  title: string;
  summary: string;
  icon: PreparationIcon;
  topics: string[];
}

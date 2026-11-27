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
  | 'sparkles';

export interface ResponseCard {
  id: string;
  title: string;
  category: string;
  answer: string;
  icon: ResponseIcon;
  audioAvailable: boolean;
}

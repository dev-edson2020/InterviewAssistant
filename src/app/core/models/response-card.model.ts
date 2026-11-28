export type ResponseIcon = string;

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

export type PreparationIcon = string;

export interface Preparation {
  id: string;
  title: string;
  summary: string;
  icon: PreparationIcon;
  topics: string[];
  color?: string | null;
  sort_order?: number | null;
}

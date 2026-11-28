// SVGs from Simple Icons (CC0); names remain identifiers stored in the database.
export const TECHNOLOGY_ICONS: Record<string, string> = {
  angular: 'angular', 'spring-boot': 'springboot', dotnet: 'dotnet', docker: 'docker',
  postgresql: 'postgresql', react: 'react', typescript: 'typescript', javascript: 'javascript', git: 'git',
};
export const TECHNOLOGY_OPTIONS = [
  { id: 'angular', label: 'Angular' }, { id: 'spring-boot', label: 'Spring Boot' },
  { id: 'dotnet', label: '.NET' }, { id: 'docker', label: 'Docker' },
  { id: 'postgresql', label: 'PostgreSQL' }, { id: 'react', label: 'React' },
  { id: 'typescript', label: 'TypeScript' }, { id: 'javascript', label: 'JavaScript' }, { id: 'git', label: 'Git' },
] as const;

export function technologyIcon(id: string): string | null {
  const name = TECHNOLOGY_ICONS[id];
  return name ? `assets/technology/${name}.svg` : null;
}

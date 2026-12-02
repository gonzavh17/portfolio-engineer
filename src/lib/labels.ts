export const CATEGORY: Record<string, string> = {
  'ai-infrastructure': 'AI infrastructure',
  'developer-tooling': 'Developer tooling',
  'ai-research': 'AI research',
  web: 'Web',
  hardware: 'Hardware',
  other: 'Other',
};
export const DISCIPLINE: Record<string, string> = {
  'rf-mesh': 'RF / Mesh',
  'mobile-os': 'Mobile OS',
  embedded: 'Embedded',
  electronics: 'Electronics',
  infrastructure: 'Infrastructure',
  sdr: 'Radio (SDR)',
  computing: 'Computing',
};
export const STATUS: Record<string, string> = {
  active: 'Active', maintained: 'Maintained', experimental: 'Experimental', archived: 'Archived',
  planned: 'Planned', 'in-progress': 'In progress', paused: 'Paused', completed: 'Completed', abandoned: 'Abandoned',
  current: 'Current',
};
export const fmtDate = (d?: Date) => (d ? d.toISOString().slice(0, 10) : '—');
export const BUILD_DATE = new Date().toISOString().slice(0, 10);

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { profile } from '../data/profile';

export type CvLang = 'en' | 'es';
export const CV_LABEL: Record<CvLang, { short: string; long: string }> = {
  en: { short: 'EN', long: 'English' },
  es: { short: 'ES', long: 'Español' },
};
// Resolved from the project root: import.meta.url points into the bundle at build time.
const publicDir = join(process.cwd(), 'public');

// Only the languages whose PDF is actually present at build time.
export function availableCv(): { lang: CvLang; href: string }[] {
  return (Object.entries(profile.cv) as [CvLang, string | null][])
    .filter(([, href]) => href && existsSync(join(publicDir, href as string)))
    .map(([lang, href]) => ({ lang, href: href as string }));
}

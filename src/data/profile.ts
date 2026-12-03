// Site-wide profile. A value set to null is simply not rendered: no placeholder or invented
// link ever ships. Fill these in when they are provided (PRODUCT.md, "OPEN").
export const profile = {
  name: 'Gonzalo Asis',
  siteName: 'Engineering Lab',
  profileLine: 'Software Developer & Systems Engineering Student',
  intro:
    'I build software for industrial systems as a Full Stack developer at TREND Ingeniería, and I study Systems Engineering. I want to understand how complex systems work, from electronics and signals to networks and software.',
  about: [
    'I am a Full Stack developer at TREND Ingeniería, where I work on industrial software: measurement, data acquisition and process digitalization. I also study Systems Engineering.',
    'Outside work I build open-source tools for AI agents, and I am starting a lab notebook of hands-on experiments in radio, networks, mobile operating systems and infrastructure.',
    'I am interested in complex systems, electronics, computing, motorsport and aerospace engineering.',
  ],
  // Facts from the owner's CV (public). Rendered as the About page's spec table.
  facts: [
    ['Role', 'Full Stack Developer · TREND Ingeniería'],
    ['Studies', 'Systems Engineering · UTN (in progress)'],
    ['Based in', 'Buenos Aires, Argentina'],
    ['Languages', 'Spanish (native) · English (technical)'],
  ] as [string, string][],
  links: {
    github: 'https://github.com/gonzavh17' as string | null,
    linkedin: 'https://www.linkedin.com/in/gonzaloasis/' as string | null,
    email: null as string | null,
  },
  // CV per language. A language is offered only when its PDF exists in public/ (see lib/cv.ts),
  // so dropping the file in is all it takes. Short links: /cv (English) and /cv/es.
  cv: {
    en: '/files/gonzalo-asis-cv-en.pdf',
    es: '/files/gonzalo-asis-cv-es.pdf',
  },
  portrait: null as null | { src: string; alt: string },
};

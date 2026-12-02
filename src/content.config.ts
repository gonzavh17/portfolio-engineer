import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

// Every optional field is optional on purpose: a field that is not provided is not rendered.
// Nothing here may be filled in by guesswork (see PRODUCT.md, "Evidence on hand").

const projects = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/projects' }),
  schema: z.object({
    id: z.string().regex(/^PRJ-[A-Z0-9]+$/),
    title: z.string(),
    summary: z.string(),
    category: z.enum(['ai-infrastructure', 'developer-tooling', 'ai-research', 'web', 'hardware', 'other']),
    status: z.enum(['active', 'maintained', 'experimental', 'archived']).optional(),
    openSource: z.boolean().optional(),
    started: z.coerce.date().optional(),
    role: z.string().optional(),
    problem: z.string().optional(),
    stack: z.array(z.string()).optional(),
    repo: z.url().optional(),
    demo: z.url().optional(),
    license: z.string().optional(),
    featured: z.boolean().default(false),
    order: z.number().default(99),
    sketch: z.enum(['kortex', 'wds', 'rieux']).optional(),
  }),
});

const lab = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/lab' }),
  schema: z.object({
    id: z.string().regex(/^LAB-\d{3}$/),
    title: z.string(),
    date: z.coerce.date().optional(),
    updated: z.coerce.date().optional(),
    discipline: z.enum(['rf-mesh', 'mobile-os', 'embedded', 'electronics', 'infrastructure', 'sdr', 'computing']),
    status: z.enum(['planned', 'in-progress', 'paused', 'completed', 'abandoned']),
    objective: z.string().optional(),
    components: z.array(z.object({ part: z.string(), qty: z.number().optional(), note: z.string().optional() })).optional(),
    results: z.string().optional(),
    problems: z.array(z.string()).optional(),
    learnings: z.array(z.string()).optional(),
    next: z.array(z.string()).optional(),
  }),
});

const experience = defineCollection({
  loader: file('./src/data/experience.json'),
  schema: z.object({
    company: z.string(),
    role: z.string(),
    current: z.boolean().default(false),
    start: z.coerce.date().optional(),
    end: z.coerce.date().optional(),
    summary: z.string(),
    areas: z.array(z.string()),
    stack: z.array(z.string()),
    // Professional projects render only when the owner has approved their public wording.
    projects: z.array(z.object({ code: z.string(), title: z.string(), summary: z.string(), publicApproved: z.boolean() })).default([]),
  }),
});

export const collections = { projects, lab, experience };

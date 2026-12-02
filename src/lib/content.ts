import { getCollection } from 'astro:content';

export async function getProjects() {
  return (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}
// Newest first by ID: IDs are assigned in order, dates may be missing for planned entries.
export async function getLab() {
  return (await getCollection('lab')).sort((a, b) => b.data.id.localeCompare(a.data.id));
}
export async function getExperience() {
  return await getCollection('experience');
}

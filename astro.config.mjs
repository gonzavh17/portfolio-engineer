// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import process from 'node:process';

// The production domain is not decided yet (OPEN in PRODUCT.md). Set SITE_URL when it is,
// so canonical URLs can be generated; nothing in the site depends on it today.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  integrations: [mdx()],
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'auto' },
});

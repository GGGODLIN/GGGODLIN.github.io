import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { validateTldr } from './data/editorial-rules';
import { canonicalTagRegistry } from './data/tag-registry';

const canonicalTag = z.string().superRefine((value, context) => {
  try {
    canonicalTagRegistry.validateCanonicalId(value);
  } catch (error: unknown) {
    context.addIssue({
      code: 'custom',
      message: error instanceof Error ? error.message : 'Invalid canonical tag',
    });
  }
});

const editorialTldr = z.string().superRefine((value, context) => {
  for (const violation of validateTldr(value)) {
    context.addIssue({
      code: 'custom',
      message: `${violation.rule}: ${violation.message}`,
    });
  }
});

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    tldr: editorialTldr.optional(),
    pubDate: z.coerce.date(),
    tags: z.array(canonicalTag).default([]),
  }),
});

export const collections = { blog };

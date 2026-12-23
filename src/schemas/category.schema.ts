import { z } from 'zod';

export const attributeDefinitionSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  label: z.string().min(1),
  type: z.enum(['text', 'select', 'tags', 'number']),
  options: z.array(z.string()).optional(),
  priority: z.number().int().min(1).default(5),
});

export const recommendedShotSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  label: z.string().min(1),
  reason: z.string().min(1),
});

export const categorySchemaRecord = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  display_name: z.string().min(1),
  attribute_definitions: z.array(attributeDefinitionSchema),
  recommended_shots: z.array(recommendedShotSchema),
  version: z.number().int().min(1).default(1),
});

export type AttributeDefinition = z.infer<typeof attributeDefinitionSchema>;
export type RecommendedShot = z.infer<typeof recommendedShotSchema>;
export type CategorySchema = z.infer<typeof categorySchemaRecord>;

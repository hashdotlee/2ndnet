import { z } from 'zod';
import { recommendedShotSchema } from './category.schema';

export const queueStatusSchema = z.enum(['queued', 'processing', 'ready', 'failed']);
export const saleStatusSchema = z.enum(['available', 'reserved', 'sold']);

export const productImageSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  url: z.string().url(),
  shot_id: z.string().optional(),
});

export const productAttributeValueSchema = z.union([
  z.string(),
  z.number(),
  z.array(z.string()),
]);

export const productAnalysisResultSchema = z.object({
  category_slug: z.string().regex(/^[a-z0-9-]+$/),
  category_display_name: z.string().min(1),
  title: z.string().min(1),
  brand: z.string().default('Không rõ'),
  condition_percent: z.number().int().min(0).max(100),
  condition_notes: z.string().default(''),
  attributes: z.record(z.string(), productAttributeValueSchema),
  missing_shots: z.array(recommendedShotSchema).default([]),
  suggested_price_min: z.number().int().nonnegative(),
  suggested_price_max: z.number().int().nonnegative(),
  ai_caption: z.string().min(1),
});

export type QueueStatus = z.infer<typeof queueStatusSchema>;
export type SaleStatus = z.infer<typeof saleStatusSchema>;
export type ProductImage = z.infer<typeof productImageSchema>;
export type ProductAnalysisResult = z.infer<typeof productAnalysisResultSchema>;

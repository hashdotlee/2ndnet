import { z } from 'zod';
import { recommendedShotSchema } from './category.schema';

export const queueStatusSchema = z.enum(['queued', 'processing', 'ready', 'failed']);
export const saleStatusSchema = z.enum(['draft', 'available', 'reserved', 'sold']);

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

const normalizedMissingShotSchema = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim().length > 0) {
    const clean = val.trim();
    const id =
      clean
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'extra_shot';
    return { id, label: clean, reason: 'Nên chụp bổ sung góc này để tăng độ tin cậy.' };
  }
  return val;
}, recommendedShotSchema);

export const productAnalysisResultSchema = z.object({
  category_slug: z.string().regex(/^[a-z0-9-]+$/).catch('other'),
  category_display_name: z.string().min(1).catch('Đồ cũ khác'),
  title: z.string().min(1).catch('Sản phẩm 2nd'),
  brand: z.string().catch('Không rõ'),
  condition_percent: z.coerce.number().int().min(0).max(100).catch(90),
  condition_notes: z.string().catch(''),
  attributes: z.record(z.string(), productAttributeValueSchema).catch({}),
  missing_shots: z.array(normalizedMissingShotSchema).catch([]),
  suggested_price_min: z.coerce.number().int().nonnegative().catch(0),
  suggested_price_max: z.coerce.number().int().nonnegative().catch(0),
  ai_caption: z.string().catch(''),
});

export type QueueStatus = z.infer<typeof queueStatusSchema>;
export type SaleStatus = z.infer<typeof saleStatusSchema>;
export type ProductImage = z.infer<typeof productImageSchema>;
export type ProductAnalysisResult = z.infer<typeof productAnalysisResultSchema>;

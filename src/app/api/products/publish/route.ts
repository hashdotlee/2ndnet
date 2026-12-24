import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { checkMonthlyPostQuota } from '@/services/plans';
import { UI_CONFIG } from '@/config/ui.config';
import { productAttributeValueSchema } from '@/schemas/product.schema';
import { recommendedShotSchema } from '@/schemas/category.schema';

const publishPayloadSchema = z.object({
  category_slug: z.string().regex(/^[a-z0-9-]+$/).nullable().optional(),
  title: z.string().trim().min(1, 'Vui lòng nhập tên sản phẩm.').max(160),
  brand: z.string().max(80).optional(),
  condition_percent: z.number().int().min(0).max(100).nullable().optional(),
  condition_notes: z.string().max(600).nullable().optional(),
  listed_price: z.number().int().nonnegative().nullable().optional(),
  quantity: z.number().int().min(1).default(1),
  suggested_price_min: z.number().int().nonnegative().nullable().optional(),
  suggested_price_max: z.number().int().nonnegative().nullable().optional(),
  ai_caption: z.string().max(2000).nullable().optional(),
  attributes: z.record(z.string(), productAttributeValueSchema).default({}),
  missing_shots: z.array(recommendedShotSchema).default([]),
});

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập trước.' }, { status: 401 });
    }

    const quota = await checkMonthlyPostQuota(supabase, user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          ok: false,
          message: `Bạn đã đạt giới hạn ${quota.limit} bài/tháng của gói ${quota.plan.name}. Nâng cấp gói để đăng thêm!`,
        },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const rawPayload = formData.get('payload');
    if (typeof rawPayload !== 'string') {
      return NextResponse.json({ ok: false, message: 'Thiếu dữ liệu sản phẩm.' }, { status: 400 });
    }

    const parsed = publishPayloadSchema.safeParse(JSON.parse(rawPayload));
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Dữ liệu bài đăng không hợp lệ.' },
        { status: 400 }
      );
    }

    const files = formData
      .getAll('images')
      .filter((entry): entry is File => entry instanceof File)
      .slice(0, UI_CONFIG.camera.maxPhotosPerProduct);

    if (files.length === 0) {
      return NextResponse.json({ ok: false, message: 'Cần ít nhất 1 ảnh để đăng bài.' }, { status: 400 });
    }

    const productId = crypto.randomUUID();
    const uploaded = await Promise.all(
      files.map(async (file, idx) => {
        const path = `${user.id}/${productId}/${idx + 1}.webp`;
        const buffer = Buffer.from(await file.arrayBuffer());
        const { error } = await supabase.storage
          .from('product-images')
          .upload(path, buffer, { contentType: file.type || 'image/webp', upsert: true });
        if (error) throw new Error(`Lỗi tải ảnh: ${error.message}`);
        const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path);
        return { id: `img_${idx + 1}`, path, url: pub.publicUrl };
      })
    );

    const d = parsed.data;
    const { error: insertError } = await supabase.from('products').insert({
      id: productId,
      seller_id: user.id,
      category_slug: d.category_slug ?? null,
      queue_status: 'ready',
      sale_status: 'available',
      title: d.title,
      brand: d.brand ?? null,
      condition_percent: d.condition_percent ?? null,
      condition_notes: d.condition_notes ?? null,
      listed_price: d.listed_price ?? null,
      quantity: d.quantity,
      suggested_price_min: d.suggested_price_min ?? null,
      suggested_price_max: d.suggested_price_max ?? null,
      ai_caption: d.ai_caption ?? null,
      attributes: d.attributes,
      missing_shots: d.missing_shots,
      images: uploaded,
    });

    if (insertError) {
      await supabase.storage.from('product-images').remove(uploaded.map((u) => u.path));
      return NextResponse.json({ ok: false, message: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, productId }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể đăng bài lúc này.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';
import { upstashDel } from '@/lib/upstash';

const batchPriceUpdateSchema = z.object({
  updates: z
    .array(
      z.object({
        id: z.string().min(1),
        listed_price: z.number().int().nonnegative(),
      })
    )
    .min(1)
    .max(100),
});

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const parsed = batchPriceUpdateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật giá không hợp lệ.' },
      { status: 400 }
    );
  }

  const results = await Promise.all(
    parsed.data.updates.map(async ({ id, listed_price }) => {
      const { error } = await supabase
        .from('products')
        .update({ listed_price })
        .eq('id', id)
        .eq('seller_id', user.id);

      if (!error) {
        await upstashDel(`cache:v1:product_detail:${user.id}:${id}`);
        return true;
      }
      return false;
    })
  );

  const updatedCount = results.filter(Boolean).length;
  if (updatedCount > 0) {
    await invalidateSellerStorefrontCache(supabase, user.id);
  }

  return NextResponse.json({ ok: true, updatedCount });
}

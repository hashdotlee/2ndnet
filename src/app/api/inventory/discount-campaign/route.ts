import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isPromoActive, type DiscountCandidate } from '@/lib/break-even-discount';

const applySchema = z.object({
  action: z.literal('apply'),
  targetCostPercent: z.number().min(20).max(200),
  durationHours: z.number().min(1).max(24 * 90),
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        originalPrice: z.number().int().positive(),
        newPrice: z.number().int().positive(),
        discountPercent: z.number().int().min(0).max(90),
      })
    )
    .min(1)
    .max(200),
});

const revertSchema = z.object({
  action: z.literal('revert'),
});

const bodySchema = z.discriminatedUnion('action', [applySchema, revertSchema]);

async function loadUnsoldProducts(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  userId: string
): Promise<DiscountCandidate[]> {
  let { data, error } = await supabase
    .from('products')
    .select(
      'id, title, listed_price, purchase_price, condition_percent, quantity, created_at, attributes, sale_status'
    )
    .eq('seller_id', userId)
    .neq('sale_status', 'sold')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error && error.message.toLowerCase().includes('purchase_price')) {
    const fallback = await supabase
      .from('products')
      .select('id, title, listed_price, condition_percent, quantity, created_at, attributes, sale_status')
      .eq('seller_id', userId)
      .neq('sale_status', 'sold')
      .order('created_at', { ascending: false })
      .limit(200);
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []) as DiscountCandidate[];
}

export async function GET() {
  try {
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

    const items = await loadUnsoldProducts(supabase, user.id);
    const nowMs = Date.now();

    // Auto-restore any expired promo items back to original price
    const expired = items.filter((item) => {
      const attrs = item.attributes ?? {};
      const exp = typeof attrs.promo_expires_at === 'string' ? Date.parse(attrs.promo_expires_at) : NaN;
      const orig = typeof attrs.promo_original_price === 'number' ? attrs.promo_original_price : 0;
      return Number.isFinite(exp) && exp <= nowMs && orig > 0;
    });

    if (expired.length > 0) {
      await Promise.all(
        expired.map(async (item) => {
          const attrs = { ...(item.attributes ?? {}) };
          const orig = attrs.promo_original_price as number;
          delete attrs.promo_original_price;
          delete attrs.promo_discount_percent;
          delete attrs.promo_expires_at;
          delete attrs.promo_target_percent;
          item.listed_price = orig;
          item.attributes = attrs;
          await supabase
            .from('products')
            .update({ listed_price: orig, attributes: attrs })
            .eq('id', item.id)
            .eq('seller_id', user.id);
        })
      );
    }

    const activePromos = items.filter((item) => isPromoActive(item.attributes, nowMs));
    const earliestExpiry =
      activePromos.length > 0
        ? activePromos
            .map((i) => String(i.attributes?.promo_expires_at ?? ''))
            .filter(Boolean)
            .sort()[0] ?? null
        : null;

    return NextResponse.json({
      ok: true,
      items,
      activeCampaign:
        activePromos.length > 0
          ? {
              count: activePromos.length,
              expiresAt: earliestExpiry,
              targetCostPercent:
                typeof activePromos[0]?.attributes?.promo_target_percent === 'number'
                  ? activePromos[0].attributes.promo_target_percent
                  : null,
            }
          : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tải danh sách sản phẩm.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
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

    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, message: 'Dữ liệu chiến dịch giảm giá không hợp lệ.' }, { status: 400 });
    }

    const unsold = await loadUnsoldProducts(supabase, user.id);
    const byId = new Map(unsold.map((i) => [i.id, i]));

    if (parsed.data.action === 'revert') {
      const active = unsold.filter((item) => {
        const orig = item.attributes?.promo_original_price;
        return typeof orig === 'number' && orig > 0;
      });
      await Promise.all(
        active.map(async (item) => {
          const attrs = { ...(item.attributes ?? {}) };
          const orig = attrs.promo_original_price as number;
          delete attrs.promo_original_price;
          delete attrs.promo_discount_percent;
          delete attrs.promo_expires_at;
          delete attrs.promo_target_percent;
          await supabase
            .from('products')
            .update({ listed_price: orig, attributes: attrs })
            .eq('id', item.id)
            .eq('seller_id', user.id);
        })
      );
      return NextResponse.json({ ok: true, revertedCount: active.length });
    }

    const { items, durationHours, targetCostPercent } = parsed.data;
    const expiresAt = new Date(Date.now() + durationHours * 3_600_000).toISOString();
    let updatedCount = 0;

    await Promise.all(
      items.map(async (entry) => {
        const existing = byId.get(entry.id);
        if (!existing) return;
        const nextAttrs = {
          ...(existing.attributes ?? {}),
          promo_original_price: entry.originalPrice,
          promo_discount_percent: entry.discountPercent,
          promo_expires_at: expiresAt,
          promo_target_percent: targetCostPercent,
        };
        const { error } = await supabase
          .from('products')
          .update({
            listed_price: entry.newPrice,
            attributes: nextAttrs,
          })
          .eq('id', entry.id)
          .eq('seller_id', user.id);
        if (!error) updatedCount += 1;
      })
    );

    return NextResponse.json({
      ok: true,
      updatedCount,
      expiresAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể áp dụng chiến dịch giảm giá.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

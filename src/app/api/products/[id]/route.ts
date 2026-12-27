import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { invalidateSellerStorefrontCache } from '@/lib/cache-tags';
import { deletePublicObjects } from '@/lib/storage';
import { productAttributeValueSchema, saleStatusSchema } from '@/schemas/product.schema';

const updateProductSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  brand: z.string().max(80).optional(),
  condition_percent: z.number().int().min(0).max(100).optional(),
  condition_notes: z.string().max(600).optional(),
  listed_price: z.number().int().nonnegative().nullable().optional(),
  quantity: z.number().int().min(0).optional(),
  sale_status: saleStatusSchema.optional(),
  inventory_status: z.enum(['in_vault', 'listed', 'reserved', 'sold', 'archived']).optional(),
  sold_price: z.number().int().nonnegative().nullable().optional(),
  ai_caption: z.string().max(2000).optional(),
  attributes: z.record(z.string(), productAttributeValueSchema).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { data: product, error } = await supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .eq('seller_id', user.id)
    .single();

  if (error || !product) {
    return NextResponse.json({ ok: false, message: 'Không tìm thấy sản phẩm.' }, { status: 404 });
  }

  const categorySlug = (product as { category_slug?: string | null }).category_slug;
  const { data: schema } = categorySlug
    ? await supabase.from('category_schemas').select('*').eq('slug', categorySlug).single()
    : { data: null };

  return NextResponse.json({ ok: true, product, schema });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const parsed = updateProductSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: 'Dữ liệu cập nhật không hợp lệ.' }, { status: 400 });
  }

  const updatePayload: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.sale_status === 'sold') {
    updatePayload.sold_at = new Date().toISOString();
  } else if (parsed.data.sale_status) {
    updatePayload.sold_at = null;
    updatePayload.sold_price = null;
  }

  let { data, error } = await supabase
    .from('products')
    .update(updatePayload)
    .eq('id', id)
    .eq('seller_id', user.id)
    .select('*')
    .single();

  if (error && error.message.toLowerCase().includes('inventory_status')) {
    const fallbackPayload = { ...updatePayload };
    delete fallbackPayload.inventory_status;
    const retry = await supabase
      .from('products')
      .update(fallbackPayload)
      .eq('id', id)
      .eq('seller_id', user.id)
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    return NextResponse.json({ ok: false, message: error?.message ?? 'Cập nhật thất bại.' }, { status: 500 });
  }

  await invalidateSellerStorefrontCache(supabase, user.id);
  return NextResponse.json({ ok: true, product: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { data: existing } = await supabase
    .from('products')
    .select('images')
    .eq('id', id)
    .eq('seller_id', user.id)
    .single();

  if (!existing) {
    return NextResponse.json({ ok: false, message: 'Không tìm thấy sản phẩm.' }, { status: 404 });
  }

  const paths = Array.isArray(existing.images)
    ? (existing.images as Array<{ path?: string }>)
        .map((img) => img.path)
        .filter((p): p is string => Boolean(p))
    : [];

  if (paths.length > 0) {
    await deletePublicObjects({ paths, supabaseFallback: supabase });
  }

  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', id)
    .eq('seller_id', user.id);

  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  await invalidateSellerStorefrontCache(supabase, user.id);
  return NextResponse.json({ ok: true, deletedId: id });
}

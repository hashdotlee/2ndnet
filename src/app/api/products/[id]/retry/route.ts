import { after, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { inngest } from '@/lib/inngest';
import {
  executeQueuedProductAnalysis,
  markQueuedProductFailed,
} from '@/inngest/functions/analyze-product';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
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

    const { data: existing } = await supabase
      .from('products')
      .select('id')
      .eq('id', id)
      .eq('seller_id', user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ ok: false, message: 'Không tìm thấy sản phẩm.' }, { status: 404 });
    }

    await supabase
      .from('products')
      .update({ queue_status: 'queued', condition_notes: null })
      .eq('id', id)
      .eq('seller_id', user.id);

    const hasInngestCloud =
      Boolean(process.env.INNGEST_EVENT_KEY) && process.env.INNGEST_EVENT_KEY !== 'local';

    if (hasInngestCloud) {
      try {
        await inngest.send({
          name: 'product/analyze.requested',
          data: { productId: id, sellerId: user.id },
        });
      } catch {
        after(async () => {
          try {
            await executeQueuedProductAnalysis(id);
          } catch (err) {
            await markQueuedProductFailed(
              id,
              err instanceof Error ? err.message : 'Thử lại phân tích thất bại.'
            );
          }
        });
      }
    } else {
      after(async () => {
        try {
          await executeQueuedProductAnalysis(id);
        } catch (err) {
          await markQueuedProductFailed(
            id,
            err instanceof Error ? err.message : 'Thử lại phân tích thất bại.'
          );
        }
      });
    }

    return NextResponse.json({ ok: true, productId: id, status: 'queued' }, { status: 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể thử lại phân tích.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

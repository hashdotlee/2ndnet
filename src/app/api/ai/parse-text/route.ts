import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { parseNaturalLanguageProduct } from '@/services/ai-analyzer';

const bodySchema = z.object({
  text: z.string().trim().min(4, 'Vui lòng nhập mô tả ít nhất 4 ký tự.').max(1500),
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

    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Mô tả không hợp lệ.' },
        { status: 400 }
      );
    }

    const { analysis, definitions } = await parseNaturalLanguageProduct(
      parsed.data.text,
      user.id
    );
    return NextResponse.json({ ok: true, analysis, definitions });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể phân tích mô tả lúc này.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

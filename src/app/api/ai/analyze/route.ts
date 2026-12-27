import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { checkDailyAiQuota } from '@/lib/rate-limit';
import { getEffectiveUserPlan } from '@/services/plans';
import { analyzeProductImagesWithSchema } from '@/services/ai-analyzer';
import { analyzeGroupImages } from '@/services/group-analyzer';
import { validateUploadedImageBuffer } from '@/lib/upload-validator';
import type { CaptionStyle, PricingScenario } from '@/lib/posting-strategy';
import { UI_CONFIG } from '@/config/ui.config';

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

    const quota = await checkDailyAiQuota(supabase, user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, message: `Bạn đã dùng hết ${quota.limit} lượt phân tích AI hôm nay.` },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const files = formData
      .getAll('images')
      .filter((entry): entry is File => entry instanceof File)
      .slice(0, UI_CONFIG.camera.maxPhotosPerProduct);

    if (files.length === 0) {
      return NextResponse.json({ ok: false, message: 'Cần ít nhất 1 ảnh sản phẩm.' }, { status: 400 });
    }

    const inlineImages = await Promise.all(
      files.map(async (file) => {
        const buffer = Buffer.from(await file.arrayBuffer());
        const check = validateUploadedImageBuffer(buffer, file.type);
        if (!check.ok) throw new Error(check.message);
        return {
          base64: buffer.toString('base64'),
          mimeType: check.mimeType,
        };
      })
    );

    const plan = await getEffectiveUserPlan(supabase, user.id);
    const enableWebSearch = plan.webSearchAi && formData.get('webSearch') === 'true';
    const mode = formData.get('mode') === 'group' ? 'group' : 'single';
    const rawScenario = formData.get('pricingScenario');
    const pricingScenario: PricingScenario =
      rawScenario === 'clearance' ||
      rawScenario === 'quick_pass' ||
      rawScenario === 'standard' ||
      rawScenario === 'collectible'
        ? rawScenario
        : 'standard';
    const rawStyle = formData.get('captionStyle');
    const captionStyle: CaptionStyle =
      rawStyle === 'concise' ||
      rawStyle === 'standard' ||
      rawStyle === 'detailed' ||
      rawStyle === 'storytelling'
        ? rawStyle
        : 'standard';

    if (mode === 'group') {
      const analysis = await analyzeGroupImages(inlineImages, enableWebSearch, {
        pricingScenario,
        captionStyle,
      });
      return NextResponse.json({ ok: true, analysis, definitions: [] });
    }

    const { analysis, definitions } = await analyzeProductImagesWithSchema(
      inlineImages,
      enableWebSearch,
      { pricingScenario, captionStyle }
    );
    return NextResponse.json({ ok: true, analysis, definitions });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi phân tích ảnh từ Gemini.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

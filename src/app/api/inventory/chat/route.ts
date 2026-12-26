import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { InventoryCommand } from '@/lib/inventory-types';
import {
  evaluateCommandGuardrails,
  executeInventoryCommand,
  loadSellerInventorySnapshot,
  processInventoryChatMessage,
} from '@/services/inventory-agent';
import { verifySellerActionPin } from '@/services/inventory-security';
import { searchInventoryByImage } from '@/services/embeddings';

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

    const contentType = request.headers.get('content-type') ?? '';

    // 1. Multipart form-data: Visual Search or Receipt OCR + Chat
    if (contentType.includes('multipart/form-data')) {
      const fd = await request.formData();
      const intent = String(fd.get('intent') ?? 'receipt');
      const message = String(fd.get('message') ?? '').trim();
      const imageFile = fd.get('image');

      if (!(imageFile instanceof File)) {
        return NextResponse.json({ ok: false, message: 'Thiếu ảnh gửi lên.' }, { status: 400 });
      }

      const inlineImage = {
        base64: Buffer.from(await imageFile.arrayBuffer()).toString('base64'),
        mimeType: imageFile.type || 'image/webp',
      };

      if (intent === 'visual_search') {
        const result = await searchInventoryByImage(supabase, user.id, inlineImage);
        const reply =
          result.matches.length > 0
            ? `Mình tìm thấy ${result.matches.length} món khớp nhất với ảnh bạn gửi:`
            : `Chưa tìm thấy món nào khớp với ảnh này trong kho (${result.queryDescription}). Bạn có muốn chụp nhập mới vào kho không?`;
        return NextResponse.json({
          ok: true,
          reply,
          visualMatches: result.matches,
          queryDescription: result.queryDescription,
        });
      }

      const turn = await processInventoryChatMessage(
        supabase,
        user.id,
        message || 'Đọc biên lai nhập hàng này và gợi ý phân bổ giá vốn cho các món tương ứng trong kho.',
        inlineImage
      );
      return NextResponse.json({ ok: true, ...turn });
    }

    // 2. JSON body: Standard NL Chat OR Executing a Confirmed / PIN-Verified Pending Command
    const body = (await request.json()) as {
      message?: string;
      executeCommand?: InventoryCommand;
      securityPin?: string;
    };

    if (body.executeCommand) {
      const { items, security } = await loadSellerInventorySnapshot(supabase, user.id);
      const evalResult = evaluateCommandGuardrails(body.executeCommand, items, security);

      if (evalResult.level === 'blocked') {
        return NextResponse.json({ ok: false, message: evalResult.reason }, { status: 403 });
      }

      if (evalResult.level === 'pin_required') {
        if (!body.securityPin?.trim()) {
          return NextResponse.json(
            { ok: false, message: 'Vui lòng nhập Mật khẩu Bảo mật Kho để xác nhận lệnh này.' },
            { status: 403 }
          );
        }
        const pinCheck = await verifySellerActionPin(supabase, user.id, body.securityPin);
        if (!pinCheck.ok) {
          return NextResponse.json({ ok: false, message: pinCheck.message }, { status: 403 });
        }
      }

      const exec = await executeInventoryCommand(supabase, user.id, body.executeCommand, items);
      return NextResponse.json({
        ok: true,
        reply: `✅ ${exec.message}`,
        executedSummary: exec.message,
      });
    }

    const message = (body.message ?? '').trim();
    if (!message) {
      return NextResponse.json({ ok: false, message: 'Vui lòng nhập nội dung.' }, { status: 400 });
    }

    const turn = await processInventoryChatMessage(supabase, user.id, message, null);
    return NextResponse.json({ ok: true, ...turn });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi xử lý trợ lý kho.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

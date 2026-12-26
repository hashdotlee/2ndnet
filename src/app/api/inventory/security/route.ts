import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  hashSecurityPin,
  loadSellerSecurityConfig,
  verifySellerActionPin,
} from '@/services/inventory-security';

const updateSchema = z.object({
  currentPin: z.string().max(64).optional(),
  newPin: z.string().min(4, 'Mật khẩu bảo mật kho cần ít nhất 4 ký tự.').max(64).optional(),
  maxBulkItemsPerCommand: z.number().int().min(1).max(500).optional(),
  allowChatDelete: z.boolean().optional(),
  priceDropPinThresholdPercent: z.number().int().min(5).max(90).optional(),
  maskCostOnGraph: z.boolean().optional(),
});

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

    const security = await loadSellerSecurityConfig(supabase, user.id);
    return NextResponse.json({ ok: true, security });
  } catch (err) {
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : 'Lỗi tải cấu hình bảo mật.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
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

    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' },
        { status: 400 }
      );
    }

    const existing = await loadSellerSecurityConfig(supabase, user.id);

    // If user already has a PIN and wants to change PIN or loosen critical permissions, verify current PIN
    if (
      existing.hasPinConfigured &&
      (parsed.data.newPin || parsed.data.allowChatDelete === true)
    ) {
      if (!parsed.data.currentPin) {
        return NextResponse.json(
          { ok: false, message: 'Vui lòng nhập Mật khẩu Bảo mật hiện tại để thay đổi.' },
          { status: 403 }
        );
      }
      const check = await verifySellerActionPin(supabase, user.id, parsed.data.currentPin);
      if (!check.ok) {
        return NextResponse.json({ ok: false, message: check.message }, { status: 403 });
      }
    }

    const upsertRow: Record<string, unknown> = {
      seller_id: user.id,
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.newPin) {
      const { hash, salt } = hashSecurityPin(parsed.data.newPin);
      upsertRow.pin_hash = hash;
      upsertRow.pin_salt = salt;
      upsertRow.failed_attempts = 0;
      upsertRow.locked_until = null;
    }
    if (parsed.data.maxBulkItemsPerCommand !== undefined) {
      upsertRow.max_bulk_items_per_command = parsed.data.maxBulkItemsPerCommand;
    }
    if (parsed.data.allowChatDelete !== undefined) {
      upsertRow.allow_chat_delete = parsed.data.allowChatDelete;
    }
    if (parsed.data.priceDropPinThresholdPercent !== undefined) {
      upsertRow.price_drop_pin_threshold_percent = parsed.data.priceDropPinThresholdPercent;
    }
    if (parsed.data.maskCostOnGraph !== undefined) {
      upsertRow.mask_cost_on_graph = parsed.data.maskCostOnGraph;
    }

    const { error } = await supabase
      .from('seller_security_settings')
      .upsert(upsertRow, { onConflict: 'seller_id' });

    if (error) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    }

    const updated = await loadSellerSecurityConfig(supabase, user.id);
    return NextResponse.json({ ok: true, security: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : 'Không thể lưu cài đặt bảo mật.' },
      { status: 500 }
    );
  }
}

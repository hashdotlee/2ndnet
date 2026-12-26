import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface SecurityGuardrailConfig {
  hasPinConfigured: boolean;
  maxBulkItemsPerCommand: number;
  allowChatDelete: boolean;
  priceDropPinThresholdPercent: number;
  maskCostOnGraph: boolean;
}

export const DEFAULT_SECURITY_GUARDRAILS: SecurityGuardrailConfig = {
  hasPinConfigured: false,
  maxBulkItemsPerCommand: 20,
  allowChatDelete: false,
  priceDropPinThresholdPercent: 25,
  maskCostOnGraph: false,
};

interface RawSecurityRow {
  seller_id: string;
  pin_hash: string | null;
  pin_salt: string | null;
  failed_attempts: number;
  locked_until: string | null;
  max_bulk_items_per_command: number;
  allow_chat_delete: boolean;
  price_drop_pin_threshold_percent: number;
  mask_cost_on_graph: boolean;
}

export function hashSecurityPin(pin: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? randomBytes(16).toString('hex');
  const derived = scryptSync(pin.trim(), salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifySecurityPinHash(pin: string, expectedHash: string, salt: string): boolean {
  try {
    const derivedBuf = scryptSync(pin.trim(), salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export async function loadSellerSecurityConfig(
  supabase: SupabaseClient,
  sellerId: string
): Promise<SecurityGuardrailConfig> {
  try {
    const { data, error } = await supabase
      .from('seller_security_settings')
      .select(
        'pin_hash, max_bulk_items_per_command, allow_chat_delete, price_drop_pin_threshold_percent, mask_cost_on_graph'
      )
      .eq('seller_id', sellerId)
      .maybeSingle();

    if (error || !data) return DEFAULT_SECURITY_GUARDRAILS;
    const row = data as Partial<RawSecurityRow>;
    return {
      hasPinConfigured: Boolean(row.pin_hash),
      maxBulkItemsPerCommand: row.max_bulk_items_per_command ?? 20,
      allowChatDelete: Boolean(row.allow_chat_delete),
      priceDropPinThresholdPercent: row.price_drop_pin_threshold_percent ?? 25,
      maskCostOnGraph: Boolean(row.mask_cost_on_graph),
    };
  } catch {
    return DEFAULT_SECURITY_GUARDRAILS;
  }
}

export async function verifySellerActionPin(
  supabase: SupabaseClient,
  sellerId: string,
  candidatePin: string
): Promise<{ ok: boolean; message?: string }> {
  const { data, error } = await supabase
    .from('seller_security_settings')
    .select('pin_hash, pin_salt, failed_attempts, locked_until')
    .eq('seller_id', sellerId)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      message: 'Chưa khởi tạo bảng bảo mật (hãy chạy migration V2 trên Supabase).',
    };
  }

  const row = data as Partial<RawSecurityRow> | null;
  if (!row?.pin_hash || !row?.pin_salt) {
    return {
      ok: false,
      message:
        'Lệnh này yêu cầu Mật khẩu Bảo mật Kho. Vui lòng mở Cài đặt → Bảo mật Trợ lý Kho để tạo mật khẩu trước.',
    };
  }

  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(row.locked_until).getTime() - Date.now()) / 60_000);
    return {
      ok: false,
      message: `Đã nhập sai quá 5 lần. Cổng bảo mật tạm khóa trong ${mins} phút.`,
    };
  }

  const valid = verifySecurityPinHash(candidatePin, row.pin_hash, row.pin_salt);
  if (!valid) {
    const attempts = (row.failed_attempts ?? 0) + 1;
    const lockUntil =
      attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await supabase
      .from('seller_security_settings')
      .update({
        failed_attempts: attempts >= 5 ? 0 : attempts,
        locked_until: lockUntil,
      })
      .eq('seller_id', sellerId);

    return {
      ok: false,
      message:
        attempts >= 5
          ? 'Nhập sai mật khẩu 5 lần liên tiếp. Đã khóa tạm thời 15 phút.'
          : `Mật khẩu bảo mật kho không đúng (còn ${5 - attempts} lần thử).`,
    };
  }

  if ((row.failed_attempts ?? 0) > 0 || row.locked_until) {
    await supabase
      .from('seller_security_settings')
      .update({ failed_attempts: 0, locked_until: null })
      .eq('seller_id', sellerId);
  }

  return { ok: true };
}

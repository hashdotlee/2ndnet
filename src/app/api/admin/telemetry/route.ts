import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/services/plans';
import { collectAdminResourceTelemetry } from '@/services/admin-telemetry';

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ ok: false, message: 'Chưa cấu hình Supabase.' }, { status: 503 });
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !isAdminUser(user.email)) {
      return NextResponse.json({ ok: false, message: 'Không có quyền truy cập.' }, { status: 403 });
    }

    const telemetry = await collectAdminResourceTelemetry();
    return NextResponse.json({ ok: true, telemetry });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Không thể tải thống kê tài nguyên.';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

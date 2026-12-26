import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config/app.config';
import { safeParseAiJson } from '@/lib/ai-json';
import { createGeminiClient } from '@/lib/gemini';
import {
  buildProactiveAlerts,
  computeInventoryStats,
  computeWarehouseHealth,
  groupItemsIntoLots,
  normalizeInventoryStatus,
  type GuardrailLevel,
  type InventoryCommand,
  type InventoryItemRecord,
  type InventoryStatus,
  type PendingCommandEnvelope,
  type StorageZone,
} from '@/lib/inventory-types';
import {
  applyScenarioToMarketBaseline,
  roundVndPrice,
  type PricingScenario,
} from '@/lib/posting-strategy';
import {
  loadSellerSecurityConfig,
  type SecurityGuardrailConfig,
} from '@/services/inventory-security';

export async function loadSellerInventorySnapshot(
  supabase: SupabaseClient,
  sellerId: string
): Promise<{
  zones: StorageZone[];
  items: InventoryItemRecord[];
  security: SecurityGuardrailConfig;
}> {
  const [{ data: rawProducts }, { data: rawZones }, { data: rawFinancials }, security] =
    await Promise.all([
      supabase
        .from('products')
        .select('*')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('storage_zones')
        .select('id, code, name, description')
        .eq('seller_id', sellerId)
        .order('code', { ascending: true }),
      supabase
        .from('product_private_financials')
        .select('product_id, cost_price, cost_notes')
        .eq('seller_id', sellerId),
      loadSellerSecurityConfig(supabase, sellerId),
    ]);

  const finMap = new Map<string, { cost_price: number | null; cost_notes: string | null }>();
  ((rawFinancials ?? []) as Array<{ product_id: string; cost_price: number | null; cost_notes: string | null }>).forEach(
    (f) => {
      finMap.set(f.product_id, { cost_price: f.cost_price, cost_notes: f.cost_notes });
    }
  );

  const items: InventoryItemRecord[] = ((rawProducts ?? []) as Array<Record<string, unknown>>).map(
    (row, idx) => {
      const id = String(row.id);
      const attrs = (row.attributes as Record<string, string | number | string[]> | null) ?? {};
      const imgs = Array.isArray(row.images)
        ? (row.images as Array<{ id?: string; url?: string; thumb_url?: string }>).filter((i) =>
            Boolean(i?.url)
          )
        : [];
      const firstThumb = imgs[0]?.thumb_url ?? imgs[0]?.url ?? null;
      const fin = finMap.get(id);
      const zoneCode =
        (row.zone_code as string | null) ??
        (typeof attrs.zone_code === 'string' ? attrs.zone_code : null);
      const shortCode =
        (row.short_code as string | null) ??
        (typeof attrs.short_code === 'string'
          ? attrs.short_code
          : `${zoneCode || 'KHO'}-${String(idx + 1).padStart(3, '0')}`);
      const isPrecious =
        typeof row.is_precious === 'boolean'
          ? row.is_precious
          : attrs.is_precious === 'true';

      return {
        id,
        short_code: shortCode,
        title: (row.title as string | null) ?? 'Sản phẩm 2nd',
        brand: (row.brand as string | null) ?? null,
        category_slug: (row.category_slug as string | null) ?? null,
        item_family:
          (row.item_family as string | null) ??
          (typeof attrs.item_family === 'string' ? attrs.item_family : null),
        zone_code: zoneCode,
        inventory_status: normalizeInventoryStatus({
          inventory_status: row.inventory_status as string | null,
          sale_status: row.sale_status as string | null,
          attributes: attrs,
        }),
        sale_status:
          row.sale_status === 'sold' || row.sale_status === 'reserved'
            ? row.sale_status
            : 'available',
        is_precious: isPrecious,
        condition_percent: typeof row.condition_percent === 'number' ? row.condition_percent : null,
        condition_notes: (row.condition_notes as string | null) ?? null,
        listed_price: typeof row.listed_price === 'number' ? row.listed_price : null,
        suggested_price_min:
          typeof row.suggested_price_min === 'number' ? row.suggested_price_min : null,
        suggested_price_max:
          typeof row.suggested_price_max === 'number' ? row.suggested_price_max : null,
        sold_price: typeof row.sold_price === 'number' ? row.sold_price : null,
        cost_price: fin?.cost_price ?? null,
        cost_notes: fin?.cost_notes ?? null,
        quantity: typeof row.quantity === 'number' && row.quantity > 0 ? row.quantity : 1,
        inbound_at:
          (row.inbound_at as string | null) ??
          (row.created_at as string | null) ??
          new Date().toISOString(),
        outbound_at:
          (row.outbound_at as string | null) ?? (row.sold_at as string | null) ?? null,
        image_url: firstThumb,
        images: [],
        attributes: attrs,
      };
    }
  );

  const zones: StorageZone[] = ((rawZones ?? []) as StorageZone[]);
  return { zones, items, security };
}

export function evaluateCommandGuardrails(
  command: InventoryCommand,
  items: InventoryItemRecord[],
  security: SecurityGuardrailConfig
): { level: GuardrailLevel; affectedCount: number; reason: string } {
  const byId = new Map(items.map((i) => [i.id, i]));
  const targets = (command.productIds ?? [])
    .map((id) => byId.get(id))
    .filter((i): i is InventoryItemRecord => Boolean(i));

  const affectedCount =
    command.type === 'upsert_zones'
      ? Array.isArray(command.params?.zones)
        ? command.params.zones.length
        : 1
      : command.type === 'bulk_sell_except_precious'
        ? items.filter(
            (i) =>
              i.inventory_status === 'in_vault' &&
              !i.is_precious &&
              (!command.params?.zone_code || i.zone_code === command.params.zone_code)
          ).length
        : targets.length;

  // Hard block if user disabled chat delete in security settings
  if (command.type === 'delete_products' && !security.allowChatDelete) {
    return {
      level: 'blocked',
      affectedCount,
      reason:
        'Quyền Xóa sản phẩm qua Chat đang TẮT trong Cài đặt Bảo mật. Hãy bật lại nếu bạn muốn dùng lệnh xóa.',
    };
  }

  // Level 3: High-Security PIN Required
  if (command.type === 'delete_products') {
    return {
      level: 'pin_required',
      affectedCount,
      reason: `Xóa vĩnh viễn ${affectedCount} sản phẩm khỏi kho yêu cầu Mật khẩu Bảo mật.`,
    };
  }

  if (command.type === 'bulk_sell_except_precious') {
    return {
      level: 'pin_required',
      affectedCount,
      reason: `Đưa hàng loạt ${affectedCount} món trong kho lên kệ bán (giữ đồ quý) yêu cầu Mật khẩu Bảo mật.`,
    };
  }

  if (command.type === 'toggle_precious' && command.params?.is_precious === false) {
    return {
      level: 'pin_required',
      affectedCount,
      reason: `Mở khóa "Đồ quý giá 🔒" cho ${affectedCount} món yêu cầu Mật khẩu Bảo mật.`,
    };
  }

  if (command.type === 'reveal_cost_report') {
    return {
      level: 'pin_required',
      affectedCount: items.length,
      reason: 'Xem báo cáo tổng hợp Giá vốn & Lãi ròng chi tiết yêu cầu Mật khẩu Bảo mật.',
    };
  }

  if (
    command.type === 'update_prices' &&
    typeof command.params?.percent_delta === 'number' &&
    command.params.percent_delta <= -security.priceDropPinThresholdPercent
  ) {
    return {
      level: 'pin_required',
      affectedCount,
      reason: `Giảm giá sâu ${Math.abs(command.params.percent_delta)}% (vượt ngưỡng ${security.priceDropPinThresholdPercent}%) yêu cầu Mật khẩu Bảo mật.`,
    };
  }

  if (
    (command.type === 'set_cost_prices' || command.type === 'allocate_receipt_cost') &&
    targets.some((t) => t.cost_price !== null) &&
    targets.length > 1
  ) {
    return {
      level: 'pin_required',
      affectedCount,
      reason: `Ghi đè giá vốn đã có của ${affectedCount} sản phẩm yêu cầu Mật khẩu Bảo mật.`,
    };
  }

  if (affectedCount > security.maxBulkItemsPerCommand) {
    return {
      level: 'pin_required',
      affectedCount,
      reason: `Lệnh tác động ${affectedCount} món, vượt giới hạn mặc định ${security.maxBulkItemsPerCommand} món/lệnh.`,
    };
  }

  // Level 1: Safe auto-execution (creating zones, quick-creating private items, filling missing cost/zone)
  if (command.type === 'upsert_zones' || command.type === 'create_quick_product') {
    return {
      level: 'auto',
      affectedCount: Math.max(1, affectedCount),
      reason:
        command.type === 'create_quick_product'
          ? 'Tạo nhanh sản phẩm mới vào kho riêng (Private).'
          : 'Khai báo/cập nhật sơ đồ khu vực kho.',
    };
  }

  if (
    command.type === 'assign_zone' &&
    targets.every((t) => !t.zone_code) &&
    targets.length <= security.maxBulkItemsPerCommand
  ) {
    return { level: 'auto', affectedCount, reason: 'Gán khu vực cho các món chưa có vị trí.' };
  }

  if (
    (command.type === 'set_cost_prices' || command.type === 'allocate_receipt_cost') &&
    targets.every((t) => t.cost_price === null) &&
    targets.length <= security.maxBulkItemsPerCommand
  ) {
    return { level: 'auto', affectedCount, reason: 'Điền bổ sung giá vốn cho các món còn trống.' };
  }

  // Level 2: Standard 1-tap confirmation
  return {
    level: 'confirm',
    affectedCount,
    reason: `Xác nhận trước khi cập nhật ${affectedCount} món hàng.`,
  };
}

export async function executeInventoryCommand(
  supabase: SupabaseClient,
  sellerId: string,
  command: InventoryCommand,
  items: InventoryItemRecord[]
): Promise<{ message: string; affectedCount: number }> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const targets = (command.productIds ?? [])
    .map((id) => byId.get(id))
    .filter((i): i is InventoryItemRecord => Boolean(i));

  let affectedCount = 0;
  let message = 'Đã thực thi lệnh kho.';

  if (command.type === 'create_quick_product') {
    const title = String(command.params?.title ?? '').trim().slice(0, 160);
    if (title) {
      const zoneCode = command.params?.zone_code
        ? String(command.params.zone_code)
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
            .slice(0, 12)
        : null;
      const quantity = Math.max(1, Math.round(Number(command.params?.quantity) || 1));
      const costPrice =
        typeof command.params?.cost_price === 'number' && command.params.cost_price >= 0
          ? Math.round(command.params.cost_price)
          : null;
      const listedPrice =
        typeof command.params?.listed_price === 'number' && command.params.listed_price > 0
          ? Math.round(command.params.listed_price)
          : null;
      const refPrice =
        typeof command.params?.reference_price === 'number' && command.params.reference_price > 0
          ? Math.round(command.params.reference_price)
          : null;
      const isPrecious = Boolean(command.params?.is_precious);
      const itemFamily =
        typeof command.params?.item_family === 'string' && command.params.item_family.trim()
          ? command.params.item_family.trim().slice(0, 80)
          : null;
      const conditionNotes =
        typeof command.params?.condition_notes === 'string'
          ? command.params.condition_notes.trim().slice(0, 500)
          : null;

      const productId = crypto.randomUUID();
      const shortCode = `${zoneCode || 'KHO'}-${String(items.length + 1).padStart(3, '0')}`;
      const baseRow = {
        id: productId,
        seller_id: sellerId,
        queue_status: 'ready',
        sale_status: 'available',
        title,
        quantity,
        listed_price: listedPrice,
        suggested_price_min: refPrice,
        suggested_price_max: refPrice,
        condition_notes: conditionNotes,
        images: [],
        attributes: {
          inventory_status: 'in_vault',
          short_code: shortCode,
          ...(zoneCode ? { zone_code: zoneCode } : {}),
          ...(isPrecious ? { is_precious: 'true' } : {}),
          ...(itemFamily ? { item_family: itemFamily } : {}),
        },
      };

      let { error: insErr } = await supabase.from('products').insert({
        ...baseRow,
        short_code: shortCode,
        zone_code: zoneCode,
        inventory_status: 'in_vault',
        is_precious: isPrecious,
        inbound_at: new Date().toISOString(),
        item_family: itemFamily,
      });

      if (insErr && insErr.message.toLowerCase().includes('column')) {
        const retry = await supabase.from('products').insert(baseRow);
        insErr = retry.error;
      }

      if (!insErr) {
        if (costPrice !== null) {
          await supabase
            .from('product_private_financials')
            .upsert(
              {
                product_id: productId,
                seller_id: sellerId,
                cost_price: costPrice,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'product_id' }
            )
            .then(() => undefined, () => undefined);
        }
        affectedCount = 1;
        message = `Đã tạo nhanh #${shortCode} (${title}, SL: ${quantity}${
          zoneCode ? `, Khu ${zoneCode}` : ''
        }) vào Kho Private!`;
      }
    }
  } else if (command.type === 'upsert_zones') {
    const rawZones = Array.isArray(command.params?.zones)
      ? (command.params.zones as Array<{ code?: string; name?: string; description?: string }>)
      : [];
    const validZones = rawZones
      .filter((z) => z?.code && z?.name)
      .map((z) => ({
        seller_id: sellerId,
        code: String(z.code).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12),
        name: String(z.name).trim().slice(0, 60),
        description: z.description ? String(z.description).trim().slice(0, 140) : null,
      }))
      .filter((z) => z.code.length > 0);

    if (validZones.length > 0) {
      await supabase
        .from('storage_zones')
        .upsert(validZones, { onConflict: 'seller_id,code' });
      affectedCount = validZones.length;
      message = `Đã cập nhật ${validZones.length} khu vực kho: ${validZones
        .map((z) => `${z.code} (${z.name})`)
        .join(', ')}.`;
    }
  } else if (command.type === 'assign_zone') {
    const zoneCode = String(command.params?.zone_code ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 12);
    if (zoneCode && targets.length > 0) {
      for (let i = 0; i < targets.length; i += 1) {
        const item = targets[i]!;
        const nextShort = `${zoneCode}-${String(items.length + i + 1).padStart(3, '0')}`;
        await supabase
          .from('products')
          .update({
            zone_code: zoneCode,
            short_code: item.short_code.startsWith(`${zoneCode}-`) ? item.short_code : nextShort,
          })
          .eq('id', item.id)
          .eq('seller_id', sellerId);
      }
      affectedCount = targets.length;
      message = `Đã chuyển ${affectedCount} món sang Khu ${zoneCode}.`;
    }
  } else if (command.type === 'set_cost_prices') {
    const unitCost = Number(command.params?.cost_price ?? 0);
    const notes = typeof command.params?.notes === 'string' ? command.params.notes : null;
    if (unitCost >= 0 && targets.length > 0) {
      const rows = targets.map((t) => ({
        product_id: t.id,
        seller_id: sellerId,
        cost_price: Math.round(unitCost),
        cost_notes: notes,
        updated_at: new Date().toISOString(),
      }));
      await supabase
        .from('product_private_financials')
        .upsert(rows, { onConflict: 'product_id' });
      affectedCount = targets.length;
      message = `Đã cập nhật giá vốn ${Math.round(unitCost).toLocaleString('vi-VN')}đ cho ${affectedCount} món.`;
    }
  } else if (command.type === 'allocate_receipt_cost') {
    const totalAmount = Math.max(0, Number(command.params?.total_amount_vnd ?? 0));
    const shippingFee = Math.max(0, Number(command.params?.shipping_fee_vnd ?? 0));
    const method =
      command.params?.allocation_method === 'equal' ? 'equal' : 'by_market_value';
    const supplier =
      typeof command.params?.supplier_name === 'string' ? command.params.supplier_name : null;

    if (totalAmount > 0 && targets.length > 0) {
      const grandTotal = totalAmount + shippingFee;
      const { data: receiptRow } = await supabase
        .from('inventory_receipts')
        .insert({
          seller_id: sellerId,
          supplier_name: supplier,
          total_amount_vnd: Math.round(totalAmount),
          shipping_fee_vnd: Math.round(shippingFee),
          allocation_method: method,
          notes: command.summary,
        })
        .select('id')
        .single();

      const receiptId = (receiptRow as { id?: string } | null)?.id ?? null;
      const totalMarket = targets.reduce((s, t) => s + Math.max(10_000, t.listed_price ?? 100_000), 0);

      const rows = targets.map((t) => {
        const allocated =
          method === 'equal'
            ? roundVndPrice(grandTotal / targets.length)
            : roundVndPrice(
                grandTotal * (Math.max(10_000, t.listed_price ?? 100_000) / Math.max(1, totalMarket))
              );
        return {
          product_id: t.id,
          seller_id: sellerId,
          cost_price: allocated,
          receipt_id: receiptId,
          cost_notes: `Phân bổ từ biên lai ${grandTotal.toLocaleString('vi-VN')}đ (${
            method === 'equal' ? 'chia đều' : 'theo tỉ trọng giá trị'
          })`,
          updated_at: new Date().toISOString(),
        };
      });

      await supabase
        .from('product_private_financials')
        .upsert(rows, { onConflict: 'product_id' });
      affectedCount = targets.length;
      message = `Đã tạo biên lai ${grandTotal.toLocaleString('vi-VN')}đ và phân bổ giá vốn cho ${affectedCount} món (${
        method === 'equal' ? 'chia đều' : 'theo tỉ trọng giá bán'
      }).`;
    }
  } else if (command.type === 'update_prices') {
    const fixedPrice =
      typeof command.params?.fixed_price === 'number' ? command.params.fixed_price : null;
    const percentDelta =
      typeof command.params?.percent_delta === 'number' ? command.params.percent_delta : null;
    const scenario =
      typeof command.params?.scenario === 'string'
        ? (command.params.scenario as PricingScenario)
        : null;

    for (const t of targets) {
      let nextPrice = t.listed_price ?? 0;
      if (fixedPrice !== null && fixedPrice >= 0) {
        nextPrice = Math.round(fixedPrice);
      } else if (percentDelta !== null && nextPrice > 0) {
        nextPrice = roundVndPrice(nextPrice * (1 + percentDelta / 100));
      } else if (scenario && nextPrice > 0) {
        nextPrice = applyScenarioToMarketBaseline(nextPrice, scenario);
      }
      await supabase
        .from('products')
        .update({ listed_price: nextPrice })
        .eq('id', t.id)
        .eq('seller_id', sellerId);
    }
    affectedCount = targets.length;
    message = `Đã cập nhật giá bán cho ${affectedCount} món.`;
  } else if (command.type === 'set_price_by_margin') {
    const marginPercent = Number(command.params?.margin_percent ?? 0);
    const overrideCost =
      typeof command.params?.cost_price === 'number' && command.params.cost_price > 0
        ? Math.round(command.params.cost_price)
        : null;
    const autoPublish = Boolean(command.params?.auto_publish);

    let updated = 0;
    for (const t of targets) {
      const effectiveCost = overrideCost ?? t.cost_price;
      if (!effectiveCost || effectiveCost <= 0) continue;

      if (overrideCost !== null) {
        await supabase.from('product_private_financials').upsert(
          {
            product_id: t.id,
            seller_id: sellerId,
            cost_price: effectiveCost,
            cost_notes: `Cập nhật kèm biên lãi +${marginPercent}%`,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'product_id' }
        );
      }

      const nextPrice = roundVndPrice(effectiveCost * (1 + marginPercent / 100));
      await supabase
        .from('products')
        .update({
          listed_price: nextPrice,
          ...(autoPublish && !t.is_precious
            ? { inventory_status: 'listed', sale_status: 'available' }
            : {}),
        })
        .eq('id', t.id)
        .eq('seller_id', sellerId);
      updated += 1;
    }
    affectedCount = updated;
    message = `Đã tự động cân đối giá bán (+${marginPercent}% lợi nhuận từ giá vốn) cho ${updated} món${
      autoPublish ? ' và chuyển sang Public trên gian hàng' : ''
    }.`;
  } else if (command.type === 'set_inventory_status') {
    const nextInv = (command.params?.inventory_status as InventoryStatus) || 'listed';
    const nextSale =
      nextInv === 'sold' ? 'sold' : nextInv === 'reserved' ? 'reserved' : 'available';
    const nowIso = new Date().toISOString();

    for (const t of targets) {
      await supabase
        .from('products')
        .update({
          inventory_status: nextInv,
          sale_status: nextSale,
          outbound_at: nextInv === 'sold' ? nowIso : t.outbound_at,
          sold_at: nextInv === 'sold' ? nowIso : null,
          sold_price:
            nextInv === 'sold'
              ? (Number(command.params?.sold_price) || t.listed_price || 0)
              : null,
        })
        .eq('id', t.id)
        .eq('seller_id', sellerId);
    }
    affectedCount = targets.length;
    message = `Đã chuyển trạng thái ${affectedCount} món sang "${nextInv}".`;
  } else if (command.type === 'bulk_sell_except_precious') {
    const zoneFilter =
      typeof command.params?.zone_code === 'string' ? command.params.zone_code.toUpperCase() : null;
    const scenario =
      typeof command.params?.scenario === 'string'
        ? (command.params.scenario as PricingScenario)
        : null;
    const eligible = items.filter(
      (i) =>
        i.inventory_status === 'in_vault' &&
        !i.is_precious &&
        (!zoneFilter || i.zone_code === zoneFilter)
    );

    for (const t of eligible) {
      const nextPrice =
        scenario && t.listed_price
          ? applyScenarioToMarketBaseline(t.listed_price, scenario)
          : t.listed_price;
      await supabase
        .from('products')
        .update({
          inventory_status: 'listed',
          sale_status: 'available',
          listed_price: nextPrice,
        })
        .eq('id', t.id)
        .eq('seller_id', sellerId);
    }
    affectedCount = eligible.length;
    message = `Đã giữ an toàn toàn bộ đồ quý giá 🔒 và đưa ${affectedCount} món còn lại${
      zoneFilter ? ` ở Khu ${zoneFilter}` : ''
    } lên kệ bán!`;
  } else if (command.type === 'toggle_precious') {
    const lock = Boolean(command.params?.is_precious);
    for (const t of targets) {
      await supabase
        .from('products')
        .update({
          is_precious: lock,
          ...(lock ? { inventory_status: 'in_vault' } : {}),
        })
        .eq('id', t.id)
        .eq('seller_id', sellerId);
    }
    affectedCount = targets.length;
    message = lock
      ? `Đã khóa ${affectedCount} món thành Đồ quý giá 🔒 (rút về kho riêng).`
      : `Đã mở khóa Đồ quý giá cho ${affectedCount} món.`;
  } else if (command.type === 'update_item_fields') {
    const patch: Record<string, unknown> = {};
    if (typeof command.params?.item_family === 'string') patch.item_family = command.params.item_family;
    if (typeof command.params?.condition_notes === 'string') {
      patch.condition_notes = command.params.condition_notes;
    }
    if (Object.keys(patch).length > 0 && targets.length > 0) {
      for (const t of targets) {
        await supabase
          .from('products')
          .update(patch)
          .eq('id', t.id)
          .eq('seller_id', sellerId);
      }
      affectedCount = targets.length;
      message = `Đã cập nhật thông tin cho ${affectedCount} món.`;
    }
  } else if (command.type === 'delete_products') {
    const ids = targets.map((t) => t.id);
    if (ids.length > 0) {
      await supabase.from('products').delete().in('id', ids).eq('seller_id', sellerId);
      affectedCount = ids.length;
      message = `Đã xóa vĩnh viễn ${affectedCount} món khỏi kho.`;
    }
  } else if (command.type === 'reveal_cost_report') {
    const stats = computeInventoryStats(items);
    affectedCount = items.length;
    message = `📊 Báo cáo Giá vốn & Tài sản (Đã xác thực):\n• Tổng tồn kho: ${stats.totalItems} món (Trong kho: ${stats.inVaultCount} · Đang bán: ${stats.listedCount} · Đồ quý: ${stats.preciousCount})\n• Tổng giá vốn đang nắm: ${stats.totalCostVnd.toLocaleString('vi-VN')}đ\n• Tổng giá niêm yết/ước tính: ${stats.totalListedValueVnd.toLocaleString('vi-VN')}đ\n• Lãi gộp kỳ vọng: ${(stats.totalListedValueVnd - stats.totalCostVnd).toLocaleString('vi-VN')}đ`;
  }

  // Record audit log (best effort)
  await supabase
    .from('inventory_audit_logs')
    .insert({
      seller_id: sellerId,
      action_type: command.type,
      affected_count: affectedCount,
      summary: message,
      payload: command.params ?? {},
    })
    .then(() => undefined, () => undefined);

  return { message, affectedCount };
}

export interface ChatTurnResult {
  reply: string;
  matchedItems: InventoryItemRecord[];
  executedSummary?: string;
  pendingAction?: PendingCommandEnvelope;
  requestInput?: 'visual_search' | 'receipt_optional' | 'capture_new' | 'open_settings';
  alerts: ReturnType<typeof buildProactiveAlerts>;
}

export async function processInventoryChatMessage(
  supabase: SupabaseClient,
  sellerId: string,
  userMessage: string,
  receiptImage?: { base64: string; mimeType: string } | null
): Promise<ChatTurnResult> {
  const { zones, items, security } = await loadSellerInventorySnapshot(supabase, sellerId);
  const stats = computeInventoryStats(items);
  const alerts = buildProactiveAlerts(stats);
  const cmdLower = userMessage.trim().toLowerCase();

  // Instant deterministic slash commands (0 AI latency, 0 token cost!)
  if (cmdLower === '/suckhoe' || cmdLower.startsWith('/suckhoe ')) {
    const health = computeWarehouseHealth(items);
    const lines = [
      `🩺 Sức khỏe Kho hiện tại: **${health.scorePercent}%** (${health.totalActive} món đang hoạt động)`,
      `• Thiếu giá vốn: ${health.missingCost.length} món`,
      `• Chưa gán khu vực: ${health.missingZone.length} món`,
      `• Chưa có giá bán: ${health.missingPrice.length} món`,
      `• Chưa có kích thước: ${health.missingDimensions.length} món`,
    ];
    const priorityItems = [
      ...health.missingCost,
      ...health.missingZone.filter((i) => !health.missingCost.some((c) => c.id === i.id)),
    ].slice(0, 8);
    if (priorityItems.length > 0) {
      lines.push(
        '',
        'Bạn có thể nói/nhắn trực tiếp để bổ sung (VD: "Gán #KHO-001 vào Khu A, giá vốn 150k").'
      );
    } else {
      lines.push('', '✨ Kho của bạn đang rất sạch sẽ và đầy đủ thông tin!');
    }
    return { reply: lines.join('\n'), matchedItems: priorityItems, alerts };
  }

  if (cmdLower === '/lo' || cmdLower.startsWith('/lo ')) {
    const lots = groupItemsIntoLots(items).slice(0, 5);
    if (lots.length === 0) {
      return {
        reply: 'Chưa có lô nhập hàng nào. Bạn bấm nhập kho để tạo lô đầu tiên nhé.',
        matchedItems: [],
        requestInput: 'capture_new',
        alerts,
      };
    }
    const lines = [
      `📦 **${lots.length} Lô nhập hàng gần nhất** (tự động gom theo thời gian nhập gần nhau):`,
      ...lots.map(
        (l) =>
          `• **${l.label}**: ${l.items.length} món · Vốn: ${l.totalCostVnd.toLocaleString('vi-VN')}đ ${
            l.hasReceipt ? '· 🧾 Đã có biên lai' : '· (Chưa kèm biên lai)'
          }`
      ),
      '',
      'Nếu muốn lưu ảnh biên lai làm bằng chứng cho lô gần nhất, bạn có thể đính kèm bên dưới (tùy chọn).',
    ];
    return {
      reply: lines.join('\n'),
      matchedItems: lots[0]!.items.slice(0, 6),
      requestInput: 'receipt_optional',
      alerts,
    };
  }

  if (cmdLower === '/timanh' || cmdLower.startsWith('/timanh ')) {
    return {
      reply: 'Hãy chụp hoặc chọn 1 bức ảnh món đồ cần tìm, mình sẽ đối chiếu Vector + Vision trong kho ngay.',
      matchedItems: [],
      requestInput: 'visual_search',
      alerts,
    };
  }

  if (cmdLower === '/nhapkho' || cmdLower.startsWith('/nhapkho ')) {
    return {
      reply: 'Mở camera để chụp nhập 1 món hoặc Nhóm nhiều món vào lô hiện tại:',
      matchedItems: [],
      requestInput: 'capture_new',
      alerts,
    };
  }

  if (cmdLower === '/caidat' || cmdLower.startsWith('/caidat ')) {
    return {
      reply: 'Mình mở bảng Cài đặt (Watermark, Chiến lược giá/viết bài, Mật khẩu bảo mật kho & Gian hàng) cho bạn ngay đây:',
      matchedItems: [],
      requestInput: 'open_settings',
      alerts,
    };
  }

  if (cmdLower === '/dinhgia' || cmdLower.startsWith('/dinhgia ')) {
    const unpricedPrivate = items.filter(
      (i) => i.inventory_status === 'in_vault' && (!i.listed_price || i.listed_price <= 0)
    );
    if (unpricedPrivate.length === 0) {
      return {
        reply:
          '✨ Toàn bộ sản phẩm Private trong kho đều đã có giá bán! Gõ /public để xem các món sẵn sàng đưa lên gian hàng.',
        matchedItems: [],
        alerts,
      };
    }
    const lines = [
      `🏷️ Có **${unpricedPrivate.length} món Private** chưa đặt giá bán (đang có giá tham khảo AI):`,
      'Bạn có thể nói trực tiếp:',
      '• Đặt giá lẻ/nhóm: *"Đặt giá 250k cho mấy món gốm"*',
      '• Cân đối từ giá vốn + lãi: *"Mấy món này giá vốn 150k, lãi 40% rồi public luôn"*',
    ];
    return { reply: lines.join('\n'), matchedItems: unpricedPrivate.slice(0, 8), alerts };
  }

  if (cmdLower === '/public' || cmdLower.startsWith('/public ')) {
    const readyToPublish = items.filter(
      (i) => i.inventory_status === 'in_vault' && !i.is_precious && (i.listed_price ?? 0) > 0
    );
    if (readyToPublish.length === 0) {
      return {
        reply:
          'Chưa có món Private nào đã định giá sẵn sàng lên kệ. Gõ /dinhgia để đặt giá bán cho các món trong kho trước nhé.',
        matchedItems: [],
        alerts,
      };
    }
    return {
      reply: `🛍️ Có **${readyToPublish.length} món Private** đã có giá bán sẵn sàng Public lên gian hàng. Bạn muốn chuyển tất cả hay chỉ định khu vực/mã nào?`,
      matchedItems: readyToPublish.slice(0, 8),
      alerts,
    };
  }

  if (cmdLower === '/thongke' || cmdLower.startsWith('/thongke ')) {
    const reply = [
      `📊 **Tổng quan Kho hiện tại**`,
      `• Tổng tồn: ${stats.totalItems} món (Kho riêng: ${stats.inVaultCount} · Đang bán: ${stats.listedCount} · Đồ quý: ${stats.preciousCount} 🔒)`,
      `• Tổng giá vốn: ${security.maskCostOnGraph ? '•••••• (Đang ẩn)' : `${stats.totalCostVnd.toLocaleString('vi-VN')}đ`}`,
      `• Giá trị niêm yết: ${stats.totalListedValueVnd.toLocaleString('vi-VN')}đ`,
      `• Biến động tháng này: Nhập +${stats.inboundThisMonth} · Xuất -${stats.outboundThisMonth}`,
    ].join('\n');
    return { reply, matchedItems: [], alerts };
  }

  // Compact context for Gemini so it can answer ANY query and plan ANY command accurately
  const compactItems = items.slice(0, 100).map((i) => ({
    id: i.id,
    code: i.short_code,
    title: i.title,
    family: i.item_family,
    cat: i.category_slug,
    zone: i.zone_code,
    status: i.inventory_status,
    precious: i.is_precious,
    price: i.listed_price,
    ref_min: i.suggested_price_min ?? null,
    ref_max: i.suggested_price_max ?? null,
    cost: i.cost_price,
    qty: i.quantity,
    in_date: i.inbound_at.slice(0, 10),
    out_date: i.outbound_at ? i.outbound_at.slice(0, 10) : null,
  }));

  const systemPrompt = [
    'Bạn là Trợ lý Điều hành Kho & Tài sản Vật lý thông minh (tiếng Việt).',
    'Mọi hoạt động của kho đều có thể điều khiển qua câu lệnh có cấu trúc dưới đây.',
    `Sơ đồ Khu vực hiện có: ${JSON.stringify(zones.map((z) => ({ code: z.code, name: z.name })))}`,
    `Thống kê kho: ${JSON.stringify(stats)}`,
    `Danh sách sản phẩm trong kho (tối đa 100 món gần nhất): ${JSON.stringify(compactItems)}`,
    '',
    'QUY TẮC TRẢ LỜI — CHỈ TRẢ VỀ DUY NHẤT 1 JSON HỢP LỆ (KHÔNG MARKDOWN):',
    '{',
    '  "reply": "Câu trả lời ngắn gọn, tự nhiên, rõ ràng bằng tiếng Việt cho chủ kho",',
    '  "matched_item_ids": ["uuid1", "uuid2"],',
    '  "command": null | {',
    '    "type": "create_quick_product | upsert_zones | assign_zone | set_cost_prices | allocate_receipt_cost | update_prices | set_price_by_margin | set_inventory_status | bulk_sell_except_precious | toggle_precious | update_item_fields | delete_products | reveal_cost_report",',
    '    "summary": "Mô tả ngắn lệnh sẽ làm gì",',
    '    "productIds": ["uuid..."],',
    '    "params": {}',
    '  }',
    '}',
    '',
    'Hướng dẫn params theo từng command.type:',
    '- create_quick_product: params = { title: "Tên món", zone_code?: "A", quantity?: 1, cost_price?: 150000, reference_price?: 300000, listed_price?: 350000, item_family?: "Bình gốm", condition_notes?: "...", is_precious?: false } (tạo nhanh sản phẩm mới từ lời nói/chat vào kho Private)',
    '- upsert_zones: params = { zones: [{ code: "A", name: "Khu A - Tranh", description: "..." }] }',
    '- assign_zone: productIds = [...], params = { zone_code: "B" }',
    '- set_cost_prices: productIds = [...], params = { cost_price: 250000, notes: "..." }',
    '- allocate_receipt_cost: productIds = [...], params = { total_amount_vnd: 3000000, shipping_fee_vnd: 0, allocation_method: "by_market_value" | "equal", supplier_name: "..." }',
    '- update_prices: productIds = [...], params = { fixed_price?: 500000, percent_delta?: -20, scenario?: "clearance"|"quick_pass"|"standard"|"collectible" }',
    '- set_price_by_margin: productIds = [...], params = { margin_percent: 35, cost_price?: 200000, auto_publish?: true } (tự động tính giá bán = giá vốn * (1 + margin_percent/100), tùy chọn chuyển luôn sang Public)',
    '- set_inventory_status: productIds = [...], params = { inventory_status: "in_vault"|"listed"|"reserved"|"sold", sold_price?: 500000 }',
    '- bulk_sell_except_precious: params = { zone_code?: "A", scenario?: "quick_pass"|"clearance" }',
    '- toggle_precious: productIds = [...], params = { is_precious: true | false }',
    '- update_item_fields: productIds = [...], params = { item_family?: "...", condition_notes?: "..." }',
    '- delete_products: productIds = [...]',
    '- reveal_cost_report: params = {}',
    'Nếu người dùng gửi kèm ảnh biên lai, hãy đọc tổng tiền, ngày, phí ship và đề xuất allocate_receipt_cost vào các món phù hợp (hoặc hỏi xác nhận món nào nếu mơ hồ).',
  ].join('\n');

  const ai = createGeminiClient();
  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
    { text: systemPrompt },
    { text: `Yêu cầu của chủ kho: "${userMessage}"` },
  ];
  if (receiptImage) {
    parts.push({ inlineData: { data: receiptImage.base64, mimeType: receiptImage.mimeType } });
  }

  const response = await ai.models.generateContent({
    model: APP_CONFIG.ai.model,
    contents: [{ role: 'user', parts }],
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: 1536,
    },
  });

  const parsed = safeParseAiJson(response.text?.trim() || '{}') as {
    reply?: string;
    matched_item_ids?: string[];
    command?: InventoryCommand | null;
  };

  const byId = new Map(items.map((i) => [i.id, i]));
  const matchedItems = (parsed.matched_item_ids ?? [])
    .map((id) => byId.get(id))
    .filter((i): i is InventoryItemRecord => Boolean(i))
    .slice(0, 12);

  const reply = parsed.reply?.trim() || 'Mình đã kiểm tra kho của bạn.';
  let executedSummary: string | undefined;
  let pendingAction: PendingCommandEnvelope | undefined;

  if (parsed.command && parsed.command.type) {
    const evalResult = evaluateCommandGuardrails(parsed.command, items, security);
    if (evalResult.level === 'auto') {
      const exec = await executeInventoryCommand(supabase, sellerId, parsed.command, items);
      executedSummary = exec.message;
    } else {
      pendingAction = {
        command: parsed.command,
        level: evalResult.level,
        affectedCount: evalResult.affectedCount,
        reason: evalResult.reason,
      };
    }
  }

  // Persist chat turns (best effort)
  await supabase
    .from('inventory_chat_messages')
    .insert([
      { seller_id: sellerId, role: 'user', content: userMessage },
      {
        seller_id: sellerId,
        role: 'assistant',
        content: executedSummary ? `${reply}\n\n✅ ${executedSummary}` : reply,
      },
    ])
    .then(() => undefined, () => undefined);

  return { reply, matchedItems, executedSummary, pendingAction, alerts };
}

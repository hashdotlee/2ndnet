export const DIM_WIDTH_KEY = 'dim_width_cm';
export const DIM_HEIGHT_KEY = 'dim_height_cm';
export const DIM_DEPTH_KEY = 'dim_depth_cm';
export const DIM_SOURCE_KEY = 'dim_source';
export const DIM_REF_LABEL_KEY = 'dim_ref_label';

export const DIMENSION_ATTRIBUTE_KEYS = new Set<string>([
  DIM_WIDTH_KEY,
  DIM_HEIGHT_KEY,
  DIM_DEPTH_KEY,
  DIM_SOURCE_KEY,
  DIM_REF_LABEL_KEY,
]);

export type DimensionSource =
  | 'label_ocr'
  | 'web_spec'
  | 'reference_object'
  | 'context_estimate'
  | 'seller_manual';

export type ReferenceObjectType =
  | 'a4_paper'
  | 'id_card'
  | 'ballpoint_pen'
  | 'aa_battery'
  | 'aaa_battery'
  | 'hand_span'
  | 'soda_can'
  | 'wall_outlet'
  | 'floor_tile_60'
  | 'floor_tile_40';

export interface ReferenceObjectSpec {
  id: ReferenceObjectType;
  label: string;
  longCm: number;
  shortCm: number;
  planar2D: boolean; // true if both axes are reliable for 2D scale calibration
}

export const REFERENCE_OBJECTS: Record<ReferenceObjectType, ReferenceObjectSpec> = {
  a4_paper: {
    id: 'a4_paper',
    label: 'Tờ giấy A4 (29.7×21cm)',
    longCm: 29.7,
    shortCm: 21.0,
    planar2D: true,
  },
  id_card: {
    id: 'id_card',
    label: 'Thẻ cứng chuẩn (8.56×5.4cm)',
    longCm: 8.56,
    shortCm: 5.4,
    planar2D: true,
  },
  ballpoint_pen: {
    id: 'ballpoint_pen',
    label: 'Bút bi tiêu chuẩn (~14.3cm)',
    longCm: 14.3,
    shortCm: 1.0,
    planar2D: false,
  },
  aa_battery: {
    id: 'aa_battery',
    label: 'Viên pin tiểu AA (5.05cm)',
    longCm: 5.05,
    shortCm: 1.45,
    planar2D: false,
  },
  aaa_battery: {
    id: 'aaa_battery',
    label: 'Viên pin đũa AAA (4.45cm)',
    longCm: 4.45,
    shortCm: 1.05,
    planar2D: false,
  },
  hand_span: {
    id: 'hand_span',
    label: 'Gang tay người lớn (~20cm)',
    longCm: 20.0,
    shortCm: 9.0,
    planar2D: false,
  },
  soda_can: {
    id: 'soda_can',
    label: 'Lon nước 330ml (11.5×6.6cm)',
    longCm: 11.5,
    shortCm: 6.6,
    planar2D: true,
  },
  wall_outlet: {
    id: 'wall_outlet',
    label: 'Ổ điện âm tường (~12×7cm)',
    longCm: 12.0,
    shortCm: 7.0,
    planar2D: true,
  },
  floor_tile_60: {
    id: 'floor_tile_60',
    label: 'Gạch nền 60×60cm',
    longCm: 60.0,
    shortCm: 60.0,
    planar2D: true,
  },
  floor_tile_40: {
    id: 'floor_tile_40',
    label: 'Gạch nền 40×40cm',
    longCm: 40.0,
    shortCm: 40.0,
    planar2D: true,
  },
};

export interface ProductDimensions {
  widthCm: number | null;
  heightCm: number | null;
  depthCm: number | null;
  source: DimensionSource;
  refLabel?: string;
}

function roundCm(val: number): number {
  if (val < 10) return Math.round(val * 10) / 10;
  return Math.round(val * 2) / 2; // round to nearest 0.5 cm for >= 10cm
}

/**
 * Computes real-world width & height (in cm) of a target object from normalized
 * [ymin, xmin, ymax, xmax] bounding boxes (0..1000 scale) using a known reference object.
 */
export function computeDimensionsFromBoxes(
  refType: ReferenceObjectType,
  refBox: [number, number, number, number],
  targetBox: [number, number, number, number]
): { widthCm: number; heightCm: number; refLabel: string } | null {
  const spec = REFERENCE_OBJECTS[refType];
  if (!spec) return null;

  const [rYmin, rXmin, rYmax, rXmax] = refBox;
  const [tYmin, tXmin, tYmax, tXmax] = targetBox;

  const refW = Math.abs(rXmax - rXmin);
  const refH = Math.abs(rYmax - rYmin);
  const targetW = Math.abs(tXmax - tXmin);
  const targetH = Math.abs(tYmax - tYmin);

  if (Math.max(refW, refH) < 8 || targetW < 8 || targetH < 8) {
    return null;
  }

  let cmPerUnitX: number;
  let cmPerUnitY: number;

  if (spec.planar2D && Math.min(refW, refH) >= 16) {
    // Align longer bounding-box axis with longer physical side of the planar reference object
    const refIsHorizontal = refW >= refH;
    const realRefW = refIsHorizontal ? spec.longCm : spec.shortCm;
    const realRefH = refIsHorizontal ? spec.shortCm : spec.longCm;
    cmPerUnitX = realRefW / refW;
    cmPerUnitY = realRefH / refH;
  } else {
    // Slender / 1D reference (pen, battery, handspan): use dominant axis or diagonal if angled
    const dominantUnits =
      Math.min(refW, refH) > Math.max(refW, refH) * 0.35
        ? Math.hypot(refW, refH)
        : Math.max(refW, refH);
    const isotropic = spec.longCm / dominantUnits;
    cmPerUnitX = isotropic;
    cmPerUnitY = isotropic;
  }

  const widthCm = roundCm(targetW * cmPerUnitX);
  const heightCm = roundCm(targetH * cmPerUnitY);

  if (widthCm <= 0 || heightCm <= 0 || widthCm > 1000 || heightCm > 1000) {
    return null;
  }

  return { widthCm, heightCm, refLabel: spec.label };
}

function toPositiveNumber(val: unknown): number | null {
  if (typeof val === 'number' && !Number.isNaN(val) && val > 0) return roundCm(val);
  if (typeof val === 'string' && val.trim()) {
    const num = Number(val.trim());
    if (!Number.isNaN(num) && num > 0) return roundCm(num);
  }
  return null;
}

export function getProductDimensions(
  attributes?: Record<string, string | number | string[]> | null
): ProductDimensions | null {
  if (!attributes) return null;
  const widthCm = toPositiveNumber(attributes[DIM_WIDTH_KEY]);
  const heightCm = toPositiveNumber(attributes[DIM_HEIGHT_KEY]);
  const depthCm = toPositiveNumber(attributes[DIM_DEPTH_KEY]);

  if (!widthCm && !heightCm && !depthCm) return null;

  const rawSource = attributes[DIM_SOURCE_KEY];
  const source: DimensionSource =
    rawSource === 'label_ocr' ||
    rawSource === 'web_spec' ||
    rawSource === 'reference_object' ||
    rawSource === 'context_estimate' ||
    rawSource === 'seller_manual'
      ? rawSource
      : 'context_estimate';

  const rawRef = attributes[DIM_REF_LABEL_KEY];
  const refLabel = typeof rawRef === 'string' && rawRef.trim() ? rawRef.trim() : undefined;

  return { widthCm, heightCm, depthCm, source, refLabel };
}

export function applyDimensionsToAttributes(
  attributes: Record<string, string | number | string[]>,
  dims: Partial<ProductDimensions> | null
): Record<string, string | number | string[]> {
  const next = { ...attributes };
  if (!dims || (!dims.widthCm && !dims.heightCm && !dims.depthCm)) {
    delete next[DIM_WIDTH_KEY];
    delete next[DIM_HEIGHT_KEY];
    delete next[DIM_DEPTH_KEY];
    delete next[DIM_SOURCE_KEY];
    delete next[DIM_REF_LABEL_KEY];
    return next;
  }

  if (dims.widthCm && dims.widthCm > 0) next[DIM_WIDTH_KEY] = roundCm(dims.widthCm);
  else delete next[DIM_WIDTH_KEY];

  if (dims.heightCm && dims.heightCm > 0) next[DIM_HEIGHT_KEY] = roundCm(dims.heightCm);
  else delete next[DIM_HEIGHT_KEY];

  if (dims.depthCm && dims.depthCm > 0) next[DIM_DEPTH_KEY] = roundCm(dims.depthCm);
  else delete next[DIM_DEPTH_KEY];

  next[DIM_SOURCE_KEY] = dims.source ?? 'seller_manual';
  if (dims.refLabel) next[DIM_REF_LABEL_KEY] = dims.refLabel;
  else delete next[DIM_REF_LABEL_KEY];

  return next;
}

export function getDimensionSourceBadge(dims: ProductDimensions): string {
  switch (dims.source) {
    case 'label_ocr':
      return 'Chuẩn từ tem/thước';
    case 'web_spec':
      return 'Thông số hãng';
    case 'reference_object':
      return dims.refLabel ? `Đo qua ${dims.refLabel.split(' (')[0]}` : 'Đo qua vật chuẩn';
    case 'seller_manual':
      return 'Shop xác nhận';
    case 'context_estimate':
    default:
      return 'Ước lượng tương đối';
  }
}

export function formatDimensionNumbers(dims: ProductDimensions, compact = false): string {
  const parts: string[] = [];
  if (dims.widthCm) parts.push(compact ? `${dims.widthCm}` : `Ngang ${dims.widthCm}`);
  if (dims.heightCm) parts.push(compact ? `${dims.heightCm}` : `Cao ${dims.heightCm}`);
  if (dims.depthCm) parts.push(compact ? `${dims.depthCm}` : `Sâu ${dims.depthCm}`);
  if (parts.length === 0) return '';
  const prefix = dims.source === 'context_estimate' ? '~' : '';
  return `${prefix}${parts.join(' × ')} cm`;
}

export function formatRelativeComparison(dims: ProductDimensions): string {
  const w = dims.widthCm ?? 0;
  const h = dims.heightCm ?? 0;
  const maxSide = Math.max(w, h, dims.depthCm ?? 0);
  if (maxSide <= 0) return '';

  if (maxSide <= 8) {
    const ratio = Math.max(0.5, Math.round((maxSide / 5.05) * 10) / 10);
    return `Cỡ ~${ratio} viên pin tiểu AA`;
  }
  if (maxSide <= 19) {
    const ratio = Math.max(0.5, Math.round((maxSide / 14.3) * 10) / 10);
    return `Dài ~${ratio} cây bút bi`;
  }
  if (maxSide <= 24) {
    return 'Cỡ khoảng 1 gang tay người lớn (~20cm)';
  }
  if (w > 0 && h > 0 && maxSide <= 95) {
    const a4Area = 21 * 29.7;
    const itemArea = w * h;
    const sheets = Math.round((itemArea / a4Area) * 10) / 10;
    if (sheets >= 0.4 && sheets <= 1.3) return 'Tương đương ~1 tờ giấy A4';
    if (sheets > 1.3) return `Diện tích cỡ ~${Math.round(sheets * 2) / 2} tờ giấy A4`;
  }
  if (maxSide > 95) {
    const sofaPercent = Math.round(((w || maxSide) / 200) * 100);
    return `Bằng ~${Math.min(150, Math.max(20, sofaPercent))}% chiều ngang ghế sofa 2m`;
  }
  return `Cạnh lớn nhất ~${Math.round((maxSide / 20) * 10) / 10} gang tay`;
}

export function isDecorOrArtCategory(slug?: string | null, title?: string | null): boolean {
  const text = `${slug ?? ''} ${title ?? ''}`.toLowerCase();
  return /tranh|khung|poster|art|painting|decor|trang-tri|trang trí|guong|gương|tuong|tượng|gom|gốm|lo-hoa|lọ hoa|binh|bình|den|đèn|dong-ho-treo|kệ|noi-that/.test(
    text
  );
}

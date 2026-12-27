export const UI_CONFIG = {
  camera: {
    maxPhotosPerProduct: 8,
    maxDimensionPx: 1920,
    webpQuality: 0.9,
    viewfinderRatio: '1 / 1',
  },
  gallery: {
    gridColumnsMobile: 2,
    gridColumnsDesktop: 4,
    hoverCycleIntervalMs: 900,
  },
  shorts: {
    slideDurationMs: 2400,
    autoAdvanceNextPost: true,
    preloadNextPosts: 2,
  },
} as const;

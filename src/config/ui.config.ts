export const UI_CONFIG = {
  camera: {
    maxPhotosPerProduct: 8,
    maxDimensionPx: 1280,
    webpQuality: 0.82,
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

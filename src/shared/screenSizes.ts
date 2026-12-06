/**
 * Output sizes by screen shape (round 42): small screens (a lobby TV, an old projector) up to 4K, 5K and 8K LED walls and TVs.
 * Every size is within what the output accepts (640–7680 wide, 360–4320 high). Any other size can still be typed as a custom size.
 */
export interface ScreenSize { w: number; h: number; label: string }
export interface ScreenShape { id: string; label: string; sizes: ScreenSize[] }

export const SCREEN_SHAPES: ScreenShape[] = [
  { id: '16:9', label: '16:9 (widescreen)', sizes: [
    { w: 854, h: 480, label: 'SD 480p (small, light)' }, { w: 1280, h: 720, label: 'HD 720p' }, { w: 1600, h: 900, label: 'HD+ 900p' },
    { w: 1920, h: 1080, label: 'Full HD 1080p' }, { w: 2560, h: 1440, label: 'QHD 1440p' }, { w: 3200, h: 1800, label: 'QHD+ 1800p' },
    { w: 3840, h: 2160, label: '4K UHD' }, { w: 5120, h: 2880, label: '5K' }, { w: 7680, h: 4320, label: '8K UHD' }] },
  { id: '16:10', label: '16:10 (laptop screens, some projectors)', sizes: [
    { w: 1280, h: 800, label: 'WXGA' }, { w: 1440, h: 900, label: 'WXGA+' }, { w: 1680, h: 1050, label: 'WSXGA+' }, { w: 1920, h: 1200, label: 'WUXGA' },
    { w: 2560, h: 1600, label: 'WQXGA' }, { w: 3840, h: 2400, label: 'WQUXGA (4K)' }] },
  { id: '4:3', label: '4:3 (older projectors)', sizes: [
    { w: 800, h: 600, label: 'SVGA (small)' }, { w: 1024, h: 768, label: 'XGA' }, { w: 1400, h: 1050, label: 'SXGA+' }, { w: 1600, h: 1200, label: 'UXGA' },
    { w: 2048, h: 1536, label: 'QXGA' }, { w: 2880, h: 2160, label: '4K 4:3' }] },
  { id: '21:9', label: '21:9 (ultrawide)', sizes: [
    { w: 2560, h: 1080, label: 'UW-FHD' }, { w: 3440, h: 1440, label: 'UW-QHD' }, { w: 5120, h: 2160, label: '5K2K' }] },
  { id: '32:9', label: '32:9 (super wide, two screens side by side)', sizes: [
    { w: 3840, h: 1080, label: 'Dual Full HD' }, { w: 5120, h: 1440, label: 'Dual QHD' }, { w: 7680, h: 2160, label: 'Dual 4K' }] },
  { id: '9:16', label: '9:16 (portrait screens)', sizes: [
    { w: 720, h: 1280, label: 'HD portrait' }, { w: 1080, h: 1920, label: 'Full HD portrait' }, { w: 1440, h: 2560, label: 'QHD portrait' }, { w: 2160, h: 3840, label: '4K portrait' }] }
]

const ratioOf = (id: string): number => { const [a, b] = id.split(':').map(Number); return a / b }

/** The shape a size belongs to (1366 × 768 counts as 16:9), or null for a custom shape. */
export function shapeOf(w: number, h: number): ScreenShape | null {
  if (!(w > 0 && h > 0)) return null
  return SCREEN_SHAPES.find((s) => Math.abs(w / h - ratioOf(s.id)) / ratioOf(s.id) < 0.01) ?? null
}

/** The size in another shape closest in height to the current one (so 4K stays about 4K). */
export function sizeInShape(shape: ScreenShape, h: number): ScreenSize {
  return shape.sizes.reduce((best, s) => (Math.abs(s.h - h) < Math.abs(best.h - h) ? s : best), shape.sizes[0])
}

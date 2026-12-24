/* Depth in three steps of one warm hue, told apart by lightness: the shallower a quake, the more it
   stands out from the map. Red is not among them; it is kept for danger. */

export type DepthBand = 'shallow' | 'medium' | 'deep'

/** The quietest step has an outline, so it does not sink into land or sea. */
export const DEPTH_BANDS: Record<DepthBand, { range: string, light: string, dark: string }> = {
  shallow: { range: 'under 70 km', light: '#863e02', dark: '#ffcb70' },
  medium: { range: '70 to 300 km', light: '#d37812', dark: '#c38323' },
  deep: { range: 'over 300 km', light: '#f4bc74', dark: '#7a4c17' },
}

export const depthBand = (depth: number | null): DepthBand => ((depth ?? 0) < 70 ? 'shallow' : depth! <= 300 ? 'medium' : 'deep')
/** For a style attribute; follows the page's theme. */
export const depthFill = (band: DepthBand) => `light-dark(${DEPTH_BANDS[band].light}, ${DEPTH_BANDS[band].dark})`

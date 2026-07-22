/**
 * Quality gate. Inside Electron we always have a real GPU; embedded or
 * headless webviews (no preload bridge) may run software GL that loses the
 * context under heavy shaders — those get the lightweight path.
 */
export const HAS_FULL_GPU = typeof window.termispoof?.getSnapshot === 'function'

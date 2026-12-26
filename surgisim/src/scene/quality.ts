const KEY = 'surgisim-detailed';

/** Detailed graphics unless the person turned them off or there is no real GPU. */
export function prefersDetail(): boolean {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === 'true';
  } catch {
    // Storage can be blocked; fall through to detection.
  }
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const renderer = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(renderer);
}

export function saveDetail(detailed: boolean): void {
  try {
    localStorage.setItem(KEY, String(detailed));
  } catch {
    // Not remembered, still applied for this visit.
  }
}

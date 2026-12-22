// GPU time per frame from EXT_disjoint_timer_query_webgl2. Unlike FPS it keeps moving under the 60 fps cap,
// so it shows how much headroom is left. Results arrive a few frames late, so queries rotate through a small pool.
const POOL_SIZE = 4; // queries in flight; more than the GPU lags behind the CPU

/**
 * @param {WebGL2RenderingContext} gl
 * @returns {{ supported: boolean, begin(): void, end(): void, takeAverageMs(): number }}
 *   takeAverageMs: mean of the frames measured since the last call, NaN if none finished
 */
export function createGpuTimer(gl) {
  const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let totalMs = 0, measured = 0;
  const timer = {
    supported: !!extension, begin() {}, end() {},
    takeAverageMs() { const average = totalMs / measured; totalMs = measured = 0; return average; },
  };
  if (!extension) return timer;

  /** @type {WebGLQuery[]} */
  const waiting = []; // oldest first
  /** @type {WebGLQuery[]} */
  const free = [];
  let running = /** @type {WebGLQuery | null} */ (null);

  /** Collect finished queries, oldest first; stop at the first one still running on the GPU. */
  const collect = () => {
    while (waiting.length) {
      const query = waiting[0];
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
      waiting.shift();
      // a disjoint event (GPU reset, power state change) makes the result meaningless: drop it
      if (!gl.getParameter(extension.GPU_DISJOINT_EXT)) { totalMs += gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; measured++; }
      free.push(query);
    }
  };

  timer.begin = () => {
    collect();
    if (running || waiting.length >= POOL_SIZE) return; // the GPU is far behind: skip this frame rather than stall
    running = free.pop() ?? gl.createQuery();
    if (running) gl.beginQuery(extension.TIME_ELAPSED_EXT, running);
  };
  timer.end = () => {
    if (!running) return;
    gl.endQuery(extension.TIME_ELAPSED_EXT);
    waiting.push(running);
    running = null;
  };
  return timer;
}

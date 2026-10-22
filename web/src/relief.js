// Relief tiles of the today era (the hillshade) through a protocol of our own. MapLibre gives a console
// error for each tile that fails; when the AWS Terrain Tiles cannot be reached (offline, blocked), this
// protocol answers with flat tiles instead. One request tests the server first, the others wait for
// it; when the test fails, or FAILURES_TO_STOP tile requests in a row fail after the server worked, the
// tiles are flat and the next test comes a minute later, so the console gets a few errors, not one per tile.

/** The protocol name of the relief tile URLs (`relief://host/path` is fetched as `https://host/path`). */
export const RELIEF_PROTOCOL = 'relief';
/** AWS Terrain Tiles (public open data, no key), terrarium encoding. */
export const RELIEF_TILES = `${RELIEF_PROTOCOL}://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`;
/** How long (ms) after the server failed the tiles stay flat before it is tried again. */
export const RETRY_MS = 60000;
/** Failed tile requests in a row (after a working one) that count as a server failure; one bad tile does not. */
export const FAILURES_TO_STOP = 3;

/** A 256 px terrarium tile at sea level everywhere (red 128, green 0, blue 0): no shading. */
const FLAT_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAIAAADTED8xAAAB+0lEQVR42u3TQQkAAAjAwEU3un8reHAJBmsK3pIAA4ABwABgADAAGAAMAAYAA4ABwABgADAAGAAMAAYAA4ABwABgADAAGAAMAAYAA4ABwABgADAAGAAMAAYAA4ABwABgADAAGAAMAAYAA4ABwABgADAAGAAMAAYAA4ABwAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgAJMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAyAASTAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAYAAwABgADgAHAAGAAMAAGAAOAAcAAYAAwABgADAAGAAOAAcAAYAAwABgADAAGAAOAAcAAYAAwABgADAAGAAOAAcAAYAAwABgADAAGAAOAAcAAYAAwABgADAAGAAOAAcAAYAAwABgADADHAnGpB4FDLHHvAAAAAElFTkSuQmCC';

/** A new copy of the flat tile (MapLibre may hand the buffer to a worker, which detaches it). */
export function flatTile() {
  const bin = atob(FLAT_PNG);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { data: bytes.buffer };
}

/** Resolves when `promise` settles; rejects at once when `signal` aborts first. */
function unlessAborted(promise, signal) {
  if (!signal) return promise;
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    });
  });
}

/**
 * A relief tile loader for `maplibregl.addProtocol`. `fetchFn` and `now` are for the tests; each call of
 * `createReliefProtocol` has its own server state.
 */
export function createReliefProtocol(fetchFn = (...a) => fetch(...a), now = () => performance.now()) {
  let up = false; // a request has worked since the last server failure
  let failedAt = -Infinity; // the time of the last server failure
  let failures = 0; // failed tile requests in a row while up
  let probe = null; // the request that tests the server now; the others wait for it

  async function get(url, signal) {
    const res = await fetchFn(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.arrayBuffer();
  }

  return async ({ url }, abortController) => {
    const signal = abortController?.signal;
    const src = url.replace(/^[a-z]+:/, 'https:');
    while (!up) {
      if (now() - failedAt < RETRY_MS) return flatTile();
      if (!probe) break; // this request tests the server
      // Then look again: up, failed, or the test was cancelled (a new test starts). A tile the map no
      // longer needs stops waiting at once.
      await unlessAborted(probe, signal);
    }
    const testing = !up;
    const run = (async () => {
      try {
        const data = await get(src, signal);
        up = true;
        failures = 0;
        return { data };
      } catch (e) {
        if (signal?.aborted) throw e; // a tile the map no longer needs: no failure
        failures++;
        if (testing || failures >= FAILURES_TO_STOP) {
          up = false;
          failures = 0;
          failedAt = now();
        }
        return flatTile();
      }
    })();
    if (testing) probe = run.then(() => {}, () => {}).finally(() => { probe = null; });
    return run;
  };
}

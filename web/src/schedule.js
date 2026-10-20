// Rate limits for work that user input can trigger many times per second.

/** Runs `fn` at most once per animation frame (after the last call in that frame). */
export function perFrame(fn, requestFrame = (cb) => requestAnimationFrame(cb)) {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    requestFrame(() => {
      pending = false;
      fn();
    });
  };
}

/** Runs `fn` once, `ms` after the first call of a burst; later calls in the burst join it. */
export function trailing(fn, ms) {
  let timer = null;
  return () => {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
  };
}

/**
 * Runs `fn` once, `ms` after the last call of a burst: each call starts the wait again.
 * `flush()` runs `fn` at once and cancels the waiting call.
 */
export function debounce(fn, ms) {
  let timer = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const call = () => {
    cancel();
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
  };
  call.flush = () => {
    cancel();
    fn();
  };
  return call;
}

/**
 * Runs `fn` at once on the first call, then at most once per `ms`: a call inside the interval waits
 * for its end, and only the last waiting call runs (with its arguments).
 * `flush()` runs a waiting call at once.
 */
export function throttle(fn, ms) {
  let timer = null;
  let waiting = null; // the arguments of the waiting call; null if no call waits
  const run = (args) => {
    fn(...args);
    timer = setTimeout(() => {
      timer = null;
      if (waiting) call.flush();
    }, ms);
  };
  const call = (...args) => {
    if (timer === null) run(args);
    else waiting = args;
  };
  call.flush = () => {
    if (!waiting) return;
    const args = waiting;
    waiting = null;
    if (timer !== null) clearTimeout(timer);
    run(args);
  };
  return call;
}

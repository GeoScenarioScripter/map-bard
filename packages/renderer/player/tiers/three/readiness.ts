type Waiter = { resolve: () => void; reject: (error: Error) => void };

// Only a successful draw counts. All waiters follow the active scene, even if it
// changes while a model is decoding. A superseded scene cannot extend the deadline.
export function readiness(
  repaint: () => void,
  blocked: () => string | undefined,
  report: (error: Error) => void,
) {
  const waiters = new Set<Waiter>();
  let frames = 0,
    active = false,
    disposed = false,
    failure: Error | undefined;
  function finish() {
    for (const waiter of waiters) {
      if (failure) waiter.reject(failure);
      else waiter.resolve();
    }
    waiters.clear();
  }
  function fail(error: Error) {
    if (disposed || failure) return;
    failure = error;
    finish();
    report(error);
  }
  function dirty() {
    if (disposed || failure) return;
    frames = 0;
    repaint();
  }
  return {
    dirty,
    fail,
    active(value: boolean) {
      active = value;
      if (value) dirty();
      else {
        frames = 0;
        // A scene handoff unbinds its predecessor before binding its own layers.
        queueMicrotask(() => {
          if (!active) finish();
        });
      }
    },
    drew() {
      if (!active || disposed || failure) return;
      frames = blocked() ? 0 : frames + 1;
      if (frames >= 2) finish();
      else if (frames && waiters.size) repaint();
    },
    whenDrawn(): Promise<void> {
      if (failure) return Promise.reject(failure);
      if (!active || (!blocked() && frames >= 2)) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const deadline = setTimeout(
          () =>
            fail(Error('Three tier timed out waiting for ' + (blocked() ?? 'two rendered frames'))),
          10000,
        );
        let ticks = 0;
        const retry = setInterval(() => {
          if (!blocked() || ++ticks % 5 === 0) repaint();
        }, 100);
        function clear() {
          clearTimeout(deadline);
          clearInterval(retry);
        }
        waiters.add({
          resolve() {
            clear();
            resolve();
          },
          reject(error) {
            clear();
            reject(error);
          },
        });
        repaint();
      });
    },
    dispose() {
      disposed = true;
      failure ??= Error('Three tier disposed');
      finish();
    },
  };
}

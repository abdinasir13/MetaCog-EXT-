export function oneAtATime(run: () => Promise<void>): () => Promise<void> {
  let runsWanted = 0;
  const request = async () => {
    runsWanted += 1;
    if (runsWanted > 1) return;
    let runsDone = 0;
    try {
      while (runsDone < runsWanted) {
        runsDone = runsWanted;
        await run();
      }
    } finally {
      const requestWaiting = runsDone < runsWanted;
      runsWanted = 0;
      if (requestWaiting) void request();
    }
  };
  return request;
}

export function oncePerFrame(
  run: () => void,
  requestFrame: (callback: () => void) => unknown,
): () => void {
  let requested = false;
  return () => {
    if (requested) return;
    requested = true;
    requestFrame(() => {
      requested = false;
      run();
    });
  };
}

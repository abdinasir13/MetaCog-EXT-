export function oneAtATime(run: () => Promise<void>): () => Promise<void> {
  let runsWanted = 0;
  return async () => {
    runsWanted += 1;
    if (runsWanted > 1) return;
    try {
      let runsDone = 0;
      while (runsDone < runsWanted) {
        runsDone = runsWanted;
        await run();
      }
    } finally {
      runsWanted = 0;
    }
  };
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

import * as fc from "fast-check";

export const stopSimplifyingAfterFiveSeconds: fc.UniversalPlugin = () => {
  let stopAt = Infinity;
  return {
    decorateRun: (run) => async (value, context) => {
      if (performance.now() >= stopAt) return new fc.PreconditionFailure(true);
      const result = await run(value, context);
      const failed =
        result !== null && !fc.PreconditionFailure.isFailure(result);
      if (failed) stopAt = Math.min(stopAt, performance.now() + 5000);
      return result;
    },
  };
};

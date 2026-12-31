import * as fc from "fast-check";

export const failAfterFiveSeconds = fc.interruptAfterTimeLimit(5000, {
  failOnInterrupt: true,
});

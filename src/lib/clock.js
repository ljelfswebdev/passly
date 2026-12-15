import { cache } from "react";
// One timestamp per server render, including the request that crosses midnight.
export const requestTime = cache(() => Date.now());

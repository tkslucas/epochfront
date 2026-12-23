import type { Drawn, Order } from "./WorldPicture.worker";

/** Draws a chart's sheet without holding up the page. */
export const drawAway = (order: Order, signal: AbortSignal): Promise<Drawn> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./WorldPicture.worker.ts", import.meta.url),
      { type: "module" },
    );
    signal.addEventListener("abort", () => {
      worker.terminate();
      reject(signal.reason);
    });
    worker.onmessage = (e: MessageEvent<Drawn>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message));
    };
    worker.postMessage(order);
  });

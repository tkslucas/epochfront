import type { Reply, Request } from "./Bank";
import { INSTRUMENTS } from "./instruments";

const port = globalThis as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage(reply: Reply, transfer: Transferable[]): void;
};

port.onmessage = ({ data: { key, instrument, midi, rate } }) => {
  const data = INSTRUMENTS[instrument].sample!(rate, midi);
  port.postMessage({ key, data }, [data.buffer]);
};

/* The tile painter, off the main thread. */
import { createTiler } from './tiler.js';

const tiler = createTiler((msg, transfer) => self.postMessage(msg, transfer || []));
self.onmessage = e => tiler.handle(e.data);
self.postMessage({ type: 'ready' });

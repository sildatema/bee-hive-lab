import { makeContext } from './score.js';
import { optimize } from './optimize.js';
onmessage = ({ data }) => {
  try {
    const ctx = makeContext(data.context);
    postMessage({ done: optimize(data.cells, ctx, data.options, p => postMessage({ progress: p })) });
  } catch (e) { postMessage({ error: String(e?.message ?? e) }); }
};

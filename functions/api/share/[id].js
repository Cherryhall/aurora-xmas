import { ID, json, key, partKey } from '../../../lib/gift.js';

/** 按编号取回一份礼物，过期或不存在返回 404 */
export async function onRequestGet({ params, env }) {
  if (!ID.test(params.id)) return json({ error: 'not-found' }, 404);
  const gift = env.GIFT_KV
    ? await env.GIFT_KV.get(key(params.id))
    : (await env.GIFTS.get(key(params.id)))?.body;
  if (!gift) return json({ error: 'not-found' }, 404);
  const parts = typeof gift === 'string' && /^parts:([1-9]\d*)$/.exec(gift);
  const body = parts ? readParts(env.GIFT_KV, params.id, Number(parts[1])) : gift;
  return new Response(body, {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function readParts(store, id, count) {
  let index = 0;
  let reader;
  let cancelled = false;
  return new ReadableStream({
    async pull(controller) {
      while (!cancelled) {
        if (!reader) {
          if (index === count) return controller.close();
          const part = await store.get(partKey(id, index++), 'stream');
          if (cancelled) return part?.cancel();
          if (!part) throw new Error('Gift part missing');
          reader = part.getReader();
        }
        const result = await reader.read();
        if (cancelled) return;
        if (!result.done) return controller.enqueue(result.value);
        reader.releaseLock();
        reader = undefined;
      }
    },
    async cancel(reason) {
      cancelled = true;
      await reader?.cancel(reason);
    },
  });
}

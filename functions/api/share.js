import { clean, json, key, LIMIT, newId } from '../../lib/gift.js';

/** 收下一棵树的照片、视频和音乐，存成一份礼物，返回它的编号 */
export async function onRequestPost(context) {
  const response = await saveGift(context);
  response.headers.set("Access-Control-Allow-Origin", "*");
  return response;
}

async function saveGift({ request, env }) {
  const declared = Number(request.headers.get('content-length'));
  if (declared > LIMIT) return json({ error: 'too-large' }, 413);
  const text = await request.text();
  if (text.length > LIMIT) return json({ error: 'too-large' }, 413);

  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  const id = newId();
  const gift = clean(input, id);
  if (!gift) return json({ error: 'bad-request' }, 400);

  const saved = JSON.stringify(gift);
  if (env.GIFT_KV) {
    if (new TextEncoder().encode(saved).byteLength > 25 * 1024 * 1024) {
      return json({ error: 'too-large' }, 413);
    }
    await env.GIFT_KV.put(key(id), saved, { expirationTtl: 30 * 86400 });
    return json({ id }, 201);
  }

  await env.GIFTS.put(key(id), saved, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  });
  return json({ id }, 201);
}

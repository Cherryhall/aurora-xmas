import { json } from '../../lib/gift.js';

// Older pages may still try to upload a new gift after sharing links were retired.
export function onRequestPost() {
  const response = json({ error: 'sharing-disabled' }, 410);
  response.headers.set('Access-Control-Allow-Origin', '*');
  return response;
}
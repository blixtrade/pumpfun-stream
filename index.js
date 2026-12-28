import { call, addr, API, KEY_URL, MemecoinApiError } from './lib/client.js';
import { usd, pct, num, short, ago, yes, table } from './lib/format.js';
export { API, KEY_URL, MemecoinApiError };
export const USAGE = 'Usage: pumpfun-stream [launches|graduations|trades|recent] [--mint <mint>] [--limit 20] [--json]';

export const recent = ({ type = 'launches', limit = 20, ...o } = {}) => {
  const l = Number(limit);
  if (!Number.isInteger(l) || l < 1 || l > 300) throw new Error('USAGE');
  return call('/v1/memecoin/stream/recent', { ...o, query: { type, limit: l } });
};

/** Live events over WebSocket (Node 22+, or pass your own WebSocket class). Returns the socket. onError/onClose get the socket's error and close events. */
export function stream({ channel = 'launches', mint, onEvent, onError, onClose, key = process.env.MEMECOINAPI_KEY, WebSocketImpl = globalThis.WebSocket } = {}) {
  if (!key) throw new MemecoinApiError('No API key. Make one at ' + KEY_URL + ', then: export MEMECOINAPI_KEY=c2a_...', 401, 'missing_api_key');
  if (!WebSocketImpl) throw new Error('This Node has no WebSocket. Use Node 22+, pass WebSocketImpl (e.g. from the ws package), or use recent().');
  const ws = new WebSocketImpl(API.replace(/^http/, 'ws') + '/v1/memecoin/stream?key=' + encodeURIComponent(key));
  ws.onopen = () => ws.send(JSON.stringify(mint ? { subscribe: channel, mint } : { subscribe: channel }));
  ws.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch { return; } if (e.type !== 'subscribed') onEvent?.(e); };
  ws.onerror = (e) => onError?.(e);
  ws.onclose = (e) => onClose?.(e);
  return ws;
}

export const line = (e) => [new Date(e.at || Date.now()).toLocaleTimeString(), e.type, e.symbol || e.side || '', e.type === 'trade' ? num(e.sol, 3) + ' SOL' : e.dex || '', e.mint].filter(Boolean).join('  ');

export const view = (d) => table(d.events || [], [['WHEN', (e) => ago(e.at)], ['TYPE', (e) => e.type], ['TICKER', (e) => e.symbol], ['DEV BUY', (e) => e.creator_bought_sol == null ? '-' : num(e.creator_bought_sol) + ' SOL'], ['MINT', (e) => e.mint]]);

export async function run(args) {
  const what = args._[0] || 'launches';
  if (what === 'recent') { const data = await recent({ type: args.type || 'launches', limit: Number(args.limit) || 20 }); return { data, text: view(data) }; }
  if (!globalThis.WebSocket) { console.error('No WebSocket in this Node (needs 22+): showing the latest events over HTTP instead.'); const data = await recent({ type: what === 'graduations' ? 'graduations' : 'launches' }); return { data, text: view(data) }; }
  // Settles when the socket errors or closes (the caller, e.g. cli.js, prints the message to stderr and exits non-zero).
  return new Promise((resolve, reject) => {
    stream({
      channel: what,
      mint: args.mint,
      onEvent: (e) => console.log(args.json ? JSON.stringify(e) : line(e)),
      onError: (e) => reject(new Error('Stream error: ' + (e?.message || 'WebSocket connection failed'))),
      onClose: (e) => reject(new Error('Stream closed by server' + (e?.code ? ' (code ' + e.code + (e.reason ? ': ' + e.reason : '') + ')' : ''))),
    });
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { stream } from '../index.js';

class FakeWebSocket {
  static last = null;
  constructor(url) { this.url = url; this.sent = []; FakeWebSocket.last = this; }
  send(data) { this.sent.push(data); }
}

test('stream passes WebSocket error and close events to onError and onClose', () => {
  const errors = [];
  const closes = [];
  const ws = stream({
    key: 'c2a_test',
    WebSocketImpl: FakeWebSocket,
    onError: (e) => errors.push(e),
    onClose: (e) => closes.push(e),
  });

  assert.equal(ws, FakeWebSocket.last);
  assert.equal(typeof ws.onerror, 'function');
  assert.equal(typeof ws.onclose, 'function');

  ws.onerror({ message: 'boom' });
  ws.onclose({ code: 1008, reason: 'invalid key' });

  assert.equal(errors.length, 1);
  assert.equal(errors[0].message, 'boom');
  assert.equal(closes.length, 1);
  assert.equal(closes[0].code, 1008);
  assert.equal(closes[0].reason, 'invalid key');
});

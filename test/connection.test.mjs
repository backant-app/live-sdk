import test from "node:test";
import assert from "node:assert/strict";
import { createConnection, reconnectDelayMs } from "../dist/connection.js";

class FakeEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;
  static all = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    FakeEventSource.all.push(this);
  }
  close() {
    this.readyState = 2;
  }
  connected(clientId) {
    this.readyState = 1;
    this.onmessage({ data: JSON.stringify({ type: "connected", clientId }) });
  }
  fail(readyState) {
    this.readyState = readyState;
    this.onerror({});
  }
}

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "log", () => {});
  FakeEventSource.all = [];
  globalThis.EventSource = FakeEventSource;
  let n = 0;
  return createConnection({
    baseUrl: "http://x",
    serverId: "s",
    authToken: () => `token-${++n}`,
  });
}

test("opens a new connection with a fresh token after the browser gives up", async (t) => {
  const connection = setup(t);
  const ids = [];
  connection.addMessageHandler((e) => ids.push(JSON.parse(e.data).clientId));
  const first = connection.connect();
  FakeEventSource.all[0].connected("a");
  await first;

  FakeEventSource.all[0].fail(FakeEventSource.CLOSED);
  assert.equal(connection.getClientId(), null);
  t.mock.timers.tick(1_000);
  FakeEventSource.all[1].fail(FakeEventSource.CLOSED);
  t.mock.timers.tick(2_000);
  FakeEventSource.all[2].connected("b");

  assert.equal(FakeEventSource.all.length, 3);
  assert.match(FakeEventSource.all[2].url, /token=token-3/);
  assert.equal(connection.getClientId(), "b");
  assert.deepEqual(ids, ["a", "b"]);
});

test("leaves the retry to the browser while it is still retrying", async (t) => {
  const connection = setup(t);
  connection.addMessageHandler(() => {});
  const first = connection.connect();
  FakeEventSource.all[0].connected("a");
  await first;
  FakeEventSource.all[0].fail(FakeEventSource.CONNECTING);
  t.mock.timers.tick(60_000);
  assert.equal(FakeEventSource.all.length, 1);
  FakeEventSource.all[0].connected("b");
  assert.equal(connection.getClientId(), "b");
});

test("stops retrying when nothing is listening", async (t) => {
  const connection = setup(t);
  const handler = () => {};
  connection.addMessageHandler(handler);
  const first = connection.connect();
  FakeEventSource.all[0].fail(FakeEventSource.CLOSED);
  await assert.rejects(first, /Live connection failed/);
  connection.removeMessageHandler(handler);
  t.mock.timers.tick(60_000);
  assert.equal(FakeEventSource.all.length, 1);
});

test("backoff grows from one second and stays within thirty", () => {
  assert.equal(reconnectDelayMs(0, () => 1), 1_000);
  assert.equal(reconnectDelayMs(3, () => 0), 4_000);
  assert.equal(reconnectDelayMs(20, () => 1), 30_000);
});

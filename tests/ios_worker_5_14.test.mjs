// 5.14: cykl zycia produkcyjnego workera AVIF.
// Syntetyczny worker pozwala zatrzymac init/encode, wyslac pozne zdarzenia
// i sprawdzic terminate/revoke bez czekania 30 s oraz bez drugiej kopii kodu.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createWebIosAdapter } from "../src/arkadia_arkszept/arkszept_ios.js";
import { IMAGE_FORMAT_AVIF, IOS_RUNG_TIMEOUT_MS } from "../src/arkadia_arkszept/ios.js";

const originals = {
  document: globalThis.document,
  createImageBitmap: globalThis.createImageBitmap,
  ImageData: globalThis.ImageData,
  Worker: globalThis.Worker,
  fetch: globalThis.fetch,
  createObjectURL: URL.createObjectURL,
  revokeObjectURL: URL.revokeObjectURL,
};
const had = Object.fromEntries(Object.keys(originals).map((key) => [
  key, key === "createObjectURL" || key === "revokeObjectURL"
    ? key in URL : key in globalThis,
]));

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function flush(rounds = 12) {
  for (let i = 0; i < rounds; i += 1) await Promise.resolve();
}

async function until(predicate, label) {
  for (let i = 0; i < 40; i += 1) {
    if (predicate()) return;
    await flush(2);
  }
  throw new Error("Nie osiagnieto stanu: " + label);
}

function watch(promise) {
  const outcome = { status: "pending", value: null, error: null };
  promise.then(
    (value) => { outcome.status = "fulfilled"; outcome.value = value; },
    (error) => { outcome.status = "rejected"; outcome.error = error; },
  );
  return outcome;
}

function installEnvironment(options = {}) {
  const state = {
    workers: [], createdUrls: [], revokedUrls: [], fetches: 0,
    blobs: new Map(), urlSeq: 0,
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      return {
        width: 0,
        height: 0,
        getContext(kind) {
          assert.equal(kind, "2d");
          return {
            putImageData() {},
            getImageData(x, y, width, height) {
              return { data: new Uint8ClampedArray(width * height * 4).fill(127) };
            },
          };
        },
      };
    },
  };
  globalThis.ImageData = class {
    constructor(data, width, height) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
  URL.createObjectURL = (blob) => {
    const url = "blob:test-avif-" + ++state.urlSeq;
    state.createdUrls.push(url);
    state.blobs.set(url, blob);
    return url;
  };
  URL.revokeObjectURL = (url) => { state.revokedUrls.push(url); };
  globalThis.fetch = () => {
    state.fetches += 1;
    if (options.fetchGate) return options.fetchGate.promise;
    return Promise.resolve({ text: async () => "export default Module;" });
  };
  globalThis.Worker = class FakeWorker {
    constructor(url) {
      if (!state.blobs.has(url)) throw new Error("Nieznany Blob URL workera");
      this.url = url;
      this.onmessage = null;
      this.onerror = null;
      this.messages = [];
      this.terminateCalls = 0;
      state.workers.push(this);
    }
    postMessage(message) {
      this.messages.push(message);
      if (options.postThrows) throw new Error("fake: postMessage padl");
      if (message.type === "init") {
        if (options.init === "ready") {
          queueMicrotask(() => this.emit({ type: "ready" }));
        } else if (options.init === "error") {
          queueMicrotask(() => this.emit({
            type: "error", id: "__init__", message: "fake: init padl",
          }));
        }
      } else if (message.type === "encode") {
        if (options.encode === "ready") {
          queueMicrotask(() => this.emit({
            type: "encoded", id: message.id, buf: new Uint8Array([7, 8, 9]).buffer,
          }));
        } else if (options.encode === "error") {
          queueMicrotask(() => this.emit({
            type: "error", id: message.id, message: "fake: encode padl",
          }));
        }
      }
    }
    emit(data) {
      if (this.onmessage) this.onmessage({ data });
    }
    fail(message = "fake: awaria workera") {
      if (this.onerror) this.onerror({ message });
    }
    terminate() { this.terminateCalls += 1; }
  };
  return state;
}

function decoded() {
  return { width: 16, height: 8, rgba: new Uint8Array(16 * 8 * 4).fill(127) };
}

function encode(adapter) {
  return adapter.encodeImage(decoded(), 16, 40, IMAGE_FORMAT_AVIF, false);
}

async function cleanup(adapter, state, operation) {
  try { adapter.close?.(); } catch { /* sprzatanie po zamierzonej awarii */ }
  for (const worker of state.workers) {
    try { worker.fail("sprzatanie testu"); } catch { /* juz odlaczony */ }
  }
  await flush();
  await operation.catch(() => null);
}

after(() => {
  for (const [key, value] of Object.entries(originals)) {
    if (key === "createObjectURL" || key === "revokeObjectURL") {
      if (had[key]) URL[key] = value;
      else delete URL[key];
    } else if (had[key]) {
      globalThis[key] = value;
    } else {
      delete globalThis[key];
    }
  }
});

test("5.14: sprawny worker jest uzywany ponownie bez zwalniania zasobow", async () => {
  const state = installEnvironment({ init: "ready", encode: "ready" });
  const adapter = createWebIosAdapter();
  try {
    assert.deepEqual(Array.from(await encode(adapter)), [7, 8, 9]);
    assert.deepEqual(Array.from(await encode(adapter)), [7, 8, 9]);
    assert.equal(state.workers.length, 1);
    assert.equal(state.fetches, 1);
    assert.equal(state.createdUrls.length, 1);
    assert.equal(state.revokedUrls.length, 0);
    assert.equal(state.workers[0].terminateCalls, 0);
  } finally {
    await cleanup(adapter, state, Promise.resolve());
  }
});

test("5.14: timeout init konczy zadanie, zwalnia workera i odtwarza go pozniej", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const state = installEnvironment({ init: "pending", encode: "ready" });
  const adapter = createWebIosAdapter();
  const operation = encode(adapter);
  const outcome = watch(operation);
  try {
    await until(() => state.workers.length === 1 &&
      state.workers[0].messages.some((m) => m.type === "init"), "init");
    t.mock.timers.tick(IOS_RUNG_TIMEOUT_MS);
    await flush();
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, [state.workers[0].url]);
    assert.ok(await operation instanceof Uint8Array, "plan B konczy operacje po timeoutcie");
    assert.equal(outcome.status, "fulfilled");
    state.workers[0].emit({ type: "ready" });
    await flush();
    assert.equal(outcome.status, "fulfilled", "pozne ready nie zmienia wyniku");
  } finally {
    await cleanup(adapter, state, operation);
  }
});

test("5.14: timeout encode odrzuca oczekujace zadanie i zwalnia zasob", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const state = installEnvironment({ init: "ready", encode: "pending" });
  const adapter = createWebIosAdapter();
  const operation = encode(adapter);
  const outcome = watch(operation);
  try {
    await until(() => state.workers.length === 1 &&
      state.workers[0].messages.some((m) => m.type === "encode"), "encode");
    t.mock.timers.tick(IOS_RUNG_TIMEOUT_MS);
    await flush();
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, [state.workers[0].url]);
    assert.ok(await operation instanceof Uint8Array, "plan B konczy operacje po timeoutcie");
    assert.equal(outcome.status, "fulfilled");
    state.workers[0].emit({
      type: "encoded", id: "1", buf: new Uint8Array([1]).buffer,
    });
    await flush();
    assert.ok(outcome.value instanceof Uint8Array);
  } finally {
    await cleanup(adapter, state, operation);
  }
});

test("5.14: onerror wywoluje wspolny teardown, a close jest idempotentne", async () => {
  const state = installEnvironment({ init: "ready", encode: "pending" });
  const adapter = createWebIosAdapter();
  const operation = encode(adapter);
  watch(operation);
  try {
    await until(() => state.workers.length === 1 &&
      state.workers[0].messages.some((m) => m.type === "encode"), "encode");
    state.workers[0].fail("fake: worker padl");
    assert.ok(await operation instanceof Uint8Array, "plan B po onerror");
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, [state.workers[0].url]);
    adapter.close();
    adapter.close();
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, [state.workers[0].url]);
  } finally {
    await cleanup(adapter, state, Promise.resolve());
  }
});

test("5.14: blad protokolu uniewaznia generacje i kolejny encode tworzy nowy worker", async () => {
  const state = installEnvironment({ init: "ready", encode: "error" });
  const adapter = createWebIosAdapter();
  const first = encode(adapter);
  try {
    assert.ok(await first instanceof Uint8Array, "pierwszy plan B");
    assert.equal(state.workers.length, 1);
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, [state.workers[0].url]);
    assert.ok(await encode(adapter) instanceof Uint8Array, "drugi plan B");
    assert.equal(state.workers.length, 2, "kontrolowane odtworzenie zasobu");
    assert.equal(state.workers[1].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, state.workers.map((worker) => worker.url));
  } finally {
    await cleanup(adapter, state, first);
  }
});

test("5.14: close podczas pobierania odrzuca operacje i blokuje pozny start", async () => {
  const fetchGate = deferred();
  const state = installEnvironment({ fetchGate, init: "ready", encode: "ready" });
  const adapter = createWebIosAdapter();
  const operation = encode(adapter);
  const outcome = watch(operation);
  try {
    await until(() => state.fetches === 1, "fetch");
    adapter.close();
    adapter.close();
    await flush();
    assert.equal(outcome.status, "rejected");
    assert.match(outcome.error?.message || "", /zamknięty/);
    fetchGate.resolve({ text: async () => "export default Module;" });
    await flush();
    assert.equal(state.workers.length, 0, "pozny fetch nie tworzy workera");
    assert.equal(state.createdUrls.length, 0, "pozny fetch nie tworzy Blob URL");
    await assert.rejects(encode(adapter), /zamknięty/);
    assert.equal(state.workers.length, 0);
  } finally {
    fetchGate.reject(new Error("sprzatanie testu"));
    await cleanup(adapter, state, operation);
  }
});

test("5.14: close odrzuca pending encode, odwoluje URL i ignoruje pozny wynik", async () => {
  const state = installEnvironment({ init: "ready", encode: "pending" });
  const adapter = createWebIosAdapter();
  const operation = encode(adapter);
  const outcome = watch(operation);
  try {
    await until(() => state.workers.length === 1 &&
      state.workers[0].messages.some((m) => m.type === "encode"), "encode");
    adapter.close();
    await flush();
    assert.equal(outcome.status, "rejected");
    assert.match(outcome.error?.message || "", /zamknięty/);
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.deepEqual(state.revokedUrls, [state.workers[0].url]);
    state.workers[0].emit({
      type: "encoded", id: "1", buf: new Uint8Array([1]).buffer,
    });
    await flush();
    assert.equal(outcome.status, "rejected");
    adapter.close();
    assert.equal(state.workers[0].terminateCalls, 1);
    assert.equal(state.revokedUrls.length, 1);
    await assert.rejects(encode(adapter), /zamknięty/);
  } finally {
    await cleanup(adapter, state, operation);
  }
});

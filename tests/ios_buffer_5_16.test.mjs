// 5.16: dokladny zakres Uint8Array dla Blob, WASM i transferu workera.
// Biezace Blob([bytes]) i slice(byteOffset, byteOffset+byteLength) sa juz
// poprawne; testy behawioralne chronia ten kontrakt, a kontrola zrodla wymaga
// jednej wspolnej funkcji kopiujacej dokladny widok na wszystkich sciezkach.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWebIosAdapter } from "../src/arkadia_arkszept/arkszept_ios.js";
import { IMAGE_FORMAT_AVIF, IMAGE_FORMAT_WEBP } from "../src/arkadia_arkszept/ios.js";

const source = readFileSync(
  new URL("../src/arkadia_arkszept/arkszept_ios.js", import.meta.url), "utf8");
const keys = ["document", "createImageBitmap", "ImageData", "Worker", "fetch"];
const originals = Object.fromEntries(keys.map((key) => [key, globalThis[key]]));
const had = Object.fromEntries(keys.map((key) => [key, key in globalThis]));
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

function png1x1() {
  const bytes = new Uint8Array(24);
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  bytes.set(signature);
  new DataView(bytes.buffer).setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, 1);
  new DataView(bytes.buffer).setUint32(20, 1);
  return bytes;
}

function installEnvironment() {
  const state = {
    decodeBlobs: [], imageUrlBlobs: [], workers: [], transfers: [],
    pixels: new Uint8ClampedArray([127, 127, 127, 255]),
  };
  globalThis.ImageData = class {
    constructor(data, width, height) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
  globalThis.createImageBitmap = async (blob) => {
    state.decodeBlobs.push(blob);
    return {
      width: 1, height: 1, closed: false,
      close() { this.closed = true; },
    };
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      return {
        width: 0, height: 0,
        getContext(kind) {
          assert.equal(kind, "2d");
          return {
            putImageData() {},
            drawImage() {},
            getImageData(x, y, width, height) {
              assert.equal(width, 1);
              assert.equal(height, 1);
              return { data: state.pixels };
            },
          };
        },
      };
    },
  };
  URL.createObjectURL = (blob) => {
    state.imageUrlBlobs.push(blob);
    return "blob:test-5-16";
  };
  URL.revokeObjectURL = () => {};
  globalThis.fetch = async () => ({ text: async () => "export default Module;" });
  globalThis.Worker = class {
    constructor(url) {
      this.url = url;
      this.onmessage = null;
      this.onerror = null;
      state.workers.push(this);
    }
    postMessage(message) {
      if (message.type === "init") {
        queueMicrotask(() => this.onmessage?.({ data: { type: "ready" } }));
      } else if (message.type === "encode") {
        state.transfers.push(new Uint8Array(message.rgba));
        queueMicrotask(() => this.onmessage?.({ data: {
          type: "encoded", id: message.id, buf: new Uint8Array([9]).buffer,
        } }));
      }
    }
    terminate() {}
  };
  return state;
}

after(() => {
  for (const key of keys) {
    if (had[key]) globalThis[key] = originals[key];
    else delete globalThis[key];
  }
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

test("5.16: jedna funkcja dokladnego widoku obsluguje Blob, WASM i transfer", () => {
  assert.match(source, /function exactArrayBuffer\(bytes\)/);
  assert.ok(source.includes("const wasm = exactArrayBuffer(wasmFromB64(AVIF_WASM_B64));"));
  assert.ok(source.includes("const buf = exactArrayBuffer(pxU8);"));
  assert.ok(source.includes("const blob = new Blob([exactArrayBuffer(bytes)]);"));
  assert.ok(source.includes(
    "return URL.createObjectURL(new Blob([exactArrayBuffer(bytes)], { type: mime }));"));
  assert.ok(!source.includes("new Blob([bytes])"));
  assert.ok(!source.includes("pxU8.buffer.slice("));
});

test("5.16: dekoder otrzymuje wylacznie bajty subarray", async () => {
  const state = installEnvironment();
  const adapter = createWebIosAdapter();
  const payload = png1x1();
  const padded = new Uint8Array(payload.length + 19).fill(0xa5);
  padded.set(payload, 7);
  const view = padded.subarray(7, 7 + payload.length);
  const decoded = await adapter.decodeImage(view);
  assert.equal(decoded.width, 1);
  assert.equal(decoded.height, 1);
  assert.equal(state.decodeBlobs.length, 1);
  assert.deepEqual(
    new Uint8Array(await state.decodeBlobs[0].arrayBuffer()), payload);
  adapter.close();
});

test("5.16: adres obrazu obejmuje wylacznie bajty subarray", async () => {
  const state = installEnvironment();
  const adapter = createWebIosAdapter();
  const padded = new Uint8Array([88, 88, 1, 2, 3, 4, 99, 99]);
  const view = padded.subarray(2, 6);
  const url = adapter.createImageUrl(view, IMAGE_FORMAT_WEBP);
  assert.equal(url, "blob:test-5-16");
  assert.equal(state.imageUrlBlobs.length, 1);
  assert.deepEqual(
    new Uint8Array(await state.imageUrlBlobs[0].arrayBuffer()),
    new Uint8Array([1, 2, 3, 4]));
  adapter.close();
});

test("5.16: transfer workera nie zawiera bajtow spoza widoku RGBA", async () => {
  const state = installEnvironment();
  const padded = new Uint8ClampedArray([77, 77, 77, 77, 77, 11, 12, 13, 14, 88, 88]);
  state.pixels = new Uint8ClampedArray(padded.buffer, 5, 4);
  const adapter = createWebIosAdapter();
  const result = await adapter.encodeImage({
    width: 1, height: 1, rgba: new Uint8Array([11, 12, 13, 14]),
  }, 1, 40, IMAGE_FORMAT_AVIF, false);
  assert.deepEqual(Array.from(result), [9]);
  assert.equal(state.transfers.length, 1);
  assert.deepEqual(Array.from(state.transfers[0]), [11, 12, 13, 14]);
  adapter.close();
});

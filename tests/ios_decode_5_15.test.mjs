// 5.15: metadane naglowkow i kontrolowany downscale podczas dekodowania.
// Syntetyczny dekoder udaje trzy zachowania silnika: resize dziala, opcje
// sa nieobslugiwane (TypeError) albo resize zostaje zignorowany.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import * as ios from "../src/arkadia_arkszept/ios.js";
import { createWebIosAdapter } from "../src/arkadia_arkszept/arkszept_ios.js";

const originals = {
  document: globalThis.document,
  createImageBitmap: globalThis.createImageBitmap,
};
const had = Object.fromEntries(Object.keys(originals).map((key) => [key, key in globalThis]));

function putText(bytes, offset, text) {
  for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i);
}

function put32(bytes, offset, value, little = false) {
  new DataView(bytes.buffer).setUint32(offset, value, little);
}

function put16(bytes, offset, value, little = false) {
  new DataView(bytes.buffer).setUint16(offset, value, little);
}

function png(width, height) {
  const bytes = new Uint8Array(24);
  putText(bytes, 0, "\x89PNG\r\n\x1a\n");
  put32(bytes, 8, 13);
  putText(bytes, 12, "IHDR");
  put32(bytes, 16, width);
  put32(bytes, 20, height);
  return bytes;
}

function gif(width, height) {
  const bytes = new Uint8Array(10);
  putText(bytes, 0, "GIF89a");
  put16(bytes, 6, width, true);
  put16(bytes, 8, height, true);
  return bytes;
}

function jpeg(width, height, exif = false) {
  const values = [0xff, 0xd8];
  if (exif) values.push(0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0);
  values.push(
    0xff, 0xc0, 0, 8, 8,
    (height >>> 8) & 255, height & 255,
    (width >>> 8) & 255, width & 255,
    1,
  );
  return new Uint8Array(values);
}

function webp(kind, width, height) {
  const bytes = new Uint8Array(30);
  putText(bytes, 0, "RIFF");
  putText(bytes, 8, "WEBP");
  putText(bytes, 12, kind);
  if (kind === "VP8X") {
    put32(bytes, 16, 10, true);
    const w = width - 1, h = height - 1;
    bytes[24] = w & 255;
    bytes[25] = (w >>> 8) & 255;
    bytes[26] = (w >>> 16) & 255;
    bytes[27] = h & 255;
    bytes[28] = (h >>> 8) & 255;
    bytes[29] = (h >>> 16) & 255;
  } else if (kind === "VP8 ") {
    put32(bytes, 16, 10, true);
    bytes[23] = 0x9d;
    bytes[24] = 0x01;
    bytes[25] = 0x2a;
    put16(bytes, 26, width, true);
    put16(bytes, 28, height, true);
  } else if (kind === "VP8L") {
    put32(bytes, 16, 5, true);
    bytes[20] = 0x2f;
    const bits = (width - 1) | ((height - 1) << 14);
    bytes[21] = bits & 255;
    bytes[22] = (bits >>> 8) & 255;
    bytes[23] = (bits >>> 16) & 255;
    bytes[24] = (bits >>> 24) & 255;
  }
  put32(bytes, 4, bytes.length - 8, true);
  return bytes;
}

function installDecoder({ width, height, honorResize = false, resizeError = null }) {
  const state = { calls: [], canvases: [], bitmaps: [] };
  globalThis.createImageBitmap = async (blob, options) => {
    state.calls.push({ blob, options });
    if (options && resizeError) throw resizeError;
    const resized = !!(options && honorResize);
    const bitmap = {
      width: resized ? options.resizeWidth : width,
      height: resized ? options.resizeHeight : height,
      closed: false,
      close() {
        this.closed = true;
        this.width = 0;
        this.height = 0;
      },
    };
    state.bitmaps.push(bitmap);
    return bitmap;
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      const canvas = {
        width: 0,
        height: 0,
        draws: [],
        gets: [],
        getContext(kind) {
          assert.equal(kind, "2d");
          return {
            drawImage(bitmap, ...rest) { canvas.draws.push({ bitmap, rest }); },
            getImageData(x, y, w, h) {
              canvas.gets.push({ x, y, w, h });
              return { data: new Uint8ClampedArray(w * h * 4).fill(127) };
            },
          };
        },
      };
      state.canvases.push(canvas);
      return canvas;
    },
  };
  return state;
}

after(() => {
  for (const [key, value] of Object.entries(originals)) {
    if (had[key]) globalThis[key] = value;
    else delete globalThis[key];
  }
});

test("5.15: parser odczytuje PNG, GIF, JPEG i trzy odmiany WebP", () => {
  assert.equal(typeof ios.readImageMetadata, "function");
  assert.deepEqual(ios.readImageMetadata(png(2048, 1024)), {
    width: 2048, height: 1024, allowResize: true,
  });
  assert.deepEqual(ios.readImageMetadata(gif(640, 480)), {
    width: 640, height: 480, allowResize: true,
  });
  assert.deepEqual(ios.readImageMetadata(jpeg(800, 600)), {
    width: 800, height: 600, allowResize: true,
  });
  assert.deepEqual(ios.readImageMetadata(jpeg(800, 600, true)), {
    width: 800, height: 600, allowResize: false,
  });
  for (const kind of ["VP8X", "VP8 ", "VP8L"]) {
    assert.deepEqual(ios.readImageMetadata(webp(kind, 320, 200)), {
      width: 320, height: 200, allowResize: true,
    });
  }
  const malformed = png(10, 20);
  put32(malformed, 8, 12);
  assert.equal(ios.readImageMetadata(malformed), null);
  assert.equal(ios.readImageMetadata(new Uint8Array([1, 2, 3])), null);
});

test("5.15: niebezpieczny wymiar naglowka zatrzymuje sie przed dekoderem", async () => {
  const state = installDecoder({ width: 16385, height: 1 });
  const adapter = createWebIosAdapter();
  await assert.rejects(
    adapter.decodeImage(png(16385, 1)),
    (error) => error && error.code === "IOS_DIMENSIONS_TOO_LARGE",
  );
  assert.equal(state.calls.length, 0, "dekoder nie zostal wywolany");
  assert.equal(state.canvases.length, 0, "canvas nie zostal zaalokowany");
});

test("5.15: obslugiwany resize ogranicza dekoder i canvas do 1024 px", async () => {
  const state = installDecoder({ width: 2048, height: 1024, honorResize: true });
  const adapter = createWebIosAdapter();
  const decoded = await adapter.decodeImage(png(2048, 1024));
  assert.deepEqual(state.calls[0].options, {
    resizeWidth: 1024, resizeHeight: 512, resizeQuality: "high",
  });
  assert.equal(state.calls.length, 1);
  assert.equal(decoded.width, 1024);
  assert.equal(decoded.height, 512);
  assert.equal(decoded.rgba.length, 1024 * 512 * 4);
  assert.equal(state.canvases[0].width, 1024);
  assert.equal(state.canvases[0].height, 512);
  assert.equal(state.bitmaps[0].closed, true);
});

test("5.15: TypeError opcji powoduje jeden pelny dekod i docelowy canvas", async () => {
  const state = installDecoder({
    width: 2048, height: 1024, resizeError: new TypeError("fake: brak opcji"),
  });
  const adapter = createWebIosAdapter();
  const decoded = await adapter.decodeImage(png(2048, 1024));
  assert.equal(state.calls.length, 2);
  assert.ok(state.calls[0].options, "pierwsza proba z resize");
  assert.equal(state.calls[1].options, undefined, "druga proba bez opcji");
  assert.equal(decoded.width, 1024);
  assert.equal(decoded.height, 512);
  assert.equal(state.canvases[0].width, 1024);
  assert.deepEqual(state.canvases[0].draws[0].rest, [0, 0, 1024, 512]);
});

test("5.15: zignorowany resize nie powoduje rasteryzacji pelnego zrodla", async () => {
  const state = installDecoder({ width: 2048, height: 1024, honorResize: false });
  const adapter = createWebIosAdapter();
  const decoded = await adapter.decodeImage(png(2048, 1024));
  assert.equal(state.calls.length, 1);
  assert.ok(state.calls[0].options);
  assert.equal(decoded.width, 1024);
  assert.equal(decoded.height, 512);
  assert.equal(state.canvases[0].width, 1024);
  assert.equal(state.canvases[0].height, 512);
  assert.deepEqual(state.canvases[0].draws[0].rest, [0, 0, 1024, 512]);
});

test("5.15: JPEG z EXIF zachowuje orientacje i pomija resize dekodera", async () => {
  const state = installDecoder({ width: 2048, height: 1024, honorResize: true });
  const adapter = createWebIosAdapter();
  const decoded = await adapter.decodeImage(jpeg(2048, 1024, true));
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].options, undefined);
  assert.equal(decoded.width, 1024);
  assert.equal(decoded.height, 512);
  assert.equal(state.canvases[0].width, 1024);
  assert.deepEqual(state.canvases[0].draws[0].rest, [0, 0, 1024, 512]);
});

test("5.15: blad obrazu podczas resize nie uruchamia drugiego dekodowania", async () => {
  const state = installDecoder({
    width: 2048, height: 1024, resizeError: new Error("fake: uszkodzony obraz"),
  });
  const adapter = createWebIosAdapter();
  await assert.rejects(adapter.decodeImage(png(2048, 1024)), /uszkodzony obraz/);
  assert.equal(state.calls.length, 1);
  assert.equal(state.canvases.length, 0);
});

test("5.15: nieznany naglowek i maly obraz zachowuja zwykly dekod", async () => {
  const state = installDecoder({ width: 300, height: 150 });
  const adapter = createWebIosAdapter();
  const decoded = await adapter.decodeImage(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].options, undefined);
  assert.equal(decoded.width, 300);
  assert.equal(decoded.height, 150);
  assert.equal(decoded.rgba.length, 300 * 150 * 4);
  assert.equal(state.canvases[0].width, 300);
  assert.deepEqual(state.canvases[0].draws[0].rest, [0, 0]);
  assert.equal(state.bitmaps[0].closed, true);
});

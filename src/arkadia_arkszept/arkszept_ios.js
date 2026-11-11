// arkszept_ios.js — adapter produkcyjny IoS (ArkSzept v1 pkt. 15).
// Port 1:1 rp 4.0.2 createWebIosAdapter (index.ts:606-706): dekodowanie
// createImageBitmap + canvas 2d, downscale do maxDim, enkodowanie AVIF
// (ravif WASM z bundle'a base64 — speed 8, decyzja 24; 7K-B1: enkod w Web
// Workerze z Blob URL, plan B main-thread przy braku workera/bledzie;
// subsample 0 = gray / 1 = yuv420p) albo WebP przez canvas.toBlob (fallback
// luma Rec.601 przy braku ctx.filter). Re-encode normatywny usuwa
// EXIF/metadane (15.5 pkt 2).
// MAIN world: modul wstrzykiwany jako <script type=module> na stronie
// arkadia.rpg.pl — createImageBitmap/canvas/toBlob dostepne (ryzyko 9).
// Testy wstrzykuja fake przez globalThis.__arkszeptIosAdapter (twin rp).
import createAvifEnc from "./avif_enc.js";
import { AVIF_WASM_B64 } from "./avif_wasm.js";
import {
  IMAGE_FORMAT_AVIF,
  validateDecodedImage,
  validateImageRungGeometry,
} from "./ios.js";

// binaria WASM z base64 bundle'a (strictny b64 — dane sa nasze);
// identyczna receptura jak w arkszept_audio.js
function wasmFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// 7K-B1: ravif AVIF w Web Workerze — enkod (speed 8, WASM ~sekundy na
// duzych pikselach) zdejmuje obliczenia z watku glownego (UI nie zawisa,
// kluczowe na WebKitGTK). Worker = classic z Blob URL: glue avif_enc.js
// pobierany tekstowo przez fetch, transformowany ESM -> classic (strip
// default export, import.meta.url -> self.location.href) i doklejany
// dispatch. arkadia.rpg.pl bez CSP (curl 2026-10-03, docs/plan-e2e-www.md
// §7K) — Blob URL dopuszczalny. Plan B: brak Worker/fetch albo init/encode
// error -> dotychczasowy main-thread (ravif ten sam, bitstream identyczny).
const WORKER_DISPATCH = `
// arkszept avif worker dispatch (doklejone po transformowanym glue)
var __arkszeptEnc = null;
self.onmessage = function (ev) {
  var m = ev.data;
  if (m.type === "init") {
    Module({ wasmBinary: new Uint8Array(m.wasm), locateFile: function (p) { return p; } })
      .then(function (M) { __arkszeptEnc = M.encode; self.postMessage({ type: "ready" }); })
      .catch(function (e) {
        self.postMessage({ type: "error", id: "__init__", message: String((e && e.message) || e) });
      });
  } else if (m.type === "encode") {
    try {
      var out = __arkszeptEnc(new Uint8Array(m.rgba), m.w, m.h, m.opts);
      if (!out) throw new Error("AVIF encode zwrocil null");
      var buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
      self.postMessage({ type: "encoded", id: m.id, buf: buf }, [buf]);
    } catch (e) {
      self.postMessage({ type: "error", id: m.id, message: String((e && e.message) || e) });
    }
  }
};
`;

export function createWebIosAdapter() {
  let avifMod = null;
  let avifWarm = null;
  async function avif() {
    if (!avifMod) {
      avifMod = await createAvifEnc({
        wasmBinary: wasmFromB64(AVIF_WASM_B64),
        locateFile: (p) => p,
      });
    }
    return avifMod;
  }
  // --- klient workera ravif (7K-B1): cached Worker, pending mapa po id ---
  let avifWorker = null;
  let avifWorkerBootP = null;
  let avifWorkerSeq = 0;
  const avifWorkerPending = new Map();
  function avifWorkerFailAll(err) {
    for (const p of avifWorkerPending.values()) p.reject(err);
    avifWorkerPending.clear();
  }
  function avifWorkerBoot() {
    if (avifWorker) return Promise.resolve(avifWorker);
    if (!avifWorkerBootP) {
      avifWorkerBootP = (async () => {
        if (typeof Worker !== "function" || typeof fetch !== "function")
          throw new Error("worker/fetch niedostepne");
        const glueUrl = new URL("./avif_enc.js", import.meta.url);
        const glueTxt = await (await fetch(glueUrl)).text();
        // ESM -> classic worker: strip default export, import.meta zakazany
        const src = glueTxt
          .split("export default Module;").join("")
          .split("import.meta.url").join("self.location.href")
          + "\n" + WORKER_DISPATCH;
        const w = new Worker(URL.createObjectURL(
          new Blob([src], { type: "text/javascript" })));
        w.onmessage = (ev) => {
          const m = ev.data;
          if (m.type === "ready") {
            const p = avifWorkerPending.get("__init__");
            if (p) { avifWorkerPending.delete("__init__"); p.resolve(w); }
            return;
          }
          const p = avifWorkerPending.get(m.id);
          if (!p) return;
          avifWorkerPending.delete(m.id);
          if (m.type === "encoded") p.resolve(new Uint8Array(m.buf));
          else p.reject(new Error(m.message || "worker error"));
        };
        w.onerror = (e) => {
          avifWorkerBootP = null; // jedna szansa na reboot przy nast. enkodzie
          avifWorkerFailAll(new Error("worker onerror: " + (e && e.message)));
        };
        const wasm = wasmFromB64(AVIF_WASM_B64).buffer.slice(0);
        const readyP = new Promise((resolve, reject) =>
          avifWorkerPending.set("__init__", { resolve, reject }));
        w.postMessage({ type: "init", wasm }, [wasm]);
        return readyP;
      })();
      // boot failure nie jest definitywny: nastepny enkod probuje od nowa
      // (np. chwilowy brak sieci przy fetch glue), fallback i tak chroni
      avifWorkerBootP.catch(() => { avifWorkerBootP = null; });
    }
    return avifWorkerBootP;
  }
  async function encodeAvif(pxU8, w, h, opts) {
    // proba workera (7K-B1); plan B = main-thread (dotychczasowy tor)
    try {
      const worker = await avifWorkerBoot();
      const id = ++avifWorkerSeq;
      const buf = pxU8.buffer.slice(pxU8.byteOffset, pxU8.byteOffset + pxU8.byteLength);
      return await new Promise((resolve, reject) => {
        avifWorkerPending.set(id, { resolve, reject });
        worker.postMessage({ type: "encode", id, rgba: buf, w, h, opts }, [buf]);
      });
    } catch {
      const M = await avif();
      const out = M.encode(pxU8, w, h, opts);
      if (!out) throw new Error("AVIF encode zwrocil null");
      return out;
    }
  }
  return {
    // warmup (pin planu W6.0): pre-instantiation WASM przy starcie —
    // pierwszy encode nie placi za start modulu; bezpieczny fail-silent.
    // 7K-B1: grzany tez worker (best-effort — plan B zostaje rozgrzany).
    warmup() {
      if (!avifWarm) avifWarm = avif().catch(() => null);
      avifWorkerBoot().catch(() => null);
      return avifWarm;
    },
    async decodeImage(bytes) {
      const blob = new Blob([bytes]);
      const bmp = await createImageBitmap(blob);
      try {
        // close() zeruje wymiary ImageBitmap (HTML spec; Chromium) —
        // wymiary czytamy PRZED close, inaczej encode dostaje 0x0
        const bmpW = bmp.width;
        const bmpH = bmp.height;
        const canvas = document.createElement("canvas");
        canvas.width = bmpW;
        canvas.height = bmpH;
        const g = canvas.getContext("2d");
        if (!g) throw new Error("brak canvas 2d");
        g.drawImage(bmp, 0, 0);
        const data = g.getImageData(0, 0, bmpW, bmpH);
        const decoded = {
          rgba: new Uint8Array(data.data.buffer.slice(0)),
          width: bmpW,
          height: bmpH,
        };
        validateDecodedImage(decoded);
        return decoded;
      } finally {
        bmp.close();
      }
    },
    async encodeImage(d, maxDim, quality, format, gray) {
      // downscale do maxDim (dluzsza krawedz), potem re-encode
      const geometry = validateImageRungGeometry(d, maxDim);
      const scale = Math.min(1, maxDim / Math.max(d.width, d.height));
      const w = geometry.width;
      const h = geometry.height;
      const canvas = document.createElement("canvas");
      canvas.width = d.width;
      canvas.height = d.height;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("brak canvas 2d");
      g.putImageData(
        new ImageData(new Uint8ClampedArray(d.rgba), d.width, d.height), 0, 0);
      let outW = d.width, outH = d.height, src = canvas;
      let scaled = canvas;
      if (scale < 1) {
        scaled = document.createElement("canvas");
        scaled.width = w;
        scaled.height = h;
        const g2 = scaled.getContext("2d");
        if (!g2) throw new Error("brak canvas 2d");
        g2.drawImage(src, 0, 0, w, h);
        outW = w;
        outH = h;
      }
      if (format === IMAGE_FORMAT_AVIF) {
        const g2 = scaled.getContext("2d");
        if (!g2) throw new Error("brak canvas 2d");
        const px = g2.getImageData(0, 0, outW, outH);
        // ravif subsample: 0 = GRAYSCALE (konwersja RGB -> luma
        // Rec.601 — celowo TYLKO dla trybu gray, nigdy dla koloru!),
        // 1 = yuv420p, 2 = yuv422p, 3 = yuv444p.
        // 7K-B1: enkod w Workerze (nie blokuje watku glownego), plan B
        // main-thread w encodeAvif przy braku workera/bledzie.
        return await encodeAvif(
          new Uint8Array(px.data.buffer, px.data.byteOffset, px.data.byteLength),
          outW, outH,
          {
            quality, qualityAlpha: quality, denoiseLevel: 0,
            tileRowsLog2: 0, tileColsLog2: 0, speed: 8,
            subsample: gray ? 0 : 1,
            chromaDeltaQ: false, sharpness: 0, enableSharpYUV: false,
            tune: 0, bitDepth: 8,
          });
      }
      if (gray) {
        // A3 (1a): WebP w skali szarosci — preferowany filtr CSS
        // (jeden pass GPU), fallback reczna luma Rec.601 (Safari
        // bez ctx.filter, stary Chromium)
        const g3 = scaled.getContext("2d");
        if (!g3) throw new Error("brak canvas 2d");
        if ("filter" in g3) {
          g3.filter = "grayscale(1)";
          g3.drawImage(src, 0, 0, outW, outH);
          g3.filter = "none";
        } else {
          const id = g3.getImageData(0, 0, outW, outH);
          const dd = id.data;
          for (let i = 0; i < dd.length; i += 4) {
            const l = (dd[i] * 299 + dd[i + 1] * 587 + dd[i + 2] * 114) / 1000;
            dd[i] = dd[i + 1] = dd[i + 2] = l;
          }
          g3.putImageData(id, 0, 0);
        }
      }
      const blob = await new Promise((r) =>
        scaled.toBlob(r, "image/webp", quality / 100));
      if (!blob) throw new Error("canvas.toBlob webp zwrocil null");
      return new Uint8Array(await blob.arrayBuffer());
    },
    createImageUrl(bytes, format) {
      const mime = format === IMAGE_FORMAT_AVIF ? "image/avif" : "image/webp";
      return URL.createObjectURL(new Blob([bytes], { type: mime }));
    },
  };
}

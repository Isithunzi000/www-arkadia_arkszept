// arkszept_ios.js — adapter produkcyjny IoS (ArkSzept v1 pkt. 15).
// Port 1:1 rp 4.0.2 createWebIosAdapter (index.ts:606-706): dekodowanie
// createImageBitmap + canvas 2d, downscale do maxDim, enkodowanie AVIF
// (ravif WASM z bundle'a base64 — speed 8, decyzja 24; subsample 0 = gray
// / 1 = yuv420p) albo WebP przez canvas.toBlob (fallback luma Rec.601 przy
// braku ctx.filter). Re-encode normatywny usuwa EXIF/metadane (15.5 pkt 2).
// MAIN world: modul wstrzykiwany jako <script type=module> na stronie
// arkadia.rpg.pl — createImageBitmap/canvas/toBlob dostepne (ryzyko 9).
// Testy wstrzykuja fake przez globalThis.__arkszeptIosAdapter (twin rp).
import createAvifEnc from "./avif_enc.js";
import { AVIF_WASM_B64 } from "./avif_wasm.js";
import { IMAGE_FORMAT_AVIF } from "./ios.js";

// binaria WASM z base64 bundle'a (strictny b64 — dane sa nasze);
// identyczna receptura jak w arkszept_audio.js
function wasmFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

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
  return {
    // warmup (pin planu W6.0): pre-instantiation WASM przy starcie —
    // pierwszy encode nie placi za start modulu; bezpieczny fail-silent
    warmup() {
      if (!avifWarm) avifWarm = avif().catch(() => null);
      return avifWarm;
    },
    async decodeImage(bytes) {
      const blob = new Blob([bytes]);
      const bmp = await createImageBitmap(blob);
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
      bmp.close();
      return {
        rgba: new Uint8Array(data.data.buffer.slice(0)),
        width: bmpW,
        height: bmpH,
      };
    },
    async encodeImage(d, maxDim, quality, format, gray) {
      // downscale do maxDim (dluzsza krawedz), potem re-encode
      const scale = Math.min(1, maxDim / Math.max(d.width, d.height));
      const w = Math.max(1, Math.round(d.width * scale));
      const h = Math.max(1, Math.round(d.height * scale));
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
        const M = await avif();
        const g2 = scaled.getContext("2d");
        if (!g2) throw new Error("brak canvas 2d");
        const px = g2.getImageData(0, 0, outW, outH);
        // ravif subsample: 0 = GRAYSCALE (konwersja RGB -> luma
        // Rec.601 — celowo TYLKO dla trybu gray, nigdy dla koloru!),
        // 1 = yuv420p, 2 = yuv422p, 3 = yuv444p.
        const out = M.encode(new Uint8Array(px.data.buffer), outW, outH, {
          quality, qualityAlpha: quality, denoiseLevel: 0,
          tileRowsLog2: 0, tileColsLog2: 0, speed: 8,
          subsample: gray ? 0 : 1,
          chromaDeltaQ: false, sharpness: 0, enableSharpYUV: false,
          tune: 0, bitDepth: 8,
        });
        if (!out) throw new Error("AVIF encode zwrocil null");
        return out;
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

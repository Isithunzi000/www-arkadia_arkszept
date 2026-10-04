// arkszept_audio.js — adapter produkcyjny VoS (fala W5-krok 4, port rp 4.0.2
// createWebVosAdapter z index.ts). Kontrakt = deps.audio z arkadia_arkszept:
// start/stop (nagrywanie), encodeCodec2/decodeCodec2 (WASM z bundle'a),
// playPcm/playWebm (odtwarzanie), decodeAudioFile/encodeOpusWebm (tor
// plikowy). W testach adapter wstrzykuje sie przez globalThis
// .__arkszeptVosAdapter — ta sama szew co w rp (twin W5.6).
import createArkszeptCodec2 from "./arkszept_codec2.js";
import createArkszeptOpus from "./arkszept_opus.js";
import { CODEC2_WASM_B64, OPUS_WASM_B64 } from "./vos_wasm.js";
import { muxOpusWebM, demuxOpusWebM } from "./webm.js";
import { downmixToMono, resampleTo8k } from "./vos.js";

// binaria WASM z base64 bundle'a (strictny b64 — dane sa nasze)
function wasmFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function createWebVosAdapter() {
  let stream = null;
  let ctx = null;
  let recorder = null;
  let pcmChunks = [];
  let webmChunks = [];
  let processor = null;
  let c2Mod = null;
  let opusMod = null;
  let playCtx = null;

  async function c2() {
    if (!c2Mod) {
      c2Mod = await createArkszeptCodec2({ wasmBinary: wasmFromB64(CODEC2_WASM_B64) });
    }
    return c2Mod;
  }

  async function opus() {
    if (!opusMod) {
      opusMod = await createArkszeptOpus({ wasmBinary: wasmFromB64(OPUS_WASM_B64) });
    }
    return opusMod;
  }

  return {
    async start() {
      // spec 16.6 pkt 1a: mono + echokancelaria + noise + AGC
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      // Firefox (i starszy Safari): MediaStreamSource podpiety do
      // AudioContextu o sample-rate innym niz urzadzenie rzuca
      // NotSupportedError przy connect (brak resamplingu miedzy
      // rate). Zmierzone e2e na firefox-1495 (PW 1.56, 2026-09-22).
      // Fallback: tor w natywnym rate urzadzenia — stop() i tak
      // resampluje do 8 kHz (galeaz sr !== 8000).
      const setupGraph = (c) => {
        const src = c.createMediaStreamSource(stream);
        // ScriptProcessor: brak osobnego pliku workletu w bundlu:
        pcmChunks = [];
        processor = c.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (ev) => {
          pcmChunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
        };
        src.connect(processor);
        processor.connect(c.destination);
      };
      ctx = new AudioContext({ sampleRate: 8000 });
      try {
        setupGraph(ctx);
      } catch (graphErr) {
        await ctx.close().catch(() => undefined);
        ctx = new AudioContext();
        setupGraph(ctx);
      }
      // kandydat Opus rownolegle (wybor po trimie — drabinka)
      webmChunks = [];
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
        recorder = new MediaRecorder(stream, {
          mimeType: "audio/webm;codecs=opus",
          audioBitsPerSecond: 6000,
        });
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) webmChunks.push(e.data);
        };
        recorder.start();
      }
    },
    async stop() {
      if (recorder && recorder.state !== "inactive") {
        const done = new Promise((r) => {
          recorder.onstop = () => r();
        });
        recorder.stop();
        await done;
      }
      if (processor) processor.disconnect();
      if (ctx) await ctx.close().catch(() => undefined);
      if (stream) for (const t of stream.getTracks()) t.stop();
      const sr = ctx ? ctx.sampleRate : 8000;
      const total = pcmChunks.reduce((n, c) => n + c.length, 0);
      const f32 = new Float32Array(total);
      let off = 0;
      for (const c of pcmChunks) {
        f32.set(c, off);
        off += c.length;
      }
      const pcm = new Int16Array(total);
      for (let i = 0; i < total; i++) {
        const v = Math.max(-1, Math.min(1, f32[i]));
        pcm[i] = Math.round(v * 32767);
      }
      const webm =
        webmChunks.length > 0
          ? new Uint8Array(await new Blob(webmChunks, { type: "audio/webm" }).arrayBuffer())
          : null;
      stream = null;
      ctx = null;
      recorder = null;
      processor = null;
      // AudioContext z sampleRate 8000 jest wspierany przez Chromium;
      // gdy przegladarka zignoruje sampleRate, resampling do 8 kHz:
      if (sr !== 8000) {
        const ratio = sr / 8000;
        const n = Math.floor(pcm.length / ratio);
        const ds = new Int16Array(n);
        for (let i = 0; i < n; i++) ds[i] = pcm[Math.floor(i * ratio)];
        return { pcm: ds, sampleRate: 8000, webm };
      }
      return { pcm, sampleRate: 8000, webm };
    },
    async encodeCodec2(pcm, codecId) {
      const M = await c2();
      const st = M._c2_create(codecId);
      const spf = M._c2_samples_per_frame(st);
      const bpf = M._c2_bytes_per_frame(st);
      const frames = Math.floor(pcm.length / spf);
      const pcmPtr = M._malloc(spf * 2);
      const outPtr = M._malloc(bpf);
      const out = new Uint8Array(frames * bpf);
      for (let f = 0; f < frames; f++) {
        M.HEAPU8.set(new Uint8Array(pcm.buffer, pcm.byteOffset + f * spf * 2, spf * 2), pcmPtr);
        M._c2_encode(st, pcmPtr, outPtr);
        out.set(M.HEAPU8.slice(outPtr, outPtr + bpf), f * bpf);
      }
      M._c2_destroy(st);
      M._free(pcmPtr);
      M._free(outPtr);
      return out;
    },
    async decodeCodec2(bits, codecId) {
      const M = await c2();
      const st = M._c2_create(codecId);
      const spf = M._c2_samples_per_frame(st);
      const bpf = M._c2_bytes_per_frame(st);
      const frames = Math.floor(bits.length / bpf);
      const bitsPtr = M._malloc(bpf);
      const pcmPtr = M._malloc(spf * 2);
      const pcm = new Int16Array(frames * spf);
      for (let f = 0; f < frames; f++) {
        M.HEAPU8.set(bits.subarray(f * bpf, (f + 1) * bpf), bitsPtr);
        M._c2_decode(st, bitsPtr, pcmPtr);
        pcm.set(new Int16Array(M.HEAPU8.buffer, pcmPtr, spf), f * spf);
      }
      M._c2_destroy(st);
      M._free(bitsPtr);
      M._free(pcmPtr);
      return pcm;
    },
    async playPcm(pcm, sampleRate) {
      if (!playCtx) playCtx = new AudioContext();
      if (playCtx.state === "suspended") await playCtx.resume();
      const buf = playCtx.createBuffer(1, pcm.length, sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
      const srcNode = playCtx.createBufferSource();
      srcNode.buffer = buf;
      srcNode.connect(playCtx.destination);
      await new Promise((r) => {
        srcNode.onended = () => r();
        srcNode.start();
      });
    },
    async playWebm(bytes) {
      if (!playCtx) playCtx = new AudioContext();
      if (playCtx.state === "suspended") await playCtx.resume();
      try {
        const copy = bytes.slice().buffer;
        const buf = await playCtx.decodeAudioData(copy);
        const srcNode = playCtx.createBufferSource();
        srcNode.buffer = buf;
        srcNode.connect(playCtx.destination);
        await new Promise((r) => {
          srcNode.onended = () => r();
          srcNode.start();
        });
      } catch {
        // Safari: brak natywnego WebM/Opus — demux + dekoder WASM
        // (decyzja 23; pakiety z cap 5760 probek wg README)
        const M = await opus();
        const d = demuxOpusWebM(bytes);
        const dec = M._vos_dec_create();
        const pktPtr = M._malloc(4000);
        const outPtr = M._malloc(5760 * 2);
        const parts = [];
        for (const p of d.packets) {
          M.HEAPU8.set(p, pktPtr);
          const n = M._vos_dec_decode(dec, pktPtr, p.length, outPtr, 5760);
          if (n > 0) parts.push(new Int16Array(M.HEAPU8.buffer, outPtr, n).slice());
        }
        M._vos_dec_destroy(dec);
        M._free(pktPtr);
        M._free(outPtr);
        const total = parts.reduce((n, a) => n + a.length, 0);
        const pcm = new Int16Array(total);
        let off = 0;
        for (const a of parts) {
          pcm.set(a, off);
          off += a.length;
        }
        await this.playPcm(pcm, 48000);
      }
    },
    // U4c: dekodowanie pliku przez decodeAudioData (mp3/wav/ogg/flac/
    // m4a — co strawi przegladarka), downmix mono + resample 8 kHz
    async decodeAudioFile(bytes) {
      const tmpCtx = new AudioContext();
      try {
        const buf = await tmpCtx.decodeAudioData(bytes.slice().buffer);
        const ch = [];
        for (let c = 0; c < buf.numberOfChannels; c++) {
          ch.push(new Float32Array(buf.getChannelData(c)));
        }
        const mono = downmixToMono(ch);
        return resampleTo8k(mono, buf.sampleRate);
      } finally {
        void tmpCtx.close().catch(() => undefined);
      }
    },
    // U4c: kandydat Opus dla pliku czysto z WASM: upsampling 8k->48k,
    // vos_enc po 960 probek, mux WebM (webm.js) — deterministycznie,
    // bez MediaRecorder i bez real-time (spike 11 + decyzja 23)
    async encodeOpusWebm(pcm8k) {
      const M = await opus();
      const up = new Int16Array(pcm8k.length * 6);
      for (let i = 0; i < up.length; i++) up[i] = pcm8k[Math.floor(i / 6)];
      const enc = M._vos_enc_create();
      const pcmPtr = M._malloc(960 * 2);
      const outPtr = M._malloc(4000);
      const packets = [];
      for (let o = 0; o + 960 <= up.length; o += 960) {
        M.HEAPU8.set(new Uint8Array(up.buffer, up.byteOffset + o * 2, 960 * 2), pcmPtr);
        const len = M._vos_enc_encode(enc, pcmPtr, outPtr, 4000);
        if (len > 0) packets.push(M.HEAPU8.slice(outPtr, outPtr + len));
      }
      M._vos_enc_destroy(enc);
      M._free(pcmPtr);
      M._free(outPtr);
      return muxOpusWebM(packets);
    },
    async close() {
      // F-4b (audyt W8): best-effort teardown przy zamknieciu strony;
      // stop() zwykle zdazy to samo, ale close moze przyjsc
      // w trakcie nagrywania albo po samym odtwarzaniu (playCtx)
      try { if (recorder && recorder.state !== "inactive") recorder.stop(); } catch { /* ignore */ }
      if (stream) { for (const t of stream.getTracks()) t.stop(); stream = null; }
      if (ctx) { await ctx.close().catch(() => undefined); ctx = null; }
      if (playCtx) { await playCtx.close().catch(() => undefined); playCtx = null; }
    },
  };
}

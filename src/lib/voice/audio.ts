// Browser audio for the voice call. Gemini Live speaks raw PCM (no mp3/wav files):
//   in:  16-bit integers, 16 000 numbers per second (16 kHz), mono
//   out: 16-bit integers, 24 000 numbers per second (24 kHz), mono
// Both travel as base64 strings inside the WebSocket messages.

const MIC_SAMPLE_RATE = 16_000;
const SPEAKER_SAMPLE_RATE = 24_000;

// Runs in the audio thread (AudioWorklet), so the page never stutters.
// The mic delivers decimals (-1..1) at the device rate (usually 48 kHz):
// we pick every Nth sample to get 16 kHz, turn it into a 16-bit integer,
// and post 100 ms chunks (1 600 samples) to the page.
const RECORDER_WORKLET = `
class PcmRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / ${MIC_SAMPLE_RATE}; // e.g. 48000 / 16000 = 3
    this.position = 0;
    this.chunk = new Int16Array(1600);
    this.length = 0;
  }
  process(inputs) {
    const samples = inputs[0][0];
    if (!samples) return true;
    for (; this.position < samples.length; this.position += this.step) {
      const value = Math.max(-1, Math.min(1, samples[Math.floor(this.position)]));
      this.chunk[this.length++] = value < 0 ? value * 0x8000 : value * 0x7fff;
      if (this.length === this.chunk.length) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new Int16Array(1600);
        this.length = 0;
      }
    }
    this.position -= samples.length;
    return true;
  }
}
registerProcessor('pcm-recorder', PcmRecorder);
`;

// Starts the microphone and calls onChunk(base64 PCM) every 100 ms. Returns a stop function.
export async function startMicrophone(onChunk: (base64Pcm: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const context = new AudioContext();
  const workletUrl = URL.createObjectURL(new Blob([RECORDER_WORKLET], { type: 'application/javascript' }));
  await context.audioWorklet.addModule(workletUrl);
  URL.revokeObjectURL(workletUrl);

  const source = context.createMediaStreamSource(stream);
  const recorder = new AudioWorkletNode(context, 'pcm-recorder');
  recorder.port.onmessage = (event: MessageEvent<ArrayBuffer>) => onChunk(bytesToBase64(event.data));
  source.connect(recorder);
  recorder.connect(context.destination); // outputs silence; keeps the node running in every browser

  return () => {
    recorder.port.onmessage = null;
    source.disconnect();
    recorder.disconnect();
    stream.getTracks().forEach((track) => track.stop()); // turns the browser's mic indicator off
    void context.close();
  };
}

// Plays the model's audio chunks back to back. stop() cuts it off at once (the caller interrupted).
export function createSpeaker(onSilence: () => void) {
  const context = new AudioContext({ sampleRate: SPEAKER_SAMPLE_RATE });
  const playing = new Set<AudioBufferSourceNode>();
  let nextStartTime = 0; // when the next chunk starts, so chunks play without gaps

  return {
    play(base64Pcm: string) {
      const pcm = new Int16Array(base64ToBytes(base64Pcm).buffer);
      const buffer = context.createBuffer(1, pcm.length, SPEAKER_SAMPLE_RATE);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000; // 16-bit integer → -1..1

      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      nextStartTime = Math.max(nextStartTime, context.currentTime);
      source.start(nextStartTime);
      nextStartTime += buffer.duration;

      playing.add(source);
      source.onended = () => {
        playing.delete(source);
        if (playing.size === 0) onSilence();
      };
    },
    isPlaying: () => playing.size > 0,
    stop() {
      playing.forEach((source) => {
        source.onended = null;
        source.stop();
      });
      playing.clear();
      nextStartTime = 0;
    },
    close() {
      this.stop();
      void context.close();
    },
  };
}

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

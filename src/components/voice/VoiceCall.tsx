'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { GoogleGenAI, Modality, type FunctionCall, type LiveServerMessage, type Session } from '@google/genai';
import { Logo } from '@/components/ui/Logo';
import { TOOL_LABELS } from '@/lib/chat';
import { createSpeaker, startMicrophone } from '@/lib/voice/audio';

// Same name as END_CALL_TOOL on the server (src/server/ai/voice.ts). Not imported: that file holds the API key client.
const END_CALL_TOOL = 'endCall';

type CallStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'working' | 'ended' | 'error';

const STATUS_TEXT: Record<Exclude<CallStatus, 'working'>, string> = {
  idle: 'Tap to call Pitstop',
  connecting: 'Connecting…',
  listening: 'Listening…',
  speaking: 'Speaking…',
  ended: 'Call ended',
  error: "Couldn't connect. Please try again.",
};

// The customer's phone call with the AI, in the browser.
//   1. POST /api/voice/token → a 1-use token (our API key never reaches the browser)
//   2. WebSocket straight to Gemini Live with that token: mic audio out, model audio in
//   3. Tool calls arrive HERE → POST /api/voice/tool → our server runs them → result back to Gemini
export function VoiceCall() {
  const [status, setStatus] = useState<CallStatus>('idle');
  const [toolLabel, setToolLabel] = useState('');

  // Live objects of the current call (not state: changing them must not re-render)
  const sessionRef = useRef<Session | null>(null);
  const stopMicrophoneRef = useRef<(() => void) | null>(null);
  const speakerRef = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const hangUpWhenSilentRef = useRef(false); // the assistant said goodbye: hang up after its last word

  const inCall = status === 'connecting' || status === 'listening' || status === 'speaking' || status === 'working';

  function cleanUp() {
    stopMicrophoneRef.current?.();
    speakerRef.current?.close();
    sessionRef.current?.close();
    stopMicrophoneRef.current = null;
    speakerRef.current = null;
    sessionRef.current = null;
    hangUpWhenSilentRef.current = false;
  }

  // Hang up when the customer leaves the page
  useEffect(() => cleanUp, []);

  async function startCall() {
    setStatus('connecting');
    try {
      const response = await fetch('/api/voice/token', { method: 'POST' });
      if (!response.ok) throw new Error('No voice token');
      const { token, model } = (await response.json()) as { token: string; model: string };

      // Created inside the click: browsers only allow audio after a user gesture
      speakerRef.current = createSpeaker(() => {
        if (hangUpWhenSilentRef.current) return endCall(); // the goodbye finished playing
        setStatus((current) => (current === 'speaking' ? 'listening' : current));
      });

      // The token stands in for the API key. Model, instructions and tools are locked inside it.
      const google = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1alpha' } });
      const session = await google.live.connect({
        model,
        config: { responseModalities: [Modality.AUDIO] },
        callbacks: {
          onmessage: handleMessage,
          onerror: (event) => {
            console.error('Voice call error', event);
            cleanUp();
            setStatus('error');
          },
          onclose: () => {
            cleanUp();
            setStatus((current) => (current === 'error' ? current : 'ended'));
          },
        },
      });
      sessionRef.current = session;

      // Mic → Gemini, every 100 ms. Gemini detects by itself when the caller starts and stops talking.
      stopMicrophoneRef.current = await startMicrophone((audio) =>
        session.sendRealtimeInput({ audio: { data: audio, mimeType: 'audio/pcm;rate=16000' } }),
      );

      session.sendRealtimeInput({ text: 'Hello' }); // the "ring": the assistant answers with a greeting
      setStatus('listening');
    } catch (err) {
      console.error('Could not start the call', err);
      cleanUp();
      setStatus('error');
    }
  }

  function endCall() {
    cleanUp();
    setStatus('ended');
  }

  function handleMessage(message: LiveServerMessage) {
    // The caller talked over the assistant: silence it at once, Gemini is already listening
    if (message.serverContent?.interrupted) {
      speakerRef.current?.stop();
      setStatus('listening');
    }

    // A piece of the assistant's voice (base64 PCM, 24 kHz)
    const audio = message.data;
    if (audio) {
      speakerRef.current?.play(audio);
      setStatus('speaking');
    }

    // Gemini waits silently until we answer every tool call
    const calls = message.toolCall?.functionCalls;
    if (calls?.length) void answerToolCalls(calls);
  }

  async function answerToolCalls(allCalls: FunctionCall[]) {
    // endCall never goes to the server: let the goodbye finish playing, then hang up here
    if (allCalls.some((call) => call.name === END_CALL_TOOL)) {
      hangUpWhenSilentRef.current = true;
      if (!speakerRef.current?.isPlaying()) setTimeout(endCall, 500);
    }
    const calls = allCalls.filter((call) => call.name !== END_CALL_TOOL);
    if (!calls.length) return;

    setToolLabel(TOOL_LABELS[calls[0].name ?? ''] ?? 'Working on it');
    setStatus('working');

    const functionResponses = await Promise.all(
      calls.map(async (call) => {
        const response = await fetch('/api/voice/tool', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: call.name, args: call.args ?? {} }),
        })
          .then((res) => res.json())
          .catch(() => ({ ok: false, reason: 'server_error' }));
        return { id: call.id, name: call.name, response };
      }),
    );

    sessionRef.current?.sendToolResponse({ functionResponses });
    setStatus('listening');
  }

  const statusText = status === 'working' ? `${toolLabel}…` : STATUS_TEXT[status];

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <Logo />
          <div>
            <p className="font-semibold leading-tight">Pitstop AI</p>
            <p className="text-xs text-slate-500">Book your car service by voice</p>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4">
        <button
          type="button"
          onClick={inCall ? endCall : startCall}
          aria-label={inCall ? 'End call' : 'Start call'}
          className={
            inCall
              ? 'size-28 rounded-full bg-red-600 text-white shadow-lg transition hover:bg-red-500'
              : 'size-28 rounded-full bg-slate-900 text-white shadow-lg transition hover:bg-slate-800'
          }
        >
          {inCall ? 'End call' : 'Call'}
        </button>

        {/* aria-live: screen readers announce every status change */}
        <p aria-live="polite" className="text-sm text-slate-600">
          {statusText}
        </p>

        <Link href="/chat" className="text-sm text-slate-500 underline">
          Prefer to type? Chat with us
        </Link>
      </main>
    </div>
  );
}

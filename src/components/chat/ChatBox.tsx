'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useChat } from '@ai-sdk/react';
import { getToolName, isToolUIPart, type UIMessage } from 'ai';
import { Logo } from '@/components/ui/Logo';
import { MAX_CHAT_TEXT_LENGTH, TOOL_LABELS } from '@/lib/chat';
import { WORKSHOP_PHONE } from '@/lib/contact';
import Link from 'next/link';

// Tapping one of these sends it as the first message
const SUGGESTIONS = ['Oil change this week', 'My car needs an inspection', 'Tire change on Friday'];

// The whole customer chat: header, messages, input.
// useChat (AI SDK) does the hard part: keeps the messages, POSTs them to /api/chat,
// and reads the streamed answer back word by word.
export function ChatBox() {
  const { messages, sendMessage, status, error, regenerate } = useChat();
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  // 'submitted' = waiting for the first word, 'streaming' = words are arriving
  const isBusy = status === 'submitted' || status === 'streaming';

  // Keep the newest message in view while the answer streams in
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    sendMessage({ text: trimmed });
    setInput('');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    send(input);
  }

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          {/* Logo + name = link to the home page */}
          <Link href="/" className="flex items-center gap-3">
            <Logo />
            <div>
              <p className="font-semibold leading-tight">Pitstop AI</p>
              <p className="text-xs text-slate-500">Book your car service</p>
            </div>
          </Link>
          {/* Calls are answered by the AI phone agent: same assistant, same booking rules */}
          <a href={WORKSHOP_PHONE.href} className="ml-auto text-right text-sm text-slate-500">
            Prefer to talk? <span className="font-medium text-slate-900 underline">{WORKSHOP_PHONE.display}</span>
          </a>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-4 py-6">
          {messages.length === 0 && <Welcome onPick={send} />}

          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}

          {/* Waiting for the first word of the answer */}
          {status === 'submitted' && <p className="text-sm text-slate-500">Typing…</p>}

          {error && (
            <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
              {error.message}{' '}
              <button type="button" onClick={() => regenerate()} className="font-medium underline">
                Try again
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <form onSubmit={handleSubmit} className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Type your message…"
            aria-label="Message"
            maxLength={MAX_CHAT_TEXT_LENGTH} // the server rejects longer messages
            autoFocus
            className="flex-1 rounded-lg px-3 py-2 text-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-slate-400"
          />
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            Send
          </button>
        </form>
      </footer>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="py-10 text-center">
      <p className="text-lg font-semibold">Hi! I can book your car service at Pitstop.</p>
      <p className="mt-1 text-sm text-slate-500">Tell me what your car needs and when it suits you.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {SUGGESTIONS.map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => onPick(text)}
            className="rounded-full bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

// A message is a list of "parts": text, and tool calls (checking slots, booking…).
// Text parts become one bubble; each tool call becomes a small status line above it.
function MessageBubble({ message }: { message: UIMessage }) {
  const isUser = message.role === 'user';
  const text = message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');
  const toolParts = message.parts.filter(isToolUIPart);

  return (
    <>
      {toolParts.map((part) => {
        const label = TOOL_LABELS[getToolName(part)] ?? 'Working on it';
        const isDone = part.state === 'output-available' || part.state === 'output-error';
        return (
          <p key={part.toolCallId} className="text-xs text-slate-500">
            {isDone ? `✓ ${label}` : `${label}…`}
          </p>
        );
      })}

      {text && (
        <div className={isUser ? 'flex justify-end' : 'flex justify-start'}>
          <p
            className={
              isUser
                ? 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-slate-900 px-4 py-2 text-sm text-white'
                : 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-white px-4 py-2 text-sm ring-1 ring-slate-200'
            }
          >
            {text}
          </p>
        </div>
      )}
    </>
  );
}

import type { Metadata } from 'next';
import { ChatBox } from '@/components/chat/ChatBox';

export const metadata: Metadata = { title: 'Book a service · Pitstop AI' };

// Public page for customers: no login needed (see src/proxy.ts)
export default function ChatPage() {
  return <ChatBox />;
}

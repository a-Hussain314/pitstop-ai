import type { Metadata } from 'next';
import { VoiceCall } from '@/components/voice/VoiceCall';

export const metadata: Metadata = { title: 'Call us · Pitstop AI' };

// Public page for customers: no login needed (see src/proxy.ts)
export default function VoicePage() {
  return <VoiceCall />;
}

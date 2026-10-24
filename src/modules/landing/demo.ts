import { t } from '@/i18n';
import type { JSONContent } from '@tiptap/react';

export type DemoPage = { id: string; book: string; title: string; content: JSONContent };
export type DemoBook = { id: string; title: string; color: string };
export const demoBooks = (): DemoBook[] => [
  { id: 'biology', title: t('welcome.sampleBook'), color: '#d4a85a' },
  { id: 'english', title: t('welcome.sampleBook2'), color: '#a78bfa' },
  { id: 'plans', title: t('welcome.sampleBook3'), color: '#6cc49b' },
];
const paragraph = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] });
export const demoPages = (): DemoPage[] => [
  { id: 'mitosis', book: 'biology', title: t('welcome.sampleTitle'), content: { type: 'doc', content: [paragraph(t('welcome.sampleNote')), { type: 'blockquote', content: [paragraph(t('welcome.sampleRule'))] }, { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: t('welcome.sampleTasks') }] }, { type: 'bulletList', content: [1, 2, 3].map(n => ({ type: 'listItem', content: [paragraph(t(`welcome.sampleTask${n as 1 | 2 | 3}`))] })) }] } },
  { id: 'questions', book: 'biology', title: t('welcome.samplePage2'), content: { type: 'doc', content: [paragraph(t('welcome.aiQuestion'))] } },
  { id: 'vocabulary', book: 'english', title: t('demo.vocabulary'), content: { type: 'doc', content: [paragraph('Research — izlanish. Evidence — dalil. Review — takrorlash.')] } },
];

// Based on a deadline rather than interval counts: background tabs stay accurate.
export const secondsRemaining = (deadline: number, now: number) => Math.max(0, Math.ceil((deadline - now) / 1000));
export const boundedMessage = (value: string) => Array.from(value.trim()).slice(0, 300).join('');

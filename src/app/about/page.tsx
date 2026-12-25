import type { Metadata } from 'next';
import AboutPageClient from '@/components/landing/AboutPageClient';

export const metadata: Metadata = {
  title: 'About — FOD (Fallacy Of Devs) | Multiplayer Coding Game',
  description: 'The story behind FOD (Fallacy Of Devs) — a multiplayer social deduction coding game built by a student developer who wanted a better way to practice coding together.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About FOD (Fallacy Of Devs)',
    description: 'The story behind FOD (Fallacy Of Devs) — built by student developers who were tired of LeetCode and wanted a better way to code together.',
    type: 'website',
  },
};

export default function AboutPage() {
  return <AboutPageClient />;
}

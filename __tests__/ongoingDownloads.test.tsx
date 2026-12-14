/**
 * The top of Settings → Downloads: what is running, what is waiting, and
 * what stopped — where a press on the strip and on the notification lands.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestInstance } from 'react-test-renderer';

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) => {
      const opts = d as { defaultValue?: string } | string | undefined;
      const tpl = typeof opts === 'string' ? opts : (opts?.defaultValue ?? k);
      return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) => String((opts as Record<string, unknown>)?.[key] ?? ''));
    },
    i18n: { language: 'en' },
  }),
}));

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      bg: '#fff', card: '#eee', text: '#000', muted: '#666', accent: '#0a0', accentSolid: '#0a0',
      accentBg: '#efe', controlBg: '#ddd', border: '#ccc', danger: '#c00',
    },
  }),
}));

jest.mock('../src/screens/settings/SettingsGroup', () => {
  const { View, Text } = jest.requireActual('react-native');
  return {
    SettingsGroup: ({ title, children }: { title?: string; children: unknown }) => (
      <View>
        <Text>{title}</Text>
        {children}
      </View>
    ),
  };
});

const mockQueued: unknown[] = [];
let mockResumable: unknown = null;
const mockCancel = jest.fn();
const mockDequeue = jest.fn();
const mockResume = jest.fn();
jest.mock('../src/quran/quranDownloadManager', () => ({
  cancelQuranDownload: () => mockCancel(),
  dequeueQuranDownload: (job: unknown) => mockDequeue(job),
  dismissResumableJob: jest.fn(),
  resumeQuranDownload: () => mockResume(),
  queuedQuranDownloads: () => mockQueued,
  resumableJob: () => mockResumable,
  countless: (job: { kind: string }) => job.kind === 'riwayah',
  jobDisplayName: (job: { kind: string; set?: string; reciterId?: string }) =>
    job.kind === 'fonts' ? `Tajweed colours · ${job.set}` : (job.reciterId ?? job.kind),
  jobProgressText: (_job: unknown, done: number, total: number) => `${done} of ${total} pages`,
}));

import { OngoingDownloads } from '../src/quran/OngoingDownloads';
import type { QuranDownloadState } from '../src/quran/quranDownloadManager';

const texts = (root: ReactTestInstance): string =>
  root
    .findAllByType('Text' as never, { deep: true })
    .flatMap(n => (Array.isArray(n.props.children) ? n.props.children : [n.props.children]))
    .filter((c: unknown) => typeof c === 'string' || typeof c === 'number')
    .join(' | ');

const mount = (download: QuranDownloadState) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<OngoingDownloads download={download} />);
  });
  return tree;
};

const idle: QuranDownloadState = { running: null, progress: { done: 0, total: 0, failed: 0 }, last: null };

beforeEach(() => {
  mockQueued.length = 0;
  mockResumable = null;
  mockCancel.mockClear();
  mockDequeue.mockClear();
  mockResume.mockClear();
});

describe('the Downloading section', () => {
  it('is not there when nothing is running, waiting or stopped', () => {
    expect(mount(idle).toJSON()).toBeNull();
  });

  it('the running job: its name, a percentage, and the count in its own unit', () => {
    const tree = mount({
      ...idle,
      running: { kind: 'fonts', set: 'tajweed-light' },
      progress: { done: 363, total: 604, failed: 0 },
    });
    const said = texts(tree.root);
    expect(said).toContain('Tajweed colours · tajweed-light');
    expect(said).toContain('60% · 363 of 604 pages');
    expect(tree.root.findAllByProps({ accessibilityRole: 'progressbar' }).length).toBeGreaterThan(0);
  });

  it('what is waiting is listed behind it, each with its own way out', () => {
    mockQueued.push({ kind: 'fonts', set: 'tajweed-dark' });
    const tree = mount({
      ...idle,
      running: { kind: 'fonts', set: 'tajweed-light' },
      progress: { done: 10, total: 604, failed: 0 },
    });
    expect(texts(tree.root)).toContain('Tajweed colours · tajweed-dark');
    expect(texts(tree.root)).toContain('After the download that is running');
    const row = tree.root.findByProps({ testID: 'downloads-ongoing-queued' });
    const cancel = row.findAllByProps({ accessibilityRole: 'button' })[0];
    act(() => cancel.props.onPress());
    expect(mockDequeue).toHaveBeenCalledWith({ kind: 'fonts', set: 'tajweed-dark' });
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('a job with nothing to count has no bar and no percentage', () => {
    const tree = mount({
      ...idle,
      running: { kind: 'riwayah', riwayahId: 'qalun' },
      progress: { done: 0, total: 1, failed: 0 },
    });
    expect(texts(tree.root)).not.toMatch(/%/);
    expect(tree.root.findAllByProps({ accessibilityRole: 'progressbar' })).toHaveLength(0);
  });

  it('a download that stopped is here with where it got to, and Continue', () => {
    const job = { kind: 'audio', reciterId: 'husary' } as const;
    mockResumable = job;
    const tree = mount({
      ...idle,
      last: { job, complete: false, cancelled: false, failed: 0, interrupted: true, done: 5300, total: 6236 },
    });
    const said = texts(tree.root);
    expect(said).toContain('husary');
    expect(said).toContain('Stopped at 84% · kept');
    const row = tree.root.findByProps({ testID: 'downloads-ongoing-stopped' });
    act(() => row.findAllByProps({ accessibilityRole: 'button' })[0].props.onPress());
    expect(mockResume).toHaveBeenCalled();
  });
});

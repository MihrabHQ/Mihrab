/**
 * The top of Settings → Downloads: what is running, what is waiting, and
 * what stopped — where a press on the strip and on the notification lands.
 */
import { fireEvent, renderApp, screen, within } from '../jest/render';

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

const section = (download: QuranDownloadState) => renderApp(<OngoingDownloads download={download} />);

const idle: QuranDownloadState = { running: null, progress: { done: 0, total: 0, failed: 0 }, last: null };

beforeEach(() => {
  mockQueued.length = 0;
  mockResumable = null;
  mockCancel.mockClear();
  mockDequeue.mockClear();
  mockResume.mockClear();
});

describe('the Downloading section', () => {
  it('is not there when nothing is running, waiting or stopped', async () => {
    expect((await section(idle)).isBlank()).toBe(true);
  });

  it('the running job: its name, a percentage, and the count in its own unit', async () => {
    await section({
      ...idle,
      running: { kind: 'fonts', set: 'tajweed-light' },
      progress: { done: 363, total: 604, failed: 0 },
    });
    expect(screen.getByText('Tajweed colours · tajweed-light', { exact: false })).toBeTruthy();
    expect(screen.getByText('60% · 363 of 604 pages', { exact: false })).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('what is waiting is listed behind it, each with its own way out', async () => {
    mockQueued.push({ kind: 'fonts', set: 'tajweed-dark' });
    await section({
      ...idle,
      running: { kind: 'fonts', set: 'tajweed-light' },
      progress: { done: 10, total: 604, failed: 0 },
    });
    expect(screen.getByText('Tajweed colours · tajweed-dark', { exact: false })).toBeTruthy();
    expect(screen.getByText('After the download that is running', { exact: false })).toBeTruthy();
    const row = within(screen.getByTestId('downloads-ongoing-queued'));
    await fireEvent.press(row.getAllByRole('button')[0]);
    expect(mockDequeue).toHaveBeenCalledWith({ kind: 'fonts', set: 'tajweed-dark' });
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('a job with nothing to count has no bar and no percentage', async () => {
    await section({
      ...idle,
      running: { kind: 'riwayah', riwayahId: 'qalun' },
      progress: { done: 0, total: 1, failed: 0 },
    });
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('a download that stopped is here with where it got to, and Continue', async () => {
    const job = { kind: 'audio', reciterId: 'husary' } as const;
    mockResumable = job;
    await section({
      ...idle,
      last: { job, complete: false, cancelled: false, failed: 0, interrupted: true, done: 5300, total: 6236 },
    });
    expect(screen.getByText('husary', { exact: false })).toBeTruthy();
    expect(screen.getByText('Stopped at 84% · kept', { exact: false })).toBeTruthy();
    const row = within(screen.getByTestId('downloads-ongoing-stopped'));
    await fireEvent.press(row.getAllByRole('button')[0]);
    expect(mockResume).toHaveBeenCalled();
  });
});

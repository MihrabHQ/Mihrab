/**
 * Regression test for the iOS / iPadOS / Mac Catalyst Log page freeze when
 * tapping Sync (or any follow-up action) inside LogOptionsSheet.
 *
 * UIKit deadlocks touch delivery on the Log tab if a second <Modal> or native
 * navigation push runs while LogOptionsSheet's <Modal> is still presented or
 * mid-dismissal. On iOS, follow-up actions must wait for `onDismiss`.
 */
import React from 'react';
import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from '../jest/tree';

const mockNavigate = jest.fn();
let mockSyncReady = false;
let mockRunSyncNow = jest.fn(async () => ({ kind: 'no-changes' }));
let capturedOnDismiss: (() => void) | undefined;
let confirmVisible = false;

jest.mock('../src/hooks/useDateTimeLabel', () => ({ useDateTimeLabel: () => (at: string | number | Date) => String(at) }));
jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (k: string, fb?: string) => (typeof fb === 'string' ? fb : k),
    i18n: { language: 'en' },
  }),
}));

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => {
    const R = require('react');
    R.useEffect(() => cb(), [cb]);
  },
  useNavigation: () => ({ navigate: mockNavigate }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    palette: {
      bg: '#fff',
      card: '#fff',
      text: '#111',
      muted: '#666',
      border: '#ddd',
      accent: '#0a7',
      accentSolid: '#0a7',
      accentBg: '#e6f4f0',
      danger: '#c00',
      overlay: 'rgba(0,0,0,0.4)',
      controlBg: '#eee',
      isDark: false,
    },
  }),
}));

jest.mock('../src/responsive/breakpoints', () => ({ useBreakpoint: () => 'compact' }));
jest.mock('../src/sync/folderAccess', () => ({ hasFolderPicker: () => true }));
jest.mock('../src/sync/peers', () => ({ listPeers: async () => [] }));
jest.mock('../src/sync/roundReport', () => ({
  reportForRound: () => ({ title: 'sync.done', body: 'sync.body', vars: {} }),
}));
jest.mock('../src/sync/runSync', () => ({
  syncIsReady: async () => mockSyncReady,
  runSyncNow: () => mockRunSyncNow(),
}));
jest.mock('../src/practice/PracticeStrip', () => ({ StripLegend: () => null }));

jest.mock('../src/responsive/ResponsiveModal', () => ({
  ResponsiveModal: ({
    visible,
    onDismiss,
    children,
  }: {
    visible: boolean;
    onDismiss?: () => void;
    children: React.ReactNode;
  }) => {
    capturedOnDismiss = onDismiss;
    return visible ? children : null;
  },
}));

jest.mock('../src/components/ConfirmModal', () => ({
  ConfirmModal: ({ visible }: { visible: boolean }) => {
    confirmVisible = visible;
    return null;
  },
}));

import { LogOptionsSheet } from '../src/screens/log/LogOptionsSheet';

function findRowByTitle(r: ReactTestRenderer, title: string) {
  return r.root.find(
    n => n.props.title === title && typeof n.props.onPress === 'function',
  );
}

describe('LogOptionsSheet iOS modal dismissal sequencing', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockNavigate.mockReset();
    mockSyncReady = false;
    mockRunSyncNow = jest.fn(async () => ({ kind: 'no-changes' }));
    capturedOnDismiss = undefined;
    confirmVisible = false;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  });

  afterAll(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  });

  it('iOS: Set up sync waits for onDismiss before navigating to SettingsDevices', async () => {
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <LogOptionsSheet
          visible
          onClose={onClose}
          disabled={false}
          onMarkAllOnTime={() => {}}
          onBackfill={() => {}}
          onMonthFill={() => {}}
          onReset={() => {}}
          reminderOn={false}
          onReminderChange={() => {}}
        />,
      );
    });

    await act(async () => {
      findRowByTitle(r, 'Set up sync').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();

    await act(async () => {
      capturedOnDismiss?.();
    });
    expect(mockNavigate).toHaveBeenCalledWith('SettingsDevices');
  });

  it('iOS: Sync now (fast) closes options first and waits for onDismiss before opening ConfirmModal', async () => {
    mockSyncReady = true;
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <LogOptionsSheet
          visible
          onClose={onClose}
          disabled={false}
          onMarkAllOnTime={() => {}}
          onBackfill={() => {}}
          onMonthFill={() => {}}
          onReset={() => {}}
          reminderOn={false}
          onReminderChange={() => {}}
        />,
      );
    });

    await act(async () => {
      findRowByTitle(r, 'sync.syncNow').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    // Sync already resolved, but ConfirmModal MUST stay closed until onDismiss!
    expect(confirmVisible).toBe(false);

    await act(async () => {
      capturedOnDismiss?.();
    });
    expect(confirmVisible).toBe(true);
  });

  it('iOS: Sync now (slow, finishes after onDismiss) still opens ConfirmModal when sync resolves', async () => {
    mockSyncReady = true;
    let resolveSync!: (v: { kind: string }) => void;
    mockRunSyncNow = jest.fn(
      () => new Promise(res => { resolveSync = res; }),
    );
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    const render = (visible: boolean) => (
      <LogOptionsSheet
        visible={visible}
        onClose={() => {
          onClose();
          r.update(render(false));
        }}
        disabled={false}
        onMarkAllOnTime={() => {}}
        onBackfill={() => {}}
        onMonthFill={() => {}}
        onReset={() => {}}
        reminderOn={false}
        onReminderChange={() => {}}
      />
    );
    await act(async () => {
      r = create(render(true));
    });

    await act(async () => {
      findRowByTitle(r, 'sync.syncNow').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    // Dismissal finishes while sync is still running.
    await act(async () => {
      capturedOnDismiss?.();
    });
    expect(confirmVisible).toBe(false);

    // Sync resolves after dismissal -> ConfirmModal opens immediately.
    await act(async () => {
      resolveSync({ kind: 'no-changes' });
    });
    expect(confirmVisible).toBe(true);
  });

  it('Android: Set up sync navigates immediately without waiting for onDismiss', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <LogOptionsSheet
          visible
          onClose={onClose}
          disabled={false}
          onMarkAllOnTime={() => {}}
          onBackfill={() => {}}
          onMonthFill={() => {}}
          onReset={() => {}}
          reminderOn={false}
          onReminderChange={() => {}}
        />,
      );
    });

    await act(async () => {
      findRowByTitle(r, 'Set up sync').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('SettingsDevices');
  });
});

/**
 * "Method updates": whether this device takes a corrected calculation
 * method from Mihrab's feed (`providers/methodPackUse.ts`).
 *
 * The answer is this device's own and is kept outside the settings that
 * sync carries. On by default; off by default in the F-Droid build, where
 * the row also says what switching it on means there. Not shown where the
 * engine cannot run a downloaded method at all (the browser, Windows and
 * Linux), since there is nothing to switch.
 */
import { memo, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAndroidDistribution } from '../../distribution';
import { engineRunsPacks } from '../../providers/methodPacks';
import {
  hydrateMethodPackUse,
  methodPacksAllowed,
  setMethodPacksAllowed,
} from '../../providers/methodPackUse';
import { refreshMethodCurrency } from '../../providers/methodCurrency';
import { SettingsToggleRow } from './SettingsGroup';

function MethodUpdatesRowImpl() {
  const { t } = useTranslation();
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    void hydrateMethodPackUse().then(() => {
      // null where the engine cannot run a downloaded method: there is nothing to switch
      if (live) setOn(engineRunsPacks() ? methodPacksAllowed() : null);
    });
    return () => {
      live = false;
    };
  }, []);

  const onChange = useCallback((next: boolean) => {
    setOn(next);
    void setMethodPacksAllowed(next).then(() => {
      // Switched on: ask the feed now rather than at the next twelve-hour round.
      if (next) void refreshMethodCurrency(true);
    });
  }, []);

  if (on === null) return null;
  const help =
    getAndroidDistribution() === 'fdroid'
      ? `${t('settings.methodUpdatesHelp')} ${t('settings.methodUpdatesHelpFdroid')}`
      : t('settings.methodUpdatesHelp');
  return <SettingsToggleRow title={t('settings.methodUpdates')} help={help} value={on} onValueChange={onChange} />;
}

export const MethodUpdatesRow = memo(MethodUpdatesRowImpl);

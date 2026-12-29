/**
 * Settings → Appearance → App icon.
 *
 * The icon on the home screen, as a choice: Mihrab's own, six drawn in the
 * style of a phone's system (Pixel, Samsung, GrapheneOS, the glossy look of
 * Xiaomi, Oppo, Vivo, Honor and Huawei, Nothing's dot matrix, iOS's glass),
 * and six more — the hilal, the Kaaba, a golden dome, the fanous, a tasbih,
 * the Qur'an on its stand — each in four colours. The designs and their
 * pictures come from branding/tools/build_app_icons.py
 * (`appIcon/appIcons.generated.ts`); the switch itself is native
 * (`native/MihrabAppIcon.ts`), and where there is no switch this page is
 * not offered.
 *
 * The design that matches this phone's maker comes first and the other
 * phones' last: "in your phone's style" listed all of them. A phone
 * cannot be asked which launcher it runs, so GrapheneOS is never guessed.
 */
import { useCallback, useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { APP_ICON_DESIGNS, APP_ICON_IMAGES, type AppIconDesign } from '../../../appIcon/appIcons.generated';
import { designForMaker } from '../../../appIcon/forMaker';
import { MihrabAppIcon } from '../../../native/MihrabAppIcon';
import { RADIUS, SPACING } from '../../../theme/tokens';
import { TYPE } from '../../../theme/typography';
import { quiet } from '../../../utils/quiet';
import { SettingsGroup } from '../SettingsGroup';
import { SettingsPage } from '../SettingsPage';
import { keyUnder } from '../../../i18n/textKey';
import { CheckIcon } from '../../../theme/icons';
import { sure } from '../../../utils/sure';

const DEFAULT_IMAGE = require('../../../../assets/app-icons/default.png') as number;

/** Proper nouns are not translated; the rest are `appIcon.design.<id>`. */
const MAKER_NAMES: Readonly<Record<string, string>> = {
  pixel: 'Pixel',
  samsung: 'Samsung',
  graphene: 'GrapheneOS',
  dots: 'Nothing',
  glass: 'iOS',
};

/** This phone's design, read once: a phone's maker does not change under the app. */
const MINE: string | null = (() => {
  // An iPhone does not name its maker, and has only one.
  if (Platform.OS === 'ios') return 'glass';
  const c = (Platform.constants ?? {}) as { Manufacturer?: unknown; Brand?: unknown };
  return designForMaker([c.Manufacturer, c.Brand].filter(v => typeof v === 'string').join(' '));
})();

export function AppIconSettingsScreen() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const [current, setCurrent] = useState<string | null>(null);
  const [carried, setCarried] = useState<ReadonlySet<string> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    if (!MihrabAppIcon) return;
    Promise.all([MihrabAppIcon.current(), MihrabAppIcon.available()])
      .then(([now, ids]) => {
        if (!live) return;
        setCurrent(now);
        setCarried(new Set(ids));
      })
      .catch(e => quiet('settings/AppIcon', e));
    return () => {
      live = false;
    };
  }, []);

  const pick = useCallback((id: string) => {
    if (!MihrabAppIcon) return;
    setFailed(false);
    MihrabAppIcon.set(id)
      .then(() => setCurrent(id))
      .catch(e => {
        quiet('settings/AppIcon', e);
        setFailed(true);
      });
  }, []);

  const mine = MINE;
  const system = APP_ICON_DESIGNS.filter(d => d.group === 'system');
  const mineOnly = system.filter(d => d.id === mine);
  const others = system.filter(d => d.id !== mine);
  const more = APP_ICON_DESIGNS.filter(d => d.group === 'more');

  const nameOf = (d: AppIconDesign) => MAKER_NAMES[d.id] ?? t(keyUnder('appIcon.design', d.id));

  const tile = (id: string, image: number, label: string) => {
    const on = current === id;
    return (
      <Pressable
        key={id}
        testID={`app-icon-${id}`}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        onPress={() => pick(id)}
        style={({ pressed }) => [
          styles.tile,
          { borderColor: on ? palette.accentSolid : 'transparent' },
          pressed && styles.pressed,
        ]}>
        <Image source={image} style={styles.image} />
        {on ? (
          <View style={[styles.tick, { backgroundColor: palette.accentSolid, borderColor: palette.card }]}>
            <CheckIcon size={12} color={palette.onAccent} />
          </View>
        ) : null}
      </Pressable>
    );
  };

  const row = (d: AppIconDesign) => {
    const ids = d.colours.map((_, i) => `${d.id}_${i}`).filter(id => carried == null || carried.has(id));
    if (ids.length === 0) return null;
    return (
      <View key={d.id} style={styles.row}>
        <Text style={[styles.name, { color: palette.text }]}>
          {nameOf(d)}
        </Text>
        <View style={styles.tiles} accessibilityRole="radiogroup">
          {ids.map((id, i) =>
            tile(
              id,
              sure(APP_ICON_IMAGES[id], `the picture of ${id}`),
              t('appIcon.optionA11y', {
                defaultValue: '{{name}}, colour {{n}} of {{count}}',
                name: nameOf(d),
                n: i + 1,
                count: ids.length,
              }),
            ),
          )}
        </View>
      </View>
    );
  };

  return (
    <SettingsPage>
      <SettingsGroup
        footer={
          failed
            ? t('appIcon.failed', 'The icon could not be changed.')
            : t(
                'appIcon.note',
                'Your home screen can take a few seconds to show the new icon. If it leaves the home screen, it is in the app list.',
              )
        }>
        <View style={styles.row}>
          <Text style={[styles.name, { color: palette.text }]}>Mihrab</Text>
          <View style={styles.tiles} accessibilityRole="radiogroup">
            {tile('default', DEFAULT_IMAGE, t('appIcon.defaultA11y', "Mihrab's own icon"))}
          </View>
        </View>
      </SettingsGroup>
      {/* This phone's own style; the other phones' are further down, among the rest. */}
      {mineOnly.length > 0 ? (
        <SettingsGroup title={t('appIcon.sectionSystem', "In your phone's style")}>{mineOnly.map(row)}</SettingsGroup>
      ) : null}
      <SettingsGroup title={t('appIcon.sectionMore', 'More icons')}>{more.map(row)}</SettingsGroup>
      <SettingsGroup title={t('appIcon.sectionOthers')}>{others.map(row)}</SettingsGroup>
    </SettingsPage>
  );
}

const SIZE = 60;

const styles = StyleSheet.create({
  row: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md, gap: SPACING.sm },
  name: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  hint: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  tile: { padding: 3, borderRadius: RADIUS.lg, borderWidth: 2 },
  image: { width: SIZE, height: SIZE },
  tick: {
    position: 'absolute',
    end: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});

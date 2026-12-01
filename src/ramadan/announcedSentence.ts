/**
 * "Morocco announced Eid al-Fitr for Tuesday 9 March." — what Today's
 * question row says once the followed authority has announced the month,
 * and what a question notice says instead when the announcement is known
 * by the time it is delivered (docs/ramadan-excused-plan.md §4.10, D18).
 * No UI here: the notification handler runs headless.
 */
import type { TFunction } from 'i18next';
import { authorityName, type AuthorityId } from '../hijri/authorities';
import { formatCivilDay } from './formatDay';

export type AnnouncedEdge = { by: AuthorityId; kind: 'start' | 'end'; date: string };

export function announcedSentence(a: AnnouncedEdge, t: TFunction, language: string): string {
  const vars = { name: authorityName(a.by, t), date: formatCivilDay(a.date, language) };
  return a.kind === 'start'
    ? t('ramadan.announcedStart', { ...vars, defaultValue: '{{name}} announced that Ramadan begins on {{date}}.' })
    : t('ramadan.announcedEid', {
        ...vars,
        eid: t('events.eidAlFitr', 'Eid al-Fitr'),
        defaultValue: '{{name}} announced {{eid}} on {{date}}.',
      });
}

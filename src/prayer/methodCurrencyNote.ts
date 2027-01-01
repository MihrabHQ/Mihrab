import type { TFunction } from 'i18next';
import { dateLocale } from '../i18n/dateLocale';
import type { MethodCurrency } from '../providers/methodCurrency';

/** What to tell the reader about a calculation that is not current, or null when it is. */
export function methodCurrencyNote(t: TFunction, c: MethodCurrency, language: string, short = false): string | null {
  const suffix = short ? 'Short' : '';
  switch (c.state) {
    case 'beyond': {
      const [y = NaN, m = NaN, d] = c.to.split('-').map(Number);
      const date = new Date(y, m - 1, d).toLocaleDateString(dateLocale(language), { day: 'numeric', month: 'long', year: 'numeric' });
      return t(`methodCurrency.beyond${suffix}`, { date });
    }
    case 'checking':
      return t(`methodCurrency.checking${suffix}`);
    case 'update':
      return t(`methodCurrency.update${suffix}`);
    case 'coming':
      return t(`methodCurrency.coming${suffix}`);
    case 'apart':
      return t(`methodCurrency.apart${suffix}`);
    case 'usualMargin':
      return t(`methodCurrency.usualMargin${suffix}`);
    default:
      return null;
  }
}

/** What figures.mjs gives (a copy of mihrab-methods' scripts/figures.mjs, which has no types of its own). */
export const AUTHORITY_ORDER: string[];
export const AUTHORITY_NAMES: Record<string, { short: string; authority: string }>;
export function authorityFigures(id: string, rec: any): any;
export function figures(cert: any): { by: Record<string, any>; total: any };
export function int(n: number, lang?: string): string;
export function compact(n: number, lang?: string): string;
export function pct(part: number, whole: number, digits?: number, lang?: string): string;
export function monthYear(iso: string, lang?: string): string;
export function longDate(iso: string, lang?: string): string;
export function span(from: string, to: string | null, lang?: string): string;
export function namedFigures(cert: any, lang?: string): Record<string, string>;
export function fillFigures(text: string, named: Record<string, string>, where?: string): string;
export function fillBlock(text: string, name: string, body: string, where?: string): string;
export function badgeSvg(cert: any): string;

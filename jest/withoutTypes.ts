import ts from 'typescript';

/** A piece of TypeScript as the JavaScript it is, on one line's spacing: two copies of a rule are held equal by what they do, not by the types and `export` written round them. */
export const withoutTypes = (source: string): string =>
  ts
    .transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } })
    .outputText.replace(/^export \{\};$/gm, '')
    .replace(/export /g, '')
    .replace(/\s+/g, ' ')
    .trim();

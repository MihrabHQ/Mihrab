import type { TurboModule } from 'react-native';

type Theirs = keyof TurboModule | 'addListener' | 'removeListeners' | 'getConstants';
type Calls<S> = Omit<S, Theirs>;
type Constants<S> = S extends { getConstants(): infer C } ? C : object;

/** The calls a definition does not make optional. */
type Needed<S> = { [K in keyof S as object extends Pick<S, K> ? never : K]: S[K] };

/**
 * A native module of the desktop's, held to the definition the phones' are
 * built from (src/native/specs): each of its calls is here with the same
 * arguments and answer, and nothing is here that the definition lacks. A call
 * the desktop does not have is named in `Absent`, and one only it has in
 * `Own`, so that a call added to a definition stops this build until somebody
 * has said which it is. A constant may be missing: the wrappers ask.
 *
 *   standsFor<WordPlayerSpec>()(WordPlayer)
 *
 * It does nothing when it runs.
 */
export const standsFor =
  <S extends TurboModule, Absent extends keyof Calls<S> = never, Own extends string = never>() =>
  <I extends Omit<Needed<Calls<S>>, Absent> & { getConstants?(): Partial<Constants<S>> }>(
    module: I & { [K in Exclude<keyof I, keyof S | keyof Constants<S> | Own>]: never } & Partial<Pick<Calls<S>, Extract<keyof Calls<S>, keyof I>>>,
  ): I =>
    module;

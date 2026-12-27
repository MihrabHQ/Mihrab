/**
 * A drawn tree with its components in it: `create(<Page />)`, then
 * `tree.root.find(…)`, `findByType(Switch)`, a node's `props` as the
 * component got them.
 *
 * React no longer keeps react-test-renderer, which gave this. What draws is
 * now `test-renderer`, the one Testing Library draws with, which knows only
 * what ends up on screen (`View`, `Text`). A test of what a component was
 * handed, or of how often it rendered, needs the components as well, so they
 * are read here from React's own tree.
 *
 * A new test of a page wants `jest/render.tsx` instead: text, role and label,
 * as a reader finds them.
 */
import React, { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, flushSync } from 'test-renderer';

export { act };

type Props = Record<string, any>;
type Type = string | React.ComponentType<any> | React.ExoticComponent<any>;
type Deep = { deep?: boolean };
type Child = ReactTestInstance | string;

/** As much of a node of React's tree as is read here. */
type Fiber = {
  tag: number;
  type: any;
  memoizedProps: any;
  stateNode: any;
  child: Fiber | null;
  sibling: Fiber | null;
  return: Fiber | null;
  alternate: Fiber | null;
};

const ROOT = 3;
const TEXT = 6;
const HOST = 5;
/** Function, class, host, forwardRef, memo and its simple form: the nodes that are something. The rest (fragments, contexts, Suspense) are passed through. */
const SHOWN = new Set([0, 1, HOST, 11, 14, 15]);

const instances = new WeakMap<Fiber, ReactTestInstance>();

/** React keeps two copies of its tree and turns between them: the copy of this node that is now on show, found from the top down. */
function current(fiber: Fiber): Fiber {
  const way: Fiber[] = [];
  let top = fiber;
  for (; top.return; top = top.return) way.push(top);
  let at: Fiber | null = top.tag === ROOT ? top.stateNode.current : null;
  while (at && way.length) {
    const next: Fiber = way.pop()!;
    let c: Fiber | null = at.child;
    while (c && c !== next && c !== next.alternate) c = c.sibling;
    at = c;
  }
  if (!at) throw new Error('This piece is no longer (or not yet) on screen.');
  return at;
}

function wrap(fiber: Fiber): ReactTestInstance {
  let made = instances.get(fiber) ?? (fiber.alternate ? instances.get(fiber.alternate) : undefined);
  if (!made) {
    made = new ReactTestInstance(fiber);
    instances.set(fiber, made);
  }
  return made;
}

/** A node's children, the passed-through ones replaced by theirs. */
function childrenOf(parent: Fiber): Child[] {
  const out: Child[] = [];
  const walk = (first: Fiber | null) => {
    for (let f = first; f; f = f.sibling) {
      if (f.tag === TEXT) out.push(String(f.memoizedProps));
      else if (SHOWN.has(f.tag)) out.push(wrap(f));
      else walk(f.child);
    }
  };
  // A host node whose only child is text has no node for it.
  walk(parent.child);
  if (parent.tag === HOST && !parent.child) {
    const only = parent.memoizedProps?.children;
    if (typeof only === 'string' || typeof only === 'number') out.push(String(only));
  }
  return out;
}

const nameOf = (type: any): string =>
  typeof type === 'string' ? type : (type?.displayName ?? type?.name ?? type?.render?.name ?? type?.type?.name ?? 'Unknown');

/** A component or a host element that is drawn. */
export class ReactTestInstance {
  readonly _fiber: Fiber;
  constructor(fiber: Fiber) {
    this._fiber = fiber;
  }
  private get now(): Fiber {
    return current(this._fiber);
  }
  /** What a ref to it would hold: a class component's own object. */
  get instance(): any {
    const { tag, stateNode } = this.now;
    return tag === HOST ? null : stateNode;
  }
  get type(): any {
    return this._fiber.type;
  }
  get props(): Props {
    return this.now.memoizedProps;
  }
  get parent(): ReactTestInstance | null {
    for (let f = this._fiber.return; f; f = f.return) {
      if (f.type === Base) return null;
      if (SHOWN.has(f.tag)) return wrap(f);
    }
    return null;
  }
  get children(): Child[] {
    return childrenOf(this.now);
  }
  findAll(is: (node: ReactTestInstance) => boolean, { deep = true }: Deep = {}): ReactTestInstance[] {
    const found: ReactTestInstance[] = [];
    const visit = (node: ReactTestInstance) => {
      if (is(node)) {
        found.push(node);
        if (!deep) return;
      }
      for (const child of node.children) if (typeof child !== 'string') visit(child);
    };
    visit(this);
    return found;
  }
  findAllByType(type: Type, options?: Deep): ReactTestInstance[] {
    return this.findAll(n => n.type === type, options);
  }
  findAllByProps(props: Props, options?: Deep): ReactTestInstance[] {
    return this.findAll(n => n.props && Object.keys(props).every(key => n.props[key] === props[key]), options);
  }
  find(is: (node: ReactTestInstance) => boolean): ReactTestInstance {
    return one(this.findAll(is, { deep: false }), `matching custom predicate: ${is}`);
  }
  findByType(type: Type): ReactTestInstance {
    return one(this.findAllByType(type, { deep: false }), `with node type: "${nameOf(type)}"`);
  }
  findByProps(props: Props): ReactTestInstance {
    return one(this.findAllByProps(props, { deep: false }), `with props: ${JSON.stringify(props)}`);
  }
}

function one(found: ReactTestInstance[], what: string): ReactTestInstance {
  if (found.length === 1) return found[0]!;
  throw new Error(found.length ? `Expected 1 but found ${found.length} instances ${what}` : `No instances found ${what}`);
}

/** What every tree hangs from: the way from outside into React's own tree. */
class Base extends React.Component<{ children: ReactNode }> {
  override render() {
    return this.props.children;
  }
}

export type ReactTestRendererJSON = { type: string; props: Props; children: ReactTestRendererNode[] | null };
export type ReactTestRendererNode = ReactTestRendererJSON | string;
type Options = { createNodeMock?: (element: { type: string; props: Props }) => any };

export function create(ui: ReactNode, options: Options = {}) {
  let base: Base | null = null;
  const hold = (b: Base | null) => {
    if (b) base = b;
  };
  let mounted = true;
  const root = createRoot({
    createRefValue: node => options.createNodeMock?.({ type: node.type, props: node.props }) ?? null,
  });
  const draw = (next: ReactNode) => root.render(<Base ref={hold}>{next}</Base>);
  draw(ui);
  const top = (): Fiber | null => (mounted && base ? current((base as any)._reactInternals) : null);
  const json = (nodes: readonly unknown[]): ReactTestRendererNode[] =>
    nodes.map(n => {
      if (typeof n === 'string') return n;
      const { type, props, children } = n as { type: string; props: Props; children: unknown[] };
      const { children: _, ...rest } = props;
      const inside = json(children);
      return Object.defineProperty({ type, props: rest, children: inside.length ? inside : null }, '$$typeof', {
        value: Symbol.for('react.test.json'),
      });
    });
  return {
    get root(): ReactTestInstance {
      const at = top();
      const children = at ? childrenOf(at) : [];
      if (!at || children.length === 0) throw new Error("Can't access .root on unmounted test renderer");
      const [only] = children;
      return children.length === 1 && typeof only !== 'string' ? only! : wrap(at);
    },
    toJSON(): ReactTestRendererJSON | ReactTestRendererJSON[] | null {
      if (!mounted) return null;
      const drawn = json(root.container.children);
      return drawn.length === 0 ? null : ((drawn.length === 1 ? drawn[0] : drawn) as ReactTestRendererJSON);
    },
    update(next: ReactElement) {
      if (mounted) draw(next);
    },
    unmount() {
      if (!mounted) return;
      root.unmount();
      mounted = false;
    },
    unstable_flushSync: flushSync,
  };
}

export type ReactTestRenderer = ReturnType<typeof create>;
export default { create, act };

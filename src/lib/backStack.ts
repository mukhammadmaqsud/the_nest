export const backStateKey = '__anordeskLayers';
type Snapshot = { path: string; url: string; state: unknown; index?: number };
type Transport = { read: () => Snapshot; write: (url: string, state: unknown, replace: boolean) => void; go: (delta: number) => void };
type Layer = { id: string; path: string; priority: number; order: number; back: () => void | boolean };
type Marker = { session: string; path: string; ids: string[] };

function marker(snapshot: Snapshot): Marker | null {
  const state = snapshot.state;
  if (!state || typeof state !== 'object' || !(backStateKey in state)) return null;
  const value = (state as Record<string, unknown>)[backStateKey] as Partial<Marker> | null;
  return value && typeof value.session === 'string' && value.path === snapshot.path && Array.isArray(value.ids)
    && value.ids.length <= 16 && value.ids.every(id => typeof id === 'string' && id.length <= 128) ? value as Marker : null;
}
const prefix = (one: string[], two: string[]) => { let count = 0; while (count < one.length && one[count] === two[count]) count++; return count; };

// Transient UI uses real router history entries. No URL payload contains user
// data, and normal links retain the router's own history index and state.
export class BackStack {
  private layers = new Map<string, Layer>();
  private sequence = 0;
  private queued = false;
  private traversing: { index?: number } | null = null;
  private renderedPath: string | null = null;
  private transport: Transport;
  private session: string;
  constructor(transport: Transport, session: string) { this.transport = transport; this.session = session; }

  rendered(path: string) { this.renderedPath = path; this.reconcile(); }
  register(id: string, priority: number, back: () => void | boolean, path = this.transport.read().path) {
    this.layers.set(id, { id, priority, back, path, order: ++this.sequence });
    this.reconcile();
    return () => { this.layers.delete(id); this.reconcile(); };
  }
  private ordered() { return [...this.layers.values()].sort((a, b) => a.priority - b.priority || a.order - b.order); }
  back() {
    const top = this.ordered().filter(layer => layer.path === this.transport.read().path).at(-1);
    if (!top) return false;
    if (top.back() !== false) this.layers.delete(top.id);
    this.reconcile();
    return true;
  }
  popped() {
    const snapshot = this.transport.read();
    if (this.traversing) {
      // A router commit can schedule cleanup before our listener receives the
      // original popstate. Only the requested destination acknowledges go().
      if (this.traversing.index === undefined || snapshot.index === this.traversing.index) {
        this.traversing = null; this.reconcile();
      }
      return;
    }
    const current = marker(snapshot);
    const target = current?.session === this.session ? current.ids : [];
    const layers = this.ordered();
    const samePath = layers.every(layer => layer.path === snapshot.path);
    const kept = samePath ? prefix(layers.map(layer => layer.id), target) : 0;
    for (const layer of layers.slice(kept).reverse()) { if (layer.back() === false) break; this.layers.delete(layer.id); }
    this.reconcile();
  }
  reconcile() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; this.flush(); });
  }
  private flush() {
    if (this.traversing) return;
    const snapshot = this.transport.read();
    // Router transitions can commit after the browser URL changes. Never
    // reconcile the departing page's effects against the destination history.
    if (this.renderedPath !== null && this.renderedPath !== snapshot.path) return;
    const current = marker(snapshot);
    const existing = current?.ids ?? [];
    const wanted = this.ordered().filter(layer => layer.path === snapshot.path).map(layer => layer.id);
    const kept = !current || current.session === this.session ? prefix(existing, wanted) : 0;
    if (kept === existing.length && kept === wanted.length) return;
    const write = (ids: string[], replace: boolean) => {
      const latest = this.transport.read();
      const state = latest.state && typeof latest.state === 'object' ? latest.state : {};
      this.transport.write(latest.url, { ...state, [backStateKey]: { session: this.session, path: latest.path, ids } }, replace);
    };
    if (existing.length > kept) {
      // Replacing one dialog with another should not add a phantom Back step.
      if (current?.session === this.session && existing.length === wanted.length && kept === existing.length - 1) write(wanted, true);
      else {
        const delta = kept - existing.length;
        this.traversing = { index: snapshot.index === undefined ? undefined : snapshot.index + delta };
        this.transport.go(delta);
      }
      return;
    }
    for (let count = existing.length + 1; count <= wanted.length; count++) write(wanted.slice(0, count), false);
  }
}

export type EventName = string | number | symbol;

export type EventListener = (...data: any) => any;

export type EventListenerId = null | string | number | symbol | bigint | Function | Object;

export type Events = Record<EventName, EventListener>;

export const EmitterDedupe = {
  ADD: 'add',
  UPDATE: 'update',
  IGNORE: 'ignore',
  THROW: 'throw',
} as const;

export type EmitterDedupe = (typeof EmitterDedupe)[keyof typeof EmitterDedupe];

export type EmitterOptions = {
  dedupe?: EmitterDedupe;
  getId?: (listener: EventListener) => EventListenerId;
};

const defaultGetId = () => Symbol();

type EventMap = Map<
  EventName,
  { m: Map<EventListenerId, EventListener>; l: EventListener[] | null }
>;

function removeListener(
  events: EventMap,
  name: EventName,
  id: EventListenerId,
  expected?: EventListener,
) {
  const data = events.get(name);
  // A queued once listener may have been replaced under the same id.
  if (!data || (expected && data.m.get(id) !== expected)) return;

  // Drop the whole event when removing its only listener.
  if (data.m.size === 1) {
    if (expected || data.m.has(id)) events.delete(name);
  } else if (data.m.delete(id)) {
    data.l = null;
  }
}

export class Emitter<T extends Record<keyof T, EventListener> = Events> {
  dedupe: EmitterDedupe;
  getId: (listener: EventListener) => EventListenerId;
  protected _events: EventMap = new Map();

  constructor(options: EmitterOptions = {}) {
    this.dedupe = options.dedupe || EmitterDedupe.ADD;
    this.getId = options.getId || defaultGetId;
  }

  protected _getListeners<K extends keyof T>(eventName: K): EventListener[] | null {
    // Create the snapshot lazily and reuse it until a listener is removed or replaced.
    const eventData = this._events.get(eventName);
    return eventData ? eventData.l || (eventData.l = [...eventData.m.values()]) : null;
  }

  on<K extends keyof T>(
    eventName: K,
    listener: T[K],
    listenerId?: EventListenerId,
  ): EventListenerId {
    // A custom id factory can change the registrations for this event.
    if (listenerId === undefined) listenerId = this.getId(listener);
    const events = this._events;
    let eventData = events.get(eventName);
    if (!eventData) {
      eventData = { m: new Map(), l: null };
      events.set(eventName, eventData);
    } else if (eventData.m.has(listenerId)) {
      const mode = this.dedupe;
      if (mode === EmitterDedupe.THROW) throw new Error('Eventti: duplicate listener id!');
      if (mode === EmitterDedupe.IGNORE) return listenerId;
      if (mode !== EmitterDedupe.UPDATE) eventData.m.delete(listenerId);
      eventData.l = null;
    }

    eventData.m.set(listenerId, listener);

    // Each emission captures its starting length, so appending is safe.
    eventData.l?.push(listener);

    return listenerId;
  }

  once<K extends keyof T>(
    eventName: K,
    listener: T[K],
    listenerId?: EventListenerId,
  ): EventListenerId {
    // A default parameter here would increase the memory retained by each
    // pending wrapper in V8. Resolve the id before creating the wrapper.
    if (listenerId === undefined) listenerId = this.getId(listener);
    let wrapper: T[K] | undefined = ((...args) => {
      if (!wrapper) return;

      removeListener(this._events, eventName, listenerId, wrapper);

      // Nested emissions can reach this wrapper again in an older snapshot.
      wrapper = undefined;
      listener(...args);
    }) as T[K];

    return this.on(eventName, wrapper, listenerId);
  }

  off<K extends keyof T>(eventName?: K, listenerId?: EventListenerId): void {
    if (eventName === undefined) this._events.clear();
    else if (listenerId === undefined) this._events.delete(eventName);
    else removeListener(this._events, eventName, listenerId);
  }

  emit<K extends keyof T>(eventName: K, ...args: Parameters<T[K]>): void {
    const listeners = this._getListeners(eventName);
    if (listeners) {
      // Avoid spreading an empty array for each call, especially in Firefox.
      const len = listeners.length;
      let i = 0;
      if (args.length) {
        for (; i < len; i++) {
          listeners[i](...args);
        }
      } else {
        for (; i < len; i++) {
          listeners[i]();
        }
      }
    }
  }

  listenerCount<K extends keyof T>(eventName?: K): number {
    if (eventName === undefined) {
      let count = 0;
      this._events.forEach((value) => {
        count += value.m.size;
      });
      return count;
    }
    return this._events.get(eventName)?.m.size || 0;
  }
}

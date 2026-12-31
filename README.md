# Eventti

A _predictable_ event emitter for pragmatists, written in TypeScript.

- 🔮 Predictable behaviour.
- 🎯 Hits the sweet spot between features, size and performance.
- 🎁 Under 1 kB minified and gzipped. Run `npm run size` after building to measure it.
- ⚡ Highly optimized and stable performance across browsers.
- 🤖 Extensively tested.
- 🍭 No runtime dependencies, what you see is what you get.
- 💝 Free and open source, MIT Licensed.

## Why another event emitter?

Devs just _love_ to write their own event emitters, don't they? 🙋‍♂️ I've been guilty of writing a few myself, and I've also used many existing implementations of which there certainly is no shortage of.

However, there's always been one aspect that irks me in most of them, and that's the handling of duplicate event listeners. It's inconsistent. In some implementations duplicate listeners are not allowed (and they might be just silently ignored) while in others they are allowed, but then you can't remove a _specific_ listener anymore, because you don't know which one of the duplicates you're removing. Depending on the implementation it might be the first, last or all matching listeners.

```ts
// A very contrived example, but you get the point.
const ee = new YetAnotherEventEmitter();
let counter = 1;
const increment = () => {
  counter += 1;
};
const square = () => {
  counter *= counter;
};
ee.on('test', increment);
ee.on('test', square);
ee.on('test', increment);
ee.off('test', increment); // 🎲
ee.emit('test'); // counter === 1 or 2 or 4
```

To rectify this flaw in API design, Eventti follows in the footsteps of `setTimeout()`/`clearTimeout()` (and other similar Web APIs) by assigning and returning a unique id for each listener. No more guessing which listener you're removing.

```ts
import { Emitter } from 'eventti';
const ee = new Emitter();
let counter = 1;
const increment = () => {
  counter += 1;
};
const square = () => {
  counter *= counter;
};
const id1 = ee.on('test', increment);
const id2 = ee.on('test', square);
const id3 = ee.on('test', increment);
ee.off('test', id3); // ✅
ee.emit('test'); // counter === 4
```

Additionally, you can provide the listener id manually _and_ define strategy for handling duplicate ids. This is especially useful when you want to update an existing listener with a new one _without changing its index in the listener queue_.

```ts
import { Emitter } from 'eventti';
const ee = new Emitter({ dedupe: 'update' });
ee.on('test', () => console.log('foo'), 'idA');
ee.on('test', () => console.log('bar'), 'idB');
// Update the listener for idA.
ee.on('test', () => console.log('baz'), 'idA');
ee.emit('test');
// -> baz
// -> bar
```

Finally, I hope this is the last event emitter I'll ever need to write 🤞.

## Performance

Regarding performance, Eventti is fine-tuned to be as fast as possible _with the feature set it provides_.

Listeners and their ids are stored in a `Map<id, listener>` instead of an array (the common convention), due to which Eventti loses a bit in performance when it comes to adding listeners. It's hard to beat a simple `array.push()`.

However, emitting speed is on par with the fastest of emitters due to an optimization Eventti applies: the listeners are cached in an array, which is invalidated any time a listener is removed or replaced. This way we don't have to _always_ clone the listeners on emit, most of the time we can go straight to looping the cached array.

Where things get interesting is when we start removing listeners. While most emitters need to loop an array of listeners to find the matching listener(s), Eventti can just delete the listener from the `Map` by the listener id. This is a huge performance boost when you have a lot of listeners.

In practice, Eventti and most other emitters are so fast that you don't need to worry about performance. But if you're interested in the numbers, we have some [benchmarks](./benchmarks/), which you can run with `npm run bench` after `npm run setup-clean` and `npm run build-lib`.

## Getting started

The library is provided as an ECMAScript module (ESM) and a CommonJS module (CJS).

### Node

```
npm install eventti
```

```ts
import { Emitter } from 'eventti';
const emitter = new Emitter();
```

### Browser

```html
<script type="importmap">
  {
    "imports": {
      "eventti": "https://cdn.jsdelivr.net/npm/eventti@4/dist/index.js"
    }
  }
</script>
<script type="module">
  import { Emitter } from 'eventti';
  const emitter = new Emitter();
</script>
```

## Usage

```ts
import { Emitter } from 'eventti';

// Define emitter's events (if using TypeScript).
// Let the key be the event name and the value
// be the listener callback signature.
type Events = {
  a: (msg: string) => void;
  b: (str: string, num: number) => void;
};

// Create an emitter instance.
const emitter = new Emitter<Events>();

// Add listeners to events.
const idA = emitter.on('a', (msg) => console.log(msg));
const idB = emitter.on('b', (...args) => console.log(...args));

// Add a one-off listener to an event.
emitter.once('a', (msg) => console.log('once: ' + msg));

// Emit events.
emitter.emit('a', 'foo');
// -> foo
// -> once: foo
emitter.emit('a', 'foo');
// -> foo
emitter.emit('b', 'bar', 5000);
// -> bar 5000

// Count "a" event listeners.
emitter.listenerCount('a'); // -> 1

// Count all listeners.
emitter.listenerCount(); // -> 2

// Remove listeners.
emitter.off('a', idA);
emitter.off('b', idB);
```

## Listener ids and dedupe modes

Each registration has an id scoped to its event. The id can be any value except `undefined`. By default Eventti uses `Symbol()` to create unique ids, but you can provide your own function if you want to use something else _and_ you can also provide the id manually via `.on()` and `.once()` methods.

Now the question is, what should happen when you try to add a listener with an id that already exists? Well, it's up to you and Eventti allows you to choose from four different options what the behaviour should be.

### dedupe: "add"

When `dedupe` is set to "add" (which it is by default) the existing listener (matching the id) will be first completely removed and then the new listener will be appended to the listener queue.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter({ dedupe: EmitterDedupe.ADD });

emitter.on('a', () => console.log('foo 1'), 'foo');
emitter.on('a', () => console.log('bar'), 'bar');
emitter.on('a', () => console.log('foo 2'), 'foo');

emitter.emit('a');
// -> bar
// -> foo 2
```

### dedupe: "update"

When `dedupe` is set to "update" the existing listener (matching the id) will be replaced with new listener while keeping the listener at the same index in the listener queue.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter({ dedupe: EmitterDedupe.UPDATE });

emitter.on('a', () => console.log('foo 1'), 'foo');
emitter.on('a', () => console.log('bar'), 'bar');
emitter.on('a', () => console.log('foo 2'), 'foo');

emitter.emit('a');
// -> foo 2
// -> bar
```

### dedupe: "ignore"

When `dedupe` is set to "ignore" the new listener is simply ignored.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter({ dedupe: EmitterDedupe.IGNORE });

emitter.on('a', () => console.log('foo 1'), 'foo');
emitter.on('a', () => console.log('bar'), 'bar');
emitter.on('a', () => console.log('foo 2'), 'foo');

emitter.emit('a');
// -> foo 1
// -> bar
```

### dedupe: "throw"

When `dedupe` is set to "throw" an error is thrown.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter({ dedupe: EmitterDedupe.THROW });

emitter.on('a', () => console.log('foo 1'), 'foo');
emitter.on('a', () => console.log('bar'), 'bar');
emitter.on('a', () => console.log('foo 2'), 'foo'); // throws an error
```

### Changing dedupe mode

You can change the `dedupe` mode at any point after creating the emitter. Just directly set the mode via the emitter's `dedupe` property.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter();

emitter.dedupe = EmitterDedupe.THROW;
```

## Tips and tricks

### Mimicking the _classic_ event emitter API

Eventti's API is a bit different from most other event emitters, but you can easily mimic the _classic_ API (where you remove listeners based on the callback) by using the `getId` option. This way you can use the listener callback as the listener id by default and remove listeners based on the callback. But do note that this way duplicate listeners can't be added, which may or may not be what you want.

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter({
  // Decide what to do with duplicate listeners by default.
  dedupe: 'throw',
  // Use the listener callback as the listener id.
  getId: (listener) => listener,
});

const listener = () => {};

// Now the listener itself is used as the id automatically.
const idA = emitter.on('a', listener);
console.log(idA === listener); // -> true

// And you can remove it without an explicit id.
emitter.off('a', listener);

// And duplicate listeners can't be added.
emitter.on('a', listener);
emitter.on('a', listener); // throws an error
```

### Ergonomic unbinding

If you prefer an unsubscribe function, wrap the registration and close over the returned id. Use the same pattern with `once()` to cancel a pending callback.

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter<{ message: (text: string) => void }>();

function subscribe(listener: (text: string) => void) {
  const id = emitter.on('message', listener);
  return () => emitter.off('message', id);
}

const unsubscribe = subscribe((text) => console.log(text));
unsubscribe();
```

### Subclassing `Emitter`

`once()` passes a wrapper to `this.on()` and checks its identity before removing it. If you override `on()`, call `super.on(eventName, listener, listenerId)` synchronously with the same arguments and return its id. Wrapping the listener again can leave it registered after it fires. If you need to wrap a callback, do it before passing it to `once()`.

Register the listener before invoking it, and avoid reusing its id for the same event while registration is in progress. If you normalize event names or listener ids, do so consistently across all methods that use them, including `once()`.

Since 4.1.0, `once()` removes its listener internally without calling `this.off()`. If you override `off()`, your override only runs on explicit calls. If your override releases resources, handle that cleanup for one-off listeners separately.

### Scheduled callback with deduplication (coalescing)

When scheduling work to happen later, you can use a stable listener id with `once()` to ensure only **one** callback is registered, regardless of how many times the function is called before the flush.

The `dedupe` mode controls what happens when the same ID is used again:

- `'add'` (default) — **latest** callback wins, repositioned to end of queue.
- `'update'` — **latest** callback wins, original position preserved.
- `'ignore'` — **first** callback wins, original position preserved.
- `'throw'` raises an error on the second registration.

Here the first request starts a 250 ms timer. Further calls replace the pending callback without restarting the timer.

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter();
const flushId = 'search:flush';
let pending = false;

export function requestSearch(query: string, run: (query: string) => void) {
  emitter.once('flush', () => run(query), flushId);

  if (!pending) {
    pending = true;
    setTimeout(() => {
      pending = false;
      emitter.emit('flush');
    }, 250);
  }
}
```

### Hot-swap a listener without changing its position (stable slot)

When you want to update a listener's implementation while keeping it at the same position in the listener queue, use `dedupe: 'update'` with a stable id.

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter({ dedupe: 'update' });

emitter.on('request', () => console.log('log'), 'hook:log');
emitter.on('request', () => console.log('auth v1'), 'hook:auth');
emitter.on('request', () => console.log('metrics'), 'hook:metrics');

// Replace auth hook, but keep it between "log" and "metrics".
emitter.on('request', () => console.log('auth v2'), 'hook:auth');
```

### Building a ticker

Eventti is a great fit for building a ticker, which is a common use case for event emitters. Here's a simple example of how you could build a `requestAnimationFrame` ticker.

```ts
import { Emitter, type EmitterOptions, type EventListenerId } from 'eventti';

class Ticker {
  private tickId: number | null;
  private emitter: Emitter<{ tick: (time: number) => void }>;

  constructor(options?: EmitterOptions) {
    this.tickId = null;
    this.emitter = new Emitter(options);
  }

  on(listener: (time: number) => void, listenerId?: EventListenerId): EventListenerId {
    return this.emitter.on('tick', listener, listenerId);
  }

  once(listener: (time: number) => void, listenerId?: EventListenerId): EventListenerId {
    return this.emitter.once('tick', listener, listenerId);
  }

  off(listenerId?: EventListenerId): void {
    this.emitter.off('tick', listenerId);
  }

  start(): void {
    if (this.tickId !== null) return;
    const tick = (time: number) => {
      this.tickId = requestAnimationFrame(tick);
      this.emitter.emit('tick', time);
    };
    this.tickId = requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.tickId === null) return;
    cancelAnimationFrame(this.tickId);
    this.tickId = null;
  }
}

const ticker = new Ticker();

ticker.on(() => console.log('tick a'));
const idB = ticker.on(() => console.log('tick b'));

ticker.off(idB);

ticker.start();
requestAnimationFrame(() => ticker.stop());
// -> tick a
```

If you want a more advanced and battle-tested ticker you might want to check out [tikki](https://github.com/niklasramo/tikki), a ticker implementation built on top of Eventti.

## Emitter API

- [Constructor](#constructor)
- [on( eventName, listener, [ listenerId ] )](#emitteron)
- [once( eventName, listener, [ listenerId ] )](#emitteronce)
- [off( [ eventName ], [ listenerId ] )](#emitteroff)
- [emit( eventName, [ ...args ] )](#emitteremit)
- [listenerCount( [ eventName ] )](#emitterlistenercount)
- [Types](#types)

### Constructor

The `Emitter` constructor accepts an optional [`EmitterOptions`](#emitteroptions) object with the following properties:

- **dedupe**
  - Defines how a duplicate event listener id is handled:
    - `"add"`: the existing listener (of the id) is removed and the new listener is appended to the event's listener queue.
    - `"update"`: the existing listener (of the id) is replaced with the new listener without changing the index of the listener in the event's listener queue.
    - `"ignore"`: the new listener is silently ignored and not added to the event.
    - `"throw"`: as the name suggests an error will be thrown.
  - Accepts: [`EmitterDedupe`](#emitterdedupe).
  - Optional, defaults to `"add"` if omitted.
- **getId**
  - When you omit the listener id, `on()` and `once()` call `getId` with the original listener as its only argument. It must return a value other than `undefined`.
  - `getId` can keep its own state, such as a counter. Registration is still in progress, so avoid adding or removing listeners, emitting events, or changing settings on the same emitter from inside `getId`.
  - Accepts: `(listener: EventListener) => EventListenerId`.
  - Optional, defaults to `() => Symbol()` if omitted.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

// Define emitter's events (if using TypeScript).
// Let the key be the event name and the value
// be the listener callback signature.
type Events = {
  a: (msg: string) => void;
  b: (str: string, num: number) => void;
};

// Create emitter instance.
const emitterA = new Emitter<Events>();

// Create emitter instance with options.
let _id = Number.MIN_SAFE_INTEGER;
const emitterB = new Emitter<Events>({
  dedupe: EmitterDedupe.THROW,
  getId: () => ++_id,
});

// You can change both settings between registrations.
emitterB.dedupe; // -> "throw"
emitterB.dedupe = EmitterDedupe.IGNORE;
emitterB.getId = () => Symbol();
```

### emitter.on()

Add a listener to an event.

**Syntax**

```
emitter.on( eventName, listener, [ listenerId ] )
```

**Parameters**

1. **eventName**
   - The name of the event you want to add a listener to.
   - Accepts: [`EventName`](#eventname).
2. **listener**
   - A listener function that will be called when the event is emitted.
   - Accepts: [`EventListener`](#eventlistener).
3. **listenerId**
   - The id for the listener. If not provided, the id will be generated by the `emitter.getId` method.
   - Accepts: [`EventListenerId`](#eventlistenerid).
   - _optional_

**Returns**

The supplied or generated [listener id](#eventlistenerid). Passing it to `off()` removes the current listener for this event and id.

**Examples**

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter();

const a = () => console.log('a');
const b = () => console.log('b');

// Bind a and b listeners to "test" event. Here we don't provide the third
// argument (listener id) so it is created automatically and returned by the
// .on() method.
const id1 = emitter.on('test', a);
const id2 = emitter.on('test', b);

// Here we bind a and b listeners again to "test" event, but we provide the
// listener id manually.
const id3 = emitter.on('test', a, 'foo');
const id4 = emitter.on('test', b, 'bar');
id3 === 'foo'; // => true
id4 === 'bar'; // => true

emitter.emit('test');
// a
// b
// a
// b

emitter.off('test', id2);
emitter.emit('test');
// a
// a
// b

emitter.off('test', id1);
emitter.emit('test');
// a
// b
```

### emitter.once()

Add a one-off listener to an event. `once()` removes the registration internally without calling `off()`. This happens before the callback runs, so a nested emission cannot run it a second time. If an earlier listener reuses its id, the queued callback still runs once and leaves the replacement registered.

**Syntax**

```
emitter.once( eventName, listener, [ listenerId ] )
```

**Parameters**

1. **eventName**
   - The name of the event you want to add a listener to.
   - Accepts: [`EventName`](#eventname).
2. **listener**
   - A listener function that will be called when the event is emitted.
   - Accepts: [`EventListener`](#eventlistener).
3. **listenerId**
   - The id for the listener. If not provided, the id will be generated by the `emitter.getId` function.
   - Accepts: [`EventListenerId`](#eventlistenerid).
   - _optional_

**Returns**

The supplied or generated [listener id](#eventlistenerid). Passing it to `off()` removes the current listener for this event and id.

**Examples**

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter();
const a = () => console.log('a');
const b = () => console.log('b');

emitter.on('test', a);
emitter.once('test', b);

emitter.emit('test');
// a
// b

emitter.emit('test');
// a
```

### emitter.off()

Remove the listener with the given id. Omit the id to remove all listeners for the event, or omit both arguments to clear the emitter. Removal during an emission leaves its current snapshot intact.

**Syntax**

```
emitter.off( [ eventName ], [ listenerId ] );
```

**Parameters**

1. **eventName**
   - The name of the event you want to remove listeners from.
   - Accepts: [`EventName`](#eventname).
   - _optional_
2. **listenerId**
   - The id of the listener you want to remove.
   - Accepts: [`EventListenerId`](#eventlistenerid).
   - _optional_

**Examples**

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter();

const a = () => console.log('a');
const b = () => console.log('b');

const id1 = emitter.on('test', a);
const id2 = emitter.on('test', b);
const id3 = emitter.on('test', a);
const id4 = emitter.on('test', b);

// Remove specific listener by id.
emitter.off('test', id2);

// Remove all listeners from an event.
emitter.off('test');

// Remove all listeners from the emitter.
emitter.off();
```

### emitter.emit()

Call listeners synchronously in registration order. Each call uses the listeners present when that emission started. Changes during a callback apply to subsequent emissions, including nested ones. A `once()` registration can run at most once across those emissions.

If a listener throws, the exception propagates to the caller and the remainder of that emission is skipped.

**Syntax**

```
emitter.emit( eventName, [ ...args ] )
```

**Parameters**

1. **eventName**
   - The name of the event you want to emit.
   - Accepts: [`EventName`](#eventname).
2. **...args**
   - The arguments which will be provided to the listeners when called.
   - Accepts: `any`.
   - Optional.

**Examples**

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter();

emitter.on('test', (...args) => console.log(args.join('-')));

// Provide arguments to the event's listeners.
emitter.emit('test', 1, 2, 3, 'a', 'b', 'c');
// '1-2-3-a-b-c'
```

### emitter.listenerCount()

Returns the listener count for an event if _eventName_ is provided. Otherwise returns the listener count for the whole emitter.

**Syntax**

```
emitter.listenerCount( [ eventName ] )
```

**Parameters**

1. **eventName**
   - The name of the event you want to get the listener count for.
   - Accepts: [`EventName`](#eventname).
   - Optional.

**Examples**

```ts
import { Emitter } from 'eventti';

const emitter = new Emitter();

emitter.on('a', () => {});
emitter.on('b', () => {});
emitter.on('b', () => {});
emitter.on('c', () => {});
emitter.on('c', () => {});
emitter.on('c', () => {});

emitter.listenerCount('a'); // 1
emitter.listenerCount('b'); // 2
emitter.listenerCount('c'); // 3
emitter.listenerCount(); // 6
```

### Types

Here's a list of all the types that you can import from `eventti`.

```ts
import type {
  EventName,
  EventListener,
  EventListenerId,
  Events,
  EmitterDedupe,
  EmitterOptions,
} from 'eventti';
```

#### EventName

```ts
type EventName = string | number | symbol;
```

#### EventListener

```ts
type EventListener = (...data: any) => any;
```

#### Events

```ts
type Events = Record<string | number | symbol, EventListener>;
```

#### EventListenerId

```ts
type EventListenerId = null | string | number | symbol | bigint | Function | Object;
```

#### EmitterDedupe

```ts
type EmitterDedupe = 'add' | 'update' | 'ignore' | 'throw';
```

#### EmitterOptions

```ts
type EmitterOptions = {
  dedupe?: EmitterDedupe;
  getId?: (listener: EventListener) => EventListenerId;
};
```

## License

Copyright © 2022-2025, Niklas Rämö (inramo@gmail.com). Licensed under the [MIT license](./LICENSE.md).

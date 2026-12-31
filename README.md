# Eventti

A _predictable_ event emitter for pragmatists, written in TypeScript.

- 🔮 Predictable behaviour.
- 🎯 Hits the sweet spot between features, size and performance.
- 🎁 Under 1 kB minified and gzipped. Run `npm run size` after building to measure it.
- ⚡ Fast listener removal by id.
- 🤖 Tested in Node.js, Chrome, Firefox and Safari.
- 🍭 No runtime dependencies. What you see is what you get.
- 💝 Free and open source under the MIT license.

## Why another event emitter?

Devs just _love_ to write their own event emitters, don't they? 🙋‍♂️ I've been guilty of writing a few myself, and I've used plenty of others. There's certainly no shortage of them.

One thing that's always irked me is how they handle duplicate listeners. Some emitters silently ignore duplicates. Others happily let you add the same callback twice. Lovely! Now, how do you remove just the _second_ one? Depending on the emitter, passing the callback to `off()` might remove the first, the last or all matching listeners.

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

Eventti borrows a trick from `setTimeout()` and `clearTimeout()`. By default, you get a unique id for each registration. No more guessing which listener you're removing.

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

You can also provide the id yourself _and_ decide what happens if you use it again. This comes in handy when you want to replace a listener _without changing its position in the queue_.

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

So, is Eventti the fastest event emitter in the world? Depends on what you ask it to do. 😉

Each event has a `Map` of listener ids to callbacks. Adding a listener takes a bit more work (it's hard to beat a simple `array.push()`), but removing one by id doesn't require searching through the other listeners. The more listeners you have, the more interesting that gets.

On the first `emit()`, Eventti caches the listeners in an array. Emit the same event a thousand times without changing the listeners and you still only build that array once. New listeners get appended to it.

The catch? Keeping both the map and the array costs memory. Removing or replacing a listener also invalidates the array. Replace ten listeners and then emit, and Eventti rebuilds it once. Emit after _each_ replacement and you pay for ten rebuilds.

Curious about the numbers? In a fresh clone, run `npm run setup-clean`, `npm run build-lib` and `npm run bench`. The [benchmarks](./benchmarks/) use a numeric id generator instead of the default `Symbol()` for both the local build and the published version of Eventti. They also add 1,000 other event names and supply a `once()` helper for mitt and Nano Events.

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

Using TypeScript? Define your events with a `type` alias as shown below. A plain `interface` with just the named events can give you a missing index signature error. In JavaScript, just drop the type declaration and `<Events>`.

```ts
import { Emitter } from 'eventti';

// Each event name maps to its listener's signature.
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

Each registration has an id scoped to its event. The id can be any value except `undefined`. By default Eventti creates a fresh `Symbol()` for you. You can also supply your own [`getId` function](#constructor) or pass an id directly to `on()` or `once()`.

Reusing an id? `off(eventName, id)` removes whoever has that id _now_. If two parts of your app need to clean up independently, stick with the default ids.

So what should happen when you use the same id twice for the same event? Pick your favourite.

### dedupe: "add"

The default. The new listener replaces the old one and goes to the back of the queue.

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

The new listener takes the old one's place in the queue. No queue jumping.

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

The first listener wins. `on()` and `once()` still return the id, so calling `off()` with it will remove the _first_ listener.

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

Eventti throws an error and leaves the original listener alone.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter({ dedupe: EmitterDedupe.THROW });

emitter.on('a', () => console.log('foo 1'), 'foo');
emitter.on('a', () => console.log('bar'), 'bar');
emitter.on('a', () => console.log('foo 2'), 'foo'); // throws an error
```

### Changing dedupe mode

Changed your mind? Set `emitter.dedupe` between registrations. The new mode applies to future registrations.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

const emitter = new Emitter();

emitter.dedupe = EmitterDedupe.THROW;
```

## Tips and tricks

### Mimicking the _classic_ event emitter API

Miss being able to call `off(eventName, listener)`? Use the callback itself as the id. Now registering the same callback twice for the same event counts as a duplicate unless you supply different ids.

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

// We chose 'throw', so a duplicate gets us an error.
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

As usual, `dedupe` gets the final say.

- `'add'` (default) — **latest** callback wins and moves to the back of the queue.
- `'update'` — **latest** callback wins, original position preserved.
- `'ignore'` — **first** callback wins, original position preserved.
- `'throw'` — the second registration throws an error.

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
emitter.emit('request');
// -> log
// -> auth v2
// -> metrics
```

### Building a ticker

Here's how you could build a simple `requestAnimationFrame` ticker with Eventti.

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

Prefer a ready-made ticker? Have a look at [Tikki](https://github.com/niklasramo/tikki). You can probably guess which event emitter it uses. 😉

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
  - Controls how Eventti handles [duplicate listener ids](#listener-ids-and-dedupe-modes).
    - `"add"` moves the replacement to the back of the queue.
    - `"update"` replaces the listener in place.
    - `"ignore"` keeps the original listener.
    - `"throw"` keeps the original listener and throws an error.
  - Accepts: [`EmitterDedupe`](#emitterdedupe).
  - Optional, defaults to `"add"` if omitted.
- **getId**
  - When you omit the listener id, `on()` and `once()` call `getId` with the original listener as its only argument. It must return a value other than `undefined`.
  - `getId` can keep its own state, such as a counter. Registration is still in progress, so avoid adding or removing listeners, emitting events, or changing settings on the same emitter from inside `getId`.
  - Accepts: `(listener: EventListener) => EventListenerId`.
  - Optional, defaults to `() => Symbol()` if omitted.

```ts
import { Emitter, EmitterDedupe } from 'eventti';

// Each event name maps to its listener's signature.
type Events = {
  a: (msg: string) => void;
  b: (str: string, num: number) => void;
};

// Create an emitter.
const emitterA = new Emitter<Events>();

// Create an emitter with custom settings.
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

// Let Eventti generate the ids for a and b.
const id1 = emitter.on('test', a);
const id2 = emitter.on('test', b);

// Same listeners, this time with our own ids.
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

Remove the listener with the given id. Omit the id to remove all listeners for the event, or omit both arguments to clear the emitter. Listeners already queued for the current emission still get their turn.

Watch out for `undefined`. `off('tick', undefined)` is the same as `off('tick')`, and `off(undefined)` clears the whole emitter. If your id might be missing, check `id !== undefined` first. Yes, `0` and `null` are perfectly good ids.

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

// Remove a specific listener by id.
emitter.off('test', id2);

// Remove all listeners from an event.
emitter.off('test');

// Remove all listeners from the emitter.
emitter.off();
```

### emitter.emit()

Call listeners synchronously in registration order. Each call uses the listeners present when that emission started. Changes during a callback apply to subsequent emissions, including nested ones. A `once()` registration can run at most once across those emissions.

If a listener throws synchronously, the exception propagates to the caller and the rest of that emission is skipped. `emit()` ignores return values, so if you use async listeners, handle any rejected promises yourself.

Need a particular `this` inside a listener? Use an arrow function or bind the callback yourself. Eventti makes no promises about `this`.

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
   - In TypeScript, the event's listener signature determines which arguments are required.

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

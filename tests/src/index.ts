import { assert } from 'chai';
import { Emitter, EmitterDedupe, type EventListenerId } from 'eventti';

describe('event name', () => {
  it(`should be allowed to be a string, number or symbol`, () => {
    ['', 'foo', 0, 1, -1, Infinity, -Infinity, Symbol()].forEach((eventName) => {
      const emitter = new Emitter();
      let counter = 0;
      emitter.on(eventName, () => {
        ++counter;
      });
      emitter.once(eventName, () => {
        ++counter;
      });
      assert.equal(emitter.listenerCount(eventName), 2);
      emitter.emit(eventName);
      assert.equal(counter, 2);
      emitter.off(eventName);
      assert.equal(emitter.listenerCount(eventName), 0);
    });
  });
});

describe('listener id', () => {
  it(`should be allowed to be any value except undefined`, () => {
    [
      null,
      '',
      'foo',
      0,
      1,
      1n,
      -1,
      NaN,
      Infinity,
      -Infinity,
      Symbol(),
      true,
      false,
      [],
      {},
      () => {},
    ].forEach((listenerId) => {
      const emitter = new Emitter();
      let counter = 0;

      emitter.once(
        'test',
        () => {
          ++counter;
        },
        listenerId,
      );
      assert.equal(emitter.listenerCount(), 1);
      emitter.emit('test');
      assert.equal(emitter.listenerCount(), 0);
      assert.equal(counter, 1);

      emitter.on(
        'test',
        () => {
          ++counter;
        },
        listenerId,
      );
      emitter.emit('test');
      assert.equal(emitter.listenerCount(), 1);
      assert.equal(counter, 2);
      emitter.off('test', listenerId);
      assert.equal(emitter.listenerCount(), 0);
    });
  });
});

describe('constructor options', () => {
  it('uses the current getId and dedupe settings for each registration', () => {
    const emitter = new Emitter({ dedupe: 'throw' });
    const calls: string[] = [];
    emitter.once('event', () => calls.push('old'), 0);
    emitter.once('event', () => calls.push('last'));

    emitter.getId = () => 0;
    emitter.dedupe = EmitterDedupe.UPDATE;
    emitter.once('event', () => calls.push('new'));
    emitter.emit('event');
    emitter.emit('event');
    assert.deepEqual(calls, ['new', 'last']);
  });

  describe('getId', () => {
    it(`should default to creating a new Symbol if omitted`, () => {
      const emitter = new Emitter();
      const idA = emitter.on('test', () => {});
      const idB = emitter.once('test', () => {});
      assert.equal(typeof idA, 'symbol');
      assert.equal(typeof idB, 'symbol');
      assert.notEqual(idA, idB);
    });

    it('generates one id per registration unless an id is supplied', () => {
      let id = 0;
      const emitter = new Emitter({ getId: () => ++id });
      const listener = () => {};

      assert.equal(emitter.on('test', listener), 1);
      assert.equal(emitter.once('test', listener), 2);
      emitter.on('test', listener, 0);
      emitter.once('test', listener, null);
      assert.equal(id, 2);
    });

    it('should register the listener even if getId clears the emitter', () => {
      const emitter = new Emitter({
        getId: () => {
          emitter.off();
          return 0;
        },
      });
      let count = 0;
      emitter.on('event', () => ++count);
      emitter.emit('event');
      assert.equal(count, 1);
    });

    it(`should receive the listener callback as it's only argument`, () => {
      const emitter = new Emitter({
        getId: (...args) => {
          assert.equal(args.length, 1);
          return args[0];
        },
      });

      const listenerA = () => {};
      assert.equal(emitter.on('test', listenerA), listenerA);

      const listenerB = () => {};
      assert.equal(emitter.once('test', listenerB), listenerB);
    });
  });

  describe('dedupe', () => {
    it(`should default to "add" if omitted`, () => {
      const emitter = new Emitter();
      let result = '';
      emitter.on('test', () => void (result += '1'), 'foo');
      emitter.on('test', () => void (result += '2'));
      emitter.on('test', () => void (result += '3'), 'foo');
      emitter.emit('test');
      assert.equal(result, '23');
    });

    describe('add', () => {
      it(`should add the duplicate listener to the end of the queue`, () => {
        const emitter = new Emitter({ dedupe: EmitterDedupe.ADD });
        let result = '';
        emitter.on('test', () => void (result += '1'), 'foo');
        emitter.on('test', () => void (result += '2'));
        emitter.emit('test');
        assert.equal(result, '12');

        result = '';
        emitter.on('test', () => void (result += '3'), 'foo');
        emitter.emit('test');
        assert.equal(result, '23');
      });
    });

    describe('update', () => {
      it(`should update the existing listener with the new listener`, () => {
        const emitter = new Emitter({ dedupe: EmitterDedupe.UPDATE });
        let result = '';
        emitter.on('test', () => void (result += '1'), 'foo');
        emitter.on('test', () => void (result += '2'));
        emitter.emit('test');
        assert.equal(result, '12');

        result = '';
        emitter.on('test', () => void (result += '3'), 'foo');
        emitter.emit('test');
        assert.equal(result, '32');
      });
    });

    describe('ignore', () => {
      it(`should ignore the duplicate listener`, () => {
        const emitter = new Emitter({ dedupe: EmitterDedupe.IGNORE });
        let result = 0;
        emitter.on('test', () => void (result = 1), 'foo');
        emitter.on('test', () => void (result = 2), 'foo');
        emitter.once('test', () => void (result = 3), 'foo');
        emitter.emit('test');
        assert.equal(result, 1);
      });
    });

    describe('throw', () => {
      it(`should throw an error`, () => {
        const emitter = new Emitter({ dedupe: EmitterDedupe.THROW });
        emitter.on('test', () => {}, 'foo');
        assert.throws(() => emitter.on('test', () => {}, 'foo'));
      });
    });
  });
});

describe('emitter.on()', () => {
  describe('emitter.on(eventName, listener)', () => {
    it(`should return a symbol (listener id) by default`, () => {
      const emitter = new Emitter();
      assert.equal(typeof emitter.on('test', () => {}), 'symbol');
    });

    it(`should add an event listener`, () => {
      const emitter = new Emitter();
      let counter = 0;

      emitter.on('test', () => void ++counter);

      emitter.emit('test');
      assert.equal(counter, 1);

      emitter.emit('test');
      assert.equal(counter, 2);
    });

    it('should allow duplicate listeners', () => {
      const emitter = new Emitter();
      let counter = 0;
      const listener = () => void ++counter;

      emitter.on('test', listener);
      emitter.on('test', listener);
      emitter.emit('test');
      assert.equal(counter, 2);
    });
  });

  describe('emitter.on(eventName, listener, listenerId)', () => {
    it(`should return the provided listener id`, () => {
      const emitter = new Emitter();
      assert.equal(
        emitter.on('test', () => {}, 'foo'),
        'foo',
      );
    });
  });
});

describe('emitter.once()', () => {
  describe('emitter.once(eventName, listener)', () => {
    it(`should return a symbol (listener id) by default`, () => {
      const emitter = new Emitter();
      assert.equal(typeof emitter.once('test', () => {}), 'symbol');
    });

    it(`should add an event listener that triggers only once`, () => {
      const emitter = new Emitter();
      let values: number[] = [];

      emitter.once('test', () => {
        values.push(1);
        emitter.once('test', () => {
          values.push(4);
        });
        emitter.emit('test');
      });

      emitter.once('test', () => {
        values.push(2);
        emitter.emit('test');
      });

      emitter.once('test', () => {
        values.push(3);
        emitter.emit('test');
      });

      emitter.emit('test');
      emitter.emit('test');

      assert.deepEqual(values, [1, 2, 3, 4]);
    });

    it('should allow duplicate listeners', () => {
      const emitter = new Emitter();
      let counter = 0;
      const listener = () => void ++counter;

      emitter.once('test', listener);
      emitter.once('test', listener);
      emitter.emit('test');
      assert.equal(counter, 2);
    });
  });

  describe('emitter.once(eventName, listener, listenerId)', () => {
    it(`should return the provided listener id`, () => {
      const emitter = new Emitter();
      assert.equal(
        emitter.once('test', () => {}, 'foo'),
        'foo',
      );
    });
  });
});

describe('emitter.off()', () => {
  describe('emitter.off()', () => {
    it(`should remove all events and their listeners from the emitter`, () => {
      const emitter = new Emitter();

      emitter.on('a', () => assert.fail());
      emitter.on('b', () => assert.fail());
      emitter.on('c', () => assert.fail());
      emitter.off();
      emitter.emit('a');
      emitter.emit('b');
      emitter.emit('c');

      assert.equal(emitter.listenerCount(), 0);
    });
  });

  describe('emitter.off(eventName)', () => {
    it(`should remove all listeners of a specific event`, () => {
      const emitter = new Emitter();

      emitter.on('pass', () => {});
      emitter.on('fail', () => assert.fail());
      emitter.on('fail', () => assert.fail());
      emitter.off('fail');
      emitter.emit('fail');

      assert.equal(emitter.listenerCount('fail'), 0);
      assert.equal(emitter.listenerCount('pass'), 1);
    });
  });

  describe('emitter.off(eventName, listenerId)', () => {
    it('cancels by returned id and bypasses the off override on automatic removal', () => {
      const removed: (string | undefined)[] = [];
      class CustomEmitter extends Emitter<Record<string, () => void>> {
        override off(name?: string, id?: EventListenerId) {
          removed.push(name);
          super.off(name, id);
        }
      }

      const emitter = new CustomEmitter({ dedupe: 'throw' });
      const id = emitter.once('a', () => assert.fail('cancelled listener ran'));
      let calls = 0;
      emitter.once('b', () => ++calls, id);

      emitter.off('a', id);
      emitter.emit('a');
      emitter.emit('b');
      assert.deepEqual(removed, ['a']);
      assert.equal(calls, 1);
      assert.equal(emitter.listenerCount(), 0);
    });

    it('should keep the only listener when the id does not match', () => {
      const emitter = new Emitter();
      emitter.on('test', () => {}, 1);
      emitter.off('test', 2);
      assert.equal(emitter.listenerCount('test'), 1);
    });

    it(`should remove specific listener of a specific event that matches the provided listener id`, () => {
      const emitter = new Emitter();
      let value = '';
      emitter.on('test', () => {
        value += 'a';
      });
      const b = emitter.on('test', () => {
        value += 'b';
      });
      emitter.on('test', () => {
        value += 'c';
      });

      emitter.off('test', b);
      emitter.emit('test');
      assert.equal(value, 'ac');
    });
  });
});

describe('emitter.emit()', () => {
  describe('emitter.emit(eventName)', () => {
    it(`should emit the target event once without arguments`, () => {
      const emitter = new Emitter();
      let counter = 0;

      emitter.on('test', (...args) => {
        assert.equal(args.length, 0);
        ++counter;
      });

      emitter.emit('test');

      assert.equal(counter, 1);
    });

    it(`should execute the listeners synchronously in correct order with nested emits`, () => {
      const emitter = new Emitter();
      let value = '';

      const a = emitter.on('test', () => {
        value += 'a';
        emitter.off('test', a);
        emitter.off('test', b);
        emitter.emit('test');
      });
      const b = emitter.on('test', () => {
        value += 'b';
        emitter.on('test', () => {
          value += 'x';
        });
        emitter.emit('test');
      });
      emitter.on('test', () => {
        value += 'c';
      });

      emitter.emit('test');

      assert.equal(value, 'acbcxc');
    });
  });

  describe('emitter.emit(eventName, ...args)', () => {
    for (const args of [
      [],
      [Symbol()],
      ['foo', 1],
      [true, false, undefined],
      [null, undefined, true, false, 1, 'foo', Symbol(), {}, [], new Set(), new Map()],
    ]) {
      it(`forwards all arguments to regular and one-off listeners (length ${args.length})`, () => {
        const emitter = new Emitter();
        const calls: unknown[][] = [];
        const listener = (...received: unknown[]) => calls.push(received);

        emitter.on('test', listener);
        emitter.once('test', listener);
        emitter.emit('test', ...args);

        assert.deepEqual(calls, [args, args]);
      });
    }
  });
});

describe('emitter.listenerCount()', () => {
  describe('emitter.listenerCount(eventName)', () => {
    it(`should return the amount of listeners for the provided event`, () => {
      const emitter = new Emitter();

      emitter.on('a', () => {});
      emitter.on('b', () => {});
      emitter.on('b', () => {});
      emitter.on('c', () => {});
      emitter.on('c', () => {});
      emitter.on('c', () => {});

      assert.equal(emitter.listenerCount('a'), 1);
      assert.equal(emitter.listenerCount('b'), 2);
      assert.equal(emitter.listenerCount('c'), 3);
    });
  });

  describe('emitter.listenerCount()', () => {
    it(`should return the amount of all listeners in the emitter`, () => {
      const emitter = new Emitter();

      emitter.on('a', () => {});
      emitter.on('b', () => {});
      emitter.on('b', () => {});
      emitter.on('c', () => {});
      emitter.on('c', () => {});
      emitter.on('c', () => {});

      assert.equal(emitter.listenerCount(), 6);
    });
  });
});

describe('changes during emission', () => {
  it('includes a newly added listener in nested and later emissions only', () => {
    const emitter = new Emitter<{ event: (value: string) => void }>();
    const calls: string[] = [];
    emitter.on('event', (value) => {
      if (value === 'outer') {
        emitter.on('event', (value) => calls.push(value));
        emitter.emit('event', 'nested');
      }
    });

    emitter.emit('event', 'outer');
    emitter.emit('event', 'next');
    assert.deepEqual(calls, ['nested', 'next']);
  });

  it('finishes the current emission when all listeners are cleared', () => {
    const emitter = new Emitter();
    let calls = 0;
    emitter.on('event', () => emitter.off());
    emitter.once('event', () => ++calls);

    emitter.emit('event');
    assert.equal(calls, 1);
    assert.equal(emitter.listenerCount(), 0);
  });

  for (const dedupe of ['add', 'update', 'ignore', 'throw'] as const) {
    it(`keeps the correct listener when replacing a pending once listener with ${dedupe}`, () => {
      const emitter = new Emitter({ dedupe });
      const calls: string[] = [];
      const replace = () => emitter.on('event', () => calls.push('new'), 'shared');

      emitter.once('event', () => {
        if (dedupe === 'throw') assert.throws(replace);
        else replace();
      });
      emitter.once('event', () => calls.push('original'), 'shared');
      emitter.on('event', () => calls.push('last'));

      emitter.emit('event');
      assert.deepEqual(calls, ['original', 'last']);
      calls.length = 0;
      emitter.emit('event');
      if (dedupe === 'add') assert.deepEqual(calls, ['last', 'new']);
      else if (dedupe === 'update') assert.deepEqual(calls, ['new', 'last']);
      else assert.deepEqual(calls, ['last']);
    });
  }

  it('keeps a new one-off listener after removing its predecessor and reusing the id', () => {
    const emitter = new Emitter();
    const calls: string[] = [];
    emitter.once('event', () => {
      emitter.off('event');
      emitter.once('event', () => calls.push('new'), null);
    });
    emitter.once('event', () => calls.push('original'), null);
    emitter.emit('event');
    emitter.emit('event');
    emitter.emit('event');
    assert.deepEqual(calls, ['original', 'new']);
    assert.equal(emitter.listenerCount(), 0);
  });

  it('keeps the same callback when it is registered again under the same id', () => {
    const emitter = new Emitter({ dedupe: 'throw', getId: (listener) => listener });
    let count = 0;
    const fn = () => ++count;

    emitter.once('event', () => {
      emitter.off('event', fn);
      emitter.on('event', fn);
    });
    emitter.once('event', fn);
    emitter.emit('event');
    assert.equal(count, 1);
    emitter.emit('event');
    assert.equal(count, 2);
  });

  it('removes a throwing one-off listener and leaves later listeners pending', () => {
    const emitter = new Emitter();
    const error = new Error('test');
    let calls = 0;
    emitter.once('event', () => {
      assert.equal(emitter.listenerCount('event'), 1);
      throw error;
    });
    emitter.once('event', () => ++calls);

    assert.throws(() => emitter.emit('event'), error);
    assert.equal(calls, 0);
    emitter.emit('event');
    assert.equal(calls, 1);
    assert.equal(emitter.listenerCount(), 0);
  });

  it('keeps a replacement registered when an earlier listener reuses an id and emits again', () => {
    const emitter = new Emitter<{ event: (value: string) => void }>({ dedupe: 'throw' });
    const calls: string[] = [];
    emitter.once('event', () => {
      emitter.off('event', 7);
      emitter.on('event', (value) => calls.push('new ' + value), 7);
      emitter.emit('event', 'nested');
    });
    emitter.once('event', (value) => calls.push('old ' + value), 7);

    emitter.emit('event', 'outer');
    emitter.emit('event', 'next');
    assert.deepEqual(calls, ['new nested', 'old outer', 'new next']);
  });

  it('removes a one-off listener when an on override emits during registration', () => {
    class CustomEmitter extends Emitter<{ event: () => void }> {
      override on(name: 'event', listener: () => void, id?: EventListenerId) {
        const key = super.on(name, listener, id);
        this.emit(name);
        return key;
      }
    }

    const emitter = new CustomEmitter();
    let calls = 0;
    emitter.once(
      'event',
      () => {
        ++calls;
        assert.equal(emitter.listenerCount('event'), 0);
      },
      NaN,
    );
    assert.equal(calls, 1);
    emitter.emit('event');
    assert.equal(calls, 1);
  });
});

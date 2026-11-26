function provide(target, key, implementation) {
  if (target[key] === undefined) {
    Object.defineProperty(target, key, { value: implementation, writable: true, configurable: true });
  }
}

provide(window, 'globalThis', window);
provide(window, 'queueMicrotask', (callback) => Promise.resolve().then(callback));

provide(Array.prototype, 'at', function at(index) {
  const offset = Math.trunc(index) || 0;
  const position = offset < 0 ? this.length + offset : offset;
  return position >= 0 && position < this.length ? this[position] : undefined;
});

provide(Array.prototype, 'findLastIndex', function findLastIndex(predicate) {
  for (let index = this.length - 1; index >= 0; index -= 1) {
    if (predicate(this[index], index, this)) return index;
  }
  return -1;
});

provide(Array.prototype, 'flatMap', function flatMap(callback) {
  return this.reduce((entries, value, index) => {
    const mapped = callback(value, index, this);
    if (Array.isArray(mapped)) mapped.forEach((item) => entries.push(item));
    else entries.push(mapped);
    return entries;
  }, []);
});

provide(Object, 'fromEntries', (entries) => {
  const object = {};
  for (const [key, value] of entries) {
    Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
  }
  return object;
});

provide(Promise.prototype, 'finally', function finallyDo(callback) {
  return this.then(
    (value) => Promise.resolve(callback()).then(() => value),
    (error) => Promise.resolve(callback()).then(() => { throw error; }),
  );
});

provide(Promise, 'allSettled', (values) => Promise.all(values.map((value) => Promise.resolve(value).then(
  (result) => ({ status: 'fulfilled', value: result }),
  (reason) => ({ status: 'rejected', reason }),
))));

provide(crypto, 'randomUUID', () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
});

function syncViewport() {
  document.documentElement.style.setProperty('--minitool-height', `${window.innerHeight}px`);
}

syncViewport();
window.addEventListener('resize', syncViewport);

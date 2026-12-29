/**
 * Finds an object in the data that React Router puts in a page, or null. The data is one flat array, where an object
 * is `{ "_<index of the key>": <index of the value> }`; a negative index is null, undefined or an odd number.
 */
export function findInPage(html: string, isWanted: (item: Record<string, unknown>) => boolean) {
  const chunks = html.matchAll(/streamController\.enqueue\(("(?:[^"\\]|\\.)*")\)/g);
  const text = [...chunks].map(([, chunk]) => JSON.parse(chunk!) as string).join('');
  // The next lines hold what the server sent later: nothing about the event.
  const table: unknown[] = JSON.parse(text.split('\n')[0] || '[]');

  const valueAt = (index: number): unknown => {
    const value = index < 0 ? null : table[index];
    // An array that starts with a text is a date or another special value: none is needed here.
    if (Array.isArray(value)) return typeof value[0] === 'string' ? null : value.map(valueAt);
    return isObject(value) ? read(value, valueAt) : value;
  };
  const read = (item: object, valueOf: (index: number) => unknown) =>
    Object.fromEntries(Object.entries(item).map(([key, index]) => [table[Number(key.slice(1))], valueOf(index)]));

  for (const item of table) {
    // First without what is inside: the page also holds its whole menu.
    if (isObject(item) && isWanted(read(item, (index) => table[index]))) return read(item, valueAt);
  }
  return null;
}

const isObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

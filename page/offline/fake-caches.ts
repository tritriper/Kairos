const pathOf = (request: string | { url: string }) =>
  new URL(typeof request === 'string' ? request : request.url, 'https://kairos.test').pathname;

/** The part of the browser's cache that Kairos uses, in memory, for the tests. */
export function fakeCaches() {
  const all = new Map<string, Map<string, Response>>();
  return {
    /** Paths kept in a cache. */
    paths: (name: string) => [...(all.get(name)?.keys() ?? [])],
    keys: async () => [...all.keys()],
    delete: async (name: string) => all.delete(name),
    async open(name: string) {
      const entries = all.get(name) ?? new Map<string, Response>();
      all.set(name, entries);
      return {
        match: async (request: string | { url: string }) => entries.get(pathOf(request))?.clone(),
        put: async (request: string, response: Response) => void entries.set(pathOf(request), response),
        keys: async () => [...entries.keys()].map((path) => ({ url: `https://kairos.test${path}` })),
        delete: async (request: string) => entries.delete(pathOf(request)),
        addAll: async (paths: string[]) => paths.forEach((path) => entries.set(path, new Response(path))),
      };
    },
  };
}

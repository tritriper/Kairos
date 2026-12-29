# Kairos

What can I do here, now? Activities around a place and a time in New Zealand, usable offline.

> First version: it fetches several sources, shows what fits a place and a time as a list, on a map and in a space-time
> view, and opens without network. The specification is in
> [`.ia/context/specification.md`](.ia/context/specification.md) (French).

**Documentation:** [user guide](https://tritriper.github.io/Kairos/) ·
[developer docs](https://tritriper.github.io/Kairos/dev/)

## Quick start

With Node.js 24:

```sh
npm ci
cp .env.example .env   # then fill it in
npm run build && npm start   # http://localhost:3000
```

To run it on a server, see [Deploying](docs/dev/contribute/deploying.md).

## What is in this repository

The code, and for each source of information, where and how to fetch it. The fetched data and the access
tokens stay on the server that runs the site: see
[ADR 0008](docs/adr/0008-data-and-tokens-outside-git.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Coding agents start with [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)

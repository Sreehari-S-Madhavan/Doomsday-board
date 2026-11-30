# Ultimate Chaos

A React, TypeScript and Vite party board game with a dynamic card system.

## Development

```bash
npm install
npm run dev
```

## Card inventory

The card inventory is generated dynamically from `public/images/`:

```bash
npm run inventory:cards
```

The build script runs the inventory first:

```bash
npm run build
```

Generated files:

- `public/card-manifest.json` - card registry and metadata
- `public/card-inventory-report.json` - discovered/configured/unconfigured asset report

Discovered artwork is initially marked `unconfigured` and cannot enter the playable deck. Configure an entry with a real `effectType`, target and resolution metadata and set `status` to `configured` before it becomes available.

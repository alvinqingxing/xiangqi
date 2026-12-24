# Xiangqi — Chinese Chess

**Live site:** [xiangqionline.net](https://xiangqionline.net)

An offline-ready Progressive Web App for playing traditional **Xiangqi** (Chinese Chess) built with **React 19**, **TypeScript**, **Tailwind CSS v4**, and a dedicated Web Worker minimax engine. No backend or API keys required.

## Features

- **Play vs. Computer or 2-Player Local (Pass & Play):** Choose Red or Black across **Easy**, **Medium**, and **Hard** difficulty tiers, or play face-to-face on the same device.
- **Iterative Deepening Minimax AI:** Runs off the main thread in a Web Worker with root alpha-beta / PVS pruning, a Zobrist transposition table, killer-move ordering, check-aware capture-only quiescence search, phase-aware evaluation, repetition awareness, and a classical Xiangqi opening book.
- **Authentic Xiangqi Rules:** Complete move validation for all seven piece types, flying-general rule, stalemate-as-loss, capture-only 60-move draw rule, and perpetual check (`長將`) detection on threefold repetition.
- **Tactile Board & Controls:** Click-to-move and pointer drag-and-drop, toggleable legal-move highlights, traditional file coordinates (`一`–`九` / `1`–`9`) and traditional Chinese notation (`炮二平五` with `前`/`中`/`後` disambiguation), interactive clickable move history with replay stepping, keyboard shortcuts (`H`, `U`, `F`, `←`/`→`), and synthesized Web Audio wood-click sounds.
- **FEN Import/Export & Offline Persistence:** Copy or load standard UCCI / WXF Xiangqi FEN strings (including built-in tactical & endgame study presets), installable as an offline PWA, with automatic in-progress game persistence across reloads.

## Getting Started

**Prerequisites:** Node.js 20+

```bash
# Install dependencies
npm install

# Start the local dev server (http://localhost:3000)
npm run dev
```

## Scripts

```bash
# Type-check with TypeScript
npm run lint

# Run unit tests (rules, notation, FEN, AI)
npm test

# Build production bundle into dist/
npm run build

# Preview production build locally
npm run preview

# Clean build output
npm run clean
```

## Project Structure

```text
├── index.html                  # Entry HTML, PWA meta & Google Fonts
├── public/                     # Favicon & PWA icons
├── src/
│   ├── App.tsx                 # Game state, Web Worker lifecycle & persistence
│   ├── index.css               # Tailwind v4 theme, container-scaled glyphs & <dialog> styles
│   ├── components/
│   │   ├── XiangqiBoard.tsx    # SVG board, traditional coordinates & drag-and-drop
│   │   ├── GamePanel.tsx       # Turn bar, hints, clickable move history & preferences
│   │   ├── Modal.tsx           # Accessible native <dialog> wrapper
│   │   ├── FenModal.tsx        # Xiangqi FEN import/export & study presets
│   │   ├── NewGameModal.tsx    # vs. Computer & 2-Player Local setup
│   │   ├── RulesModal.tsx      # Piece rules & keyboard shortcut reference
│   │   ├── PWAInstallButton.tsx
│   │   └── OfflineIndicator.tsx
│   └── game/
│       ├── types.ts            # Shared board, move, settings & snapshot types
│       ├── xiangqi.ts          # Move generation, check, stalemate & perpetual check rules
│       ├── notation.ts         # Traditional Chinese Xiangqi notation formatter
│       ├── fen.ts              # Standard Xiangqi FEN parser, exporter & presets
│       ├── zobrist.ts          # Zobrist hashing & typed-array transposition table
│       ├── openingBook.ts      # Classical Xiangqi opening repertoire
│       ├── minimax.ts          # Iterative-deepening alpha-beta AI engine
│       ├── aiWorker.ts         # Dedicated Web Worker entrypoint
│       ├── sound.ts            # Web Audio wooden piece sound synthesis
│       ├── storage.ts          # LocalStorage persistence for games, settings & stats
│       └── __tests__/          # Vitest unit test suite
├── LICENSE                     # MIT License
└── package.json
```

## Credits

Created by [Alvin Lim Cheng Hin](https://alvinlim.dev).

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.

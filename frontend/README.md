# BSV Fee Delegator Frontend

React frontend for the BSV Fee Delegator & UTXO Fanout Platform.

## Features

- Modern React 18 with hooks
- Tailwind CSS with custom Fusion theme
- Real-time updates via WebSocket
- Responsive design
- Form validation
- State management with Zustand
- Data fetching with React Query

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

3. Open [http://localhost:3000](http://localhost:3000) in your browser.

### Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

## Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── Auth/           # Authentication components
│   ├── Layout/         # Layout components
│   ├── UI/             # Basic UI components
│   ├── Wallets/        # Wallet-related components
│   ├── FeeDelegation/  # Fee delegation components
│   └── UTXOFanout/     # UTXO fanout components
├── hooks/              # Custom React hooks
├── pages/              # Page components
├── services/           # API services
├── stores/             # Zustand stores
└── utils/              # Utility functions
```

## Configuration

The frontend is configured to proxy API requests to `http://localhost:3001` during development. Update the `vite.config.js` file if your backend runs on a different port.

## Styling

This project uses Tailwind CSS with a custom Fusion theme. The theme colors and components are defined in:

- `tailwind.config.js` - Tailwind configuration
- `src/index.css` - Custom CSS classes and components

## WebSocket Connection

The frontend automatically connects to the WebSocket server for real-time updates. The connection is managed by the `useWebSocket` hook.

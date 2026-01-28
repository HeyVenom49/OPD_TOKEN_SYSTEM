# OPD Token Allocation Engine

A hospital OPD (Outpatient Department) token allocation system with elastic capacity management, built with Node.js and TypeScript.

## Features

- **Multi-source Token Booking**: Online, Walk-in, Priority (Paid), Follow-up
- **Priority-based Allocation**: Emergency > Priority > Follow-up > Online > Walk-in
- **Dynamic Reallocation**: Automatic queue promotion on cancellations/no-shows
- **Emergency Handling**: 10% overflow capacity or priority bumping
- **Waiting Queue Management**: Priority-sorted queue with FIFO tiebreaker

## Quick Start

```bash
# Install dependencies
npm install

# Start the server
npm run dev

# Run day simulation
npm run simulate

# Run tests
npm test
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/doctors` | Create a doctor |
| GET | `/api/doctors` | List all doctors |
| POST | `/api/slots` | Create a time slot |
| GET | `/api/slots` | List all slots |
| POST | `/api/tokens` | Book a token |
| POST | `/api/tokens/emergency` | Emergency insertion |
| PATCH | `/api/tokens/:id/cancel` | Cancel a token |
| PATCH | `/api/tokens/:id/noshow` | Mark as no-show |

## Documentation

See [docs/DOCUMENTATION.md](./docs/DOCUMENTATION.md) for complete API documentation, algorithm details, and edge case handling.

## Project Structure

```
├── src/
│   ├── index.ts              # Express server entry
│   ├── config/constants.ts   # Enums and configuration
│   ├── models/               # Data models
│   ├── services/             # Core business logic
│   ├── routes/               # API endpoints
│   └── middleware/           # Error handling
├── simulation/
│   └── daySimulation.ts      # Full day simulation
├── tests/
│   └── tokenAllocator.test.ts
└── docs/
    └── DOCUMENTATION.md
```

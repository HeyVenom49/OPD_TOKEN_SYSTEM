# OPD Token Allocation Engine - Documentation

## Overview

The OPD Token Allocation Engine is a hospital outpatient department (OPD) queue management system that handles token allocation with elastic capacity management, dynamic reallocation, and priority-based scheduling.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         API Layer (Express)                      │
│  /api/doctors  │  /api/slots  │  /api/tokens                    │
├─────────────────────────────────────────────────────────────────┤
│                      Service Layer                               │
│  ┌───────────────────┐  ┌─────────────────────┐                 │
│  │   TokenAllocator  │  │     DataStore       │                 │
│  │  (Core Algorithm) │  │  (In-Memory DB)     │                 │
│  └───────────────────┘  └─────────────────────┘                 │
├─────────────────────────────────────────────────────────────────┤
│                        Model Layer                               │
│     Doctor    │    Slot    │    Token                           │
└─────────────────────────────────────────────────────────────────┘
```

---

## API Design

### Base URL
```
http://localhost:3000/api
```

### Endpoints

#### Doctors
| Method | Endpoint | Description | Body |
|--------|----------|-------------|------|
| POST | `/doctors` | Create doctor | `{ name, specialization }` |
| GET | `/doctors` | List all doctors | - |
| GET | `/doctors/:id` | Get doctor with slots | - |

#### Slots
| Method | Endpoint | Description | Body |
|--------|----------|-------------|------|
| POST | `/slots` | Create slot | `{ doctorId, date, startTime, endTime, maxCapacity? }` |
| GET | `/slots` | List slots | Query: `?doctorId=&date=` |
| GET | `/slots/:id` | Get slot details | - |
| PATCH | `/slots/:id/status` | Update status | `{ status: 'OPEN' \| 'FULL' \| 'CLOSED' }` |
| GET | `/slots/:id/queue` | View waiting queue | - |

#### Tokens
| Method | Endpoint | Description | Body |
|--------|----------|-------------|------|
| POST | `/tokens` | Book token | `{ patientName, type, slotId, patientPhone?, notes? }` |
| POST | `/tokens/emergency` | Emergency insert | `{ patientName, slotId, patientPhone?, notes? }` |
| GET | `/tokens/:id` | Get token details | - |
| PATCH | `/tokens/:id/cancel` | Cancel token | - |
| PATCH | `/tokens/:id/noshow` | Mark no-show | - |
| PATCH | `/tokens/:id/complete` | Mark completed | - |
| POST | `/tokens/reallocate` | Trigger reallocation | `{ slotId }` |

---

## Data Schema

### Doctor
```typescript
{
  id: string,          // UUID
  name: string,
  specialization: string,
  isActive: boolean
}
```

### Slot
```typescript
{
  id: string,          // UUID
  doctorId: string,    // Reference to Doctor
  date: string,        // "YYYY-MM-DD"
  startTime: string,   // "HH:MM"
  endTime: string,     // "HH:MM"
  maxCapacity: number, // Hard limit (default: 10)
  status: 'OPEN' | 'FULL' | 'CLOSED'
}
```

### Token
```typescript
{
  id: string,          // UUID
  patientName: string,
  patientPhone?: string,
  type: 'ONLINE' | 'WALKIN' | 'PRIORITY' | 'FOLLOWUP' | 'EMERGENCY',
  slotId: string,      // Reference to Slot
  tokenNumber: number, // Sequential number
  status: 'ACTIVE' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW' | 'WAITING',
  priority: number,    // Calculated from type
  createdAt: Date,
  updatedAt: Date,
  notes?: string
}
```

---

## Token Prioritization Logic

### Priority Weights
| Token Type | Priority | Description |
|------------|----------|-------------|
| EMERGENCY | 100 | Critical cases requiring immediate attention |
| PRIORITY | 80 | Paid/VIP patients with priority booking |
| FOLLOWUP | 60 | Return visits for ongoing treatment |
| ONLINE | 40 | Pre-booked appointments |
| WALKIN | 20 | Same-day walk-in patients |

### Allocation Algorithm

```
1. VALIDATE slot exists and is OPEN
2. CHECK capacity
   ├─ IF available → Allocate token immediately
   └─ IF full → Add to waiting queue (sorted by priority)
3. UPDATE slot status to FULL when capacity reached
4. Emergency tokens can:
   ├─ Use 10% overflow buffer
   └─ OR bump lowest priority active token to queue
```

### Queue Management
- Waiting queue is **priority-sorted** (highest first)
- Within same priority, **FIFO** (first-come-first-served)
- When a slot opens, highest priority waiting token is promoted

---

## Edge Cases & Failure Handling

### Edge Case Scenarios

| Scenario | System Behavior |
|----------|-----------------|
| **Slot Full** | Token added to waiting queue with position returned |
| **Duplicate Booking** | Rejected with "already has active booking" error |
| **Cancellation** | Token cancelled, highest priority from queue promoted |
| **No-Show** | Marked as no-show, slot reopened, queue promoted |
| **Emergency + Full** | Uses 10% overflow or bumps lowest priority |
| **Emergency + Overflow Full** | Bumps lowest priority token to queue |
| **Invalid Slot** | Returns 404 with "Slot not found" |
| **Closed Slot** | Returns 400 with "Slot is closed" |

### Failure Handling

```
┌─────────────────────────────────────────────────────────┐
│                   Error Response Format                 │
├─────────────────────────────────────────────────────────┤
│ {                                                       │
│   "success": false,                                     │
│   "error": {                                            │
│     "message": "Human-readable error message",          │
│     "details": { ... optional context ... }             │
│   }                                                     │
│ }                                                       │
└─────────────────────────────────────────────────────────┘
```

### HTTP Status Codes
- `200` - Success
- `201` - Created
- `400` - Bad Request (validation error)
- `404` - Not Found
- `500` - Internal Server Error

---

## Reallocation Algorithm

When a slot becomes available (cancellation, no-show, completion):

```
FUNCTION reallocateSlot(slotId):
  1. GET current active token count
  2. IF available capacity > 0:
     a. POP highest priority from waiting queue
     b. UPDATE token status to ACTIVE
     c. UPDATE slot status if needed
     d. RETURN promoted token
  3. RETURN null (no reallocation needed)
```

---

## Emergency Handling

Emergency insertions follow a special algorithm:

```
FUNCTION insertEmergency(slotId, patientData):
  1. GET slot capacity info
  2. IF within emergency overflow limit (capacity + 10%):
     → ALLOCATE emergency token (overflow)
  3. ELSE:
     a. FIND lowest priority active token
     b. MOVE that token to waiting queue
     c. ALLOCATE emergency token in its place
  4. RETURN result with bumped token info (if any)
```

---

## Running the Application

### Installation
```bash
cd d:\CollegeAssignment
npm install
```

### Start Server
```bash
npm run dev
```

### Run Simulation
```bash
npm run simulate
```

### Run Tests
```bash
npm test
```

---

## Trade-offs & Design Decisions

### 1. In-Memory Storage
**Choice**: Using Map-based in-memory storage
**Reason**: Simplicity for demonstration; easily replaceable with database
**Trade-off**: Data lost on restart (acceptable for prototype)

### 2. Priority-Based Queue
**Choice**: Re-sort queue on every insertion
**Reason**: Guarantees correct priority order
**Trade-off**: O(n log n) per insert vs O(1) with heap

### 3. Emergency Overflow
**Choice**: Allow 10% overflow before bumping
**Reason**: Hospital needs flexibility for genuine emergencies
**Trade-off**: Slightly exceeds hard limit in emergencies

### 4. Synchronous Reallocation
**Choice**: Immediate reallocation on cancellation/no-show
**Reason**: Real-time slot filling for efficiency
**Trade-off**: Coupled operations; could be event-driven

### 5. Single Token Per Patient Per Slot
**Choice**: Prevent duplicate bookings in same slot
**Reason**: Avoid confusion and double-counting
**Trade-off**: Patient must cancel before rebooking

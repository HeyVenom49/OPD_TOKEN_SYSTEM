// Token Types
export enum TokenType {
    ONLINE = 'ONLINE',
    WALKIN = 'WALKIN',
    PRIORITY = 'PRIORITY',
    FOLLOWUP = 'FOLLOWUP',
    EMERGENCY = 'EMERGENCY'
}

// Token Status
export enum TokenStatus {
    ACTIVE = 'ACTIVE',
    CANCELLED = 'CANCELLED',
    COMPLETED = 'COMPLETED',
    NO_SHOW = 'NO_SHOW',
    WAITING = 'WAITING'
}

// Slot Status
export enum SlotStatus {
    OPEN = 'OPEN',
    FULL = 'FULL',
    CLOSED = 'CLOSED'
}

// Priority weights for token types (higher = more priority)
export const TOKEN_PRIORITY: Record<TokenType, number> = {
    [TokenType.EMERGENCY]: 100,
    [TokenType.PRIORITY]: 80,
    [TokenType.FOLLOWUP]: 60,
    [TokenType.ONLINE]: 40,
    [TokenType.WALKIN]: 20
};

// Configuration constants
export const CONFIG = {
    EMERGENCY_OVERFLOW_PERCENTAGE: 0.1, // Allow 10% overflow for emergencies
    DEFAULT_SLOT_DURATION_MINUTES: 60,
    DEFAULT_SLOT_CAPACITY: 10,
    AVERAGE_CONSULTATION_MINUTES: 6 // ~10 patients per hour
};

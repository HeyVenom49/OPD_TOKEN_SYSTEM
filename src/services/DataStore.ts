import { v4 as uuidv4 } from 'uuid';
import { Doctor, Slot, Token } from '../models';
import { TokenStatus, SlotStatus } from '../config/constants';

/*
  In-memory data store for the OPD Token Allocation Engine
  In production, this would be replaced with a database
 */
class DataStore {
    private doctors: Map<string, Doctor> = new Map();
    private slots: Map<string, Slot> = new Map();
    private tokens: Map<string, Token> = new Map();
    private waitingQueues: Map<string, Token[]> = new Map(); // slotId -> waiting tokens

    // Doctor operations
    addDoctor(doctor: Omit<Doctor, 'id'>): Doctor {
        const id = uuidv4();
        const newDoctor: Doctor = { ...doctor, id };
        this.doctors.set(id, newDoctor);
        return newDoctor;
    }

    getDoctor(id: string): Doctor | undefined {
        return this.doctors.get(id);
    }

    getAllDoctors(): Doctor[] {
        return Array.from(this.doctors.values());
    }

    // Slot operations
    addSlot(slot: Omit<Slot, 'id'>): Slot {
        const id = uuidv4();
        const newSlot: Slot = { ...slot, id };
        this.slots.set(id, newSlot);
        this.waitingQueues.set(id, []);
        return newSlot;
    }

    getSlot(id: string): Slot | undefined {
        return this.slots.get(id);
    }

    getAllSlots(): Slot[] {
        return Array.from(this.slots.values());
    }

    getSlotsByDoctor(doctorId: string): Slot[] {
        return Array.from(this.slots.values()).filter(s => s.doctorId === doctorId);
    }

    updateSlotStatus(id: string, status: SlotStatus): Slot | undefined {
        const slot = this.slots.get(id);
        if (slot) {
            slot.status = status;
            this.slots.set(id, slot);
        }
        return slot;
    }

    // Token operations
    addToken(token: Omit<Token, 'id'>): Token {
        const id = uuidv4();
        const newToken: Token = { ...token, id };
        this.tokens.set(id, newToken);
        return newToken;
    }

    getToken(id: string): Token | undefined {
        return this.tokens.get(id);
    }

    getTokensBySlot(slotId: string): Token[] {
        return Array.from(this.tokens.values()).filter(t => t.slotId === slotId);
    }

    getActiveTokensBySlot(slotId: string): Token[] {
        return this.getTokensBySlot(slotId).filter(t => t.status === TokenStatus.ACTIVE);
    }

    updateToken(id: string, updates: Partial<Token>): Token | undefined {
        const token = this.tokens.get(id);
        if (token) {
            const updatedToken = { ...token, ...updates, updatedAt: new Date() };
            this.tokens.set(id, updatedToken);
            return updatedToken;
        }
        return undefined;
    }

    // Waiting queue operations
    addToWaitingQueue(slotId: string, token: Token): void {
        const queue = this.waitingQueues.get(slotId) || [];
        queue.push(token);
        // Sort by priority (higher first), then by creation time (earlier first)
        queue.sort((a, b) => {
            if (b.priority !== a.priority) return b.priority - a.priority;
            return a.createdAt.getTime() - b.createdAt.getTime();
        });
        this.waitingQueues.set(slotId, queue);
    }

    getWaitingQueue(slotId: string): Token[] {
        return this.waitingQueues.get(slotId) || [];
    }

    popFromWaitingQueue(slotId: string): Token | undefined {
        const queue = this.waitingQueues.get(slotId) || [];
        const token = queue.shift();
        this.waitingQueues.set(slotId, queue);
        return token;
    }

    removeFromWaitingQueue(slotId: string, tokenId: string): boolean {
        const queue = this.waitingQueues.get(slotId) || [];
        const index = queue.findIndex(t => t.id === tokenId);
        if (index !== -1) {
            queue.splice(index, 1);
            this.waitingQueues.set(slotId, queue);
            return true;
        }
        return false;
    }

    // Get next token number for a slot
    getNextTokenNumber(slotId: string): number {
        const tokens = this.getTokensBySlot(slotId);
        const queue = this.getWaitingQueue(slotId);
        const allTokenNumbers = [...tokens, ...queue].map(t => t.tokenNumber);
        return allTokenNumbers.length > 0 ? Math.max(...allTokenNumbers) + 1 : 1;
    }

    // Clear all data (for testing)
    clear(): void {
        this.doctors.clear();
        this.slots.clear();
        this.tokens.clear();
        this.waitingQueues.clear();
    }
}

// Singleton instance
export const dataStore = new DataStore();

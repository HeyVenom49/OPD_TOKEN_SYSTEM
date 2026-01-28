import { SlotStatus, CONFIG } from '../config/constants';
import { Token } from './Token';

export interface Slot {
    id: string;
    doctorId: string;
    date: string; // YYYY-MM-DD format
    startTime: string; // HH:MM format
    endTime: string; // HH:MM format
    maxCapacity: number;
    status: SlotStatus;
}

export interface SlotWithTokens extends Slot {
    tokens: Token[];
    waitingQueue: Token[];
}

export interface CreateSlotDTO {
    doctorId: string;
    date: string;
    startTime: string;
    endTime: string;
    maxCapacity?: number;
}

export function createSlot(dto: CreateSlotDTO): Omit<Slot, 'id'> {
    return {
        doctorId: dto.doctorId,
        date: dto.date,
        startTime: dto.startTime,
        endTime: dto.endTime,
        maxCapacity: dto.maxCapacity ?? CONFIG.DEFAULT_SLOT_CAPACITY,
        status: SlotStatus.OPEN
    };
}

export function getSlotCapacityInfo(slot: Slot, activeTokens: number) {
    const available = slot.maxCapacity - activeTokens;
    const emergencyLimit = Math.floor(slot.maxCapacity * (1 + CONFIG.EMERGENCY_OVERFLOW_PERCENTAGE));
    return {
        total: slot.maxCapacity,
        used: activeTokens,
        available: Math.max(0, available),
        emergencyLimit,
        isFull: activeTokens >= slot.maxCapacity,
        canAcceptEmergency: activeTokens < emergencyLimit
    };
}

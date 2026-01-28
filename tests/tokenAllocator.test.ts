import { TokenAllocator } from '../src/services/TokenAllocator';
import { dataStore } from '../src/services/DataStore';
import { createDoctor, createSlot } from '../src/models';
import { TokenType, TokenStatus, SlotStatus } from '../src/config/constants';

describe('TokenAllocator', () => {
    let allocator: TokenAllocator;
    let doctorId: string;
    let slotId: string;

    beforeEach(() => {
        dataStore.clear();
        allocator = new TokenAllocator();

        // Setup: Create a doctor and slot
        const doctor = dataStore.addDoctor(createDoctor({
            name: 'Dr. Test',
            specialization: 'General'
        }));
        doctorId = doctor.id;

        const slot = dataStore.addSlot(createSlot({
            doctorId,
            date: '2026-01-29',
            startTime: '09:00',
            endTime: '10:00',
            maxCapacity: 3
        }));
        slotId = slot.id;
    });

    describe('allocateToken', () => {
        it('should allocate token when slot has capacity', () => {
            const result = allocator.allocateToken({
                patientName: 'John Doe',
                type: TokenType.ONLINE,
                slotId
            });

            expect(result.success).toBe(true);
            expect(result.token).toBeDefined();
            expect(result.token?.tokenNumber).toBe(1);
            expect(result.token?.status).toBe(TokenStatus.ACTIVE);
        });

        it('should add to waiting queue when slot is full', () => {
            // Fill the slot
            for (let i = 0; i < 3; i++) {
                allocator.allocateToken({
                    patientName: `Patient ${i}`,
                    type: TokenType.WALKIN,
                    slotId
                });
            }

            // Next patient should be queued
            const result = allocator.allocateToken({
                patientName: 'Queued Patient',
                type: TokenType.ONLINE,
                slotId
            });

            expect(result.success).toBe(true);
            expect(result.queuePosition).toBe(1);
            expect(result.token?.status).toBe(TokenStatus.WAITING);
        });

        it('should reject duplicate bookings', () => {
            allocator.allocateToken({
                patientName: 'John Doe',
                type: TokenType.ONLINE,
                slotId
            });

            const result = allocator.allocateToken({
                patientName: 'John Doe',
                type: TokenType.WALKIN,
                slotId
            });

            expect(result.success).toBe(false);
            expect(result.message).toContain('already has an active booking');
        });

        it('should return error for non-existent slot', () => {
            const result = allocator.allocateToken({
                patientName: 'John Doe',
                type: TokenType.ONLINE,
                slotId: 'non-existent-id'
            });

            expect(result.success).toBe(false);
            expect(result.message).toBe('Slot not found');
        });
    });

    describe('cancelToken', () => {
        it('should cancel token and promote from queue', () => {
            // Book 3 patients (fills slot)
            const first = allocator.allocateToken({
                patientName: 'First Patient',
                type: TokenType.WALKIN,
                slotId
            });

            allocator.allocateToken({
                patientName: 'Second Patient',
                type: TokenType.PRIORITY,
                slotId
            });

            allocator.allocateToken({
                patientName: 'Third Patient',
                type: TokenType.ONLINE,
                slotId
            });

            // Add one to queue
            allocator.allocateToken({
                patientName: 'Waiting Patient',
                type: TokenType.PRIORITY,
                slotId
            });

            // Cancel first patient
            const result = allocator.cancelToken(first.token!.id);

            expect(result.success).toBe(true);
            expect(result.cancelledToken?.status).toBe(TokenStatus.CANCELLED);
            expect(result.promotedToken).toBeDefined();
            expect(result.promotedToken?.patientName).toBe('Waiting Patient');
        });
    });

    describe('insertEmergency', () => {
        it('should insert emergency with overflow', () => {
            // Fill the slot
            for (let i = 0; i < 3; i++) {
                allocator.allocateToken({
                    patientName: `Patient ${i}`,
                    type: TokenType.WALKIN,
                    slotId
                });
            }

            // Insert emergency (should use overflow)
            const result = allocator.insertEmergency({
                patientName: 'Emergency Patient',
                slotId
            });

            expect(result.success).toBe(true);
            expect(result.token?.type).toBe(TokenType.EMERGENCY);
        });

        it('should bump lowest priority when overflow exceeded', () => {
            // Fill slot to overflow limit (capacity 3 + 10% = 3.3, rounds to 3)
            for (let i = 0; i < 4; i++) {
                if (i < 3) {
                    allocator.allocateToken({
                        patientName: `Patient ${i}`,
                        type: TokenType.WALKIN,
                        slotId
                    });
                } else {
                    allocator.insertEmergency({
                        patientName: `Emergency ${i}`,
                        slotId
                    });
                }
            }

            // Another emergency should bump lowest priority
            const result = allocator.insertEmergency({
                patientName: 'Critical Emergency',
                slotId
            });

            expect(result.success).toBe(true);
            expect(result.bumpedToken).toBeDefined();
        });
    });

    describe('markNoShow', () => {
        it('should mark as no-show and trigger reallocation', () => {
            // Fill slot
            const first = allocator.allocateToken({
                patientName: 'First',
                type: TokenType.WALKIN,
                slotId
            });

            allocator.allocateToken({ patientName: 'Second', type: TokenType.WALKIN, slotId });
            allocator.allocateToken({ patientName: 'Third', type: TokenType.WALKIN, slotId });
            allocator.allocateToken({ patientName: 'Waiting', type: TokenType.PRIORITY, slotId });

            const result = allocator.markNoShow(first.token!.id);

            expect(result.success).toBe(true);
            expect(result.noShowToken?.status).toBe(TokenStatus.NO_SHOW);
            expect(result.promotedToken?.patientName).toBe('Waiting');
        });
    });

    describe('priority ordering', () => {
        it('should maintain priority order in waiting queue', () => {
            // Fill slot
            for (let i = 0; i < 3; i++) {
                allocator.allocateToken({
                    patientName: `Active ${i}`,
                    type: TokenType.ONLINE,
                    slotId
                });
            }

            // Add to queue in mixed priority order
            allocator.allocateToken({ patientName: 'WalkIn', type: TokenType.WALKIN, slotId });
            allocator.allocateToken({ patientName: 'Priority', type: TokenType.PRIORITY, slotId });
            allocator.allocateToken({ patientName: 'FollowUp', type: TokenType.FOLLOWUP, slotId });

            const queue = dataStore.getWaitingQueue(slotId);

            // Should be sorted: Priority > FollowUp > WalkIn
            expect(queue[0].patientName).toBe('Priority');
            expect(queue[1].patientName).toBe('FollowUp');
            expect(queue[2].patientName).toBe('WalkIn');
        });
    });

    describe('getSlotStats', () => {
        it('should return correct statistics', () => {
            allocator.allocateToken({ patientName: 'Active', type: TokenType.ONLINE, slotId });

            const completed = allocator.allocateToken({ patientName: 'Completed', type: TokenType.ONLINE, slotId });
            allocator.completeToken(completed.token!.id);

            const cancelled = allocator.allocateToken({ patientName: 'Cancelled', type: TokenType.ONLINE, slotId });
            allocator.cancelToken(cancelled.token!.id);

            const stats = allocator.getSlotStats(slotId);

            expect(stats?.activeTokens).toBe(1);
            expect(stats?.completed).toBe(1);
            expect(stats?.cancelled).toBe(1);
        });
    });
});

import { dataStore } from './DataStore';
import { Token, CreateTokenDTO, createToken, getSlotCapacityInfo } from '../models';
import { TokenType, TokenStatus, SlotStatus, TOKEN_PRIORITY, CONFIG } from '../config/constants';

/*
 Token Allocation Engine
  
  Implements the core algorithm for OPD token management with:
  Priority-based allocation
  Hard limit enforcement
  Dynamic reallocation
  Emergency handling
 */
export class TokenAllocator {

    /*
      Allocate a new token for a patient 
      Algorithm:
      1. Validate slot exists and is open
      2. Check for duplicate booking
      3. Calculate priority based on token type
      4. If capacity available -> allocate immediately
      5. If full -> add to waiting queue (returns queue position)
      6. Update slot status if now full
     */
    allocateToken(dto: CreateTokenDTO): {
        success: boolean;
        token?: Token;
        queuePosition?: number;
        message: string;
    } {
        const slot = dataStore.getSlot(dto.slotId);

        // Validate slot
        if (!slot) {
            return { success: false, message: 'Slot not found' };
        }

        if (slot.status === SlotStatus.CLOSED) {
            return { success: false, message: 'Slot is closed for bookings' };
        }

        // Check for duplicate booking
        const existingTokens = dataStore.getTokensBySlot(dto.slotId);
        const duplicate = existingTokens.find(
            t => t.patientName.toLowerCase() === dto.patientName.toLowerCase() &&
                t.status === TokenStatus.ACTIVE
        );
        if (duplicate) {
            return { success: false, message: 'Patient already has an active booking in this slot' };
        }

        const priority = TOKEN_PRIORITY[dto.type];
        const activeTokens = dataStore.getActiveTokensBySlot(dto.slotId);
        const capacityInfo = getSlotCapacityInfo(slot, activeTokens.length);
        const tokenNumber = dataStore.getNextTokenNumber(dto.slotId);

        // Check if slot has capacity
        if (capacityInfo.available > 0) {
            const tokenData = createToken(dto, tokenNumber, priority, TokenStatus.ACTIVE);
            const token = dataStore.addToken(tokenData);

            // Update slot status if now full
            if (activeTokens.length + 1 >= slot.maxCapacity) {
                dataStore.updateSlotStatus(slot.id, SlotStatus.FULL);
            }

            return {
                success: true,
                token,
                message: `Token allocated successfully. Token #${tokenNumber}`
            };
        }

        // Slot is full - add to waiting queue
        const tokenData = createToken(dto, tokenNumber, priority, TokenStatus.WAITING);
        const token = dataStore.addToken(tokenData);
        dataStore.addToWaitingQueue(dto.slotId, token);

        const queue = dataStore.getWaitingQueue(dto.slotId);
        const queuePosition = queue.findIndex(t => t.id === token.id) + 1;

        return {
            success: true,
            token,
            queuePosition,
            message: `Slot is full. Added to waiting queue at position ${queuePosition}`
        };
    }

    /*
      Handle emergency token insertion
      Algorithm:
      1. Allow overflow up to EMERGENCY_OVERFLOW_PERCENTAGE
      2. If overflow limit reached, bump lowest priority token to queue
      3. Insert emergency token with highest priority
     */
    insertEmergency(dto: Omit<CreateTokenDTO, 'type'>): {
        success: boolean;
        token?: Token;
        bumpedToken?: Token;
        message: string;
    } {
        const slot = dataStore.getSlot(dto.slotId);

        if (!slot) {
            return { success: false, message: 'Slot not found' };
        }

        if (slot.status === SlotStatus.CLOSED) {
            return { success: false, message: 'Slot is closed' };
        }

        const activeTokens = dataStore.getActiveTokensBySlot(dto.slotId);
        const capacityInfo = getSlotCapacityInfo(slot, activeTokens.length);
        const priority = TOKEN_PRIORITY[TokenType.EMERGENCY];
        const tokenNumber = dataStore.getNextTokenNumber(dto.slotId);

        // Check if we can use emergency overflow
        if (capacityInfo.canAcceptEmergency) {
            const tokenData = createToken(
                { ...dto, type: TokenType.EMERGENCY },
                tokenNumber,
                priority,
                TokenStatus.ACTIVE
            );
            const token = dataStore.addToken(tokenData);

            return {
                success: true,
                token,
                message: `Emergency token allocated (overflow). Token #${tokenNumber}`
            };
        }

        // Need to bump lowest priority token
        const sortedByPriority = [...activeTokens].sort((a, b) => a.priority - b.priority);
        const lowestPriorityToken = sortedByPriority[0];

        if (lowestPriorityToken) {
            // Bump to waiting queue
            dataStore.updateToken(lowestPriorityToken.id, { status: TokenStatus.WAITING });
            const bumpedToken = dataStore.getToken(lowestPriorityToken.id)!;
            dataStore.addToWaitingQueue(dto.slotId, bumpedToken);

            // Insert emergency token
            const tokenData = createToken(
                { ...dto, type: TokenType.EMERGENCY },
                tokenNumber,
                priority,
                TokenStatus.ACTIVE
            );
            const token = dataStore.addToken(tokenData);

            return {
                success: true,
                token,
                bumpedToken,
                message: `Emergency token allocated. Token #${lowestPriorityToken.tokenNumber} moved to queue.`
            };
        }

        return { success: false, message: 'Unable to allocate emergency token' };
    }

    /*
      Cancel a token and trigger reallocation
     */
    cancelToken(tokenId: string): {
        success: boolean;
        cancelledToken?: Token;
        promotedToken?: Token;
        message: string;
    } {
        const token = dataStore.getToken(tokenId);

        if (!token) {
            return { success: false, message: 'Token not found' };
        }

        if (token.status === TokenStatus.CANCELLED) {
            return { success: false, message: 'Token already cancelled' };
        }

        const wasActive = token.status === TokenStatus.ACTIVE;

        // If token is in waiting queue, remove it
        if (token.status === TokenStatus.WAITING) {
            dataStore.removeFromWaitingQueue(token.slotId, tokenId);
        }

        dataStore.updateToken(tokenId, { status: TokenStatus.CANCELLED });
        const cancelledToken = dataStore.getToken(tokenId)!;

        // Trigger reallocation if the cancelled token was active
        if (wasActive) {
            const promotedToken = this.reallocateSlot(token.slotId);
            return {
                success: true,
                cancelledToken,
                promotedToken: promotedToken ?? undefined,
                message: promotedToken
                    ? `Token cancelled. Token #${promotedToken.tokenNumber} promoted from queue.`
                    : 'Token cancelled successfully.'
            };
        }

        return { success: true, cancelledToken, message: 'Token cancelled successfully.' };
    }

    /*
      Mark token as no-show and trigger reallocation
     */
    markNoShow(tokenId: string): {
        success: boolean;
        noShowToken?: Token;
        promotedToken?: Token;
        message: string;
    } {
        const token = dataStore.getToken(tokenId);

        if (!token) {
            return { success: false, message: 'Token not found' };
        }

        if (token.status !== TokenStatus.ACTIVE) {
            return { success: false, message: 'Only active tokens can be marked as no-show' };
        }

        dataStore.updateToken(tokenId, { status: TokenStatus.NO_SHOW });
        const noShowToken = dataStore.getToken(tokenId)!;

        // Trigger reallocation
        const promotedToken = this.reallocateSlot(token.slotId);

        return {
            success: true,
            noShowToken,
            promotedToken: promotedToken ?? undefined,
            message: promotedToken
                ? `Marked as no-show. Token #${promotedToken.tokenNumber} promoted from queue.`
                : 'Marked as no-show.'
        };
    }

    /*
      Mark token as completed
     */
    completeToken(tokenId: string): { success: boolean; token?: Token; message: string } {
        const token = dataStore.getToken(tokenId);

        if (!token) {
            return { success: false, message: 'Token not found' };
        }

        if (token.status !== TokenStatus.ACTIVE) {
            return { success: false, message: 'Only active tokens can be completed' };
        }

        dataStore.updateToken(tokenId, { status: TokenStatus.COMPLETED });

        // Trigger reallocation for next patient
        this.reallocateSlot(token.slotId);

        return {
            success: true,
            token: dataStore.getToken(tokenId),
            message: 'Token marked as completed.'
        };
    }

    /*
      Reallocate slot by promoting highest priority from waiting queue
     */
    reallocateSlot(slotId: string): Token | null {
        const slot = dataStore.getSlot(slotId);
        if (!slot) return null;

        const activeTokens = dataStore.getActiveTokensBySlot(slotId);
        const capacityInfo = getSlotCapacityInfo(slot, activeTokens.length);

        if (capacityInfo.available > 0) {
            const nextInQueue = dataStore.popFromWaitingQueue(slotId);
            if (nextInQueue) {
                dataStore.updateToken(nextInQueue.id, { status: TokenStatus.ACTIVE });

                // Update slot status
                if (activeTokens.length + 1 < slot.maxCapacity) {
                    dataStore.updateSlotStatus(slotId, SlotStatus.OPEN);
                }

                return dataStore.getToken(nextInQueue.id)!;
            }

            // No one in queue, mark slot as open
            dataStore.updateSlotStatus(slotId, SlotStatus.OPEN);
        }

        return null;
    }

    /*
      Get slot statistics
     */
    getSlotStats(slotId: string): {
        slotId: string;
        activeTokens: number;
        waitingQueue: number;
        completed: number;
        cancelled: number;
        noShows: number;
        capacity: ReturnType<typeof getSlotCapacityInfo>;
    } | null {
        const slot = dataStore.getSlot(slotId);
        if (!slot) return null;

        const tokens = dataStore.getTokensBySlot(slotId);
        const activeTokens = tokens.filter(t => t.status === TokenStatus.ACTIVE);
        const queue = dataStore.getWaitingQueue(slotId);

        return {
            slotId,
            activeTokens: activeTokens.length,
            waitingQueue: queue.length,
            completed: tokens.filter(t => t.status === TokenStatus.COMPLETED).length,
            cancelled: tokens.filter(t => t.status === TokenStatus.CANCELLED).length,
            noShows: tokens.filter(t => t.status === TokenStatus.NO_SHOW).length,
            capacity: getSlotCapacityInfo(slot, activeTokens.length)
        };
    }
}

// Singleton instance
export const tokenAllocator = new TokenAllocator();

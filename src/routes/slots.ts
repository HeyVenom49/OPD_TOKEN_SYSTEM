import { Router, Request, Response } from 'express';
import { dataStore, tokenAllocator } from '../services';
import { createSlot } from '../models';
import { SlotStatus } from '../config/constants';
import { createError } from '../middleware/errorHandler';

const router = Router();

/**
 * POST /api/slots
 * Create a new slot for a doctor
 */
router.post('/', (req: Request, res: Response) => {
    const { doctorId, date, startTime, endTime, maxCapacity } = req.body;

    if (!doctorId || !date || !startTime || !endTime) {
        throw createError('doctorId, date, startTime, and endTime are required', 400);
    }

    const doctor = dataStore.getDoctor(doctorId);
    if (!doctor) {
        throw createError('Doctor not found', 404);
    }

    // Validate time format
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
        throw createError('Invalid time format. Use HH:MM format', 400);
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
        throw createError('Invalid date format. Use YYYY-MM-DD format', 400);
    }

    const slotData = createSlot({ doctorId, date, startTime, endTime, maxCapacity });
    const slot = dataStore.addSlot(slotData);

    res.status(201).json({
        success: true,
        data: slot,
        message: 'Slot created successfully'
    });
});

/**
 * GET /api/slots
 * List all slots (with optional filters)
 */
router.get('/', (req: Request, res: Response) => {
    const { doctorId, date } = req.query;

    let slots = dataStore.getAllSlots();

    if (doctorId) {
        slots = slots.filter(s => s.doctorId === doctorId);
    }

    if (date) {
        slots = slots.filter(s => s.date === date);
    }

    res.json({
        success: true,
        data: slots,
        count: slots.length
    });
});

/**
 * GET /api/slots/:id
 * Get slot details with tokens and queue
 */
router.get('/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const slot = dataStore.getSlot(id);

    if (!slot) {
        throw createError('Slot not found', 404);
    }

    const tokens = dataStore.getActiveTokensBySlot(id);
    const waitingQueue = dataStore.getWaitingQueue(id);
    const stats = tokenAllocator.getSlotStats(id);

    res.json({
        success: true,
        data: {
            ...slot,
            tokens,
            waitingQueue,
            stats
        }
    });
});

/**
 * PATCH /api/slots/:id/status
 * Update slot status
 */
router.patch('/:id/status', (req: Request, res: Response) => {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !Object.values(SlotStatus).includes(status)) {
        throw createError('Invalid status. Must be OPEN, FULL, or CLOSED', 400);
    }

    const slot = dataStore.getSlot(id);
    if (!slot) {
        throw createError('Slot not found', 404);
    }

    const updatedSlot = dataStore.updateSlotStatus(id, status);

    res.json({
        success: true,
        data: updatedSlot,
        message: `Slot status updated to ${status}`
    });
});

/**
 * GET /api/slots/:id/queue
 * Get waiting queue for a slot
 */
router.get('/:id/queue', (req: Request, res: Response) => {
    const { id } = req.params;
    const slot = dataStore.getSlot(id);

    if (!slot) {
        throw createError('Slot not found', 404);
    }

    const queue = dataStore.getWaitingQueue(id);

    res.json({
        success: true,
        data: queue,
        count: queue.length
    });
});

export default router;

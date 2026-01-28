import { Router, Request, Response } from 'express';
import { dataStore, tokenAllocator } from '../services';
import { TokenType } from '../config/constants';
import { createError } from '../middleware/errorHandler';

const router = Router();

/**
 * POST /api/tokens
 * Book a new token
 * Body: { patientName, patientPhone?, type, slotId, notes? }
 */
router.post('/', (req: Request, res: Response) => {
    const { patientName, patientPhone, type, slotId, notes } = req.body;

    if (!patientName || !type || !slotId) {
        throw createError('patientName, type, and slotId are required', 400);
    }

    if (!Object.values(TokenType).includes(type)) {
        throw createError(`Invalid type. Must be one of: ${Object.values(TokenType).join(', ')}`, 400);
    }

    // For emergency tokens, redirect to emergency endpoint
    if (type === TokenType.EMERGENCY) {
        throw createError('Use POST /api/tokens/emergency for emergency tokens', 400);
    }

    const result = tokenAllocator.allocateToken({
        patientName,
        patientPhone,
        type,
        slotId,
        notes
    });

    if (!result.success) {
        throw createError(result.message, 400);
    }

    res.status(201).json({
        success: true,
        data: {
            token: result.token,
            queuePosition: result.queuePosition
        },
        message: result.message
    });
});

/**
 * POST /api/tokens/emergency
 * Insert an emergency token
 * Body: { patientName, patientPhone?, slotId, notes? }
 */
router.post('/emergency', (req: Request, res: Response) => {
    const { patientName, patientPhone, slotId, notes } = req.body;

    if (!patientName || !slotId) {
        throw createError('patientName and slotId are required', 400);
    }

    const result = tokenAllocator.insertEmergency({
        patientName,
        patientPhone,
        slotId,
        notes
    });

    if (!result.success) {
        throw createError(result.message, 400);
    }

    res.status(201).json({
        success: true,
        data: {
            token: result.token,
            bumpedToken: result.bumpedToken
        },
        message: result.message
    });
});

/**
 * GET /api/tokens/:id
 * Get token details
 */
router.get('/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const token = dataStore.getToken(id);

    if (!token) {
        throw createError('Token not found', 404);
    }

    const slot = dataStore.getSlot(token.slotId);
    const doctor = slot ? dataStore.getDoctor(slot.doctorId) : null;

    res.json({
        success: true,
        data: {
            token,
            slot,
            doctor
        }
    });
});

/**
 * PATCH /api/tokens/:id/cancel
 * Cancel a token
 */
router.patch('/:id/cancel', (req: Request, res: Response) => {
    const { id } = req.params;

    const result = tokenAllocator.cancelToken(id);

    if (!result.success) {
        throw createError(result.message, 400);
    }

    res.json({
        success: true,
        data: {
            cancelledToken: result.cancelledToken,
            promotedToken: result.promotedToken
        },
        message: result.message
    });
});

/**
 * PATCH /api/tokens/:id/noshow
 * Mark token as no-show
 */
router.patch('/:id/noshow', (req: Request, res: Response) => {
    const { id } = req.params;

    const result = tokenAllocator.markNoShow(id);

    if (!result.success) {
        throw createError(result.message, 400);
    }

    res.json({
        success: true,
        data: {
            noShowToken: result.noShowToken,
            promotedToken: result.promotedToken
        },
        message: result.message
    });
});

/**
 * PATCH /api/tokens/:id/complete
 * Mark token as completed
 */
router.patch('/:id/complete', (req: Request, res: Response) => {
    const { id } = req.params;

    const result = tokenAllocator.completeToken(id);

    if (!result.success) {
        throw createError(result.message, 400);
    }

    res.json({
        success: true,
        data: result.token,
        message: result.message
    });
});

/**
 * POST /api/tokens/reallocate
 * Manually trigger reallocation for a slot
 * Body: { slotId }
 */
router.post('/reallocate', (req: Request, res: Response) => {
    const { slotId } = req.body;

    if (!slotId) {
        throw createError('slotId is required', 400);
    }

    const slot = dataStore.getSlot(slotId);
    if (!slot) {
        throw createError('Slot not found', 404);
    }

    const promotedToken = tokenAllocator.reallocateSlot(slotId);

    res.json({
        success: true,
        data: {
            promotedToken,
            stats: tokenAllocator.getSlotStats(slotId)
        },
        message: promotedToken
            ? `Token #${promotedToken.tokenNumber} promoted from queue`
            : 'No tokens in waiting queue to promote'
    });
});

export default router;

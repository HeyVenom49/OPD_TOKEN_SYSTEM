import { Router, Request, Response } from 'express';
import { dataStore } from '../services';
import { createDoctor } from '../models';
import { createError } from '../middleware/errorHandler';

const router = Router();

/**
 * POST /api/doctors
 * Create a new doctor
 */
router.post('/', (req: Request, res: Response) => {
    const { name, specialization } = req.body;

    if (!name || !specialization) {
        throw createError('Name and specialization are required', 400);
    }

    const doctorData = createDoctor({ name, specialization });
    const doctor = dataStore.addDoctor(doctorData);

    res.status(201).json({
        success: true,
        data: doctor,
        message: 'Doctor created successfully'
    });
});

/**
 * GET /api/doctors
 * List all doctors
 */
router.get('/', (_req: Request, res: Response) => {
    const doctors = dataStore.getAllDoctors();

    res.json({
        success: true,
        data: doctors,
        count: doctors.length
    });
});

/**
 * GET /api/doctors/:id
 * Get doctor details with slots
 */
router.get('/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const doctor = dataStore.getDoctor(id);

    if (!doctor) {
        throw createError('Doctor not found', 404);
    }

    const slots = dataStore.getSlotsByDoctor(id);

    res.json({
        success: true,
        data: {
            ...doctor,
            slots
        }
    });
});

export default router;

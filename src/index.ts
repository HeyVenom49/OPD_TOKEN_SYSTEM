import express, { Application } from 'express';
import { doctorRoutes, slotRoutes, tokenRoutes } from './routes';
import { errorHandler, notFound } from './middleware/errorHandler';

const app: Application = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Request logging
app.use((req, _res, next) => {
    console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
    next();
});

// Health check
app.get('/health', (_req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'OPD Token Allocation Engine'
    });
});

// API Documentation endpoint
app.get('/api', (_req, res) => {
    res.json({
        name: 'OPD Token Allocation Engine API',
        version: '1.0.0',
        endpoints: {
            doctors: {
                'POST /api/doctors': 'Create a new doctor',
                'GET /api/doctors': 'List all doctors',
                'GET /api/doctors/:id': 'Get doctor details with slots'
            },
            slots: {
                'POST /api/slots': 'Create a new slot',
                'GET /api/slots': 'List all slots (optional: ?doctorId=&date=)',
                'GET /api/slots/:id': 'Get slot with tokens and queue',
                'PATCH /api/slots/:id/status': 'Update slot status',
                'GET /api/slots/:id/queue': 'Get waiting queue'
            },
            tokens: {
                'POST /api/tokens': 'Book a token (ONLINE, WALKIN, PRIORITY, FOLLOWUP)',
                'POST /api/tokens/emergency': 'Insert emergency token',
                'GET /api/tokens/:id': 'Get token details',
                'PATCH /api/tokens/:id/cancel': 'Cancel a token',
                'PATCH /api/tokens/:id/noshow': 'Mark as no-show',
                'PATCH /api/tokens/:id/complete': 'Mark as completed',
                'POST /api/tokens/reallocate': 'Trigger reallocation'
            }
        },
        tokenTypes: ['ONLINE', 'WALKIN', 'PRIORITY', 'FOLLOWUP', 'EMERGENCY'],
        priorityOrder: 'EMERGENCY > PRIORITY > FOLLOWUP > ONLINE > WALKIN'
    });
});

// Routes
app.use('/api/doctors', doctorRoutes);
app.use('/api/slots', slotRoutes);
app.use('/api/tokens', tokenRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════════════════╗
║      OPD Token Allocation Engine                          ║
║      Server running on http://localhost:${PORT}           ║
║      API docs at http://localhost:${PORT}/api             ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

export default app;

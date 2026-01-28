import { Request, Response, NextFunction } from 'express';

export interface ApiError extends Error {
    statusCode?: number;
    details?: unknown;
}

export function errorHandler(
    err: ApiError,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    console.error('Error:', err.message);

    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal Server Error';

    res.status(statusCode).json({
        success: false,
        error: {
            message,
            details: err.details
        }
    });
}

export function notFound(_req: Request, res: Response): void {
    res.status(404).json({
        success: false,
        error: {
            message: 'Resource not found'
        }
    });
}

export function createError(message: string, statusCode: number = 400, details?: unknown): ApiError {
    const error: ApiError = new Error(message);
    error.statusCode = statusCode;
    error.details = details;
    return error;
}

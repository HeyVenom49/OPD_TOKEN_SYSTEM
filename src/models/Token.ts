import { TokenType, TokenStatus } from '../config/constants';

export interface Token {
    id: string;
    patientName: string;
    patientPhone?: string;
    type: TokenType;
    slotId: string;
    tokenNumber: number;
    status: TokenStatus;
    priority: number;
    createdAt: Date;
    updatedAt: Date;
    notes?: string;
}

export interface CreateTokenDTO {
    patientName: string;
    patientPhone?: string;
    type: TokenType;
    slotId: string;
    notes?: string;
}

export function createToken(
    dto: CreateTokenDTO,
    tokenNumber: number,
    priority: number,
    status: TokenStatus = TokenStatus.ACTIVE
): Omit<Token, 'id'> {
    const now = new Date();
    return {
        patientName: dto.patientName,
        patientPhone: dto.patientPhone,
        type: dto.type,
        slotId: dto.slotId,
        tokenNumber,
        status,
        priority,
        createdAt: now,
        updatedAt: now,
        notes: dto.notes
    };
}

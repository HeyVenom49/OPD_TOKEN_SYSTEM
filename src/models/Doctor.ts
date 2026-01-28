import { Slot } from './Slot';

export interface Doctor {
    id: string;
    name: string;
    specialization: string;
    isActive: boolean;
}

export interface DoctorWithSlots extends Doctor {
    slots: Slot[];
}

export interface CreateDoctorDTO {
    name: string;
    specialization: string;
}

export function createDoctor(dto: CreateDoctorDTO): Omit<Doctor, 'id'> {
    return {
        name: dto.name,
        specialization: dto.specialization,
        isActive: true
    };
}

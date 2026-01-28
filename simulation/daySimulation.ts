/**
 * OPD Day Simulation
 * 
 * Simulates one complete OPD day with 3 doctors, multiple slots,
 * and various token types including cancellations, no-shows, and emergencies.
 */

import { dataStore, tokenAllocator } from '../src/services';
import { createDoctor, createSlot } from '../src/models';
import { TokenType, TokenStatus, SlotStatus } from '../src/config/constants';

// Color codes for console output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title: string) {
    console.log('\n' + '═'.repeat(70));
    log(`  ${title}`, 'bright');
    console.log('═'.repeat(70));
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

interface SimulatedPatient {
    name: string;
    type: TokenType;
    action?: 'cancel' | 'noshow';
}

async function runSimulation() {
    log('\n🏥 OPD TOKEN ALLOCATION ENGINE - DAY SIMULATION', 'bright');
    log('═'.repeat(70), 'cyan');
    log('Date: 2026-01-29 (Today\'s OPD Schedule)', 'cyan');
    log('═'.repeat(70), 'cyan');

    // Clear any existing data
    dataStore.clear();

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 1: Create Doctors
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 1: REGISTERING DOCTORS');

    const doctors = [
        dataStore.addDoctor(createDoctor({ name: 'Dr. Sharma', specialization: 'General Medicine' })),
        dataStore.addDoctor(createDoctor({ name: 'Dr. Patel', specialization: 'Cardiology' })),
        dataStore.addDoctor(createDoctor({ name: 'Dr. Gupta', specialization: 'Orthopedics' }))
    ];

    doctors.forEach(doc => {
        log(`✓ ${doc.name} (${doc.specialization}) - ID: ${doc.id.slice(0, 8)}...`, 'green');
    });

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 2: Create Slots
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 2: CREATING TIME SLOTS');

    const today = '2026-01-29';
    const slotTimes = [
        { start: '09:00', end: '10:00' },
        { start: '10:00', end: '11:00' },
        { start: '11:00', end: '12:00' },
        { start: '14:00', end: '15:00' }
    ];

    const allSlots: { doctorName: string; slot: ReturnType<typeof dataStore.addSlot> }[] = [];

    for (const doctor of doctors) {
        log(`\n${doctor.name}:`, 'yellow');
        for (const time of slotTimes) {
            const slot = dataStore.addSlot(createSlot({
                doctorId: doctor.id,
                date: today,
                startTime: time.start,
                endTime: time.end,
                maxCapacity: 5 // Small capacity to demonstrate queue behavior
            }));
            allSlots.push({ doctorName: doctor.name, slot });
            log(`  └─ Slot ${time.start}-${time.end} (Capacity: 5)`, 'cyan');
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 3: Simulate Token Bookings
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 3: SIMULATING TOKEN BOOKINGS');

    // Get first slot for Dr. Sharma for detailed simulation
    const targetSlot = allSlots.find(s => s.doctorName === 'Dr. Sharma' && s.slot.startTime === '09:00')!.slot;

    const patients: SimulatedPatient[] = [
        { name: 'Rahul Kumar', type: TokenType.ONLINE },
        { name: 'Priya Singh', type: TokenType.FOLLOWUP },
        { name: 'Amit Verma', type: TokenType.WALKIN },
        { name: 'Sneha Reddy', type: TokenType.PRIORITY },
        { name: 'Vikram Joshi', type: TokenType.ONLINE },
        { name: 'Neha Sharma', type: TokenType.WALKIN, action: 'cancel' },
        { name: 'Ravi Iyer', type: TokenType.FOLLOWUP },
        { name: 'Ananya Das', type: TokenType.WALKIN, action: 'noshow' }
    ];

    log(`\n📋 Booking tokens for Dr. Sharma (09:00-10:00 slot, Capacity: 5):\n`, 'yellow');

    const bookedTokens: { patient: SimulatedPatient; tokenId: string; tokenNumber: number }[] = [];

    for (const patient of patients) {
        await sleep(100); // Simulate real-time booking

        const result = tokenAllocator.allocateToken({
            patientName: patient.name,
            type: patient.type,
            slotId: targetSlot.id
        });

        const tokenNum = result.token?.tokenNumber || 0;
        const statusIcon = result.queuePosition ? '⏳' : '✓';
        const statusText = result.queuePosition
            ? `QUEUED (Position ${result.queuePosition})`
            : 'ALLOCATED';

        const typeColor = patient.type === TokenType.PRIORITY ? 'magenta' :
            patient.type === TokenType.FOLLOWUP ? 'blue' :
                patient.type === TokenType.ONLINE ? 'green' : 'reset';

        log(`${statusIcon} Token #${tokenNum}: ${patient.name} (${patient.type}) - ${statusText}`, typeColor);

        if (result.token) {
            bookedTokens.push({ patient, tokenId: result.token.id, tokenNumber: tokenNum });
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 4: Simulate Cancellation
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 4: HANDLING CANCELLATION');

    const patientToCancel = bookedTokens.find(t => t.patient.action === 'cancel');
    if (patientToCancel) {
        log(`\n📵 ${patientToCancel.patient.name} cancels Token #${patientToCancel.tokenNumber}...`, 'yellow');
        await sleep(200);

        const cancelResult = tokenAllocator.cancelToken(patientToCancel.tokenId);
        log(`✓ ${cancelResult.message}`, 'green');

        if (cancelResult.promotedToken) {
            log(`  └─ 🔄 Queue reallocation triggered`, 'cyan');
            log(`  └─ ✓ Token #${cancelResult.promotedToken.tokenNumber} (${cancelResult.promotedToken.patientName}) promoted!`, 'green');
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 5: Simulate No-Show
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 5: HANDLING NO-SHOW');

    const noShowPatient = bookedTokens.find(t => t.patient.action === 'noshow');
    if (noShowPatient) {
        log(`\n⚠️  ${noShowPatient.patient.name} (Token #${noShowPatient.tokenNumber}) didn't show up...`, 'yellow');
        await sleep(200);

        const noShowResult = tokenAllocator.markNoShow(noShowPatient.tokenId);
        log(`✓ ${noShowResult.message}`, 'green');

        if (noShowResult.promotedToken) {
            log(`  └─ 🔄 Queue reallocation triggered`, 'cyan');
            log(`  └─ ✓ Token #${noShowResult.promotedToken.tokenNumber} (${noShowResult.promotedToken.patientName}) promoted!`, 'green');
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 6: Emergency Insertion
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 6: EMERGENCY INSERTION');

    log(`\n🚨 EMERGENCY: Patient "Critical Case" arrives...`, 'red');
    await sleep(200);

    const emergencyResult = tokenAllocator.insertEmergency({
        patientName: 'Critical Case (Emergency)',
        slotId: targetSlot.id,
        notes: 'Chest pain, immediate attention required'
    });

    if (emergencyResult.success) {
        log(`✓ ${emergencyResult.message}`, 'green');
        if (emergencyResult.bumpedToken) {
            log(`  └─ ⚠️  ${emergencyResult.bumpedToken.patientName} bumped to waiting queue`, 'yellow');
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 7: Slot Statistics
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 7: FINAL SLOT STATISTICS');

    log(`\n📊 Dr. Sharma - Slot 09:00-10:00:\n`, 'yellow');

    const stats = tokenAllocator.getSlotStats(targetSlot.id);
    if (stats) {
        log(`  ┌─────────────────────────────────────┐`, 'cyan');
        log(`  │ Active Tokens:    ${String(stats.activeTokens).padStart(3)}              │`, 'cyan');
        log(`  │ Waiting Queue:    ${String(stats.waitingQueue).padStart(3)}              │`, 'cyan');
        log(`  │ Completed:        ${String(stats.completed).padStart(3)}              │`, 'cyan');
        log(`  │ Cancelled:        ${String(stats.cancelled).padStart(3)}              │`, 'cyan');
        log(`  │ No-Shows:         ${String(stats.noShows).padStart(3)}              │`, 'cyan');
        log(`  ├─────────────────────────────────────┤`, 'cyan');
        log(`  │ Total Capacity:   ${String(stats.capacity.total).padStart(3)}              │`, 'cyan');
        log(`  │ Available:        ${String(stats.capacity.available).padStart(3)}              │`, 'cyan');
        log(`  │ Emergency Limit:  ${String(stats.capacity.emergencyLimit).padStart(3)}              │`, 'cyan');
        log(`  └─────────────────────────────────────┘`, 'cyan');
    }

    // ═══════════════════════════════════════════════════════════════════════
    // STEP 8: Multi-Doctor Summary
    // ═══════════════════════════════════════════════════════════════════════
    logSection('STEP 8: BOOKING TOKENS FOR OTHER DOCTORS');

    // Book some tokens for other doctors
    for (const doctor of doctors.slice(1)) { // Skip Dr. Sharma
        const doctorSlots = allSlots.filter(s => s.doctorName === doctor.name);
        const firstSlot = doctorSlots[0]?.slot;

        if (firstSlot) {
            log(`\n${doctor.name} (${doctor.specialization}) - ${firstSlot.startTime}-${firstSlot.endTime}:`, 'yellow');

            const patientNames = ['Patient A', 'Patient B', 'Patient C', 'Patient D'];
            const types = [TokenType.ONLINE, TokenType.WALKIN, TokenType.PRIORITY, TokenType.FOLLOWUP];

            for (let i = 0; i < 4; i++) {
                const result = tokenAllocator.allocateToken({
                    patientName: `${patientNames[i]} for ${doctor.name}`,
                    type: types[i],
                    slotId: firstSlot.id
                });
                log(`  ✓ Token #${result.token?.tokenNumber}: ${patientNames[i]} (${types[i]})`, 'green');
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // FINAL SUMMARY
    // ═══════════════════════════════════════════════════════════════════════
    logSection('📊 END OF DAY SUMMARY');

    log('\n', 'reset');
    console.log('┌─────────────────────────────────────────────────────────────────────┐');
    console.log('│                    OPD DAY SIMULATION COMPLETE                      │');
    console.log('├─────────────────────────────────────────────────────────────────────┤');
    console.log(`│ Total Doctors:          ${doctors.length}                                         │`);
    console.log(`│ Total Slots Created:    ${allSlots.length}                                        │`);
    console.log(`│ Total Tokens Processed: ${dataStore.getAllSlots().reduce((acc, slot) =>
        acc + dataStore.getTokensBySlot(slot.id).length, 0).toString().padEnd(2)}                                       │`);
    console.log('├─────────────────────────────────────────────────────────────────────┤');
    console.log('│ Scenarios Simulated:                                                │');
    console.log('│   ✓ Online booking                                                  │');
    console.log('│   ✓ Walk-in registration                                            │');
    console.log('│   ✓ Priority (paid) patients                                        │');
    console.log('│   ✓ Follow-up appointments                                          │');
    console.log('│   ✓ Waiting queue management                                        │');
    console.log('│   ✓ Token cancellation with reallocation                            │');
    console.log('│   ✓ No-show handling with reallocation                              │');
    console.log('│   ✓ Emergency insertion                                             │');
    console.log('└─────────────────────────────────────────────────────────────────────┘');

    log('\n✅ Simulation completed successfully!\n', 'green');
}

// Run the simulation
runSimulation().catch(console.error);

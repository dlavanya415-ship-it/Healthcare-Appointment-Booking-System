import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { useHealthcareStore } from '../hooks/useHealthcareStore';
import { getTodayISO } from '../utils/dateUtils';

const STORAGE_KEY = 'mediconnect_store_v1';

describe('Booking Workflow: Slot Selection, Double-Booking Prevention & Persistence', () => {
  it('books an available slot with MC- reference ID, disables that slot for subsequent bookings, and persists to localStorage', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    // Open Dr. Meghana Choudhary's profile/booking modal (at Raja Hospital)
    const meghanaHeading = await screen.findByRole('heading', {
      name: 'Dr. Meghana Choudhary',
    });
    const meghanaCard = meghanaHeading.closest('article')!;
    await user.click(
      within(meghanaCard).getByRole('button', { name: 'View Profile' })
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Dr. Meghana Choudhary')).toBeInTheDocument();

    // 09:45 AM is already occupied by seeded appointment apt-1003, so it must be disabled
    const occupiedSlotBtn = within(dialog).getByRole('button', {
      name: /09:45 AM/i,
    });
    expect(occupiedSlotBtn).toBeDisabled();
    expect(occupiedSlotBtn).toHaveTextContent('Booked');

    // Select an open slot: 08:45 AM
    const openSlotBtn = within(dialog).getByRole('button', {
      name: /08:45 AM/i,
    });
    expect(openSlotBtn).toBeEnabled();
    await user.click(openSlotBtn);

    await user.click(
      within(dialog).getByRole('button', { name: /Continue to Details/i })
    );

    // Fill patient details & reason
    const nameInput = within(dialog).getByLabelText(/Patient Full Name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Aarav Sharma');

    await user.click(
      within(dialog).getByRole('button', { name: 'Annual wellness checkup' })
    );

    await user.click(
      within(dialog).getByRole('button', { name: /Review Summary/i })
    );

    // Review Summary step displays selected details before confirming
    expect(within(dialog).getByText('Review Appointment Summary')).toBeInTheDocument();
    expect(within(dialog).getByText(/Aarav Sharma/)).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /Confirm Appointment/i })
    );

    // Confirmation receipt displays MC-XXXXX reference ID
    expect(within(dialog).getByText('Booking Confirmed!')).toBeInTheDocument();
    const refEl = within(dialog).getByText(/^MC-\d{5}$/);
    const createdReferenceId = refEl.textContent!;
    expect(createdReferenceId).toMatch(/^MC-\d{5}$/);

    // Verify localStorage persistence immediately
    const rawSaved = localStorage.getItem(STORAGE_KEY);
    expect(rawSaved).not.toBeNull();
    const parsedSaved = JSON.parse(rawSaved!);
    const savedApt = parsedSaved.appointments.find(
      (a: { referenceId: string }) => a.referenceId === createdReferenceId
    );
    expect(savedApt).toBeDefined();
    expect(savedApt.doctorId).toBe('hyd-dr-meghana-choudhary');
    expect(savedApt.time).toBe('08:45 AM');
    expect(savedApt.patientName).toBe('Aarav Sharma');
    expect(savedApt.status).toBe('Upcoming');

    // Close modal and re-open booking for Dr. Meghana Choudhary: 08:45 AM must now be unavailable (double-booking prevented)
    await user.click(
      within(dialog).getByRole('button', { name: /Close booking dialog/i })
    );

    const refreshedCard = (
      await screen.findByRole('heading', { name: 'Dr. Meghana Choudhary' })
    ).closest('article')!;
    await user.click(
      within(refreshedCard).getByRole('button', { name: 'View Profile' })
    );

    const dialogAgain = screen.getByRole('dialog');
    const newlyBookedSlotBtn = within(dialogAgain).getByRole('button', {
      name: /08:45 AM/i,
    });
    expect(newlyBookedSlotBtn).toBeDisabled();
    expect(newlyBookedSlotBtn).toHaveTextContent('Booked');

    // Remount the entire App from localStorage and verify booked slot & appointment persist
    unmount();
    render(<App />);

    const headerBanner = screen.getByRole('banner');
    await user.click(
      within(headerBanner).getByRole('button', { name: /My Appointments/i })
    );
    expect(screen.getByText(new RegExp(createdReferenceId))).toBeInTheDocument();
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
  });

  it('rejects duplicate slot bookings at the store level', () => {
    const { result } = renderHook(() => useHealthcareStore());
    const today = getTodayISO();

    let firstRes: ReturnType<typeof result.current.createAppointment>;
    act(() => {
      firstRes = result.current.createAppointment({
        doctorId: 'hyd-dr-meghana-choudhary',
        branch: 'Raja Hospital',
        date: today,
        time: '10:45 AM',
        mode: 'In-Clinic',
        patientName: 'First Patient',
        patientPhone: '9876543210',
        patientEmail: 'first@example.com',
        reason: 'Fever evaluation',
      });
    });

    expect(firstRes!.ok).toBe(true);
    expect(result.current.isSlotAvailable('hyd-dr-meghana-choudhary', today, '10:45 AM')).toBe(
      false
    );

    let duplicateRes: ReturnType<typeof result.current.createAppointment>;
    act(() => {
      duplicateRes = result.current.createAppointment({
        doctorId: 'hyd-dr-meghana-choudhary',
        branch: 'Raja Hospital',
        date: today,
        time: '10:45 AM',
        mode: 'In-Clinic',
        patientName: 'Second Patient',
        patientPhone: '9876543211',
        patientEmail: 'second@example.com',
        reason: 'Follow-up check',
      });
    });

    expect(duplicateRes!.ok).toBe(false);
    if (!duplicateRes!.ok) {
      expect(duplicateRes!.error).toMatch(/no longer available/i);
    }
  });
});

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('My Appointments & Clinic Staff View Workflows', () => {
  it('allows patients to reschedule and cancel upcoming appointments in My Appointments', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Navigate to My Appointments from the header
    const header = screen.getByRole('banner');
    await user.click(
      within(header).getByRole('button', { name: /My Appointments/i })
    );

    expect(
      screen.getByRole('heading', { name: 'My Appointments' })
    ).toBeInTheDocument();

    // Seeded Upcoming appointment MC-84920 (Dr. Ananya Rao at 10:30 AM)
    const ananyaCard = screen.getByText(/Ref MC-84920/).closest('article')!;
    expect(ananyaCard).toHaveTextContent('10:30 AM');

    // Reschedule MC-84920 to 03:00 PM
    await user.click(
      within(ananyaCard).getByRole('button', { name: 'Reschedule' })
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Rescheduling MC-84920/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /03:00 PM/i }));
    await user.click(
      within(dialog).getByRole('button', { name: /Review New Time/i })
    );
    await user.click(
      within(dialog).getByRole('button', { name: /Confirm Reschedule/i })
    );

    expect(within(dialog).getByText('Appointment Updated!')).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: /Close booking dialog/i })
    );

    // Updated time is reflected on the appointment card
    const updatedAnanyaCard = screen.getByText(/Ref MC-84920/).closest('article')!;
    expect(updatedAnanyaCard).toHaveTextContent('03:00 PM');

    // Cancel upcoming appointment MC-84782 (Dr. Meghana Choudhary)
    const meghanaAptCard = screen.getByText(/Ref MC-84782/).closest('article')!;
    await user.click(
      within(meghanaAptCard).getByRole('button', { name: 'Cancel' })
    );
    await user.click(
      within(meghanaAptCard).getByRole('button', { name: 'Confirm Cancel' })
    );

    // Removed from Upcoming tab and present under Cancelled tab
    expect(screen.queryByText(/Ref MC-84782/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Cancelled/i }));
    const cancelledCard = screen.getByText(/Ref MC-84782/).closest('article')!;
    expect(cancelledCard).toHaveTextContent('Cancelled');
  });

  it('switches to Clinic Staff / Doctor View and lets staff complete, cancel, and reopen appointments accurately', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Switch to Clinic Staff / Doctor View via the header role switcher
    const header = screen.getByRole('banner');
    await user.click(
      within(header).getByRole('button', {
        name: /Clinic Staff \/ Doctor View/i,
      })
    );

    expect(
      screen.getByRole('heading', { name: /Staff & Doctor Schedule View/i })
    ).toBeInTheDocument();

    // Initially seeded data has 1 Completed appointment (MC-84210)
    const kpiGrid = screen.getByText('Total Bookings').closest('div.grid')!;
    const completedKpiCard = within(kpiGrid as HTMLElement)
      .getByText('Completed')
      .closest('div.p-4')!;
    expect(completedKpiCard).toHaveTextContent('1');

    // Locate MC-84920 in the Appointment Management Queue table
    const table = screen.getByRole('table');
    const row84920 = within(table).getByText('MC-84920').closest('tr')!;
    expect(row84920).toHaveTextContent('Upcoming');

    // Staff clicks Complete
    await user.click(within(row84920).getByRole('button', { name: 'Complete' }));

    expect(row84920).toHaveTextContent('Completed');
    expect(completedKpiCard).toHaveTextContent('2');

    // Staff cancels MC-84782 from the queue
    const row84782 = within(table).getByText('MC-84782').closest('tr')!;
    await user.click(within(row84782).getByRole('button', { name: 'Cancel' }));
    expect(row84782).toHaveTextContent('Cancelled');

    // Staff can reopen MC-84782 back to Upcoming
    await user.click(within(row84782).getByRole('button', { name: 'Reopen' }));
    expect(row84782).toHaveTextContent('Upcoming');

    // Switch back to Patient Portal -> My Appointments and verify MC-84920 is now in Completed
    await user.click(
      within(header).getByRole('button', { name: /My Appointments/i })
    );
    await user.click(screen.getByRole('tab', { name: /Completed/i }));
    expect(screen.getByText(/Ref MC-84920/)).toBeInTheDocument();
  });
});

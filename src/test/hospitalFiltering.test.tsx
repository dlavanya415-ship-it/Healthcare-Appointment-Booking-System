import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App';
import {
  CITY_NETWORKS,
  NATIONWIDE_TELEHEALTH_DOCTORS,
} from '../data/mockHealthcareData';

describe('Doctor Discovery: Strict Hospital, Radius & Mode Filtering', () => {
  it('filters doctors strictly to doctor.hospitalId === selectedHospital.id, shows the active banner, and restores all doctors when cleared', async () => {
    const user = userEvent.setup();
    render(<App />);

    const rajaHospital = CITY_NETWORKS.hyderabad.branches.find(
      (b) => b.id === 'hyd-raja-hospital'
    )!;
    const expectedRajaDoctors = CITY_NETWORKS.hyderabad.doctors.filter(
      (d) => d.hospitalId === rajaHospital.id
    );
    const otherHospitalDoctor = CITY_NETWORKS.hyderabad.doctors.find(
      (d) => d.hospitalId === 'hyd-aster-prime'
    )!;

    // Initially, doctors across multiple hospitals are visible
    expect(
      await screen.findByRole('heading', { name: expectedRajaDoctors[0].name })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: otherHospitalDoctor.name })
    ).toBeInTheDocument();

    // Select Raja Hospital from the nearby hospitals section
    const hospitalsSection = screen.getByRole('region', {
      name: /nearby hospitals and clinics/i,
    });
    const rajaCard = within(hospitalsSection).getByRole('button', {
      name: /Raja Hospital/i,
    });
    await user.click(rajaCard);

    // Active hospital filter banner appears with accurate count and hospital name
    let activeBanner: HTMLElement | undefined;
    await waitFor(() => {
      activeBanner = screen
        .getAllByRole('status')
        .find((el) => el.textContent?.includes('practicing at'));
      expect(activeBanner).toBeDefined();
      expect(activeBanner).toHaveTextContent(
        `Showing ${expectedRajaDoctors.length} doctors practicing at Raja Hospital`
      );
    });

    // Only doctors strictly assigned to Raja Hospital remain in the directory (after 140ms refresh skeleton)
    const directoryGrid = activeBanner!.closest('div.space-y-4')!;

    await within(directoryGrid as HTMLElement).findByRole('heading', {
      name: expectedRajaDoctors[0].name,
    });

    for (const doc of expectedRajaDoctors) {
      expect(
        within(directoryGrid as HTMLElement).getByRole('heading', {
          name: doc.name,
        })
      ).toBeInTheDocument();
    }

    for (const doc of CITY_NETWORKS.hyderabad.doctors) {
      if (doc.hospitalId !== rajaHospital.id) {
        expect(
          within(directoryGrid as HTMLElement).queryByRole('heading', {
            name: doc.name,
          })
        ).not.toBeInTheDocument();
      }
    }

    // Remote nationwide telehealth doctors are also excluded while a hospital is selected
    expect(
      within(directoryGrid as HTMLElement).queryByRole('heading', {
        name: NATIONWIDE_TELEHEALTH_DOCTORS[0].name,
      })
    ).not.toBeInTheDocument();

    // Clearing the filter restores the full list and removes the banner
    await user.click(
      within(activeBanner!).getByRole('button', {
        name: /Show All Nearby Doctors/i,
      })
    );

    await waitFor(() => {
      expect(
        screen.queryAllByRole('button', { name: /Show All Nearby Doctors/i })
      ).toHaveLength(0);
      expect(
        screen.getByRole('heading', { name: otherHospitalDoctor.name })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: expectedRajaDoctors[0].name })
      ).toBeInTheDocument();
    });
  });

  it('respects distance radius in Near Me (In-Clinic) mode and surfaces remote specialists in Consult Anywhere (Telehealth) regardless of radius', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Switch to Near Me (In-Clinic) mode
    await user.click(
      screen.getByRole('button', { name: /Near Me \(In-Clinic\)/i })
    );

    // Default 10 km radius includes MagnAid Hospitals (~5.8 km) and Medi Star Hospitals (~2.8 km)
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Dr. Farhan Qureshi' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Dr. Harish Kulkarni' })
      ).toBeInTheDocument();
    });

    // Nationwide telehealth-only specialists are hidden in Near Me (In-Clinic)
    const remoteSpecialist = NATIONWIDE_TELEHEALTH_DOCTORS[0];
    expect(
      screen.queryByRole('heading', { name: remoteSpecialist.name })
    ).not.toBeInTheDocument();

    // Tighten radius to 2 km: hospitals > 2 km (Medi Star ~2.8 km, MagnAid ~5.8 km) and their doctors must drop out
    const radiusGroup = screen.getByRole('group', {
      name: /filter clinics by distance radius/i,
    });
    await user.click(within(radiusGroup).getByRole('button', { name: '2 km' }));

    await waitFor(() => {
      // Within 2 km (Raja Hospital ~0.5 km, Aster Prime ~1.4 km) stay visible
      expect(
        screen.getByRole('heading', { name: 'Dr. Meghana Choudhary' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Dr. Ananya Rao' })
      ).toBeInTheDocument();

      // Beyond 2 km are filtered out
      expect(
        screen.queryByRole('heading', { name: 'Dr. Farhan Qureshi' })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Dr. Harish Kulkarni' })
      ).not.toBeInTheDocument();
    });

    // Switch to Consult Anywhere (Telehealth) while radius was at 2 km
    await user.click(
      screen.getByRole('button', { name: /Consult Anywhere \(Telehealth\)/i })
    );

    await waitFor(() => {
      // Physical radius controls and nearby hospitals strip are hidden
      expect(
        screen.queryByRole('group', {
          name: /filter clinics by distance radius/i,
        })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('region', { name: /nearby hospitals and clinics/i })
      ).not.toBeInTheDocument();

      // Remote nationwide specialists are surfaced regardless of the 2 km radius
      for (const teleDoc of NATIONWIDE_TELEHEALTH_DOCTORS) {
        expect(
          screen.getByRole('heading', { name: teleDoc.name })
        ).toBeInTheDocument();
      }
    });
  });
});

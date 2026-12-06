# 🏥 Healthcare Appointment Booking System

A modern, responsive **Healthcare Appointment Booking System** web application built to streamline how patients discover doctors, locate nearby hospitals via live GPS, and book both **in-clinic visits** and **"consult from anywhere" online telehealth appointments**.

---

## ✨ Key Features

- **📍 Live Location & Interactive Hospital Map**
  - Detects real-time user location via Browser Geolocation (`navigator.geolocation`) and OpenStreetMap reverse geocoding.
  - Interactive **Leaflet** map displaying a live *"You Are Here"* marker, radius circle, and color-coded nearby hospital pins.
  - Calculates exact distances in kilometers (Haversine formula) with a manual city, area, or PIN code search fallback.

- **🌐 Hybrid Care Modes ("Near Me" vs. "Consult Anywhere")**
  - **Near Me (In-Clinic):** Filter nearby hospitals and specialists within a customizable distance radius, view operating hours, and get directions.
  - **Consult Anywhere (Telehealth):** Access specialists nationwide for scheduled or instant online video consultations.

- **👨‍⚕️ Rich Doctor Discovery & Profiles**
  - Search by doctor name, symptom, or color-coded medical specialty (Cardiology, Dermatology, Pediatrics, Orthopedics, Neurology, General Medicine).
  - Detailed doctor cards and profile drawers with clinical descriptions, qualifications, experience, spoken languages, consultation fees, and live slot availability.

- **📅 End-to-End Booking & Confirmation**
  - Step-by-step slot selection with double-booking prevention.
  - Instant confirmation receipt with a unique **Booking Reference ID**, **Queue Token Number**, and virtual meeting link for telehealth visits.

- **🗂️ Patient & Clinic Staff Dashboards**
  - **My Appointments (Patient View):** Track **Upcoming**, **Completed**, and **Cancelled** visits with one-click reschedule and cancel actions.
  - **Staff / Doctor View:** Role switcher to monitor daily booking metrics, toggle slot availability, and update appointment statuses.

---

## 🛠️ Tech Stack

- **Frontend:** React, TypeScript, Tailwind CSS
- **Maps & Geolocation:** Leaflet.js, OpenStreetMap Tiles & Nominatim Geocoding API, Browser Geolocation API
- **Icons & UI:** Lucide Icons, Responsive Mobile-First Design
- **State & Persistence:** React State + `localStorage`

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone [https://github.com/your-username/healthcare-appointment-booking.git](https://github.com/your-username/healthcare-appointment-booking.git)
   cd healthcare-appointment-booking

# Clinic Appointment System & Discrete-Event Queue Simulator

A full-stack medical appointment booking platform and discrete-event clinic queue simulator built with **JavaScript**, **Python (Flask)**, and **HTML/CSS**.

## Key Features

- **$O(\log n)$ Conflict Detection (`clinic-core.js`)**: Implements an augmented **Interval Tree** data structure to manage doctor schedules, query free 15-minute slots in real time, and prevent double bookings.
- **Discrete-Event Queue Simulation (`scheduler.js`)**: Simulates a multi-doctor polyclinic over a configurable working month, evaluating waiting-time trade-offs between standard scheduling and statistical **overbooking** strategies under urgent walk-ins and patient no-shows.
- **Real-World Data Integration**: Supports importing external no-show datasets (e.g., Kaggle *Medical Appointment No Shows* CSV) to calibrate simulation parameters dynamically.
- **Interactive Analytics**: Generates custom SVG daily wait-time comparison charts and color-coded per-doctor daily timelines distinguishing scheduled, overbooked, urgent, and no-show patients.
- **Backend & Email Notifications (`health.py`)**: Includes a Flask REST API for persistent appointment storage and automated SMTP confirmation emails.

## Project Structure

- `index.htm` & `stylesheet.css` — Main clinic portal with live free-slot appointment booking, editing, and cancellation.
- `scheduler.html`, `scheduler.js`, `scheduler.css` — Interactive simulation dashboard, SVG charts, daily timeline view, and competitor analysis.
- `clinic-core.js` — Shared `IntervalTree` implementation and clinic scheduling helpers.
- `health.py` — Python/Flask backend service and automated email dispatcher.

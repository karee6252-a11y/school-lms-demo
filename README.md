# School Learning Platform (LMS) — Demo

**Live demo:** https://stanford-lms-demo.vercel.app

Learning management system built for a group of four schools and used in production by **5,800+ students, parents, teachers and administrators**. This repository is the **demo build**: the real front end with no backend, running on fictional data. Pick a role from the bar at the bottom of the screen (Parent · Student · Teacher · Admin) to switch portals. No login is needed.

## Features

- Separate portals for administrators, heads of department, teachers, students and parents
- Courses, lessons and a content library with video and PDF viewing
- Assignments with teacher review, and online exams with automatic grading and a question bank
- Attendance, timetables and weekly plans
- Points, leaderboards and learning games
- Photo gallery, messaging and notifications
- Arabic / English interface, installable as a PWA

## How the demo works

`demo/demo-mock.js` loads first on every page and answers every `/api/...` call from `demo/api-data.js`, which holds responses recorded from a seeded demo school with fictional people. Dates are shifted forward so the data always looks current. Writes are accepted but not saved.

## Production version

The production platform (not in this repository) runs on **Node.js, Express and PostgreSQL**, with JWT sessions, admin two-factor authentication, rate limiting, per-school data isolation and Web Push, and it is deployed on a VPS with Nginx and PM2. Integration and end-to-end tests use Playwright.

## Run locally

Static site. Serve the folder with any static server:

```bash
npx serve .
```

---

Built by **Kareem Mousa** — [portfolio](https://kareem-portfolio-liart.vercel.app)

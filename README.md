# Educational LMS Platform — Frontend Demo

Live: **https://demo-platform-pi.vercel.app**

Frontend-only build of a school learning platform with four role portals: **admin, teacher, student and parent**. There is no backend in this repository: every `/api/...` call is answered by `mock-backend.js`, which serves fictional data stored in the visitor's browser (localStorage). Sign-in pages are for display only — choose a role and you are taken straight to its dashboard.

## What it shows

- Dashboards for each role
- Courses, lessons and a content library
- Exams, assignments, attendance and timetables
- Points and leaderboards
- Messages and notifications
- Arabic / English interface

## Production version

The production platform (not in this repo) runs on **Node.js, Express and PostgreSQL** with JWT sessions, admin 2FA, rate limiting and Web Push, deployed on a VPS with Nginx and PM2. It serves 5,800+ users across four schools.

A newer, more complete demo is at **https://stanford-lms-demo.vercel.app**, and the full project list is on the portfolio: **https://kareem-portfolio-liart.vercel.app**

## Run locally

Static site — serve the folder with any static server, for example `npx serve .`

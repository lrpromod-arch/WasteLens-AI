# WasteLens AI 0.1 — University Submission Checklist

## Source and configuration

- [ ] Confirm project path: `C:\Users\chait\.gemini\antigravity\scratch\wastelense0.1`
- [ ] Do not include `.env` in submission.
- [ ] Include `.env.example` only.
- [ ] Do not include database backups or credentials.
- [ ] Verify the final branch contains the intended files and no secrets.

## Demonstration

- [ ] Start isolated/demo backend and frontend.
- [ ] Sign in using a provisioned demo administrator.
- [ ] Demonstrate Capture & Log.
- [ ] Demonstrate AI Analysis.
- [ ] Demonstrate Admin Dashboard.
- [ ] Show logout and explain JWT revocation.
- [ ] Use `docs/demo_script.md`.

## Report and presentation

- [ ] `docs/submission_report.md`
- [ ] `docs/presentation.md`
- [ ] `docs/demo_script.md`
- [ ] `docs/viva_questions.md`
- [ ] `docs/production_readiness.md`
- [ ] Include selected screenshots from `frontend/test-results/screenshots/`.
- [ ] Include architecture, ER, use-case, and DFD diagrams.

## Verification evidence

- [ ] Backend pytest: 62 passed at latest verified baseline.
- [ ] Playwright: 8 passed at latest verified baseline.
- [ ] Ruff passed.
- [ ] Frontend lint passed.
- [ ] Production build passed.
- [ ] npm audit reported zero vulnerabilities.
- [ ] Production database remains unchanged.

## Deployment hold points

- [ ] Provision Redis.
- [ ] Configure HTTPS and reverse proxy.
- [ ] Verify MySQL backup restore.
- [ ] Review and apply Alembic migrations only in staging first.
- [ ] Provision administrator through environment variables.
- [ ] Schedule JWT revocation cleanup.
- [ ] Configure monitoring and alerting.
- [ ] Obtain explicit deployment approval.
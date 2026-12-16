# Project working agreements

## Incremental development

- Discuss and obtain approval for each new implementation separately. Complete the authorized task and stop; do not add future features or make unrelated architecture decisions.
- Keep the Android/iOS-only Expo application simple, maintainable, reliable, secure, accessible, modular, extensible, testable, and lightweight.
- Keep animations quick, responsive, and as smooth as possible. Use short, purposeful transitions, avoid delays and unnecessary animation work, and respect system reduced-motion preferences.
- Use pnpm consistently and retain one pnpm lockfile. Prefer stable, officially compatible dependencies; avoid unnecessary packages, abstractions, configuration files, and refactoring.
- Preserve Expo and Router framework requirements. Do not manually modify generated native projects, force dependency resolutions, bypass peer validation, or suppress TypeScript/ESLint errors to pass checks.
- The user temporarily approved ESLint 9.39.5 while the existing Expo lint stack excludes ESLint 10. Retain the latest compatible 9.x patch and revisit the exception when official stable ESLint 10 support arrives. See README.md.
- App identities for development, preview, and production, environment validation, shared local/cloud EAS profiles, and standardized build scripts with unique local artifact paths are implemented. Preserve both build locations. See README.md.
- EAS project creation/linking and real project metadata, signing credentials, remote environment/channel setup, and initial remote native version counters remain pending and require separate approval.
- Native toolchain readiness, actual local/cloud builds, signing, and device execution remain unverified. Do not initiate builds without explicit instruction.
- OTA updates are not configured; update channels named in build profiles do not establish OTA support. OTA setup remains deferred to a separately approved task.

## Token efficiency and scope

- Read only relevant files and applicable instructions. Use targeted searches with limited output; exclude dependencies, generated files, build artifacts, and lockfile contents unless needed.
- Avoid rescanning the repository, rereading unchanged files, unnecessary external research, temporary demo apps, boilerplate, and excessive documentation.
- Make focused, minimal changes within the approved scope. Do not spawn subagents unless explicitly authorized.
- Keep communication concise and actionable. Summarize changes and relevant errors instead of printing full files, extensive logs, or repeated requirements.

## Lightweight verification

- Choose checks relevant to the change: TypeScript, ESLint, formatting, Expo Doctor and dependency compatibility when relevant, and targeted existing unit tests for affected business logic.
- Documentation-only changes normally need only targeted formatting verification. Do not rerun previously successful checks unless changes affect their results.
- Do not perform manual testing, browser automation, screenshot/visual inspection, emulator/simulator/device testing, end-to-end or full integration suites, benchmarks, native builds, EAS builds, full bundling/exports, repeated server startup, or other expensive validation unless explicitly requested.
- If extra verification is necessary, explain why and identify what remains unverified. Distinguish bundling from actual native execution and never claim unexecuted tests passed.
- End with a short summary of changes, verification, blockers, and important unverified behavior. Stop once the authorized task is complete.

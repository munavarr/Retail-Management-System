# Retail Management System

Minimal Android and iOS application for small local retail shops. Initialization contains one screen displaying “Retail Management System”; business features are intentionally deferred.

## Requirements and commands

Use Node.js **26.x** (tested with **26.5.0**, pinned in `.nvmrc`) and **pnpm 12.11.2** (pinned in `package.json`). Git is required for source control. Use pnpm for every project command and retain only `pnpm-lock.yaml`.

```sh
pnpm install --frozen-lockfile
pnpm start --go
pnpm android
pnpm ios
```

`start` opens the Expo development server; `android` and `ios` start it and request the respective platform. With `expo-dev-client` installed, Expo targets an installed development build by default. Use `pnpm start --go` to target Expo Go for SDK 59 explicitly. These commands do not create native projects or perform EAS builds.

```sh
pnpm typecheck
pnpm lint
pnpm lint:fix
pnpm format
pnpm format:check
pnpm validate
pnpm deps:check
pnpm doctor:expo
```

`validate` runs TypeScript, ESLint, and formatting checks. `deps:check` checks Expo SDK dependency compatibility. `doctor:expo` runs pinned Expo Doctor 1.21.9 (plain `pnpm doctor` is pnpm's own diagnostic). Bundling checks and native application testing are separate from these commands.

## Dependencies

| Dependency                               | Version                             | Purpose                                                              |
| ---------------------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| Expo                                     | 59.0.1                              | SDK, Metro integration, development tools, and native module support |
| React / React Native                     | 19.3.0 / 0.89.0                     | UI and native application runtime                                    |
| Expo Router                              | 59.0.1                              | File-based navigation from `src/app`                                 |
| Expo Dev Client                          | ~59.0.1                             | Native development client for development and simulator builds       |
| Expo Constants / Linking / Status Bar    | SDK-compatible versions in lockfile | Framework metadata, route links, and system status bar               |
| React Native Safe Area Context / Screens | SDK-compatible versions in lockfile | Safe-area spacing and native screen integration                      |
| TypeScript / React types                 | ~6.0.3 / matching React version     | Static checking and component types                                  |
| ESLint / eslint-config-expo              | 9.39.5 / 59.0.0                     | Expo-compatible lint rules                                           |
| Prettier / eslint-config-prettier        | 3.10.2 / 10.2.0                     | Formatting and avoiding conflicting lint rules                       |

SDK 59.0.1 was selected explicitly for compatibility with Expo Go for SDK 59. On 14 December 2026, npm publishes this version under `next`, while `latest` remains SDK 58.1.3.

The lockfile records exact installed versions. Keep Expo and Router framework dependencies, including their transitive web internals, even though this application has no web target or web-specific application dependencies. No database, authentication, state library, cloud service, or custom design system is installed.

## Structure and configuration

```text
src/app/
  _layout.tsx          # Root Router layout
  index.tsx            # Single placeholder screen
app.config.ts          # Validated Android/iOS identity and environment
eas.json               # Shared local/cloud build profiles
scripts/build.mjs      # Build invocation and unique local artifact paths
.env.example           # Safe optional local environment template
tsconfig.json          # Strict TypeScript and @/* → src/*
eslint.config.js       # Expo lint rules and Prettier compatibility
package.json           # Dependencies, scripts, and formatting settings
pnpm-workspace.yaml    # pnpm installation settings
pnpm-lock.yaml         # Single dependency lockfile
.nvmrc
.gitignore
.prettierignore
LICENSE
README.md
```

`app.config.ts` limits platforms to Android and iOS. SDK 59 requires React Native's New Architecture, so no redundant architecture flag is set. Remote EAS project metadata remains deferred.

TypeScript extends Expo's configuration with `strict`, `noUncheckedIndexedAccess`, and `noImplicitOverride`; `@/*` resolves to `src/*`. Expo defaults handle Babel and Metro without custom configuration files. pnpm uses Expo's template-compatible hoisted installation layout and enforces strict peer compatibility. Five targeted overrides align auto-installed framework peers with React/React Native and Expo SDK 59; these include React DOM and animation packages required transitively by Router. Revisit these pins when upgrading the SDK.

Temporary ESLint exception approved on 14 December 2026: retain ESLint 9.39.5, the latest compatible 9.x patch verified in the registry. Rechecked during the SDK 59 upgrade: eslint-config-expo 59.0.0 requires ESLint `>=8.10 <10`, so the exception remains necessary. ESLint 9 is marked unsupported upstream; this is an explicitly approved temporary exception. Revisit it when the existing Expo lint stack officially supports stable ESLint 10, and recheck compatibility during lint dependency or Expo SDK upgrades. Keep strict peer validation enabled; do not force resolutions, suppress errors, or introduce another lint framework to migrate.

The screen uses React Native `StyleSheet` and `SafeAreaView` from `react-native-safe-area-context`; Expo Router provides the safe-area context. Text respects system font scaling. No extra providers or component abstractions are needed yet.

Template demo screens, components, hooks, themes, sample assets, CSS, reset script, editor settings, and unused web/animation demo dependencies were removed. The upstream license is retained.

## Build portability

The same `eas.json` profiles support local and cloud builds. All commands below are individual package scripts; only local commands pass `--local`.

| Local command                       | Cloud command                       | Profile and purpose                                          |
| ----------------------------------- | ----------------------------------- | ------------------------------------------------------------ |
| `pnpm build:android:dev:local`      | `pnpm build:android:dev:cloud`      | `development`: development client APK                        |
| `pnpm build:android:preview:local`  | `pnpm build:android:preview:cloud`  | `preview`: standalone internal APK                           |
| `pnpm build:android:prod:local`     | `pnpm build:android:prod:cloud`     | `production`: Play Store AAB                                 |
| `pnpm build:android:prod-apk:local` | `pnpm build:android:prod-apk:cloud` | `prod-apk`: production release APK for internal installation |
| `pnpm build:ios:dev:local`          | `pnpm build:ios:dev:cloud`          | `development`: development client device IPA                 |
| `pnpm build:ios:preview:local`      | `pnpm build:ios:preview:cloud`      | `preview`: standalone internal device IPA                    |
| `pnpm build:ios:prod:local`         | `pnpm build:ios:prod:cloud`         | `production`: App Store IPA                                  |
| `pnpm build:ios:simulator:local`    | `pnpm build:ios:simulator:cloud`    | `simulator`: development client iOS Simulator archive        |

`base` shares tool versions, build images, and internal device defaults; the named profiles inherit these settings. `prod-apk` inherits production identity and versioning; `simulator` inherits development identity. Cloud images use `latest`, also supporting future manual GitHub builds. Local builds use installed tooling rather than the cloud `node`, `pnpm`, or image settings.

EAS CLI **28.x, at least 28.2.0**, is required on `PATH` and enforced by `eas.json`; the existing global 28.2.0 installation meets this range. Keep the CLI outside the application dependency tree because its current TypeScript 5 peer requirement conflicts with this project's TypeScript 6. Strict peer validation remains enabled, and the only added application dependency is Expo's SDK-compatible development client.

### Environments and identity

| Environment / channel | Application name                   | Android package / iOS bundle identifier | Scheme                |
| --------------------- | ---------------------------------- | --------------------------------------- | --------------------- |
| `development`         | Retail Management System (Dev)     | `com.mnvrk.retail.dev`                  | `mnvrkretail-dev`     |
| `preview`             | Retail Management System (Preview) | `com.mnvrk.retail.preview`              | `mnvrkretail-preview` |
| `production`          | Retail Management System           | `com.mnvrk.retail`                      | `mnvrkretail`         |

The three identities can be installed together. The slug is `retail-management-system` and the user-facing version is `1.0.0` for every environment. Development clients use the explicit variant scheme without a shared generated launcher scheme.

Each profile selects the matching EAS `environment`, `channel`, `APP_VARIANT`, and `EXPO_PUBLIC_APP_ENV`. These selectors are non-secret values committed in `eas.json`; no remote environment variables or channels are created here. Channels reserve names for future EAS Update work; OTA updates, runtime versions, update URLs, and `expo-updates` are not configured.

For local development, no environment file is required: configuration defaults to `development`. Optionally copy `.env.example` to `.env.local`. Accepted values are exactly `development`, `preview`, and `production`; either selector can choose the environment alone, and both must match when supplied. Empty, invalid, and conflicting values fail config resolution. Public config exposes only the resolved label as `extra.appEnv`.

```sh
APP_VARIANT=preview EXPO_PUBLIC_APP_ENV=preview pnpm start
```

Never put secrets in `EXPO_PUBLIC_*`, which are embedded in the application, or in public app config/`extra`. Keep sensitive values in ignored local environment files or the appropriate EAS secret storage after remote setup. Local builds need secrets supplied locally; EAS secret-visibility values are unavailable to local builds. Environment files are ignored except for the safe `.env.example`.

EAS manages native Android `versionCode` and iOS `buildNumber` remotely. `production` and `prod-apk` auto-increment these native versions; development, preview, and simulator do not. No local native version numbers are maintained. Change the user-facing `version` in `app.config.ts` deliberately for a release; remote counters require future EAS project setup.

### Working directory and artifacts

Run commands from the project directory, including uncommitted working-directory changes that are not ignored:

```sh
cd "/Users/munavark/Documents/Retail Management System"
pnpm install --frozen-lockfile
# Once the prerequisites below are completed, choose a build command above.
```

The launcher passes argument arrays without shell interpolation, so the project path can contain spaces. Every local invocation reserves a new timestamped, randomly suffixed directory under `artifacts/android/<environment>/` or `artifacts/ios/<environment>/`. Outputs are APK, AAB, IPA, or simulator `.tar.gz` archives as appropriate. A fresh directory prevents accidental overwrites, including concurrent invocations; failed builds may leave an empty directory. Cloud artifacts remain on EAS.

Artifacts, native generated projects, credentials, and sensitive environment files are excluded by `.gitignore`. EAS uses this same ignore file for uploads because there is no overriding `.easignore`. Keep the source and shared build configuration in one repository.

### Prerequisites and manual GitHub builds

Before any build, make a compatible EAS CLI available on `PATH`. An authorized maintainer must then sign in to Expo and create/link the real EAS project, adding its actual metadata to dynamic config. No project ID or owner is invented here, and no remote project has been created or linked. Remote environment configuration must keep the two selectors consistent with these profiles. Initial native version counters and valid signing credentials must also be established under separate authorization.

Android requires a valid signing keystore for each application identity and the appropriate Play App Signing/upload-key setup for store releases. iOS device builds need Apple Developer Program access, certificates, and provisioning profiles matching each bundle ID; internal distribution requires registered devices/ad hoc provisioning. App Store builds require store distribution credentials. Simulator builds do not need device signing. Credentials use EAS's default remote source; none have been generated or changed.

Local Android builds need a supported macOS/Linux host, compatible JDK, Android SDK/build tools, and environment paths. Local iOS builds need macOS, compatible Xcode, command-line tools, and CocoaPods. Use the Node/pnpm versions listed above; a local build still needs Expo authentication and network access for EAS metadata/managed credentials. See [local build requirements and limitations](https://docs.expo.dev/build-reference/local-builds/) and [app version management](https://docs.expo.dev/build-reference/app-versions/).

Manual GitHub builds use committed source, unlike CLI working-directory builds. After separately authorized EAS/GitHub linking and a successful CLI build for each platform, commit and push the intended source yourself. On the Expo project's build page, choose **Build from GitHub**, select a branch/commit/tag, platform, and one of the shared profiles. No GitHub workflow, push trigger, PR-label automation, or automatic CI/CD is configured. See [manual builds from GitHub](https://docs.expo.dev/build/building-from-github/).

## Environment inspection

Inspected tooling: Node 26.5.0, pnpm 12.11.2, Git 2.54.0, Xcode 27.2 with iOS SDK 27.2, Android adb 37.0.3, and JDK 17.0.21.1. Android build tools 36 and 37 are present.

Native prerequisites still need attention: CocoaPods and the Android emulator were not found. The installed Android platform is `android-37.1`; the documented SDK 59 compile platform is API 37, so native build readiness remains unverified. Simulator services were inaccessible inside the execution sandbox; this does not establish whether simulator runtimes are installed. No native build readiness is implied by JavaScript checks.

## SDK 59 upgrade verification

On 14 December 2026, the SDK 59.0.1 upgrade passed strict pnpm installation, TypeScript, ESLint, Prettier, Expo dependency compatibility, and all 20 Expo Doctor checks. Expo Go device execution, JavaScript bundling, and native/EAS builds were not performed for this upgrade.

## Prior initialization verification (SDK 58)

- TypeScript, ESLint, Prettier, Expo dependency compatibility, and strict pnpm peer checks passed.
- Expo Doctor passed all 20 checks.
- Android and iOS JavaScript bundling passed in one temporary export, without Hermes bytecode compilation. No export output is stored in the project.
- The Expo development server started; its local Metro status endpoint returned `packager-status:running`. The server was then stopped.
- No native builds, emulator/simulator/device runtime tests, or EAS builds were performed. Actual local/cloud builds and native signing remain unverified.
- The ESLint 9 support exception above is temporarily approved; migration awaits official ESLint 10 compatibility in the existing Expo lint stack.

Official references: [Expo SDK compatibility](https://docs.expo.dev/versions/v59.0.0/), [Expo SDK upgrade guide](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/), [Expo Router installation](https://docs.expo.dev/router/installation/), [safe-area handling](https://docs.expo.dev/versions/v59.0.0/sdk/safe-area-context/), and [pnpm support](https://docs.expo.dev/more/create-expo/#pnpm).
# Retail-Management-System

# Retail Management System

Minimal Android and iOS application for small local retail shops. Inventory supports creating products and saving opening stock locally. Sales records completed sales and deducts stock from the selected full items or individual cut pieces on this device.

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
pnpm test:products
pnpm test:sales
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
| Expo System UI                           | ~59.0.0                             | Native automatic appearance support on Android                       |
| Expo Font / Splash Screen                | ~59.0.0                             | Local font loading and startup splash visibility                     |
| Expo SQLite                              | ~59.0.1                             | Local products, sales, and atomic stock transactions                 |
| React Native Safe Area Context / Screens | SDK-compatible versions in lockfile | Safe-area spacing and native screen integration                      |
| Lucide React Native                      | ^1.91.0                             | Individually imported SVG icons                                      |
| React Native SVG                         | 15.16.1                             | Expo-selected native SVG support, included in Expo Go                |
| TypeScript / React types                 | ~6.0.3 / matching React version     | Static checking and component types                                  |
| ESLint / eslint-config-expo              | 9.39.5 / 59.0.0                     | Expo-compatible lint rules                                           |
| Prettier / eslint-config-prettier        | 3.10.2 / 10.2.0                     | Formatting and avoiding conflicting lint rules                       |

SDK 59.0.1 was selected explicitly for compatibility with Expo Go for SDK 59. On 14 December 2026, npm publishes this version under `next`, while `latest` remains SDK 58.1.3.

The lockfile records exact installed versions. Keep Expo and Router framework dependencies, including their transitive web internals, even though this application has no web target or web-specific application dependencies. Expo SQLite is the local database; no authentication, state library, cloud service, or third-party UI framework is installed. The small shared UI components use React Native `StyleSheet`.

## Structure and configuration

```text
assets/fonts/          # Inter SemiBold/Bold TTF files and their license
src/
  app/
    _layout.tsx        # Font/splash gate, status bar, motion policy, and Router stack
    add-product.tsx    # Product creation, units, prices, and opening stock form
    add-sale.tsx       # Product search, source selection, editable cart, and saving
    (tabs)/
      _layout.tsx      # Home → Inventory → Sales → More
      index.tsx        # Home actions, saved stock summary, and product preview
      inventory.tsx    # Searchable saved products and Add Product entry
      sales.tsx        # Completed sales and Add Sale entry
      more.tsx         # App metadata and system appearance
  components/
    ui/                # Shared controls, screen layout, and empty states
    product-row.tsx     # Shared saved product presentation
  products/            # Unit catalog, exact decimals, validation, and SQLite storage
  sales/               # Source availability, cart validation, and sale persistence
  theme/
    colors.ts          # Shared light/dark color tokens
    layout.ts          # Spacing, contextual radii, icons, and interaction metrics
    typography.ts      # Semantic text styles, local fonts, and system fallback
    use-theme.ts       # Automatic device appearance hook
app.config.ts          # Validated Android/iOS identity and environment
eas.json               # Shared local/cloud build profiles
scripts/build.mjs      # Build invocation and unique local artifact paths
tests/products.test.mjs # Targeted product validation and SQLite transaction tests
tests/sales.test.mjs    # Sales, stock sources, migration, and transaction rollback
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

Screens use React Native `StyleSheet` and `SafeAreaView` from `react-native-safe-area-context`; Expo Router provides the safe-area context. Screens handle the top and side insets, and the non-floating tab bar handles the bottom inset. Text respects system font scaling. A shared motion provider reads the system Reduce Motion setting once and follows live changes.

`src/theme/colors.ts` defines matching, readonly light/dark color tokens. `useTheme()` uses React Native's `useColorScheme()` to select stable theme objects, falling back to light when appearance is unavailable. All screens, controls, tabs, and the status bar follow device appearance without a provider or stored preference. `onAccent` supplies contrasting text on the existing red accent in each appearance; the previous colors remain unchanged.

`app.config.ts` sets `userInterfaceStyle: 'automatic'` for Android and iOS. The SDK-compatible `expo-system-ui` package enables Android native appearance support, and Expo applies its config plugin automatically. Configuration introspection confirms automatic appearance on both platforms and Android `uiMode` change handling. Appearance changes on devices remain unverified.

Template demo screens, components, hooks, themes, sample assets, CSS, reset script, editor settings, and unused web/animation demo dependencies were removed. The upstream license is retained.

## Typography

`src/theme/typography.ts` defines color-independent, type-safe text styles: `screenHeading`, `sectionHeading`, `dashboardStatistic`, `body`, `productName`, `input`, `button`, `label`, `supportingText`, `amount`, and `skuBarcode`. Sizes and line heights live only in that module. Screen and section headings use their corresponding styles and accessibility heading roles.

Call `getTypography()` inside a screen's render, after the root font-loading gate. It returns one of two `StyleSheet` sets created once at module initialization; it does not create styles or subscribe to state. Keep layout and colors separate:

```tsx
const typography = getTypography(); // import from '@/theme/typography'

<Text style={[typography.amount, { color: theme.colors.textPrimary }]}>
  {formattedAmount}
</Text>;
```

Only the original static `Inter-SemiBold.ttf` (600) and `Inter-Bold.ttf` (700) from [Inter 4.1](https://github.com/rsms/inter/releases/tag/v4.1), `extras/ttf`, are included: 840,172 bytes combined. These TTF files are smaller than this release's OTF equivalents. Their SIL Open Font License is retained in `assets/fonts/LICENSE.txt`. Each alias selects its actual weight; avoid overriding Inter tokens with unbundled weights. No Google Fonts package or remote font URLs are used.

The root layout uses `expo-font`'s `useFonts` once, with static local asset references. [Expo's runtime loading approach](https://docs.expo.dev/develop/user-interface/fonts/#with-usefonts-hook) supports Expo Go and future native builds; native embedding through the config plugin requires a new build and cannot configure Expo Go. Locally required fonts are bundled for offline use in installed builds. Expo Go obtains development assets from Metro.

`expo-splash-screen` keeps the initial screen covered until loading succeeds or fails, with a three-second maximum font wait and no minimum delay. Its config plugin is registered with default options for native splash integration in future builds; font embedding is not configured. Errors or a timeout allow the app to continue with explicit native system typography. A late successful load can select Inter on a subsequent render. Font and splash-retention failures are logged. No additional provider or typography hook is needed.

System roles use `System` on iOS and `sans-serif` on Android. SKU/barcode text uses native `Menlo` on iOS and `monospace` on Android. `amount` and `dashboardStatistic` request tabular numerals; both Inter assets contain that feature. Native font scaling and Android font padding remain enabled, with no scaling caps, fixed text heights, or line limits. Controls and product rows grow and wrap; tab labels are measured to grow the bar when they wrap. The recommended line heights may need adjustment after native rendering checks, particularly for inputs and large accessibility text. Typography rendering, startup transitions, and large-text behavior on Android/iOS remain unverified.

## Application UI

`src/theme/layout.ts` centralizes readonly spacing (`4, 8, 12, 16, 24, 32, 48`), contextual radii (badge `4`, button/input `6`, card `8`, modal `12`), icon sizes/stroke, and interaction metrics. There are no modals yet. Borders provide separation; no component needs elevation or a shadow at this stage.

Reusable components currently used by the screens are `Button`, `Input` (through `SearchBar`), `SearchBar`, `Card`, `Divider`, `IconButton`, `ScreenHeader`, `ScreenContainer`, and `EmptyState`. Buttons support disabled/loading states, inputs support focus/editability, and interactive controls have at least 48 × 48 logical-unit targets. Icon-only actions have labels; decorative icons are hidden from accessibility. Search inputs expose a search role, clear action, and keyboard submit handling. Lists allow handled taps while the keyboard is visible, dismiss it on drag, and request automatic iOS keyboard insets.

The existing root layout retains font loading, splash handling, and system status-bar responsibilities. [Expo Router JavaScript tabs](https://docs.expo.dev/router/advanced/tabs/) live in `(tabs)` with no duplicate navigator headers: Home (`/`, House), Inventory (`/inventory`, Package), Sales (`/sales`, ShoppingCart), and More (`/more`, Ellipsis). A native stack keeps the tabs mounted when Add Product or Add Sale opens; closing a form returns to the previous screen, with Inventory and Sales fallbacks respectively for direct entry. Home is the default tab and Android back navigation from another tab returns to Home. Active tabs use the Swiss red accent and a neutral background.

`src/theme/motion.tsx` centralizes the system motion preference and short durations. Shared buttons, icon buttons, tab buttons, and selectors use native-driver press feedback (80 ms in, 120 ms out). Input focus outlines fade over 120 ms. Dropdowns, conditional form fields, cut pieces, cart changes, search clearing, and inventory load/error changes use 160 ms layout transitions. Tabs cross-fade over 160 ms; the native stack fades when opening/closing Add Product or Add Sale (160 ms on iOS; Android uses the native fade duration). Actions, typing, calculations, and filtering remain immediate. Reduce Motion disables these animations and stops running control animations; feedback stays visible without movement. No animation packages were added. Native navigation, animation smoothness, rapid interactions, and live Reduce Motion behavior require Android/iOS device testing.

- **Home:** New Sale and View Inventory navigation, a summary derived from saved stock, and up to four saved product previews. Loading and errors do not display fabricated counts.
- **Inventory:** A `FlatList` displays only locally saved products. Add Product opens the creation form. Search matches names or SKUs, ignores case and surrounding whitespace, and displays empty results. Saved stock and prices use exact decimal text.
- **Sales:** Completed local sales show customer and payment details when recorded. Add Sale contains exactly six sections in one vertical form: optional Customer Name, horizontal Products cards, Sale Items, Payment Method (Cash/UPI/Card), Summary, and Save Sale. Products rank by distinct completed sales containing them, with name ties and unsold products last. Item entry uses the existing sheet. Success returns to Sales and highlights the saved sale.
- **More:** Reads the current application name/version from Expo config and shows system-controlled appearance. It contains no placeholder settings or manual theme switch.

`src/products/use-local-products.ts` loads the local catalog on screen focus, preserves loading/error feedback, and ignores responses after a screen loses focus. Automatic refreshes avoid layout animations during navigation; explicit retries retain them. Sales and Add Sale also reload on focus. A new installation has no product records or sample data. Data stays on this device; there is no backend or synchronization.

## Local product creation

Products require a name, category, primary unit, and primary purchase/selling prices. Categories can be selected or typed; custom categories persist with the product. Brand and description are optional. SQLite generates internal IDs. `productFeatureFlags` in `src/products/catalog.ts` defaults both SKU and barcode inputs to off; nullable, unique storage remains available internally. SKUs are trimmed and uppercased; barcodes preserve leading zeroes.

The predefined unit catalog distinguishes countable units from measurable units. Opening stock defaults to zero; countable quantities use whole numbers and measurable inputs allow up to six decimal places. Rupee prices allow two decimal places and are stored as integer paise text. Quantities are stored as canonical decimal text; `BigInt` arithmetic preserves exact addition and multiplication, including unit conversions with more than six decimal places in their results. Numeric input accepts a dot or comma as the decimal separator, without grouping separators.

An optional secondary unit has a positive quantity per complete primary item and an independent selling price. Length units suggest separate-piece tracking; other units suggest combined tracking for loose stock. The shopkeeper can override either suggestion. Separate tracking allows optional opening cut pieces in the measurable secondary unit (or primary unit when there is no secondary unit). Each piece must be positive and, when a complete-item conversion is present, smaller than that item. Each entry gets its own ID, including identical lengths. Cut quantities are additional to the complete opening stock.

`retail-products.db` stores the category, product, opening/current balances, pieces, and opening movements in one transaction. Zero stock creates zero balances without a movement. With a secondary unit and separate tracking, the primary balance records complete stock and the secondary balance includes its converted quantity plus cuts; these describe the same stock. Each cut has a linked opening movement. All product and sales access uses the same private, serialized connection so reads cannot enter another save's transaction and foreign keys remain enabled. Schema initialization and migration are atomic. Version 2 copies existing opening balances into current stock balances and retains all opening data, piece IDs, and movements. Piece records retain their initial quantity and a separate remaining quantity; exhausted pieces remain in history and are excluded from available stock.

`pnpm test:products` uses Node 26's built-in SQLite and test runner against the production validation and SQL, replacing only Expo's native bridge. It covers zero and decimal stock, equal-length pieces, exact conversions, identifier uniqueness, category reuse, validation, and full rollback after a late movement failure. The Expo native bridge, Android/iOS persistence across restarts, navigation, keyboards, accessibility, and form rendering still require device testing. No native builds or bundling are part of these checks. SQLite follows the [Expo SDK 59 SQLite API](https://docs.expo.dev/versions/v59.0.0/sdk/sqlite/); the installed SDK's bundled module map selects `~59.0.1`.

## Local sales

Product cards show configured prices and units, complete availability, conversion per complete item, and loose availability after cart reservations. Each card opens item entry through Add. Customer name may be blank; payment method is required. Version 3 adds nullable customer/payment columns to preserve historical sales; new saves validate payment before the atomic sale/stock transaction. Save failures retain all form entries.

Complete-stock lines use the primary selling price; quantity lines use the saved secondary price when configured, including manual overrides. Countable units require whole quantities, measurable units allow six decimal places, and each line rounds to paise before totals are added with exact integer arithmetic.

Single products use a whole-number Stock input; directly measured products use one Quantity input in their configured unit. Products with a secondary unit show Stock and Quantity inputs. A positive amount disables the other input; clearing it re-enables both. Validation rejects two positive amounts. Separate lines may sell complete stock and quantity for the same product.

Checkout sections use consistent cards, labelled amounts and prices, a visible payment selection, and a customer/payment summary. Quantity-only products open a Quantity input; paired products with no complete stock available also open quantity entry directly. Added cards and picker sources are marked. The same product, sale type, and source can appear only once per sale; editing changes that line, and removing it makes the option available again. Complete stock plus quantity and different cut pieces remain separate valid choices. Duplicate selection checks also run inside the save transaction. Existing sale history is preserved.

For separate tracking, quantity sales require an explicit full-item or individual cut-piece source. Equal-length pieces have distinct choices. Piece-size search accepts decimals independently of the sale quantity and shows exact matches first, then shorter pieces in descending order. Longer pieces are excluded from that search; the full-item choice remains available. The requested cut must fit the selected source. A full-source line reserves one complete item and creates its own remaining cut piece when saved; that remainder becomes selectable in a subsequent sale. Existing pieces are reduced directly; a zero remaining quantity marks a consumed piece without deleting its record.

Combined tracking uses existing loose stock first, then opens only the complete items needed and retains unused quantity in the loose balance. For example, 14.5 kg from twenty 10 kg bags leaves eighteen bags and 5.5 kg loose; at ₹12.50/kg the line total is ₹181.25. Corrected loose quantities are preserved rather than converted into extra complete stock. Cart additions and edits reserve stock used by every other line. Saving reads current product sizes and balances again and commits the sale, payment, price snapshots, line items, movements, balances, and piece changes in one transaction. A failed save retains the form.

Schema version 4 adds the full-item size snapshot to sale items and before/after quantities to stock movements. Piece deductions and new remainders link to their sale item; pooled openings record the complete-item deduction, loose-stock conversion, and sale deduction. Migration preserves existing records and leaves unknown historical lengths unset. The current checkout contains the movement ledger but no Stock History screen or stock-correction UI; sale history data is linked in that ledger. Inventory Product List price visibility is preserved.

`pnpm test:sales` covers both 19 × 10 m pipe examples with 4 m and 7 m cuts: selling 3 m from the 4 m piece leaves 19 full pipes and a 1 m piece; choosing full stock leaves 18 full pipes and a new, distinct 7 m piece. It also covers single-unit and mixed sales, Stock/Quantity exclusivity, decimal piece search, equal pieces, pooled bag sales, corrected balances and sizes, total/availability changes after editing or removing lines, source overselling, stale carts, exact consumption and history lengths, saved prices, distinct-sale ranking, blank customers, migrations, and rollback after late failures. These checks use the same SQLite bridge adapter as product tests. Android/iOS rendering, navigation, keyboard behavior, native persistence, and accessibility remain unverified; no app execution, bundling, or native builds were performed for this change.

Only the approved icon packages were added. [Lucide's React Native package](https://lucide.dev/guide/react-native/getting-started) uses the [Expo-compatible SVG runtime](https://docs.expo.dev/versions/v59.0.0/sdk/svg/). Runtime icons use the installed package's public `lucide-react-native/icons/<name>` exports; importing from its main entry point also bundled unused icons in this Metro setup. Type-only imports still use the main entry point. Expo's installer selected `react-native-svg` 15.16.1; strict pnpm peer validation remains enabled. Build identities, environments, signing, EAS configuration, and OTA deferral are unchanged.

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

## Earlier UI verification

On 14 December 2026:

- `pnpm validate` passed TypeScript, ESLint (zero warnings), and formatting checks.
- `pnpm deps:check` passed; Expo Doctor (`pnpm doctor:expo`) passed all 20 checks. Installation retained strict peer validation.
- Android and iOS JavaScript bundling passed together using `pnpm exec expo export --platform all --no-bytecode --max-workers 2` with a temporary output directory. The final bundles use individual Lucide exports; sampled unused icon exports are absent. Temporary export output was removed.

These checks do not execute the native application or compile Hermes bytecode. Physical Android/iOS verification is still needed for navigation/back behavior, search and selection with the keyboard open, safe areas/system bars, light/dark changes, large system text and wrapping tab labels, screen-reader focus/announcements, and font/splash behavior. No native/EAS builds, emulator/simulator/device tests, commits, or pushes were performed for this implementation. Signing and local/cloud build readiness remain deferred as described above.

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

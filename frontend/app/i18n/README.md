# Wave Terminal i18n

Lightweight, dependency-free internationalization for the Wave renderer **and** the Electron
main process.

## Supported locales

| Code    | Language              | Notes                                    |
| ------- | --------------------- | ---------------------------------------- |
| `en-US` | English (US)          | Source of truth for every key            |
| `zh-CN` | 简体中文              |                                          |
| `zh-TW` | 繁體中文              | Falls back to `zh-CN` before English     |
| `ja-JP` | 日本語                |                                          |
| `ko-KR` | 한국어                |                                          |

The user preference is stored in `settings.json` as `app:language`:

```jsonc
{
    "app:language": "system" // or "en-US" | "zh-CN" | "zh-TW" | "ja-JP" | "ko-KR"
}
```

`"system"` (the default) resolves through `navigator.languages` / `navigator.language`, so the
UI follows the OS language until the user picks one explicitly.

## Usage

### React components

```tsx
import { useI18n } from "@/app/i18n/i18n";

function SaveButton() {
    const { t } = useI18n();
    return <button>{t("common.save")}</button>;
}
```

`useI18n()` subscribes the component to language changes and returns:

| Member                                      | Purpose                                   |
| ------------------------------------------- | ----------------------------------------- |
| `t(key, params?)`                           | translate a message                       |
| `tp(key, count, params?)`                   | translate a pluralized message            |
| `tn`, `tPercent`, `tDate`, `tDateTime`, `tRelativeTime`, `tList` | `Intl`-backed formatters |
| `locale`                                    | active locale                             |
| `languages`                                 | locales for a language picker             |
| `setLanguage(language)`                     | persist `app:language`                    |

### Non-React code (context-menu builders, models, Electron main)

```ts
import { t } from "@/app/i18n/i18n-store";

const menu: ContextMenuItem[] = [{ label: t("tab.menu.closeTab"), click: close }];
```

These call sites run on demand, so they always pick up the current language. The store is kept
in sync by `I18nProvider` (renderer) and by `makeFullAppMenu` (main process).

### Pure translation (tests, scripts)

```ts
import { translate, translatePlural } from "@/app/i18n/core";

translate("ja-JP", "common.save"); // 保存
translatePlural("en-US", "common.itemCount", 3); // "3 items"
```

## Coverage

The catalog holds 343 keys per locale (5 locales, always in sync — enforced by tests). Covered
surfaces: native app menu, tab bar / workspace switching, all context menus (tab, block, terminal,
AI panel, file browser, process viewer, web view), connection status and typeahead, terminal
status, settings/config view (including the config file list), secrets, about/update dialogs,
the whole Wave AI panel (welcome, BYOK setup, mode menus, tool approval, feedback buttons) and the
default sidebar widget labels.

Intentionally **not** localized: release-notes / onboarding changelog text, technical tokens
(`PID`, `CPU%`, `NT`, `SIGTERM`, `wsl://`, `Git Bash`), values that come from the remote
machine (process states such as `sleeping`), and anything a user renamed in their own config.

## Adding a message

1. Add the key to `locales/en-US.ts`. This extends the `MessageKey` union, so every `t("...")`
   call site is type-checked.
2. Run `npm test`. `locales/locales.test.ts` fails and lists every locale that is still missing
   the key, has an empty value, or lost a `{placeholder}`.
3. Translate the key in `locales/zh-CN.ts`, `zh-TW.ts`, `ja-JP.ts`, `ko-KR.ts`.

Other locales are typed as `Record<MessageKey, string>`, so a missing translation is also a
compiler error, not a silent runtime fallback.

## Conventions

- Keys are `namespace.section.thing` (`tab.menu.closeTab`, `conn.status.reconnect`).
- Placeholders use single braces: `'Disconnected from "{name}"'`. Unknown or `null` parameters
  leave the placeholder visible instead of printing `null`.
- Plurals store one entry per CLDR category and are read with `tp()`:
  `"common.itemCount.one": "{count} item"`, `"common.itemCount.other": "{count} items"`.
- Brand names (`Wave Terminal`, `GitHub`, `wsh`) and technical tokens (`12px`, `4k`) are not
  translated.
- Numbers, dates and lists go through `Intl` (`tn`, `tDate`, `tList`) rather than string
  concatenation.

## Architecture

```
i18n/
  types.ts            Locale union, MessageKey (derived from en-US), LOCALE_FALLBACKS
  locales/            one catalog per locale + LOCALES metadata
  core.ts             pure functions: normalize/resolve, translate, plural, Intl formatters
  i18n-store.ts       process-wide current locale + t()/tp() for non-React call sites
  app-language.ts     jotai atoms for app:language + persistence through SetConfigCommand
  i18n.tsx            I18nProvider / LocaleSync / useI18n
```

`core.ts` and `i18n-store.ts` have no React, DOM or Electron dependency: the Electron main
process imports them directly to translate the native menu.

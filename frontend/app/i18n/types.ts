// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import type { enUS } from "./locales/en-US";

/**
 * All locale codes Wave ships with.
 *
 * This union is the single source of truth for the *type* level. The runtime list lives in
 * `./locales/index.ts` (LOCALES) and a unit test asserts the two stay in sync.
 */
export type Locale = "en-US" | "zh-CN" | "zh-TW" | "ja-JP" | "ko-KR";

/** Fallback locale used whenever a message cannot be resolved for the active locale. */
export const DEFAULT_LOCALE: Locale = "en-US";

/**
 * Special value of the `app:language` setting meaning "follow the operating system language".
 * Any other value must be a locale code from `Locale`.
 */
export const SYSTEM_LANGUAGE = "system";

/**
 * Every translatable message key, derived from the English catalog so that a typo in a key
 * becomes a TypeScript error instead of a silent "key not found" at runtime.
 */
export type MessageKey = keyof typeof enUS;

/** Values that can be interpolated into a message template (`{name}`). */
export type TranslationParamValue = string | number | boolean | bigint | null | undefined;

/** Named parameters for message interpolation. */
export type TranslationParams = Record<string, TranslationParamValue>;

/** Metadata about a supported locale, used by the language pickers. */
export type LocaleInfo = {
    /** BCP-47 style code, e.g. `zh-CN`. */
    code: Locale;
    /** Name of the language written in that language, e.g. `简体中文`. */
    nativeName: string;
    /** English name, used for search and for locales whose script the user may not read. */
    englishName: string;
    /** Text direction of the locale. */
    direction: "ltr" | "rtl";
};

/**
 * Fallback chain for each locale: the first entry is the locale itself, then progressively
 * more generic locales, ending with the default locale. `zh-TW` falls back to `zh-CN` before
 * English because a traditional Chinese user can read simplified Chinese much more easily
 * than English.
 */
export const LOCALE_FALLBACKS: Record<Locale, Locale[]> = {
    "en-US": ["en-US"],
    "zh-CN": ["zh-CN", "en-US"],
    "zh-TW": ["zh-TW", "zh-CN", "en-US"],
    "ja-JP": ["ja-JP", "en-US"],
    "ko-KR": ["ko-KR", "en-US"],
};

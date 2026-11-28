// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { LOCALES, MESSAGES } from "./locales";
import {
    DEFAULT_LOCALE,
    LOCALE_FALLBACKS,
    type Locale,
    type LocaleInfo,
    type MessageKey,
    type TranslationParams,
} from "./types";

/**
 * Framework-agnostic i18n core.
 *
 * Everything in this module is a pure function of its arguments (plus the static catalogs), so
 * it can be imported from the renderer, from the Electron main process and from unit tests
 * without any DOM or Electron dependency.
 */

const PLACEHOLDER_RE = /\{(\w+)\}/g;
const warnedMissingKeys = new Set<string>();

const LOCALE_BY_LOWERCASE_CODE = new Map<string, Locale>(LOCALES.map((info) => [info.code.toLowerCase(), info.code]));

/**
 * Mapping from CLDR/browser locale spellings onto the locales we actually ship.
 * Checked from most to least specific (`zh-hant-hk` before `zh`).
 */
const LOCALE_ALIASES: Record<string, Locale> = {
    // English
    en: "en-US",
    "en-us": "en-US",
    "en-gb": "en-US",
    "en-au": "en-US",
    "en-ca": "en-US",
    "en-nz": "en-US",
    // Simplified Chinese
    zh: "zh-CN",
    "zh-cn": "zh-CN",
    "zh-sg": "zh-CN",
    "zh-hans": "zh-CN",
    "zh-hans-cn": "zh-CN",
    "zh-hans-sg": "zh-CN",
    // Traditional Chinese
    "zh-tw": "zh-TW",
    "zh-hk": "zh-TW",
    "zh-mo": "zh-TW",
    "zh-hant": "zh-TW",
    "zh-hant-tw": "zh-TW",
    "zh-hant-hk": "zh-TW",
    // Japanese
    ja: "ja-JP",
    "ja-jp": "ja-JP",
    // Korean
    ko: "ko-KR",
    "ko-kr": "ko-KR",
};

function isDev(): boolean {
    try {
        return typeof process === "undefined" || process.env?.NODE_ENV !== "production";
    } catch {
        return false;
    }
}

function warnMissingKey(locale: Locale, key: string): void {
    if (!isDev()) {
        return;
    }
    const warnKey = `${locale}:${key}`;
    if (warnedMissingKeys.has(warnKey)) {
        return;
    }
    warnedMissingKeys.add(warnKey);
    console.warn(`[i18n] missing message "${key}" for locale "${locale}"`);
}

/** Clears the "already warned" memo (tests only). */
export function resetMissingKeyWarnings(): void {
    warnedMissingKeys.clear();
}

/** Returns true when `value` is one of the locales Wave ships. */
export function isLocale(value: unknown): value is Locale {
    return typeof value === "string" && LOCALE_BY_LOWERCASE_CODE.has(value.toLowerCase());
}

/**
 * Normalizes an arbitrary locale string (`zh_CN`, `zh-Hans-CN`, `EN-us`, …) to a supported
 * locale, or `null` when nothing sensible matches.
 */
export function normalizeLocale(raw: string | null | undefined): Locale | null {
    if (typeof raw !== "string") {
        return null;
    }
    const cleaned = raw.trim().replace(/_/g, "-");
    if (cleaned.length === 0) {
        return null;
    }
    const lower = cleaned.toLowerCase();
    const exact = LOCALE_BY_LOWERCASE_CODE.get(lower);
    if (exact != null) {
        return exact;
    }
    const parts = lower.split("-").filter((part) => part.length > 0);
    for (let take = parts.length; take > 0; take--) {
        const candidate = parts.slice(0, take).join("-");
        const alias = LOCALE_ALIASES[candidate];
        if (alias != null) {
            return alias;
        }
    }
    return null;
}

/**
 * Resolves an arbitrary locale string to a supported locale, falling back to `fallback`
 * (English by default) when the value is unknown or empty.
 */
export function resolveLocale(raw: string | null | undefined, fallback: Locale = DEFAULT_LOCALE): Locale {
    return normalizeLocale(raw) ?? fallback;
}

/**
 * Best-effort detection of the user's preferred locale from the browser/OS.
 * `navigator.languages` is consulted before `navigator.language` so that, e.g., a user with
 * `["zh-TW", "en-US"]` gets traditional Chinese.
 */
export function detectSystemLocale(): Locale {
    try {
        const nav = typeof navigator === "undefined" ? null : navigator;
        if (nav == null) {
            return DEFAULT_LOCALE;
        }
        const candidates: string[] = [];
        if (Array.isArray(nav.languages) && nav.languages.length > 0) {
            candidates.push(...nav.languages);
        }
        if (typeof nav.language === "string") {
            candidates.push(nav.language);
        }
        for (const candidate of candidates) {
            const locale = normalizeLocale(candidate);
            if (locale != null) {
                return locale;
            }
        }
    } catch {
        // ignore: fall through to the default locale
    }
    return DEFAULT_LOCALE;
}

/**
 * Resolves the `app:language` setting to a concrete locale.
 *
 * The setting may be `"system"` (or unset), in which case the OS/browser language is used.
 */
export function resolveAppLocale(raw: string | null | undefined, systemLocale?: Locale): Locale {
    return normalizeLocale(raw) ?? systemLocale ?? detectSystemLocale();
}

/** Metadata for a locale (`nativeName`, `englishName`, `direction`). */
export function getLocaleInfo(locale: Locale): LocaleInfo {
    return LOCALES.find((info) => info.code === locale) ?? LOCALES[0];
}

/** The native name of a locale, e.g. `简体中文`. */
export function getLocaleDisplayName(locale: Locale): string {
    return getLocaleInfo(locale).nativeName;
}

/** Text direction of a locale. */
export function getTextDirection(locale: Locale): "ltr" | "rtl" {
    return getLocaleInfo(locale).direction;
}

/** All supported locales, in menu order. */
export function listLocales(): readonly LocaleInfo[] {
    return LOCALES;
}

/**
 * The locale resolution chain for `locale`: the locale itself first, then progressively more
 * generic fallbacks, ending at `en-US`.
 */
export function getMessageChain(locale: Locale): Locale[] {
    const chain = LOCALE_FALLBACKS[locale];
    if (chain == null || chain.length === 0) {
        return [DEFAULT_LOCALE];
    }
    return chain.includes(DEFAULT_LOCALE) ? [...chain] : [...chain, DEFAULT_LOCALE];
}

/** True when `locale` has its own (non-fallback) translation for `key`. */
export function hasMessage(locale: Locale, key: MessageKey): boolean {
    return MESSAGES[locale]?.[key] != null;
}

/**
 * Replaces `{name}` placeholders with the matching parameters.
 * Unknown placeholders are left untouched so that a bug is visible instead of silently
 * producing a half-translated string.
 */
export function interpolate(template: string, params?: TranslationParams): string {
    if (template == null) {
        return template;
    }
    if (params == null) {
        return template;
    }
    return template.replace(PLACEHOLDER_RE, (match: string, name: string) => {
        if (!Object.prototype.hasOwnProperty.call(params, name)) {
            return match;
        }
        const value = params[name];
        if (value == null) {
            return match;
        }
        return String(value);
    });
}

function getTemplate(locale: Locale, key: string): string | null {
    for (const candidate of getMessageChain(locale)) {
        const template = MESSAGES[candidate]?.[key as MessageKey];
        if (template != null) {
            return template;
        }
    }
    return null;
}

/**
 * Translates `key` for `locale`, resolving through the locale fallback chain and finally
 * English. Unknown keys are returned verbatim (and warned about in development builds).
 */
export function translate(locale: Locale, key: MessageKey, params?: TranslationParams): string {
    const template = getTemplate(locale, key);
    if (template == null) {
        warnMissingKey(locale, key);
        return key;
    }
    return interpolate(template, params);
}

/**
 * Translates a pluralized key.
 *
 * The catalog stores one entry per CLDR plural category (`common.itemCount.one`,
 * `common.itemCount.other`, …); this function picks the right one for `count` using
 * `Intl.PluralRules`, falling back to `.other` and then to the bare key.
 *
 * @example tp("en-US", "common.itemCount", 3) // "3 items"
 */
export function translatePlural(locale: Locale, key: string, count: number, params?: TranslationParams): string {
    const merged: TranslationParams = { count, ...(params ?? {}) };
    const category = getPluralCategory(locale, count);
    const template = getTemplate(locale, `${key}.${category}`) ?? getTemplate(locale, `${key}.other`);
    if (template == null) {
        warnMissingKey(locale, key);
        return key;
    }
    return interpolate(template, merged);
}

/** CLDR plural category for `count` in `locale`. */
export function getPluralCategory(locale: Locale, count: number): Intl.LDMLPluralRule {
    try {
        return new Intl.PluralRules(locale).select(count);
    } catch {
        return count === 1 ? "one" : "other";
    }
}

/** Locale-aware number formatting (`1,234.5`). */
export function formatNumber(locale: Locale, value: number | bigint, options?: Intl.NumberFormatOptions): string {
    try {
        return new Intl.NumberFormat(locale, options).format(value);
    } catch {
        return String(value);
    }
}

/** Locale-aware percentage formatting (`0.42` → `42%`). */
export function formatPercent(
    locale: Locale,
    value: number,
    options?: Omit<Intl.NumberFormatOptions, "style">
): string {
    return formatNumber(locale, value, { ...options, style: "percent" });
}

function toDate(value: Date | number | string): Date | null {
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

/** Locale-aware date formatting (defaults to a medium date). */
export function formatDate(
    locale: Locale,
    value: Date | number | string,
    options?: Intl.DateTimeFormatOptions
): string {
    const date = toDate(value);
    if (date == null) {
        return "";
    }
    try {
        return new Intl.DateTimeFormat(locale, options ?? { dateStyle: "medium" }).format(date);
    } catch {
        return date.toDateString();
    }
}

/** Locale-aware date + time formatting. */
export function formatDateTime(
    locale: Locale,
    value: Date | number | string,
    options?: Intl.DateTimeFormatOptions
): string {
    return formatDate(locale, value, options ?? { dateStyle: "medium", timeStyle: "short" });
}

/** Locale-aware relative time formatting (`-3` + `"day"` → `3 days ago`). */
export function formatRelativeTime(
    locale: Locale,
    value: number,
    unit: Intl.RelativeTimeFormatUnit,
    options?: Intl.RelativeTimeFormatOptions
): string {
    try {
        return new Intl.RelativeTimeFormat(locale, { numeric: "auto", ...options }).format(value, unit);
    } catch {
        return `${value} ${unit}`;
    }
}

/** List formatting style (`a, b, and c` vs `a, b, or c` vs `a, b, c`). */
export type ListFormatStyleType = "conjunction" | "disjunction" | "unit";

type ListFormatCtor = new (
    locale: string,
    options?: { type?: ListFormatStyleType; style?: string }
) => { format(items: readonly string[]): string };

/** Locale-aware list formatting (`a, b, and c`). */
export function formatList(
    locale: Locale,
    items: readonly string[],
    type: ListFormatStyleType = "conjunction"
): string {
    if (items == null || items.length === 0) {
        return "";
    }
    // `Intl.ListFormat` is not part of the TS `es6` lib the project compiles against.
    const ListFormatCtor = (Intl as unknown as { ListFormat?: ListFormatCtor }).ListFormat;
    if (ListFormatCtor != null) {
        try {
            return new ListFormatCtor(locale, { type, style: "long" }).format(items);
        } catch {
            // fall through to the manual join below
        }
    }
    return items.join(type === "disjunction" ? " / " : ", ");
}

/**
 * Applies the locale to the document (`<html lang>` / `dir`) when running in a DOM
 * environment. Safe to call from the Electron main process (no-op there).
 */
export function applyLocaleToDocument(locale: Locale): void {
    if (typeof document === "undefined" || document?.documentElement == null) {
        return;
    }
    document.documentElement.lang = locale;
    document.documentElement.dir = getTextDirection(locale);
}

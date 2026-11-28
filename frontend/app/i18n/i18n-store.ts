// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import {
    applyLocaleToDocument,
    formatDate,
    formatDateTime,
    formatList,
    formatNumber,
    formatPercent,
    formatRelativeTime,
    resolveLocale,
    translate,
    translatePlural,
    type ListFormatStyleType,
} from "./core";
import { DEFAULT_LOCALE, type Locale, type MessageKey, type TranslationParams } from "./types";

/**
 * The process-wide "current locale" store.
 *
 * React components should use `useI18n()` (see `./i18n.tsx`) so they re-render when the
 * language changes. Non-React call sites — context-menu builders, models, the Electron main
 * process — can import `t()` / `tp()` directly: they run on demand, so they always pick up the
 * latest value.
 */

type LocaleListener = () => void;

let currentLocale: Locale = DEFAULT_LOCALE;
const listeners = new Set<LocaleListener>();

/** Returns the language currently used for translations. */
export function getCurrentLocale(): Locale {
    return currentLocale;
}

/** Subscribes to language changes. Returns an unsubscribe function. */
export function subscribeToLocale(listener: LocaleListener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/**
 * Sets the active locale, updates `<html lang>`/`dir` and notifies subscribers.
 * Returns true when the locale actually changed.
 */
export function setCurrentLocale(locale: Locale): boolean {
    const next = resolveLocale(locale);
    if (next === currentLocale) {
        return false;
    }
    currentLocale = next;
    applyLocaleToDocument(next);
    for (const listener of Array.from(listeners)) {
        try {
            listener();
        } catch (e) {
            console.error("[i18n] locale listener failed", e);
        }
    }
    return true;
}

/** Translates `key` for the active locale. */
export function t(key: MessageKey, params?: TranslationParams): string {
    return translate(currentLocale, key, params);
}

/** Translates a pluralized key for the active locale. */
export function tp(key: string, count: number, params?: TranslationParams): string {
    return translatePlural(currentLocale, key, count, params);
}

/** Number formatting for the active locale. */
export function tn(value: number | bigint, options?: Intl.NumberFormatOptions): string {
    return formatNumber(currentLocale, value, options);
}

/** Percent formatting for the active locale. */
export function tPercent(value: number, options?: Omit<Intl.NumberFormatOptions, "style">): string {
    return formatPercent(currentLocale, value, options);
}

/** Date formatting for the active locale. */
export function tDate(value: Date | number | string, options?: Intl.DateTimeFormatOptions): string {
    return formatDate(currentLocale, value, options);
}

/** Date + time formatting for the active locale. */
export function tDateTime(value: Date | number | string, options?: Intl.DateTimeFormatOptions): string {
    return formatDateTime(currentLocale, value, options);
}

/** Relative time formatting for the active locale. */
export function tRelativeTime(
    value: number,
    unit: Intl.RelativeTimeFormatUnit,
    options?: Intl.RelativeTimeFormatOptions
): string {
    return formatRelativeTime(currentLocale, value, unit, options);
}

/** List formatting for the active locale. */
export function tList(items: readonly string[], type: ListFormatStyleType = "conjunction"): string {
    return formatList(currentLocale, items, type);
}

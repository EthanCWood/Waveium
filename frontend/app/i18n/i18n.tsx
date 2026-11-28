// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { useAtomValue } from "jotai";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { effectiveLocaleAtom, getLanguageOptions, persistAppLanguage } from "./app-language";
import type { ListFormatStyleType } from "./core";
import {
    getCurrentLocale,
    setCurrentLocale,
    subscribeToLocale,
    tDate,
    tDateTime,
    tList,
    tPercent,
    tRelativeTime,
    tn,
    t as translateCurrent,
    tp as translatePluralCurrent,
} from "./i18n-store";
import type { Locale, LocaleInfo, MessageKey, TranslationParams } from "./types";

/**
 * React bindings for the i18n core.
 *
 * `I18nProvider` keeps the process-wide locale store in sync with the `app:language` setting;
 * `useI18n()` subscribes a component to language changes and exposes the translation helpers.
 */

export type I18n = {
    /** Locale currently used for translations. */
    locale: Locale;
    /** All locales Wave ships with (for language pickers). */
    languages: readonly LocaleInfo[];
    /** Translates a message key. */
    t: (key: MessageKey, params?: TranslationParams) => string;
    /** Translates a pluralized message key (`.one` / `.other` / …). */
    tp: (key: string, count: number, params?: TranslationParams) => string;
    /** Locale-aware number formatting. */
    tn: (value: number | bigint, options?: Intl.NumberFormatOptions) => string;
    /** Locale-aware percent formatting. */
    tPercent: (value: number, options?: Omit<Intl.NumberFormatOptions, "style">) => string;
    /** Locale-aware date formatting. */
    tDate: (value: Date | number | string, options?: Intl.DateTimeFormatOptions) => string;
    /** Locale-aware date + time formatting. */
    tDateTime: (value: Date | number | string, options?: Intl.DateTimeFormatOptions) => string;
    /** Locale-aware relative time formatting. */
    tRelativeTime: (
        value: number,
        unit: Intl.RelativeTimeFormatUnit,
        options?: Intl.RelativeTimeFormatOptions
    ) => string;
    /** Locale-aware list formatting. */
    tList: (items: readonly string[], type?: ListFormatStyleType) => string;
    /** Persists a new language preference (`"system"` or a locale code). */
    setLanguage: (language: string) => Promise<void>;
};

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Syncs the i18n store with the `app:language` setting.
 *
 * Rendered by `I18nProvider`; also mounted separately by the builder entry point.
 */
export function LocaleSync(): null {
    const locale = useAtomValue(effectiveLocaleAtom);

    useIsomorphicLayoutEffect(() => {
        setCurrentLocale(locale);
    }, [locale]);

    return null;
}

/**
 * Provides translations to the component tree.
 *
 * The provider itself renders no wrapper element — it only keeps the store in sync — so it is
 * safe to drop around the whole app.
 */
export function I18nProvider({ children }: { children: ReactNode }): ReactNode {
    return (
        <>
            <LocaleSync />
            {children}
        </>
    );
}

/**
 * Subscribes the calling component to language changes and returns the translation helpers.
 *
 * @example
 * const { t } = useI18n();
 * return <button>{t("common.save")}</button>;
 */
export function useI18n(): I18n {
    const locale = useSyncExternalStore(subscribeToLocale, getCurrentLocale, getCurrentLocale);
    const languages = getLanguageOptions();

    const setLanguage = useCallback((language: string) => persistAppLanguage(language), []);

    return {
        locale,
        languages,
        t: translateCurrent,
        tp: translatePluralCurrent,
        tn,
        tPercent,
        tDate,
        tDateTime,
        tRelativeTime,
        tList,
        setLanguage,
    };
}

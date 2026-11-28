// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

/**
 * Wave Terminal i18n.
 *
 * - `useI18n()` / `I18nProvider` — React components.
 * - `t()` / `tp()` — non-React call sites (context-menu builders, models, Electron main).
 * - `translate(locale, key, params)` — pure translation, any locale, safe in tests.
 *
 * Supported locales live in `./locales`; the English catalog there is the source of truth for
 * every key.
 */
export * from "./app-language";
export * from "./core";
export { I18nProvider, LocaleSync, useI18n, type I18n } from "./i18n";
export * from "./i18n-store";
export { LOCALES, MESSAGES } from "./locales";
export * from "./types";

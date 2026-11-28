// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { atoms } from "@/app/store/global";
import { RpcApi } from "@/app/store/wshclientapi";
import { TabRpcClient } from "@/app/store/wshrpcutil";
import { atom, type Atom } from "jotai";
import { listLocales, normalizeLocale, resolveAppLocale } from "./core";
import { SYSTEM_LANGUAGE, type Locale, type LocaleInfo } from "./types";

/** Settings key that stores the user's language preference. */
export const APP_LANGUAGE_KEY = "app:language";

function readRawLanguage(settings: unknown): string {
    const raw = (settings as Record<string, unknown> | null | undefined)?.[APP_LANGUAGE_KEY];
    if (typeof raw === "string" && raw.trim().length > 0) {
        return raw.trim();
    }
    return SYSTEM_LANGUAGE;
}

/**
 * The raw `app:language` setting (`"system"` or a locale code).
 * Use `effectiveLocaleAtom` when you need a concrete locale.
 */
export const appLanguageSettingAtom: Atom<string> = atom((get) => readRawLanguage(get(atoms.settingsAtom)));

/** The concrete locale that is actually used for translations. */
export const effectiveLocaleAtom: Atom<Locale> = atom((get) => resolveAppLocale(get(appLanguageSettingAtom)));

/**
 * Persists the language preference through the config system (`settings.json`).
 *
 * `"system"` is persisted as-is so that a later OS language change is picked up automatically.
 */
export async function persistAppLanguage(language: string): Promise<void> {
    const value = language === SYSTEM_LANGUAGE ? SYSTEM_LANGUAGE : (normalizeLocale(language) ?? SYSTEM_LANGUAGE);
    await RpcApi.SetConfigCommand(TabRpcClient, { "app:language": value });
}

/** Locales offered by the language picker. */
export function getLanguageOptions(): readonly LocaleInfo[] {
    return listLocales();
}

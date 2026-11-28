// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import type { Locale, LocaleInfo, MessageKey } from "../types";
import { enUS } from "./en-US";
import { jaJP } from "./ja-JP";
import { koKR } from "./ko-KR";
import { zhCN } from "./zh-CN";
import { zhTW } from "./zh-TW";

/**
 * The runtime list of supported locales.
 *
 * `types.ts` owns the `Locale` union; the `_LocaleCoverage` assertion below turns any drift
 * between the two into a compile error.
 */
export const LOCALES: readonly LocaleInfo[] = [
    { code: "en-US", nativeName: "English (US)", englishName: "English (United States)", direction: "ltr" },
    { code: "zh-CN", nativeName: "简体中文", englishName: "Chinese (Simplified)", direction: "ltr" },
    { code: "zh-TW", nativeName: "繁體中文", englishName: "Chinese (Traditional)", direction: "ltr" },
    { code: "ja-JP", nativeName: "日本語", englishName: "Japanese", direction: "ltr" },
    { code: "ko-KR", nativeName: "한국어", englishName: "Korean", direction: "ltr" },
];

type _LocaleCoverage =
    Exclude<Locale, (typeof LOCALES)[number]["code"]> extends never
        ? Exclude<(typeof LOCALES)[number]["code"], Locale> extends never
            ? true
            : never
        : never;
const _localeCoverage: _LocaleCoverage = true;
void _localeCoverage;

/** Every message catalog, keyed by locale. */
export const MESSAGES: Record<Locale, Readonly<Record<MessageKey, string>>> = {
    "en-US": enUS,
    "zh-CN": zhCN,
    "zh-TW": zhTW,
    "ja-JP": jaJP,
    "ko-KR": koKR,
};

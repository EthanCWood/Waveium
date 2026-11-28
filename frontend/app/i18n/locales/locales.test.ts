// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from "vitest";
import { getMessageChain } from "../core";
import { DEFAULT_LOCALE } from "../types";
import { enUS } from "./en-US";
import { LOCALES, MESSAGES } from "./index";

const PLACEHOLDER_RE = /\{(\w+)\}/g;

function placeholders(message: string): string[] {
    return Array.from(message.matchAll(PLACEHOLDER_RE), (match) => match[1]).sort();
}

const enKeys = Object.keys(enUS);
const pluralBases = Array.from(new Set(enKeys.filter((key) => key.endsWith(".one")).map((key) => key.slice(0, -4))));

describe("locale catalogs", () => {
    it("ships the locales offered by the language picker", () => {
        expect(LOCALES.map((info) => info.code)).toEqual(["en-US", "zh-CN", "zh-TW", "ja-JP", "ko-KR"]);
        expect(LOCALES.map((info) => info.code)).toEqual(Object.keys(MESSAGES));
    });

    for (const info of LOCALES) {
        describe(info.code, () => {
            const messages = MESSAGES[info.code] as Record<string, string>;

            it("has exactly the same keys as en-US", () => {
                expect(Object.keys(messages).sort()).toEqual([...enKeys].sort());
            });

            it("has no empty or untranslated-looking messages", () => {
                for (const key of enKeys) {
                    const value = messages[key];
                    expect(value, `missing value for ${key}`).toBeTruthy();
                    expect(value.trim().length, `blank value for ${key}`).toBeGreaterThan(0);
                    expect(value, `${key} still contains its key`).not.toBe(key);
                }
            });

            it("keeps the placeholders of the English message", () => {
                for (const key of enKeys) {
                    expect(placeholders(messages[key]), `placeholder mismatch in ${key}`).toEqual(
                        placeholders(enUS[key])
                    );
                }
            });

            it("defines every plural category used by the app", () => {
                for (const base of pluralBases) {
                    expect(messages[`${base}.one`], `${base}.one`).toBeTruthy();
                    expect(messages[`${base}.other`], `${base}.other`).toBeTruthy();
                }
            });

            it("resolves its own messages without falling back", () => {
                const chain = getMessageChain(info.code);
                expect(chain[0]).toBe(info.code);
                if (info.code !== DEFAULT_LOCALE) {
                    expect(chain).toContain(DEFAULT_LOCALE);
                }
            });
        });
    }
});

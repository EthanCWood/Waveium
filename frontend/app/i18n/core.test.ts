// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from "vitest";
import {
    formatDate,
    formatNumber,
    getLocaleDisplayName,
    getMessageChain,
    getPluralCategory,
    hasMessage,
    interpolate,
    isLocale,
    listLocales,
    normalizeLocale,
    resetMissingKeyWarnings,
    resolveAppLocale,
    resolveLocale,
    translate,
    translatePlural,
} from "./core";
import { DEFAULT_LOCALE, SYSTEM_LANGUAGE } from "./types";

describe("normalizeLocale", () => {
    it("accepts exact codes in any casing", () => {
        expect(normalizeLocale("zh-CN")).toBe("zh-CN");
        expect(normalizeLocale("EN-us")).toBe("en-US");
        expect(normalizeLocale("ja-jp")).toBe("ja-JP");
    });

    it("accepts CLDR-ish spellings and underscores", () => {
        expect(normalizeLocale("zh_CN")).toBe("zh-CN");
        expect(normalizeLocale("zh-Hans-CN")).toBe("zh-CN");
        expect(normalizeLocale("zh-Hant")).toBe("zh-TW");
        expect(normalizeLocale("zh-HK")).toBe("zh-TW");
        expect(normalizeLocale("zh")).toBe("zh-CN");
        expect(normalizeLocale("ja")).toBe("ja-JP");
        expect(normalizeLocale("ko")).toBe("ko-KR");
        expect(normalizeLocale("en-GB")).toBe("en-US");
    });

    it("returns null for unsupported or empty input", () => {
        expect(normalizeLocale("fr-FR")).toBeNull();
        expect(normalizeLocale("")).toBeNull();
        expect(normalizeLocale(null)).toBeNull();
        expect(normalizeLocale(undefined)).toBeNull();
    });
});

describe("resolveLocale", () => {
    it("falls back to English", () => {
        expect(resolveLocale("de-DE")).toBe(DEFAULT_LOCALE);
        expect(resolveLocale(null)).toBe(DEFAULT_LOCALE);
    });

    it("honours an explicit fallback", () => {
        expect(resolveLocale("de-DE", "zh-CN")).toBe("zh-CN");
    });
});

describe("resolveAppLocale", () => {
    it("treats 'system' and unset values as the system locale", () => {
        expect(resolveAppLocale(SYSTEM_LANGUAGE, "ja-JP")).toBe("ja-JP");
        expect(resolveAppLocale(undefined, "ko-KR")).toBe("ko-KR");
    });

    it("uses an explicit locale over the system locale", () => {
        expect(resolveAppLocale("zh-TW", "en-US")).toBe("zh-TW");
    });
});

describe("isLocale / listLocales", () => {
    it("recognises shipped locales only", () => {
        expect(isLocale("zh-CN")).toBe(true);
        expect(isLocale("fr-FR")).toBe(false);
        expect(isLocale(undefined)).toBe(false);
    });

    it("exposes display metadata for every locale", () => {
        const codes = listLocales().map((info) => info.code);
        expect(codes).toEqual(["en-US", "zh-CN", "zh-TW", "ja-JP", "ko-KR"]);
        expect(getLocaleDisplayName("zh-CN")).toBe("简体中文");
        expect(getLocaleDisplayName("ko-KR")).toBe("한국어");
    });
});

describe("getMessageChain", () => {
    it("prefers simplified Chinese over English for traditional Chinese", () => {
        expect(getMessageChain("zh-TW")).toEqual(["zh-TW", "zh-CN", "en-US"]);
    });

    it("always ends with the default locale", () => {
        for (const info of listLocales()) {
            const chain = getMessageChain(info.code);
            expect(chain[0]).toBe(info.code);
            expect(chain[chain.length - 1]).toBe(DEFAULT_LOCALE);
        }
    });
});

describe("interpolate", () => {
    it("replaces named placeholders", () => {
        expect(interpolate('Connection to "{name}" is stalled', { name: "box-1" })).toBe(
            'Connection to "box-1" is stalled'
        );
        expect(interpolate("Default ({size}px)", { size: 14 })).toBe("Default (14px)");
        expect(interpolate("{a}-{b}", { a: true, b: 0 })).toBe("true-0");
    });

    it("leaves unknown placeholders untouched", () => {
        expect(interpolate("Hello {name}", {})).toBe("Hello {name}");
        expect(interpolate("Hello {name}", { other: "x" })).toBe("Hello {name}");
    });

    it("ignores null parameters instead of printing 'null'", () => {
        expect(interpolate("Value {value}", { value: null })).toBe("Value {value}");
    });

    it("returns the template when no params are given", () => {
        expect(interpolate("plain")).toBe("plain");
    });
});

describe("translate", () => {
    it("translates into the requested locale", () => {
        expect(translate("en-US", "common.save")).toBe("Save");
        expect(translate("zh-CN", "common.save")).toBe("保存");
        expect(translate("zh-TW", "common.save")).toBe("儲存");
        expect(translate("ja-JP", "common.save")).toBe("保存");
        expect(translate("ko-KR", "common.save")).toBe("저장");
    });

    it("interpolates parameters", () => {
        expect(translate("zh-CN", "menu.app.about", { appName: "Wave Terminal" })).toBe("关于 Wave Terminal");
    });

    it("returns the key itself for unknown messages", () => {
        resetMissingKeyWarnings();
        expect(translate("zh-CN", "does.not.exist" as any)).toBe("does.not.exist");
    });

    it("reports whether a locale owns a translation", () => {
        expect(hasMessage("ja-JP", "common.save")).toBe(true);
        expect(hasMessage("ja-JP", "does.not.exist" as any)).toBe(false);
    });
});

describe("translatePlural", () => {
    it("picks the CLDR plural category", () => {
        expect(translatePlural("en-US", "common.itemCount", 1)).toBe("1 item");
        expect(translatePlural("en-US", "common.itemCount", 0)).toBe("0 items");
        expect(translatePlural("en-US", "common.itemCount", 7)).toBe("7 items");
    });

    it("works for locales with a single plural form", () => {
        expect(translatePlural("zh-CN", "common.itemCount", 1)).toBe("1 项");
        expect(translatePlural("zh-CN", "common.itemCount", 5)).toBe("5 项");
        expect(translatePlural("ja-JP", "tab.title", 3)).toBe("3 個のタブ");
    });

    it("exposes the plural category", () => {
        expect(getPluralCategory("en-US", 1)).toBe("one");
        expect(getPluralCategory("en-US", 2)).toBe("other");
        expect(getPluralCategory("zh-CN", 1)).toBe("other");
    });
});

describe("number / date formatting", () => {
    it("formats numbers per locale", () => {
        expect(formatNumber("en-US", 1234.5)).toBe(new Intl.NumberFormat("en-US").format(1234.5));
        expect(formatNumber("zh-CN", 1234.5)).toBe(new Intl.NumberFormat("zh-CN").format(1234.5));
    });

    it("formats dates without throwing on bad input", () => {
        expect(formatDate("zh-CN", "not-a-date")).toBe("");
        expect(formatDate("zh-CN", new Date(0))).toContain("1970");
    });
});

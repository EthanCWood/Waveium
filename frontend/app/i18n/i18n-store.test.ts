// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from "vitest";
import { getCurrentLocale, setCurrentLocale, subscribeToLocale, t, tList, tn, tp } from "./i18n-store";
import { DEFAULT_LOCALE } from "./types";

afterEach(() => {
    setCurrentLocale(DEFAULT_LOCALE);
});

describe("i18n store", () => {
    it("starts in the default locale", () => {
        configureDefault();
        expect(getCurrentLocale()).toBe(DEFAULT_LOCALE);
        expect(t("common.save")).toBe("Save");
    });

    it("translates with the active locale", () => {
        setCurrentLocale("zh-CN");
        expect(getCurrentLocale()).toBe("zh-CN");
        expect(t("common.save")).toBe("保存");
        expect(t("menu.app.about", { appName: "Wave" })).toBe("关于 Wave");
        expect(tp("common.itemCount", 2)).toBe("2 项");
    });

    it("notifies subscribers exactly once per change", () => {
        configureDefault();
        const listener = vi.fn();
        const unsubscribe = subscribeToLocale(listener);
        setCurrentLocale("ja-JP");
        expect(listener).toHaveBeenCalledTimes(1);
        setCurrentLocale("ja-JP");
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
        setCurrentLocale("ko-KR");
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("normalizes unknown locales back to the default", () => {
        setCurrentLocale("fr-FR" as any);
        expect(getCurrentLocale()).toBe(DEFAULT_LOCALE);
    });

    it("formats numbers and lists with the active locale", () => {
        setCurrentLocale("zh-CN");
        expect(tn(1234.5)).toBe(new Intl.NumberFormat("zh-CN").format(1234.5));
        expect(tList(["a", "b"])).toContain("a");
    });
});

function configureDefault() {
    setCurrentLocale(DEFAULT_LOCALE);
}

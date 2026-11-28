// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { t } from "@/app/i18n/i18n-store";
import type { MessageKey } from "@/app/i18n/types";

/**
 * Default sidebar widget labels live in `widgets.json` as data ("terminal", "files", ...), so
 * they are not translated by the message catalog. Known defaults are mapped here; anything the
 * user renamed stays exactly as written.
 */
const WIDGET_LABEL_KEYS: Record<string, MessageKey> = {
    terminal: "widgets.terminal",
    files: "widgets.files",
    web: "widgets.web",
    sysinfo: "widgets.sysinfo",
    processes: "widgets.processes",
    apps: "widgets.apps",
    settings: "widgets.settings",
};

export function localizeWidgetLabel(label: string | null | undefined): string | null | undefined {
    if (label == null) {
        return label;
    }
    const key = WIDGET_LABEL_KEYS[label.trim().toLowerCase()];
    return key != null ? t(key) : label;
}

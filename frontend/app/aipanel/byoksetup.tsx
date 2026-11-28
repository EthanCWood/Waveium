// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useState } from "react";
import { useI18n } from "@/app/i18n/i18n";
import { WaveAIModel } from "./waveai-model";

const TEMPLATE = `{
    "waveai@my-api": {
        "display:name": "My API",
        "ai:provider": "custom",
        "ai:apitype": "openai-chat",
        "ai:endpoint": "https://YOUR-API-HOST/v1/chat/completions",
        "ai:model": "YOUR-MODEL",
        "ai:apitokensecretname": "MY_API_KEY",
        "ai:capabilities": ["tools"]
    }
}`;

const SETSECRET_HINT = `wsh setsecret MY_API_KEY`;

/**
 * Shown instead of the telemetry gate in BYOK-only builds.
 *
 * The Wave cloud provider is disabled in this build, so the panel explains how to point it at
 * the user's own endpoint instead of offering to enable telemetry.
 */
const ByokSetupMessage = () => {
    const { t } = useI18n();
    const [copied, setCopied] = useState(false);

    const handleOpenConfig = useCallback(() => {
        WaveAIModel.getInstance().openWaveAIConfig();
    }, []);

    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(TEMPLATE);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch (e) {
            console.error("failed to copy template", e);
        }
    }, []);

    return (
        <div className="flex-1 overflow-y-auto p-4">
            <div className="max-w-2xl mx-auto space-y-4 text-left">
                <div className="flex items-center gap-2">
                    <i className="fa fa-key text-accent text-xl"></i>
                    <h2 className="text-lg font-semibold text-primary">{t("aiPanel.setupTitle")}</h2>
                </div>
                <p className="text-secondary text-sm leading-relaxed">{t("aiPanel.setupIntro")}</p>

                <div className="rounded-lg border border-border bg-black/20">
                    <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                        <span className="text-xs text-muted-foreground font-mono">
                            ~/.config/waveterm/waveai.json
                        </span>
                        <button
                            onClick={handleCopy}
                            className="text-xs px-2 py-1 rounded border border-border hover:bg-hover cursor-pointer text-secondary"
                        >
                            {copied ? t("aiPanel.setupCopied") : t("aiPanel.setupCopyTemplate")}
                        </button>
                    </div>
                    <pre className="px-3 py-2 text-[12px] leading-5 overflow-x-auto text-secondary font-mono">
                        {TEMPLATE}
                    </pre>
                </div>

                <div className="text-sm text-secondary space-y-2">
                    <div>1. {t("aiPanel.setupStep1")}</div>
                    <div>
                        {t("aiPanel.setupStep2")}
                        <pre className="mt-1 px-3 py-2 rounded bg-black/20 text-[12px] font-mono text-secondary overflow-x-auto">
                            {SETSECRET_HINT}
                        </pre>
                    </div>
                    <div>3. {t("aiPanel.setupStep3")}</div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                    <button
                        onClick={handleOpenConfig}
                        className="border border-accent text-accent hover:bg-accent/10 px-3 py-1.5 rounded-md text-sm font-medium cursor-pointer transition-colors"
                    >
                        {t("aiPanel.setupOpenConfig")}
                    </button>
                    <a
                        href="https://docs.waveterm.dev/waveai-modes"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent! hover:underline text-sm cursor-pointer"
                    >
                        Docs <i className="fa fa-external-link text-xs"></i>
                    </a>
                </div>

                <div className="text-xs text-muted-foreground pt-1">{t("aiPanel.setupFootnote")}</div>
            </div>
        </div>
    );
};

ByokSetupMessage.displayName = "ByokSetupMessage";

export { ByokSetupMessage };

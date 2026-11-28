// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

/**
 * Fork build switches (renderer side).
 *
 * Keep these in sync with `pkg/wavebase/forkflags.go` — the Go side is authoritative for the
 * backend, this file only controls what the UI shows.
 *
 * This fork is configured for local / self-hosted use:
 *  - no telemetry is collected or uploaded
 *  - the Wave cloud AI provider is disabled; only user-configured APIs (BYOK / local models)
 *    can be used by the AI panel
 */
export const ForkDisableTelemetry = true;

/** When true, Wave cloud AI modes are hidden and rejected; only `waveai.json` modes work. */
export const ForkDisableWaveCloudAI = true;

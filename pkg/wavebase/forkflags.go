// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

package wavebase

// Fork build switches.
//
// This tree is a private fork of Wave Terminal configured for local / self-hosted use:
//   - no telemetry is collected or uploaded (no TEvents, no diagnostic ping, no
//     "no-telemetry" status updates to waveterm.dev)
//   - the Wave cloud AI provider is disabled; the AI panel only works with the user's own
//     API endpoints (BYOK / local models)
//
// Keep these flags in sync with frontend/util/forkflags.ts.
const (
	// ForkDisableTelemetry turns off all telemetry collection and upload.
	ForkDisableTelemetry = true
	// ForkDisableWaveCloudAI turns off the "wave" AI provider (Wave cloud models).
	ForkDisableWaveCloudAI = true
)

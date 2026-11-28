// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

package aiusechat

import (
	"strings"
	"testing"

	"github.com/wavetermdev/waveterm/pkg/aiusechat/uctypes"
	"github.com/wavetermdev/waveterm/pkg/wavebase"
	"github.com/wavetermdev/waveterm/pkg/wconfig"
)

// This fork is BYOK-only: every Wave cloud mode must be recognised as cloud so that it can be
// rejected before any request is made.
func TestIsCloudAIMode(t *testing.T) {
	if !wavebase.ForkDisableWaveCloudAI {
		t.Skip("fork cloud AI switch is off")
	}
	cases := []struct {
		name   string
		config *wconfig.AIModeConfigType
		want   bool
	}{
		{"wave provider", &wconfig.AIModeConfigType{Provider: uctypes.AIProvider_Wave}, true},
		{"waveai:cloud flag", &wconfig.AIModeConfigType{Provider: uctypes.AIProvider_Custom, WaveAICloud: true}, true},
		{"custom provider", &wconfig.AIModeConfigType{Provider: uctypes.AIProvider_Custom}, false},
		{"openai provider", &wconfig.AIModeConfigType{Provider: uctypes.AIProvider_OpenAI}, false},
		{"nil config", nil, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := isCloudAIMode(tc.config); got != tc.want {
				t.Fatalf("isCloudAIMode() = %v, want %v", got, tc.want)
			}
		})
	}
}

// No cloud => no premium quota tiers.
func TestShouldUsePremiumDisabledInFork(t *testing.T) {
	if !wavebase.ForkDisableWaveCloudAI {
		t.Skip("fork cloud AI switch is off")
	}
	if shouldUsePremium() {
		t.Fatal("shouldUsePremium() must be false when the Wave cloud provider is disabled")
	}
}

// The cloud error must explain what to do instead of being an opaque failure.
func TestCloudAIErrorMentionsConfig(t *testing.T) {
	msg := errCloudAIDisabled.Error()
	for _, want := range []string{"waveai.json", "disabled"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("errCloudAIDisabled = %q, want it to mention %q", msg, want)
		}
	}
}

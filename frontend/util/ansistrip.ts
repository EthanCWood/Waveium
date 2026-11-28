// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

/* eslint-disable no-control-regex -- matching ANSI control sequences is the whole point here */

/**
 * Minimal ANSI/VT escape stripping for terminal logs.
 *
 * Terminal output is a stream of control sequences; when we persist it to a log file we want
 * the *text*, not the escape codes. This is a best-effort stripper. Interactive UIs (vim, htop)
 * will still degrade to something unreadable — that is inherent to logging a full-screen
 * application as text; use `term:autolograw` if you need the exact byte stream.
 *
 * The sequence families are stripped in order (OSC/DCS first, then CSI, then 2-char escapes)
 * because a single combined regex can mismatch an OSC introducer (`ESC ]`) as a CSI sequence.
 */

// OSC: ESC ] ... (BEL | ESC \)
const OSC_PATTERN = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
// DCS / SOS / PM / APC: ESC P|X|^|_ ... (ESC \)
const DCS_PATTERN = /\u001b[PX^_][^\u001b]*(?:\u001b\\)?/g;
// CSI: ESC [ params intermediates final  (and the single-byte C1 form 0x9b)
const CSI_PATTERN = /[\u001b\u009b]\[[0-?]*[ -/]*[@-~]/g;
// two-character escapes: ESC 7/8/c, ESC (B, ESC )0, ...
const ESC_PATTERN = /\u001b[()#][A-Za-z0-9]|\u001b[@-Z\\-_]/g;
// stray control characters we never want in a log
const CONTROL_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// a chunk that ends in the middle of an escape sequence
const TRAILING_ESC_PATTERN = /\u001b(\[[0-?]*[ -/]*)?$/;

/** Removes ANSI escape sequences from `text`. */
export function stripAnsi(text: string): string {
    if (text == null || text.length === 0) {
        return "";
    }
    let out = text;
    out = out.replace(OSC_PATTERN, "");
    out = out.replace(DCS_PATTERN, "");
    out = out.replace(CSI_PATTERN, "");
    out = out.replace(ESC_PATTERN, "");
    out = out.replace(TRAILING_ESC_PATTERN, "");
    return out;
}

/**
 * Makes terminal text log-friendly:
 *  - strips ANSI escapes and stray control characters
 *  - normalizes CRLF to LF and drops lone carriage returns (progress bars rewrite a line
 *    dozens of times per second, which would otherwise flood the log)
 */
export function toLogText(text: string): string {
    if (text == null || text.length === 0) {
        return "";
    }
    let out = stripAnsi(text);
    out = out.replace(/\r\n/g, "\n").replace(/\r/g, "");
    out = out.replace(CONTROL_PATTERN, "");
    // trailing whitespace and long blank runs: cursor-positioned UIs (spinners, progress bars,
    // in-place redraws) leave dozens of empty lines once the cursor moves are stripped away
    out = out.replace(/[ \t]+\n/g, "\n");
    out = out.replace(/\n{3,}/g, "\n\n");
    return out;
}

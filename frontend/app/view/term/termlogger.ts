// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { getBlockMetaKeyAtom, getSettingsKeyAtom, globalStore } from "@/store/global";
import { RpcApi } from "@/app/store/wshclientapi";
import { TabRpcClient } from "@/app/store/wshrpcutil";
import { toLogText } from "@/util/ansistrip";
import debug from "debug";

const dlog = debug("wave:termlogger");

/**
 * Automatic terminal logging (`term:autolog`).
 *
 * Every chunk of live pty output that reaches the terminal is buffered and appended to a log
 * file through the backend (`FileAppendCommand`), so a plain shell command's output ends up in
 * the file even if the app is closed afterwards. Historical scrollback that is replayed when a
 * block is restored is *not* logged again (that would duplicate content on every restart).
 *
 * Settings:
 *  - `term:autolog`      bool   enable/disable (default false)
 *  - `term:autologpath`  string path template, supports `{blockid}` `{conn}` `{date}` `{time}`
 *                               `{timestamp}` (default `~/waveterm-term-logs/{date}-{conn}-{blockid}.log`)
 *  - `term:autolograw`   bool   true = write the raw byte stream verbatim (keeps ANSI escapes),
 *                               false = strip ANSI and normalize newlines (default, readable)
 */

export const DefaultAutoLogPath = "~/waveterm-term-logs/{date}-{conn}-{blockid}.log";

/** Default flush cadence: batches output so we do not hit the backend for every chunk. */
const DefaultFlushIntervalMs = 500;
/** Flush early when the buffer grows past this many characters. */
const DefaultMaxBufferChars = 32 * 1024;
/** how much already-written text is kept for replay detection */
const RecentLogCap = 16 * 1024;

export type TermLogWriter = (path: string, data64: string) => Promise<void>;
export type TermLogMkdir = (dir: string) => Promise<void>;

export type TermLoggerOptions = {
    blockId: string;
    connName?: string;
    pathTemplate?: string;
    raw?: boolean;
    /** Injectable for tests; defaults to `FileAppendCommand`. */
    writer?: TermLogWriter;
    /** Injectable for tests; defaults to `FileMkdirCommand`. */
    mkdir?: TermLogMkdir;
    flushIntervalMs?: number;
    maxBufferChars?: number;
    now?: () => Date;
};

// path separators plus control characters
// eslint-disable-next-line no-control-regex
const INVALID_PATH_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;

function sanitizeSegment(value: string): string {
    const cleaned = (value ?? "").replace(INVALID_PATH_CHARS, "_").trim();
    return cleaned.length > 0 ? cleaned : "local";
}

function pad(value: number): string {
    return value.toString().padStart(2, "0");
}

/**
 * Expands the `term:autologpath` template.
 * Unknown placeholders are left untouched so mistakes are visible instead of silent.
 */
export function renderTermLogPath(
    template: string,
    values: { blockId: string; connName?: string; now?: Date }
): string {
    const now = values.now ?? new Date();
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const useTemplate = template != null && template.trim().length > 0 ? template : DefaultAutoLogPath;
    return useTemplate
        .replace(/\{blockid\}/g, sanitizeSegment(values.blockId))
        .replace(/\{conn\}/g, sanitizeSegment(values.connName))
        .replace(/\{date\}/g, date)
        .replace(/\{time\}/g, time)
        .replace(/\{timestamp\}/g, String(now.getTime()));
}

function base64ToBytes(data64: string): Uint8Array {
    if (!data64) {
        return new Uint8Array(0);
    }
    const binary = atob(data64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function textToBase64Utf8(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)) as unknown as number[]);
    }
    return btoa(binary);
}

const defaultWriter: TermLogWriter = async (path, data64) => {
    await RpcApi.FileAppendCommand(TabRpcClient, { info: { path }, data64 });
};

const defaultMkdir: TermLogMkdir = async (dir) => {
    await RpcApi.FileMkdirCommand(TabRpcClient, { info: { path: dir } });
};

/** Parent directory of a log path (`~/a/b.log` -> `~/a`), or null when there is none. */
export function logDirOf(path: string): string | null {
    if (path == null) {
        return null;
    }
    const idx = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
    if (idx <= 0) {
        return null;
    }
    return path.slice(0, idx);
}

export class TermLogger {
    static readonly recentLogCap = RecentLogCap;
    readonly path: string;
    private readonly raw: boolean;
    private readonly writer: TermLogWriter;
    private readonly mkdir: TermLogMkdir;
    private readonly flushIntervalMs: number;
    private readonly maxBufferChars: number;
    private readonly decoder = new TextDecoder("utf-8");
    private buffer: string = "";
    private timer: ReturnType<typeof setTimeout> | null = null;
    private flushing: boolean = false;
    private pending: string[] = [];
    private disposed: boolean = false;
    /** true while a full-screen (alternate screen) program owns the terminal */
    private inAltScreen: boolean = false;
    /** tail of what has already been written, used to drop replayed output on reload */
    private recentLogged: string = "";
    private writeErrorLogged: boolean = false;
    private ready: Promise<void> | null = null;

    constructor(opts: TermLoggerOptions) {
        this.path = renderTermLogPath(opts.pathTemplate, {
            blockId: opts.blockId,
            connName: opts.connName,
            now: opts.now?.(),
        });
        this.raw = opts.raw ?? false;
        this.writer = opts.writer ?? defaultWriter;
        this.mkdir = opts.mkdir ?? defaultMkdir;
        this.flushIntervalMs = opts.flushIntervalMs ?? DefaultFlushIntervalMs;
        this.maxBufferChars = opts.maxBufferChars ?? DefaultMaxBufferChars;
    }

    /** Creates a logger from the current settings, or null when auto-logging is disabled. */
    static fromSettings(blockId: string): TermLogger | null {
        const enabled = globalStore.get(getSettingsKeyAtom("term:autolog")) ?? false;
        if (!enabled) {
            return null;
        }
        const pathTemplate = globalStore.get(getSettingsKeyAtom("term:autologpath")) ?? DefaultAutoLogPath;
        const raw = globalStore.get(getSettingsKeyAtom("term:autolograw")) ?? false;
        const connName = globalStore.get(getBlockMetaKeyAtom(blockId, "connection")) ?? "";
        return new TermLogger({ blockId, connName, pathTemplate, raw });
    }

    /** Appends one base64-encoded pty chunk (as delivered by the blockfile stream). */
    appendBase64(data64: string): void {
        if (this.disposed || !data64) {
            return;
        }
        this.appendBytes(base64ToBytes(data64));
    }

    /** Appends raw pty bytes. */
    appendBytes(bytes: Uint8Array): void {
        if (this.disposed || bytes == null || bytes.length === 0) {
            return;
        }
        this.push(this.decoder.decode(bytes, { stream: true }));
    }

    /**
     * Appends live pty bytes, skipping content that is already in the log.
     *
     * When a terminal is re-attached (page reload, block re-open) the pty repaints the visible
     * screen; those bytes are indistinguishable from user output, so the only safe filter is to
     * drop chunks whose text already appears in the recently logged tail.
     */
    appendLiveBytes(bytes: Uint8Array): void {
        if (this.disposed || bytes == null || bytes.length === 0) {
            return;
        }
        const text = this.decoder.decode(bytes, { stream: true });
        if (this.isReplay(text)) {
            return;
        }
        this.push(text);
    }

    private isReplay(text: string): boolean {
        const probe = text.replace(/\s+/g, " ").trim().slice(0, 64);
        if (probe.length < 12 || this.recentLogged.length === 0) {
            return false;
        }
        return this.recentLogged.includes(probe);
    }

    /** Appends already-decoded terminal text. */
    appendText(text: string): void {
        if (this.disposed) {
            return;
        }
        this.push(text);
    }

    private push(text: string): void {
        if (!text) {
            return;
        }
        // keep the raw text here: escape sequences can be split across pty chunks, so stripping
        // is done on the whole buffered chunk at flush time (otherwise partial sequences leak).
        // Full-screen programs (vim/htop/less) are replaced with a marker instead of noise.
        this.recentLogged = (this.recentLogged + text.replace(/\s+/g, " ")).slice(-TermLogger.recentLogCap);
        this.buffer += this.raw ? text : this.filterAltScreen(text);
        if (this.buffer.length >= this.maxBufferChars) {
            this.flush();
            return;
        }
        if (this.timer == null) {
            this.timer = setTimeout(() => {
                this.timer = null;
                this.flush();
            }, this.flushIntervalMs);
        }
    }

    /**
     * Drops full-screen (alternate screen) output and leaves a marker instead.
     *
     * TUIs redraw the whole screen on every keystroke; logging that verbatim produces
     * unreadable noise, so while the alternate screen is active we only record the entry/exit.
     * Raw mode bypasses this entirely.
     */
    private filterAltScreen(text: string): string {
        // eslint-disable-next-line no-control-regex -- matching the alternate-screen escapes
        const pattern = /\u001b\[\?(?:1049|1047|47)[hl]/g;
        let out = "";
        let last = 0;
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(text)) != null) {
            if (!this.inAltScreen) {
                out += text.slice(last, match.index);
            }
            const entering = match[0].endsWith("h");
            if (entering && !this.inAltScreen) {
                this.inAltScreen = true;
                out += "\n[tui session started: full-screen output omitted]\n";
            } else if (!entering && this.inAltScreen) {
                this.inAltScreen = false;
                out += "\n[tui session ended]\n";
            }
            last = match.index + match[0].length;
        }
        if (!this.inAltScreen) {
            out += text.slice(last);
        }
        return out;
    }

    /**
     * Creates the log directory once, before the first write. The parent may not exist yet on
     * a fresh machine, and `FileAppendCommand` does not create directories.
     */
    private ensureReady(): Promise<void> {
        if (this.ready == null) {
            this.ready = (async () => {
                const dir = logDirOf(this.path);
                if (dir == null) {
                    return;
                }
                try {
                    await this.mkdir(dir);
                } catch (e) {
                    // most likely "already exists"; the append below will surface real problems
                    dlog("term autolog: mkdir %s failed: %s", dir, e?.message ?? e);
                }
            })();
        }
        return this.ready;
    }

    /** Writes everything that is buffered. Safe to call at any time. */
    flush(): void {
        if (this.buffer.length > 0) {
            this.pending.push(this.raw ? this.buffer : toLogText(this.buffer));
            this.buffer = "";
        }
        if (this.flushing || this.pending.length === 0) {
            return;
        }
        const payload = this.pending.join("");
        this.pending = [];
        this.flushing = true;
        this.ensureReady()
            .then(() => this.writer(this.path, textToBase64Utf8(payload)))
            .catch((e) => {
                if (!this.writeErrorLogged) {
                    this.writeErrorLogged = true;
                    console.log(`term autolog: failed to write ${this.path}`, e?.message ?? e);
                }
            })
            .finally(() => {
                this.flushing = false;
                if (this.pending.length > 0) {
                    this.flush();
                }
            });
    }

    /** Flushes and stops accepting data (called from `TermWrap.dispose`). */
    dispose(): void {
        if (this.disposed) {
            return;
        }
        if (this.timer != null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        this.flush();
        this.disposed = true;
    }
}

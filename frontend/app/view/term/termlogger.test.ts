// Copyright 2026, Command Line Inc.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, describe, expect, it, vi } from "vitest";
import { stripAnsi, toLogText } from "@/util/ansistrip";
import { logDirOf, renderTermLogPath, TermLogger, type TermLogMkdir, type TermLogWriter } from "./termlogger";

function decode(data64: string): string {
    return new TextDecoder().decode(Uint8Array.from(atob(data64), (c) => c.charCodeAt(0)));
}

type Harness = {
    writes: { path: string; text: string }[];
    dirs: string[];
    logger: TermLogger;
};

/** Builds a TermLogger with an in-memory writer/mkdir so no RPC is involved. */
function makeLogger(
    opts: {
        pathTemplate?: string;
        raw?: boolean;
        flushIntervalMs?: number;
        maxBufferChars?: number;
        failWrite?: (call: number) => boolean;
        mkdirError?: Error;
    } = {}
): Harness {
    const writes: { path: string; text: string }[] = [];
    const dirs: string[] = [];
    let calls = 0;
    const writer: TermLogWriter = async (path, data64) => {
        calls++;
        if (opts.failWrite?.(calls)) {
            throw new Error("disk full");
        }
        writes.push({ path, text: decode(data64) });
    };
    const mkdir: TermLogMkdir = async (dir) => {
        dirs.push(dir);
        if (opts.mkdirError) {
            throw opts.mkdirError;
        }
    };
    const logger = new TermLogger({
        blockId: "b1",
        pathTemplate: opts.pathTemplate ?? "/tmp/t.log",
        raw: opts.raw,
        flushIntervalMs: opts.flushIntervalMs,
        maxBufferChars: opts.maxBufferChars,
        writer,
        mkdir,
    });
    return { writes, dirs, logger };
}

afterEach(() => {
    vi.useRealTimers();
});

describe("ansistrip", () => {
    it("removes SGR colour codes", () => {
        expect(stripAnsi("\u001b[31mred\u001b[0m plain")).toBe("red plain");
    });

    it("removes cursor movement and OSC sequences", () => {
        expect(stripAnsi("a\u001b[2Kb\u001b]0;title\u0007c")).toBe("abc");
    });

    it("normalizes carriage returns for logs", () => {
        expect(toLogText("progress 10%\rprogress 20%\r\nnext")).toBe("progress 10%progress 20%\nnext");
    });

    it("collapses the blank-line flood of in-place redraws", () => {
        const raw = "\u001b[5A◒  Upgrading\n\n\n\n\n\n\n\n\n\n\n\n\u001b[5A◐  Upgrading\n";
        const out = toLogText(raw);
        expect(out).not.toMatch(/\n{3,}/);
        expect(out).toContain("Upgrading");
    });

    it("drops other control characters", () => {
        expect(toLogText("bell\u0007here")).toBe("bellhere");
    });
});

describe("renderTermLogPath", () => {
    const now = new Date(2026, 10, 27, 9, 5, 3); // 2026-11-27 09:05:03 local

    it("expands date/time/block/conn placeholders", () => {
        expect(renderTermLogPath("~/logs/{date}/{time}-{conn}-{blockid}.log", {
            blockId: "block-123",
            connName: "prod-box",
            now,
        })).toBe("~/logs/2026-11-27/09-05-03-prod-box-block-123.log");
    });

    it("falls back to 'local' for an empty connection", () => {
        expect(renderTermLogPath("~/logs/{conn}-{blockid}.log", { blockId: "b1", connName: "", now })).toBe(
            "~/logs/local-b1.log"
        );
    });

    it("sanitizes path separators coming from connection names", () => {
        expect(renderTermLogPath("{conn}.log", { blockId: "b1", connName: "user@host/a\\b", now })).toBe(
            "user@host_a_b.log"
        );
    });

    it("uses the default template when empty", () => {
        expect(renderTermLogPath("", { blockId: "b1", connName: "c1", now })).toBe(
            "~/waveterm-term-logs/2026-11-27-c1-b1.log"
        );
    });

    it("computes the parent directory of a log path", () => {
        expect(logDirOf("~/a/b.log")).toBe("~/a");
        expect(logDirOf("/tmp/t.log")).toBe("/tmp");
        expect(logDirOf("bare.log")).toBeNull();
        expect(logDirOf("~/x.log")).toBe("~");
    });
});

describe("TermLogger", () => {
    it("buffers chunks and appends them on flush", async () => {
        const { writes, logger } = makeLogger();
        logger.appendText("hello ");
        logger.appendText("world");
        expect(writes).toHaveLength(0);

        logger.flush();
        await vi.waitFor(() => expect(writes).toEqual([{ path: "/tmp/t.log", text: "hello world" }]));
    });

    it("strips ANSI unless raw mode is enabled", async () => {
        const plain = makeLogger();
        plain.logger.appendText("\u001b[32mok\u001b[0m");
        plain.logger.flush();

        const raw = makeLogger({ raw: true });
        raw.logger.appendText("\u001b[32mok\u001b[0m");
        raw.logger.flush();

        await vi.waitFor(() => expect(plain.writes[0].text).toBe("ok"));
        expect(raw.writes[0].text).toBe("\u001b[32mok\u001b[0m");
    });

    it("strips escape sequences that arrive split across chunks", async () => {
        const { writes, logger } = makeLogger();
        // ConPTY sends the window title as one OSC sequence; the pty can split it mid-flight
        logger.appendText("\u001b]0;C:\\WINDOWS\\System32\\foo.exe");
        logger.appendText("\u0007Windows PowerShell 5.1\n");
        logger.flush();
        await vi.waitFor(() => expect(writes[0].text).toBe("Windows PowerShell 5.1\n"));
    });

    it("flushes automatically after the interval", async () => {
        vi.useFakeTimers();
        const { writes, logger } = makeLogger({ flushIntervalMs: 200 });
        logger.appendText("tick");
        expect(writes).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(200);
        expect(writes).toEqual([{ path: "/tmp/t.log", text: "tick" }]);
    });

    it("flushes early when the buffer is large", async () => {
        const { writes, logger } = makeLogger({ maxBufferChars: 5 });
        logger.appendText("123456");
        await vi.waitFor(() => expect(writes[0].text).toBe("123456"));
    });

    it("appends base64 pty chunks (utf-8 safe)", async () => {
        const { writes, logger } = makeLogger();
        const b64 = btoa(String.fromCharCode(...new TextEncoder().encode("中文 ok\n")));
        logger.appendBase64(b64);
        logger.flush();
        await vi.waitFor(() => expect(writes[0].text).toBe("中文 ok\n"));
    });

    it("appends raw pty bytes (live output path)", async () => {
        const { writes, logger } = makeLogger();
        logger.appendBytes(new TextEncoder().encode("raw bytes\n"));
        logger.flush();
        await vi.waitFor(() => expect(writes[0].text).toBe("raw bytes\n"));
    });

    it("drops replayed output on re-attach but keeps new output", async () => {
        const { writes, logger } = makeLogger();
        const bytes = (t: string) => new TextEncoder().encode(t);
        logger.appendLiveBytes(bytes("PS C:\\Users\\me> ssh root@10.0.0.1\n"));
        logger.flush();
        await vi.waitFor(() => expect(writes).toHaveLength(1));

        // the pty repaints the same screen after a reload -> must not be logged again
        logger.appendLiveBytes(bytes("PS C:\\Users\\me> ssh root@10.0.0.1\n"));
        logger.flush();
        await new Promise((r) => setTimeout(r, 20));
        expect(writes).toHaveLength(1);

        // genuinely new output is still logged
        logger.appendLiveBytes(bytes("PS C:\\Users\\me> ls\n"));
        logger.flush();
        await vi.waitFor(() => expect(writes).toHaveLength(2));
    });

    it("replaces full-screen (TUI) output with markers", async () => {
        const { writes, logger } = makeLogger();
        logger.appendText("before\n");
        logger.appendText("\u001b[?1049h"); // enter alternate screen (vim/htop/less)
        logger.appendText("~ lots of redraw noise ~\n");
        logger.appendText("\u001b[?1049l"); // leave alternate screen
        logger.appendText("after\n");
        logger.flush();
        await vi.waitFor(() => expect(writes).toHaveLength(1));
        const text = writes[0].text;
        expect(text).toContain("before");
        expect(text).toContain("tui session started");
        expect(text).toContain("tui session ended");
        expect(text).toContain("after");
        expect(text).not.toContain("redraw noise");
    });

    it("keeps TUI output verbatim in raw mode", async () => {
        const { writes, logger } = makeLogger({ raw: true });
        logger.appendText("\u001b[?1049hnoise\u001b[?1049l");
        logger.flush();
        await vi.waitFor(() => expect(writes[0].text).toContain("noise"));
    });

    it("creates the log directory once, before the first write", async () => {
        const { writes, dirs, logger } = makeLogger({ pathTemplate: "~/logs/{blockid}.log" });
        logger.appendText("a");
        logger.flush();
        logger.appendText("b");
        logger.flush();
        await vi.waitFor(() => expect(writes).toHaveLength(2));
        expect(dirs).toEqual(["~/logs"]);
    });

    it("still writes when the directory cannot be created", async () => {
        const { writes, logger } = makeLogger({ pathTemplate: "~/logs/x.log", mkdirError: new Error("denied") });
        logger.appendText("still here");
        logger.flush();
        await vi.waitFor(() => expect(writes[0].text).toBe("still here"));
    });

    it("stops accepting data after dispose and flushes the remainder", async () => {
        const { writes, logger } = makeLogger();
        logger.appendText("bye");
        logger.dispose();
        logger.appendText("ignored");
        await vi.waitFor(() => expect(writes).toEqual([{ path: "/tmp/t.log", text: "bye" }]));
        expect(writes).toHaveLength(1);
    });

    it("keeps going after a write failure", async () => {
        const { writes, logger } = makeLogger({ failWrite: (call) => call === 1 });
        logger.appendText("a");
        logger.flush();
        logger.appendText("b");
        logger.flush();
        await vi.waitFor(() => expect(writes.map((w) => w.text)).toEqual(["b"]));
    });
});

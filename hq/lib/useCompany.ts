"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CompanyEvent, State } from "@/server/types";

const KEEP = 200;
function readToken() {
  const t = new URLSearchParams(location.hash.slice(1)).get("token");
  if (t) { sessionStorage.setItem("hq-token", t); history.replaceState(null, "", location.pathname); }
  return sessionStorage.getItem("hq-token") ?? "";
}
export type Link = "connecting" | "live" | "lost" | "denied";

export function useCompany() {
  const [state, setState] = useState<State | null>(null), [events, setEvents] = useState<CompanyEvent[]>([]), [link, setLink] = useState<Link>("connecting"), [error, setError] = useState("");
  const token = useRef("");
  useEffect(() => {
    token.current = readToken();
    const ctl = new AbortController(); let last = -1, wait = 1000;
    const loop = async () => {
      while (!ctl.signal.aborted) {
        try {
          const headers = { authorization: `Bearer ${token.current}` };
          if (last < 0) { const s: State = await fetch("/api/state", { headers, signal: ctl.signal }).then((r) => { if (r.status === 401) throw new Error("denied"); return r.json(); }); last = Math.max(0, s.lastEventId - 80); setState(s); }
          const res = await fetch(`/api/stream?after=${last}`, { headers, signal: ctl.signal });
          if (res.status === 401) throw new Error("denied");
          if (!res.ok || !res.body) throw new Error("lost");
          setLink("live"); wait = 1000;
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "";
          for (;;) {
            const { value, done } = await reader.read(); if (done) break;
            buf += value; const blocks = buf.split("\n\n"); buf = blocks.pop()!;
            const fresh: CompanyEvent[] = [];
            for (const b of blocks) { const kind = /^event: (.+)$/m.exec(b)?.[1], data = /^data: (.+)$/m.exec(b)?.[1]; if (!data) continue; if (kind === "state") setState(JSON.parse(data)); else { const e: CompanyEvent = JSON.parse(data); if (e.id > last) { last = e.id; fresh.push(e); } } }
            if (fresh.length) setEvents((old) => [...old, ...fresh].slice(-KEEP));
          }
        } catch (e) { if (ctl.signal.aborted) return; if ((e as Error).message === "denied") { setLink("denied"); return; } }
        setLink("lost"); await new Promise((r) => setTimeout(r, wait)); wait = Math.min(wait * 2, 15_000);
      }
    };
    void loop(); return () => ctl.abort();
  }, []);
  const get = useCallback(async (path: string) => { const r = await fetch(`/api/${path}`, { headers: { authorization: `Bearer ${token.current}` } }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }, []);
  const post = useCallback(async (path: string, body: object = {}): Promise<boolean> => {
    try {
      const r = await fetch(`/api/${path}`, { method: "POST", headers: { authorization: `Bearer ${token.current}`, "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error((await r.json()).error); setError(""); return true;
    } catch (e) { setError(e instanceof TypeError ? "Can't reach headquarters. Check that the program is still running." : (e as Error).message); return false; }
  }, []);
  const file = useCallback(async (path: string): Promise<Blob | null> => {
    try { const r = await fetch(`/api/${path}`, { headers: { authorization: `Bearer ${token.current}` } }); if (!r.ok) throw new Error((await r.json()).error); setError(""); return await r.blob(); }
    catch (e) { setError(e instanceof TypeError ? "Can't reach headquarters. Check that the program is still running." : (e as Error).message); return null; }
  }, []);
  const upload = useCallback(async (blob: Blob): Promise<string | null> => {
    try { const r = await fetch("/api/pictures", { method: "POST", headers: { authorization: `Bearer ${token.current}`, "content-type": blob.type }, body: blob }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j.id; }
    catch (e) { setError(e instanceof TypeError ? "Can't reach headquarters. Check that the program is still running." : (e as Error).message); return null; }
  }, []);
  return { state, events, link, error, clearError: () => setError(""), get, post, file, upload };
}
export type Api = Pick<ReturnType<typeof useCompany>, "get" | "post" | "file" | "upload">;

// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { connectShareSocket } from './shareSocket';

class FakeSocket {
  static made = 0;
  static last: FakeSocket | null = null;
  sent: string[] = [];
  static readonly OPEN = 1;
  readyState = 0;
  bufferedAmount = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  constructor() {
    FakeSocket.made += 1;
    FakeSocket.last = this;
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {}
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeSocket.made = 0;
  FakeSocket.last = null;
});

describe('connectShareSocket', () => {
  it('opens no socket when closed while the ticket is on its way', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    let release: (t: string) => void = () => {};
    const ticket = new Promise<string>((r) => (release = r));
    const onClosed = vi.fn();
    const sock = connectShareSocket({ getTicket: () => ticket, onMessage: () => {}, onClosed });
    // The page unmounts (React runs effects twice in development) before the ticket arrives.
    sock.close();
    release('t');
    await ticket;
    await Promise.resolve();
    expect(FakeSocket.made).toBe(0);
    expect(onClosed).not.toHaveBeenCalled();
  });

  it('opens a socket once the ticket arrives', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const sock = connectShareSocket({ getTicket: () => Promise.resolve('t'), onMessage: () => {}, onClosed: () => {} });
    await Promise.resolve();
    await Promise.resolve();
    expect(FakeSocket.made).toBe(1);
    sock.close();
  });

  it('sends nothing but hello until the gateway answers ready', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const onOpen = vi.fn();
    const sock = connectShareSocket({ getTicket: () => Promise.resolve('t'), onMessage: () => {}, onOpen, onClosed: () => {} });
    await Promise.resolve();
    await Promise.resolve();
    const ws = FakeSocket.last!;
    ws.readyState = 1;
    ws.onopen?.();
    sock.send({ v: 1, type: 'events', payload: { events: [] } });
    expect(ws.sent.map((m) => (JSON.parse(m) as { type: string }).type)).toEqual(['hello']);
    expect(sock.isOpen()).toBe(false);
    expect(onOpen).not.toHaveBeenCalled();

    ws.onmessage?.({ data: JSON.stringify({ v: 1, type: 'ready', payload: { role: 'sharer' } }) });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(sock.isOpen()).toBe(true);
    sock.send({ v: 1, type: 'events', payload: { events: [] } });
    expect(ws.sent.map((m) => (JSON.parse(m) as { type: string }).type)).toEqual(['hello', 'events']);
    sock.close();
  });
});

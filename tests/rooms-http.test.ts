import assert from "node:assert/strict";
import { after, test } from "node:test";
import { NextRequest } from "next/server";
import { POST as act } from "@/app/api/rooms/[code]/act/route";
import { POST as join } from "@/app/api/rooms/[code]/join/route";
import { POST as leave } from "@/app/api/rooms/[code]/leave/route";
import { GET as preview } from "@/app/api/rooms/[code]/route";
import { GET as snapshot } from "@/app/api/rooms/[code]/state/route";
import { GET as stream } from "@/app/api/rooms/[code]/stream/route";
import { POST as create } from "@/app/api/rooms/route";
import { readEvents, type StreamEvents } from "@/lib/net/wire";
import { hub } from "@/lib/server/hub";

process.env.ROOMS_STORE = "memory";
after(() => hub().retire());

const SITE = "https://paddle.test";
type Handler = (request: NextRequest, context: { params: Promise<{ code: string }> }) => Promise<Response>;
interface Call {
  code?: string;
  body?: unknown;
  key?: string;
  from?: string;
  headers?: Record<string, string>;
  query?: string;
}

function request({ code = "", body, key, from = "1.1.1.1", headers, query = "" }: Call): NextRequest {
  return new NextRequest(`${SITE}/api/rooms/${code}${query}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { host: "paddle.test", "x-forwarded-for": from, ...(body !== undefined && { origin: SITE, "content-type": "application/json" }), ...(key && { cookie: `paddle=${key}` }), ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
const send = (handler: Handler, call: Call) => handler(request(call), { params: Promise.resolve({ code: call.code ?? "" }) });

async function open(from: string) {
  const response = await create(request({ body: { name: "Asha", config: { format: "classic", purse: 1, junk: true } }, from }));
  assert.equal(response.status, 201);
  const cookie = response.headers.get("set-cookie") ?? "";
  const { code } = (await response.json()) as { code: string };
  return { code, cookie, key: /paddle=([\w-]+)/.exec(cookie)![1] };
}

test("creating, joining, acting and leaving over HTTP", async () => {
  const { code, cookie, key } = await open("2.0.0.1");
  assert.match(cookie, new RegExp(`Path=/api/rooms/${code};`));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=lax/i);

  const seen = await (await send(preview, { code })).json();
  assert.deepEqual([seen.room.host, seen.room.stage, seen.room.members, seen.room.you, seen.room.config.purse], ["Asha", "lobby", 1, null, 3000]);
  assert.equal((await (await send(preview, { code, key })).json()).room.you, "Asha");

  assert.equal((await send(act, { code, body: { action: { type: "stand" } } })).status, 403);
  const joined = await send(join, { code, body: { name: "Ben" } });
  const ben = /paddle=([\w-]+)/.exec(joined.headers.get("set-cookie")!)![1];
  assert.deepEqual(await (await send(act, { code, key: ben, body: { action: { type: "sit", team: "MI" } } })).json().then((r) => r.ok), true);
  const refused = await send(act, { code, key, body: { action: { type: "sit", team: "MI" } } });
  assert.equal(refused.status, 200);
  assert.equal((await refused.json()).error, "seat-taken");

  const state = await (await send(snapshot, { code, key, query: "?rev=-1" })).json();
  assert.equal(state.state.members.length, 2);
  assert.equal((await (await send(snapshot, { code, key, query: `?rev=${state.rev}` })).json()).state, undefined);

  const gone = await send(leave, { code, key: ben, body: {} });
  assert.match(gone.headers.get("set-cookie")!, /Max-Age=0/i);
  assert.equal((await (await send(preview, { code })).json()).room.members, 1);
});

test("the stream delivers the state and then changes, and survives a reconnect", async () => {
  const { code, key } = await open("2.0.0.2");
  const listen = async () => {
    const abort = new AbortController();
    const response = await stream(new NextRequest(`${SITE}/api/rooms/${code}/stream`, { headers: { cookie: `paddle=${key}` }, signal: abort.signal }), { params: Promise.resolve({ code }) });
    assert.match(response.headers.get("content-type")!, /event-stream/);
    assert.match(response.headers.get("cache-control")!, /no-transform/);
    return { abort, events: readEvents(response.body!) };
  };
  const first = await listen();
  const opening = JSON.parse((await first.events.next()).value!.data) as StreamEvents["state"];
  assert.equal(opening.state.members[0].name, "Asha");
  await send(act, { code, key, body: { action: { type: "sit", team: "CSK" } } });
  const change = (await first.events.next()).value!;
  assert.equal(change.name, "patch");
  assert.equal((JSON.parse(change.data) as StreamEvents["patch"]).base, opening.rev);
  first.abort.abort();
  await first.events.return(undefined);

  const second = await listen();
  const again = JSON.parse((await second.events.next()).value!.data) as StreamEvents["state"];
  assert.equal(again.me, opening.me);
  assert.equal(again.state.members[0].team, "CSK");
  await second.events.return(undefined);
});

test("what does not belong is turned away in one shape", async () => {
  const { code, key } = await open("2.0.0.3");
  const talk = { action: { type: "talk", kind: "text", text: "hello" } };
  const cases: [Call, number][] = [
    [{ body: talk, headers: { origin: "https://evil.test" } }, 403],
    [{ body: talk, headers: { origin: "null" } }, 403],
    [{ body: talk, headers: { "content-type": "text/plain" } }, 415],
    [{ body: `{"action":"${"x".repeat(5000)}"}` }, 413],
    [{ body: "{" }, 400],
    [{ body: [] }, 400],
    [{ body: { action: { type: "bid", lot: "1", amount: 1e99 } } }, 400],
    [{ body: { action: { type: "__proto__" } } }, 400],
    [{ body: talk, code: "BBBBB" }, 404],
    [{ body: talk, code: code.toLowerCase() }, 404],
  ];
  for (const [call, status] of cases) {
    const response = await send(act, { code, key, ...call });
    assert.equal(response.status, status, JSON.stringify(call).slice(0, 80));
    const answer = await response.json();
    assert.deepEqual([answer.ok, typeof answer.error, typeof answer.message, Object.keys(answer).length], [false, "string", "string", 3]);
  }
});

test("too much of anything is slowed down, for that person only", async () => {
  const { code, key } = await open("2.0.0.4");
  const say = async (who: string) => (await send(act, { code, key: who, body: { action: { type: "ready", ready: true } } })).status;
  const answers = [];
  for (let i = 0; i < 25; i++) answers.push(await say(key));
  assert.ok(answers.includes(429));
  const ben = /paddle=([\w-]+)/.exec((await send(join, { code, body: { name: "Ben" } })).headers.get("set-cookie")!)![1];
  assert.equal(await say(ben), 200);

  const guesses = [];
  for (let i = 0; i < 40; i++) guesses.push((await send(preview, { code: "ZZZZZ", from: "6.6.6.6" })).status);
  assert.deepEqual([guesses[0], guesses.at(-1)], [404, 429]);
  const opened = [];
  for (let i = 0; i < 10; i++) opened.push((await create(request({ body: { name: "A" }, from: "7.7.7.7" }))).status);
  assert.deepEqual([opened[0], opened.at(-1)], [201, 429]);
});

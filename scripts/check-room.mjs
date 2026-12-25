// Run against a local production server with ROOMS_STORE=memory.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const origin = "http://localhost:" + Number(process.argv[2] || 3000);
let room = origin + "/api/rooms";
function session() {
  let cookie = "";
  return async (path, body) => {
    const res = await fetch(room + path, {
      method: body ? "POST" : "GET",
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] || cookie;
    assert.ok(res.ok, path + " HTTP " + res.status);
    const result = await res.json();
    assert.equal(result.ok, true, result.message);
    return result;
  };
}
const a = session(), b = session();
const { code } = await a("", {name:"Host", config:{aiFill:false, tables:2}});
room += "/" + code;
await b("/join", {name:"Guest"});
const act = (client, type, data = {}) => client("/act", {action:{type, ...data}});
for (const [client, team] of [[a,"MI"], [b,"CSK"]]) {
  await act(client, "sit", {team});
  await act(client, "ready", {ready:true});
}
await act(a, "start");
let synced = false;
for (let i=0; i<25; i++) {
  await delay(500);
  const {state} = await b("/state");
  assert.equal(state.members.length, 2);
  if (state.auction.phase !== "bidding") continue;
  const {n, base} = state.auction.lot;
  await act(b, "bid", {lot:n, amount:base});
  const {state: seen} = await a("/state");
  assert.equal(seen.auction.lot.bids.at(-1).team,"CSK");
  assert.equal(seen.auction.hidden,null);
  synced = true;
  console.log("Two separate sessions joined, sat, started and synced a bid.");
  await b("/leave", {});
  await a("/leave", {});
  break;
}
assert.ok(synced, "Bidding did not open within the expected time");

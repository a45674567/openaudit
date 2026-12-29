#!/bin/bash
# Exercise a unique disposable project. Test a private database with a real listener.
set -euo pipefail
project="oa-drill-$(openssl rand -hex 6)"
compose=(docker compose -p "$project" --profile exercise)
trap '"${compose[@]}" down --volumes >/dev/null' EXIT
"${compose[@]}" up --build -d exercise
id=$("${compose[@]}" ps -q exercise)
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$id")" = none
test "$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' "$id")" = true
test "$(docker inspect -f '{{range .Mounts}}{{println .Destination}}{{end}}' "$id" | grep . | sort)" = $'/alerts\n/socket'
target=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$1")
docker exec -i "$id" node --input-type=module - "$target" <<'JS'
import net from "node:net";
import http from "node:http";
import fs from "node:fs";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
assert(net.isIPv4(process.argv[2]));
assert(!Object.keys(process.env).some(k=>k.startsWith("AUDIT_")));
assert(!fs.existsSync("/data")&&!fs.existsSync("/app")&&!fs.existsSync("/var/run/docker.sock"));
assert.notEqual(process.getuid(),0);
await new Promise((ok,fail)=>{
 const s=net.connect(5432,process.argv[2]);
 s.once("connect",()=>{s.destroy();fail(Error("Database reachable"))});
 s.once("error",e=>["ENETUNREACH","EHOSTUNREACH","EACCES"].includes(e.code)?ok():fail(e));
 s.setTimeout(2000,()=>{s.destroy();fail(Error("Expected no network route"))});
});
const socketPath="/socket/exercise.sock";
for(let i=0;i<40&&!fs.existsSync(socketPath);i++)await delay(100);
for(const [path,expected] of [["/admin/login",403],["/.env",403],["/exercise/config/synthetic-drill-only",403],["/exercise/events/request-"+crypto.randomUUID(),204],["/api/sync",404]]) {
 const status=await new Promise((ok,fail)=>http.request({socketPath,path,method:"POST",headers:{"X-OpenAudit-Exercise":"synthetic"}},res=>{res.resume();ok(res.statusCode)}).on("error",fail).end());
 assert.equal(status,expected);
}
console.log("Exercise socket available. PostgreSQL unreachable, no firm storage or credentials.");
JS

/* core/*.test.js 를 하나씩 별도 node 프로세스로 돌리고 파일별 통과 수를 모아 보여 준다.
   사용: node core/run_all_tests.js  (실패가 있으면 종료 코드 1) */
"use strict";
var fs = require("fs"), path = require("path"), cp = require("child_process");
var dir = __dirname;
var files = fs.readdirSync(dir).filter(function (f) { return /\.test\.js$/.test(f); }).sort();
var pass = 0, total = 0, bad = [];
files.forEach(function (f) {
  var r = cp.spawnSync(process.execPath, [path.join(dir, f)], { encoding: "utf8", cwd: dir });
  var out = (r.stdout || "") + (r.stderr || "");
  var m = /RESULT (\d+)\/(\d+)/.exec(out);
  var p = m ? +m[1] : 0, t = m ? +m[2] : 0;
  pass += p; total += t;
  var okFile = r.status === 0 && m && p === t;
  console.log((okFile ? "  ok   " : "  FAIL ") + f + "  " + p + "/" + t);
  if (!okFile) { bad.push(f); console.log(out.split("\n").map(function (l) { return "       " + l; }).join("\n")); }
});
console.log("합계 " + pass + "/" + total + " (" + files.length + "개 파일)" + (bad.length ? " — 실패: " + bad.join(", ") : ""));
if (bad.length || !files.length) process.exitCode = 1;

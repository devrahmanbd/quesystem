import fs from "fs";

const lines = fs.readFileSync("tests/hardening-gate.test.ts", "utf8").split("\n");
lines.forEach((l, i) => {
  if ((i >= 570 && i <= 600) || (i >= 840 && i <= 850)) {
    console.log(`${i + 1}: ${l}`);
  }
});

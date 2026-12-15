import { readFileSync } from "node:fs";
import { validateBackup } from "../src/lib/admin/backup.js";
import { testData } from "../tests/fixtures.js";

const data = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : testData();
validateBackup(data);
console.log(
  process.argv[2] || process.env.POLITEST_TEST_SNAPSHOT
    ? "Validated external content export"
    : "Validated synthetic test data",
  data.revisions.length,
  "revisions",
  data.posts.length,
  "posts",
);

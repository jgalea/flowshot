import { readFile } from "node:fs/promises";
import { validateDemo } from "../cli/schema.js";

const file = new URL("./sample.flowshot.json", import.meta.url);
const demo = JSON.parse(await readFile(file, "utf8"));
const errors = validateDemo(demo);

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log("sample.flowshot.json validateDemo returned []");

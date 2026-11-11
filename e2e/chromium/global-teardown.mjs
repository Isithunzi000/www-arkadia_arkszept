import path from "node:path";
import { cleanupRun } from "./global-setup.mjs";

export default async function globalTeardown() {
  if (!process.env.ARKSZEPT_E2E_WORKDIR) return;
  await cleanupRun(path.resolve(process.env.ARKSZEPT_E2E_WORKDIR));
}

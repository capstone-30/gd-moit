import type { PoolClient } from "pg";
import type { Runtime } from "../kernel/ports";
import { repositories as campus } from "../modules/campus/adapters/postgres";
import { repositories as demo } from "../modules/demo/adapters/postgres";
import { repositories as hosted } from "../modules/hosted/adapters/postgres";
import { repositories as identity } from "../modules/identity/adapters/postgres";
import { repositories as meetings } from "../modules/meetings/adapters/postgres";
import { repositories as operations } from "../modules/operations/adapters/postgres";
import { repositories as profile } from "../modules/profile/adapters/postgres";
export function repositories(
  client: Pick<PoolClient, "query">,
  runtime: Runtime,
) {
  return {
    runtime,
    ...campus(client),
    ...identity(client),
    ...meetings(client),
    ...hosted(client),
    ...profile(client),
    ...operations(client),
    ...demo(client),
  };
}

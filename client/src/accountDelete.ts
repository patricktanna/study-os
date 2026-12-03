/**
 * Delete account (Settings; owner 2026-12-02, decision 1): the server deletes the account and
 * everything of hers and signs her out on every device (server/src/accountDelete.ts); then what
 * this device keeps for her is cleared (deviceData.ts) and the front page opens, saying it is done.
 */
import { postJSON } from "./api.ts";
import { withBase } from "./base.ts";
import { forgetThisDevice } from "./deviceData.ts";

/** Delete her account. Throws (and nothing on this device is cleared) if the server did not delete it. */
export async function deleteAccount(userId: string): Promise<void> {
  await postJSON("/api/account/delete", { confirm: true });
  await forgetThisDevice(userId);
  // A full reload: nothing of hers stays in the page's memory either.
  window.location.replace(withBase("/?account=deleted"));
}

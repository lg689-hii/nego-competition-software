import { Container } from "@cloudflare/containers";
import worker from "./worker.js";
export { ContainerProxy } from "@cloudflare/containers";
export { NegotiationRoom } from "./room.js";

import { storage } from "./storage.js";

export class AccordAPI extends Container {
  defaultPort = 3100;
  sleepAfter = "15m";
  enableInternet = true;
  static outboundByHost = { "storage.accord.internal": storage };
  envVars = {
    ACCORD_CLOUD: "1",
    ...Object.fromEntries(
      Object.entries(this.env).filter(
        ([k, v]) =>
          typeof v === "string" &&
          /^(APP_URL$|ACCORD_KEY$|ACCORD_OWNER$|STRIPE_|MAIL_|RESEND_|GMAIL_|TURNSTILE_)/.test(
            k,
          ),
      ),
    ),
  };
}

export default {
  fetch: worker.fetch,
  async scheduled(_event, env) {
    await env.JOBS.send({ type: "reminders" });
  },
  async queue(batch, env) {
    const res = await env.API.getByName("competition").fetch(
      "http://origin/internal/reminders",
      { method: "POST", headers: { "x-accord": "1" } },
    );
    if (!res.ok) throw Error("Reminder sweep failed");
    batch.ackAll();
  },
};

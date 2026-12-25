import fs from "node:fs";
const config = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
const id = process.env.D1_DATABASE_ID;
if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
  throw Error("Set D1_DATABASE_ID to your provisioned D1 UUID");
delete config.vpc_services;
config.main = "cloudflare/native.js";
config.compatibility_flags = ["nodejs_compat"];
config.durable_objects.bindings.push({ name: "API", class_name: "AccordAPI" });
config.migrations.push({ tag: "v2", new_sqlite_classes: ["AccordAPI"] });
config.containers = [
  {
    class_name: "AccordAPI",
    image: "./Dockerfile",
    max_instances: 1,
    instance_type: "standard-1",
  },
];
config.d1_databases = [
  { binding: "DB", database_name: "accord-events", database_id: id },
];
config.r2_buckets = [{ binding: "BRIEFS", bucket_name: "accord-briefs" }];
config.queues = {
  producers: [{ binding: "JOBS", queue: "accord-reminders" }],
  consumers: [
    { queue: "accord-reminders", max_batch_size: 10, max_retries: 3 },
  ],
};
config.triggers = { crons: ["* * * * *"] };
fs.writeFileSync("wrangler.native.json", JSON.stringify(config, null, 2));

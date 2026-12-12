import { db, transaction } from "../../../lib/server/db";
import { radarPoints, radarSnapshot, recomputeRadar } from "../../../lib/server/radar";
import { assertSafeTestDatabase } from "./test-environment";

assertSafeTestDatabase(new Set(["vektor_test_jury"]));

try {
  const { demoActiveUntil } = await radarSnapshot();
  const observations = [];
  for (const date of process.argv.slice(2)) {
    const at = new Date(date);
    await transaction((client) => recomputeRadar(client, { at, notify: false }));
    const points = await radarPoints({ at });
    const cluster = await db().radarCount.findFirst({
      where: { districtId: "32-15-20", crop: "corn", finding: "disease_common_rust" },
      select: { clustered: true, count: true },
    });
    observations.push({ points: points.map(({ id }) => id).sort(), cluster });
  }
  console.log(JSON.stringify({ demoActiveUntil, observations }));
} finally {
  await db().$disconnect();
}

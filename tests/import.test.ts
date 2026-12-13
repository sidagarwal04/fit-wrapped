import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { readImport } from "../lib/import";
import { readTakeout } from "../lib/takeout";
import { appleReader } from "../lib/apple";

const csv = `\uFEFFDate,Step count,Distance (m),Move Minutes count,Calories (kcal),Running duration (ms)
2026-01-01,0,0,0,1500,
2025-12-31,6500,4900,65,2200,1200000
2025-02-30,30000,9000,400,4000,
`;

test("Fit daily summary preserves years and real zeroes, never infers workouts or active calories", async () => {
  const imported = await readImport(new File([csv], "Daily activity metrics.CSV"));
  assert.deepEqual(imported, { source: "Takeout", days: [
    { date: "2025-12-31", steps: 6500, meters: 4900, minutes: 65 },
    { date: "2026-01-01", steps: 0, meters: 0, minutes: 0 },
  ] });
});

test("Fit archive merges TCX laps and session JSON without double-counting across timezones", async () => {
  const bytes = zipSync({
    "Takeout/Fit/Activities/run.tcx": strToU8(`<Activity Sport="Running">
      <Lap StartTime="2025-12-31T23:00:00Z"><TotalTimeSeconds>900</TotalTimeSeconds><DistanceMeters>2500</DistanceMeters></Lap>
      <Lap StartTime="2025-12-31T23:15:00Z"><TotalTimeSeconds>900</TotalTimeSeconds><DistanceMeters>2600</DistanceMeters></Lap>
    </Activity>`),
    "Takeout/Fit/All Sessions/2026-01-01T00_00_00.000+01_00_RUNNING.json": strToU8(JSON.stringify({
      startTime: "2025-12-31T23:00:00Z", endTime: "2025-12-31T23:30:00Z", fitnessActivity: "running",
      aggregate: [{ metricName: "com.google.step_count.delta", intValue: 5500 }],
    })),
    "Takeout/Fit/All Sessions/sessions.json": strToU8(JSON.stringify({ session: [
      { activityType: 80, startTimeMillis: Date.UTC(2024, 1, 29, 6), activeTimeMillis: "1800000" },
      { fitnessActivity: "sleep", startTime: "2024-02-29T01:00:00Z", endTime: "2024-02-29T05:00:00Z" },
    ] })),
    "Takeout/Fit/Activities/ride.tcx": strToU8(`<Activity Sport="Biking">
      <Lap StartTime="2025-12-31T15:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2300</DistanceMeters>
      <Track><Trackpoint><DistanceMeters>2000</DistanceMeters></Trackpoint></Track></Lap></Activity>`),
    "Takeout/Fit/All Sessions/broken.json": strToU8("{"),
    "Takeout/Fit/Daily activity metrics/Daily activity metrics.csv": strToU8(csv),
  });
  const imported = await readImport(new File([new Uint8Array(bytes)], "takeout.zip"));
  assert.deepEqual(imported, { source: "Takeout", days: readTakeout(bytes, true) });
  const [strength, cycling, run] = imported.days;
  assert.deepEqual(strength, { date: "2024-02-29", steps: 0, missingSteps: true, workouts: [
    { date: "2024-02-29", type: "Strength", minutes: 30, time: "06:00" },
  ] });
  assert.equal(cycling.minutes, 65);
  assert.deepEqual(cycling.workouts, [{ date: "2025-12-31", type: "Cycling", minutes: 10, meters: 2300, time: "15:00" }]);
  assert.deepEqual(run.workouts, [{ date: "2026-01-01", type: "Running", minutes: 30, meters: 5100, steps: 5500, time: "00:00" }]);
});

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [<!ELEMENT Record EMPTY>]>
<HealthData locale="en_US">
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Tom’s Watch" value="310" startDate="2025-12-31 23:55:00 -0500"/>
  <Record sourceName="Tom’s Watch" type="HKQuantityTypeIdentifierStepCount" value="190" startDate="2025-12-31 23:56:00 -0500"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" value="495" startDate="2025-12-31 23:55:00 -0500"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" value="100" startDate="2025-12-31 08:00:00 -0500"/>
  <Record type="HKQuantityTypeIdentifierDistanceWalkingRunning" value="1" unit="mi" startDate="2025-12-31 23:55:00 -0500"/>
  <Record type="HKQuantityTypeIdentifierBasalEnergyBurned" value="250" unit="kcal" startDate="2025-12-31 23:55:00 -0500"/>
  <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" value="41.84" unit="kJ" startDate="2025-12-31 23:55:00 -0500"/>
  <Record type="HKQuantityTypeIdentifierAppleExerciseTime" value="7" unit="min" startDate="2025-12-31 23:55:00 -0500"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeSwimming" duration="1800" durationUnit="s" startDate="2026-01-01 01:01:00 +0530">
    <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceSwimming" sum="1.5" unit="km"/>
    <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" sum="310" unit="kcal"/>
    <WorkoutStatistics type="HKQuantityTypeIdentifierBasalEnergyBurned" sum="50" unit="kcal"/>
  </Workout>
  <Workout workoutActivityType="HKWorkoutActivityTypeYoga" startDate="2026-01-01 05:00:00 +0530" endDate="2026-01-01 06:00:00 +0530" totalEnergyBurned="150" totalEnergyBurnedUnit="kcal"/>
  <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" value="200" unit="kcal" startDate="2026-01-01 05:00:00 +0530"/>
  <ActivitySummary dateComponents="2026-01-01" activeEnergyBurned="500" activeEnergyBurnedUnit="kcal" appleExerciseTime="100"/>
</HealthData>`;

test("Apple export XML, split UTF-8 chunks and ZIP agree on local days, quantities and workouts", async () => {
  const imported = await readImport(new File([xml], "export.xml"));
  assert.deepEqual(imported, { source: "Apple Health", days: [
    { date: "2025-12-31", steps: 600, meters: 1609.344, minutes: 7, kcal: 10 },
    { date: "2026-01-01", steps: 0, missingSteps: true, minutes: 100, kcal: 500, workouts: [
      { date: "2026-01-01", time: "01:01", type: "Swimming", minutes: 30, meters: 1500, kcal: 310 },
      { date: "2026-01-01", time: "05:00", type: "Yoga", minutes: 60, kcal: 150 },
    ] },
  ] });
  const reader = appleReader();
  const bytes = strToU8(xml);
  for (let i = 0; i < bytes.length; i += 7) reader.push(bytes.slice(i, i + 7), i + 7 >= bytes.length);
  assert.deepEqual(reader.finish(), imported.days);
  const zip = zipSync({
    "apple_health_export/export_cda.xml": strToU8("ignored"),
    "apple_health_export/export.xml": bytes,
  });
  const archive = new File([new Uint8Array(zip)], "export.zip");
  assert.deepEqual(await readImport(archive), imported);
  assert.deepEqual(await readImport(archive,{appleOnly:true}), imported);
  assert.deepEqual(await readImport(new File([xml], "EXPORT.XML"),{appleOnly:true}), imported);
});

test("the Apple-only picker rejects standalone Fit files, incomplete exports and cancelled reads", async () => {
  const zip = zipSync({"Takeout/Fit/Daily activity metrics.csv":strToU8(csv)});
  const fit = new File([new Uint8Array(zip)],"export.zip");
  assert.equal((await readImport(fit)).source,"Takeout");
  for (const file of [fit, new File([csv],"Daily activity metrics.csv"), new File([csv],"export.xml"),
    new File([xml.slice(0,-15)],"export.xml"), new File([xml],"export_cda.xml")]) {
    await assert.rejects(readImport(file,{appleOnly:true}));
  }
  const controller = new AbortController();
  const pending = readImport(new File([xml],"export.xml"),{appleOnly:true,signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,/cancelled/);
});

test("large XML is consumed in bounded slices; incomplete or unrelated exports are rejected", async () => {
  const padded = xml.replace("<HealthData", `${" ".repeat(512 * 1024 - 90)}<HealthData`);
  const file = new File([padded], "export.xml");
  file.arrayBuffer = () => { throw new Error("Cannot read this file in one go"); };
  assert.equal((await readImport(file)).days.length, 2);
  await assert.rejects(readImport(new File([xml.slice(0, -15)], "export.xml")));
  await assert.rejects(readImport(new File(["<Other/>"], "export.xml")));
  await assert.rejects(readImport(new File(["{}"], "other.json")));
});

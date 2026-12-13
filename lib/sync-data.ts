import type { Day } from "./recap";

// A TCX filename can contain a personalized label. Normalize it before sending
// anything, and apply the same allowlist again on the server.
export const activities = new Set([
  "Aerobics", "American Football", "Archery", "Australian Football", "Badminton", "Baseball",
  "Basketball", "Beach Volleyball", "Biathlon", "Boxing", "Calisthenics", "Circuit Training",
  "Cricket", "Crossfit", "Curling", "Cycling", "Dancing", "Diving", "Elliptical", "Ergometer",
  "Fencing", "Football", "Frisbee Disc", "Gardening", "Golf", "Gymnastics", "Handball",
  "HIIT", "Hiking", "Hockey", "Horseback Riding", "Housework", "Ice Skating", "Inline Skating",
  "Interval Training", "Jump Rope", "Kayaking", "Kettlebell Training", "Kickboxing", "Kitesurfing",
  "Martial Arts", "Mixed Martial Arts", "Other", "P90x", "Paragliding", "Pilates", "Polo",
  "Racquetball", "Rock Climbing", "Rowing", "Rowing Machine", "Rugby", "Running", "Sailing",
  "Scuba Diving", "Skateboarding", "Skating", "Skiing", "Sledding", "Snowboarding", "Snowshoeing",
  "Soccer", "Softball", "Squash", "Stair Climbing", "Stair Climbing Machine", "Standup Paddleboarding",
  "Strength", "Stretching", "Surfing", "Swimming", "Table Tennis", "Team Sports", "Tennis",
  "Treadmill", "Volleyball", "Walking", "Water Polo", "Windsurfing", "Yoga", "Zumba",
]);

export function uploadDays(additions: Day[]) {
  return additions.map(({ date, steps, missingSteps, meters, minutes, kcal, workouts }) => ({
    date, steps, missingSteps, meters, minutes, kcal,
    workouts: workouts?.map(({ type, time, meters, minutes, steps }) => ({
      date, time: time && /^\d\d:\d\d$/.test(time) ? time : undefined,
      type: activities.has(type) ? type : "Other", meters, minutes, steps,
    })),
  }));
}

import { cs } from "./translations/cs";
import { nl } from "./translations/nl";
import { fr } from "./translations/fr";
import { de } from "./translations/de";
import { it } from "./translations/it";
import { ja } from "./translations/ja";
import { ko } from "./translations/ko";
import { pt } from "./translations/pt";
import { ru } from "./translations/ru";
import { es } from "./translations/es";

export const languages: Record<string, string> = {
  en:"English", cs:"Čeština", nl:"Nederlands", fr:"Français", de:"Deutsch", it:"Italiano",
  ja:"日本語", ko:"한국어", pt:"Português", ru:"Русский", es:"Español",
};

const en = {
  how: "How it works", features:"Features", faq:"FAQ", demo:"Try demo", sample:"Demo",
  review:"2026 in review", line1:"Your year", line2:"in motion.",
  lead:"Turn your steps, workouts, and personal bests into a story you can share.",
  google:"Continue with Google", upload:"Import data", note:"Your data is private. You choose what to share.",
  overview:"Overview", workouts:"Workouts", matchups:"Matchups", stories:"Stories",
  achievements:"Achievements", noAchievements:"No milestones reached in this period’s recorded activity.",
  millionClub:"Million Steps Club", stepClub:"{n}-Step Club", longestStreak:"Longest 10K-step streak",
  marathonEquivalent:"Marathon equivalent", halfEquivalent:"Half marathon equivalent", raceEquivalent:"Race distance equivalent",
  workoutLogged:"Workout logged", workoutClub:"{n}-Workout Club", peakSteps:"Most steps in a month",
  summary:"Activity summary", play:"Play my wrap", daily:"Daily average", week:"Week", month:"Month", year:"Year", all:"All time",
  steps:"Steps", active:"Active time", distance:"Distance", streak:"10K streak", energy:"Active energy", top:"Top activity",
  best:"Best day", days:"Days", tracked:"Recorded days", movement:"Movement style", finished:"Your highlights",
  previous:"Previous", next:"Next", pause:"Pause", resume:"Play", replay:"Replay", close:"Close",
  design:"Customize", image:"Save image", video:"Save video", cancel:"Cancel", empty:"No activity in this period.",
  privacy:"Privacy", terms:"Terms", start:"Get started", importTitle:"Import your activity", choose:"Choose ZIP, CSV or XML",
  connect:"Connect Google Health", loading:"Reading your activity…", data:"Data source", leave:"Exit", trend:"Step trends",
  section:"Explore Fit Wrapped", more:"Learn more", monthlies:"Monthly & yearly wraps", workoutHistory:"Workout history",
  desc1:"Replay your busiest days, streaks, and milestones.", desc2:"See the milestones you’ve earned in Overview.",
  desc3:"Compete with up to 10 friends in a private challenge.", desc4:"See your sessions grouped by day and activity.",
  running:"Running", walking:"Walking", cycling:"Cycling", swimming:"Swimming", strength:"Strength",
  style1:"Streak Machine", style2:"Weekend Warrior", style3:"Distance Hero", style4:"Burst Runner", style5:"Steady Strider",
  question1:"Do I need a watch?", answer1:"No. Phone steps count too. Workout history shows sessions recorded by a supported app or device.",
  question2:"Can I use Apple Health or Google Fit?", answer2:"Yes. Import a Google Fit Takeout or Apple Health export, or connect an eligible Google Health account.",
  question3:"What can I share?", answer3:"Customize any page of your story and save it as an image. In supported browsers, you can also record your wrap as a video.",
  step1:"Connect Google Health or import your activity file.", step2:"Choose a week, month, year, or your full imported history.",
  step3:"Play your wrap, personalize a card, or challenge friends.", joined:"You’ve been invited to a matchup. Connect or import your activity to join.",
  googleInfo:"We request read-only access to your steps, distance, active time, energy and workouts from January 1 of this year through today. Our server doesn’t store your activity history.",
  sessionInfo:"This tab temporarily saves imported activity so you can refresh the page. Choose Exit to clear it.",
  healthRequired:"Even if you already use Google Fit, Fit Wrapped needs a Google Health profile to import your activity automatically.",
  checkingHealth:"Connecting to Google Health…",
  unlinkedTitle:"Set up Google Health",
  unlinkedInfo:"You signed in with Google, but this account isn’t linked to a Google Health profile. Link one to import your activity automatically.",
  setupHelp:"How to set up Google Health",
  linkProfile:"Use the same Google account to create a Google Health profile or move your existing Fitbit account.",
  setupProfile:"Set up my profile",
  fitHistory:"For Google Fit history on Android",
  syncFit:"In Google Fit → Profile → Settings, turn on “Sync Fit with Health Connect”.",
  linkHistory:"In the Google Health app, open Connections → Partner apps. Choose “Sync your favorite health apps” to set up Health Connect, or “Manage Health Connect” if already connected.",
  historyAccess:"Allow Google Health to read fitness data and past activity. Some history may not sync.",
  linkReturn:"Return here and continue with the same Google account.",
  retry:"Try again", importFit:"Skip setup and import a Google Fit file",
  setup:"Google sign-in is not configured yet. Try a local import or the demo.",
  fitFile:"Select only Fit in Google Takeout. Choose the ZIP or Daily activity metrics.csv.",
  appleFile:"In Health, open your profile, then Export All Health Data. Choose the ZIP or export.xml.",
  local:"Files are read in this browser and never uploaded.",
  range:"Date range",
  bestMonth:"Best month", day10:"Days with 10K steps", leaderboard:"Challenge friends",
};

export type Copy = typeof en;
const dictionaries: Record<string, Copy> = { en, cs, nl, fr, de, it, ja, ko, pt, ru, es };

export function copy(locale: string): Copy {
  const [language] = locale.toLowerCase().split(/[-_]/, 1);
  return Object.hasOwn(dictionaries, language) ? dictionaries[language] : en;
}

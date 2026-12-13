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
  overview:"Overview", workouts:"Workouts", goals:"Goals", matchups:"Matchups", stories:"Stories",
  summary:"Activity summary", play:"Play my wrap", daily:"Daily average", week:"Week", month:"Month", year:"Year", all:"All time",
  steps:"Steps", active:"Active time", distance:"Distance", streak:"10K streak", energy:"Active energy", top:"Top activity",
  best:"Best day", days:"Days", tracked:"Recorded days", movement:"Movement style", finished:"Your highlights",
  previous:"Previous", next:"Next", pause:"Pause", resume:"Play", replay:"Replay", close:"Close",
  design:"Customize", image:"Save image", video:"Save video", cancel:"Cancel", empty:"No activity in this period.",
  privacy:"Privacy", terms:"Terms", start:"Get started", importTitle:"Import your activity", choose:"Choose ZIP, CSV or XML",
  connect:"Connect Google Health", loading:"Reading your activity…", data:"Data source", leave:"Exit", trend:"Step trends",
  section:"Explore Fit Wrapped", more:"Learn more", monthlies:"Monthly & yearly wraps", cards:"Workout cards",
  desc1:"Replay your busiest days, streaks, and milestones.", desc2:"Track workouts, steps, distance, and active hours.",
  desc3:"Compete with up to 10 friends in a private challenge.", desc4:"Design a race bib, receipt, or poster with your own photo.",
  running:"Running", walking:"Walking", cycling:"Cycling", swimming:"Swimming", strength:"Strength",
  style1:"Streak Machine", style2:"Weekend Warrior", style3:"Distance Hero", style4:"Burst Runner", style5:"Steady Strider",
  question1:"Do I need a watch?", answer1:"No. Phone steps count too. Workout cards require recorded sessions from a supported source.",
  question2:"Can I use Apple Health or Google Fit?", answer2:"Yes. Import a Google Fit Takeout or Apple Health export, or connect an eligible Google Health account.",
  question3:"What can I share?", answer3:"Save any story page as an image, customize a workout card, or record your wrap as a video in a supported browser.",
  step1:"Connect Google Health or import your activity file.", step2:"Choose a week, month, year, or your full imported history.",
  step3:"Play your wrap, personalize a card, or challenge friends.", joined:"You’ve been invited to a matchup. Connect or import your activity to join.",
  googleInfo:"Allow read-only access to your activity and fitness data. Our server requests your steps, distance, active time, energy, and workouts from January 1 of this year through today. It doesn’t save your activity history.",
  sessionInfo:"This tab temporarily saves imported activity so you can refresh the page. Choose Exit to clear it.",
  healthRequired:"Automatic import requires a Google Health profile. You can skip this by importing a Google Fit file.",
  checkingHealth:"Connecting to Google Health…",
  unlinkedTitle:"Link your Google account",
  unlinkedInfo:"Sign-in worked, but this account isn’t linked to Google Health yet.",
  linkProfile:"Use the same Google account to create a Google Health profile or move your existing Fitbit account.",
  linkHistory:"For Google Fit history on Android, let Google Health read past activity through Health Connect.",
  linkReturn:"Return here and retry with the same account.",
  retry:"Try again", importFit:"Import Google Fit data instead",
  setup:"Google sign-in is not configured yet. Try a local import or the demo.",
  fitFile:"Select only Fit in Google Takeout. Choose the ZIP or Daily activity metrics.csv.",
  appleFile:"In Health, open your profile, then Export All Health Data. Choose the ZIP or export.xml.",
  local:"Files are read in this browser and never uploaded.",
  importInstead:"Use an import instead", range:"Date range",
  bestMonth:"Best month", day10:"Days with 10K steps", leaderboard:"Challenge friends",
};

export type Copy = typeof en;
const dictionaries: Record<string, Copy> = { en, cs, nl, fr, de, it, ja, ko, pt, ru, es };

export function copy(locale: string): Copy {
  const [language] = locale.toLowerCase().split(/[-_]/, 1);
  return Object.hasOwn(dictionaries, language) ? dictionaries[language] : en;
}

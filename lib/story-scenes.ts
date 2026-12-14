import type { StoryCard } from "./artwork";
import type { Recap } from "./recap";
import { drawInviteCode, inviteHost } from "./story-invite";
import { frames, type AspectRatio } from "./story-size";

// Scene identity follows the metric, even when a source skips half the deck.
export type Scene =
  | { kind: "steps" | "distance" | "best" | "streak" | "workouts" | "time" | "energy" | "summary" | "invite" }
  | { kind: "title"; lines: [string, string, string, string] }
  | { kind: "month"; daily: (number | null)[]; offset: number }
  | { kind: "weekday"; means: number[]; labels: string[]; top: number }
  | { kind: "style"; style: Recap["personality"] };

type C = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const tau = 2 * Math.PI;
const black = "#12102a", paper = "#fff9e9", lime = "#d6ff3f", pink = "#ff74bb", gold = "#ffd635";
const wave = (p: number) => Math.sin(tau * p);
const ease = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;

function gradient(c: C, from: number, to: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, from, 0, to);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function box(c: C, color: Paint, x: number, y: number, w: number, h: number, r = 0) {
  c.fillStyle = color;
  if (!r) return c.fillRect(x, y, w, h);
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function disc(c: C, color: Paint, x: number, y: number, r: number) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

// Only fixed illustration outlines are cached. Animated geometry is drawn directly.
const paths = new Map<string, Path2D>();
function shape(c: C, d: string, fill: Paint | null, stroke?: string, width = 12) {
  let path = paths.get(d);
  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  if (fill) { c.fillStyle = fill; c.fill(path); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
}

function star(c: C, color: Paint, x: number, y: number, r: number, points = 4, ratio = .26, angle = 0) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = angle + i * Math.PI / points;
    const size = i % 2 ? r * ratio : r;
    c.lineTo(x + Math.sin(a) * size, y - Math.cos(a) * size);
  }
  c.closePath();
  c.fill();
}

function label(c: C, value: string, y: number, size: number, color: string,
  max = 940, x = 540, weight = 900, align: CanvasTextAlign = "center") {
  c.font = `${weight} ${size}px "Outfit Variable", sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(value, x, y, max);
}

function brandIcon(c: C, x: number, y: number, scale = 1) {
  // Draw app/icon.svg synchronously, including on the first exported frame.
  box(c, "#ffffff", x, y, 78 * scale, 78 * scale, 20 * scale);
  c.save();
  c.translate(x + 9 * scale, y + 9 * scale);
  c.scale(1.25 * scale, 1.25 * scale);
  const fold = c.createLinearGradient(1, 11, 8.2, 45);
  fold.addColorStop(0, "#132b98");
  fold.addColorStop(1, "#1967ed");
  shape(c, "M12 11 25 15 17 39Q15 45 8 45H1Z", fold);
  shape(c, "M7 27 12 11Q14.5 3 24 3H47L45 9Q43 15 36 15H23Q12 15 7 27Z", "#1967ed");
  shape(c, "M1 45 6 30Q9 21 19 21H38L36 27Q34 33 27 33H17Q6 33 1 45Z", "#0cc9aa");
  c.restore();
}

function header(c: C, color: string, card: StoryCard) {
  brandIcon(c, 64, 56);
  label(c, "Fit Wrapped", 95, 45, color, 285, 158, 800, "left");
  if (card.demoLabel) label(c, card.demoLabel, 95, 41, color, 535, 470, 650, "left");
}

function heroHeading(c: C, card: StoryCard, headerColor: string, y: number, color = headerColor, width = 940) {
  header(c, headerColor, card);
  label(c, card.eyebrow, y, 68, color, width, 540, 750);
}

// Fit long localized names and date ranges before letting canvas condense the letters.
function fittedSize(c: C, value: string, size: number, width: number, minimum: number) {
  c.font = `900 ${size}px "Outfit Variable", sans-serif`;
  const fit = Math.round(size * width / c.measureText(value).width);
  return Math.max(minimum, Math.min(size, fit));
}

function heroTitle(c: C, value: string, y: number, size: number, color: string, width = 940) {
  label(c, value, y, fittedSize(c, value, size, width, 80), color, width);
}

function stats(c: C, card: StoryCard, y: number, color: string, accent = color, labelSize = 39) {
  if (!card.stats.length) return;
  const width = 950 / card.stats.length;
  card.stats.forEach(({ value, label: name }, i) => {
    const x = 65 + (i + .5) * width;
    if (i) box(c, color + "70", x - width / 2, y - 53, 3, 118);
    label(c, value, y - 24, 75, accent, width - 36, x, 800);
    label(c, name, y + 51, labelSize, color, width - 32, x, 550);
  });
}

function ribbon(c: C, y: number, angle: number, bg: string, fg: string, value: string) {
  c.save();
  c.translate(540, y);
  c.rotate(angle);
  box(c, bg, -650, -82, 1300, 164);
  for (const side of [-1, 1]) star(c, fg, side * 444, 0, 47, 8, .48);
  label(c, value, 0, 92, fg, 746, 0);
  c.restore();
}

function confetti(c: C, p: number, colors: string[], edgesOnly = false) {
  for (let i = 0; i < 58; i++) {
    c.save();
    const drift = wave(p + i * .17);
    const x = edgesOnly ? (i % 2 ? 1050 : 30) + drift * 15 : (i * 397) % 1100 + drift * 52;
    c.translate(x, (i * 211 + p * 960) % 1920);
    if (edgesOnly) c.scale(.65, .65);
    c.rotate(i * 1.4 + tau * p);
    const color = colors[i % colors.length];
    if (i % 5) box(c, color, -9, -22, 18, 44, 3);
    else star(c, color, 0, 0, 39);
    c.restore();
  }
}

function title(c: C, card: StoryCard, scene: Extract<Scene,{kind:"title"}>, p: number) {
  box(c, gradient(c, 0, 1920, "#1d1467", "#4146ff", "#3722bd", "#18134a"), 0, 0, 1080, 1920);
  // Sweeping track lanes wrap around the logo and reappear below the finish tape.
  for (const y of [0, 1190]) {
    c.save();
    c.translate(0, y + 26 * wave(p));
    for (const [color, width] of [[black,236], [pink,212], [black,134], ["#45edd2",110], [black,32]] as const) {
      shape(c, "M-160 88 Q392 839 1230 66", null, color, width);
    }
    c.restore();
  }
  titleEmblem(c, card, p);
  titleType(c, scene, p);
}

function titleEmblem(c: C, card: StoryCard, p: number) {
  const pop = ease(p * 5);
  c.save();
  c.translate(540, 355 + 12 * wave(2*p));
  const scale = .74 + .26 * pop;
  c.scale(scale, scale);
  star(c, black, 0, 0, 334, 14, .72, p * .45);
  star(c, gold, 0, 0, 312, 14, .72, p * .45);
  c.rotate(-.16 + .09 * wave(2*p) - .35 * (1 - pop));
  box(c, black, -181, -181, 376, 391, 94);
  brandIcon(c, -170, -170, 340/78);
  c.restore();
  star(c, paper, 159, 551, 86 + wave(3*p) * 20);
  star(c, lime, 884, 132, 76, 4, .24, .18);
  star(c, pink, 960, 573, 53, 7, .54, p);
  if (card.demoLabel) {
    box(c, paper, 44, 48, 246, 88, 44);
    label(c, card.demoLabel, 92, 48, black, 210, 167, 800);
  }
}

function titleType(c: C, scene: Extract<Scene,{kind:"title"}>, p: number) {
  const [owner, first, second, period] = scene.lines;
  const pop = ease(p * 5);
  const scale = .74 + .26 * pop;
  // Measure the complete badge, including possessives and joined Unicode glyphs.
  c.save();
  c.translate(540, 796);
  c.rotate(-.065);
  c.scale(scale, scale);
  c.font = `900 132px "Outfit Variable", sans-serif`;
  const measured = c.measureText(owner).width;
  const w = Math.max(380, Math.min(810, measured) + 128);
  const size = Math.min(132, Math.floor(132 * 810 / measured));
  box(c, black, -w/2-10, -97, w+20, 212, 44);
  box(c, pink, -w/2, -87, w, 174, 35);
  label(c, owner, 1, Math.max(50, size), black, w-86, 0);
  c.restore();

  c.save();
  c.translate(540, 1136);
  c.scale(.86 + .14 * pop, .86 + .14 * pop);
  c.transform(1, -.065, -.08, 1, 0, 0);
  for (const [word, y, max, color] of [[first,-100,244,paper],[second,110,210,lime]] as const) {
    const size = fittedSize(c, word, max, 948, 158);
    label(c, word, y+17, size, black, 948, 0);
    label(c, word, y, size, color, 948, 0);
  }
  c.restore();

  c.save();
  c.translate(540, 1510);
  c.rotate(-.065);
  box(c, black, -600, -106, 1200, 228);
  box(c, paper, -600, -95, 1200, 190);
  for (const side of [-1,1]) for (let i = 0; i < 16; i++) {
    const x = 430 + (i % 4) * 47.5;
    if ((i + Math.floor(i/4)) % 2) box(c, black, side*x, -95 + Math.floor(i/4)*47.5, side*47.5, 47.5);
  }
  label(c, period, 1, fittedSize(c, period, 139, 818, 68), black, 818, 0);
  c.restore();
  star(c, lime, 183, 1710, 78, 4, .26, -.16);
  star(c, paper, 901, 1666, 58 + 14 * wave(3*p));
}

function steps(c: C, card: StoryCard, p: number) {
  box(c, gradient(c, 0, 1920, "#243cff", "#455dff", "#1919a4"), 0, 0, 1080, 1920);
  header(c, paper, card);
  c.save();
  c.translate(540, 365);
  c.transform(1, -.075, -.18, 1, 0, 0);
  label(c, card.title, 14, 267, black, 963, 0);
  label(c, card.title, -4, 267, lime, 963, 0);
  label(c, card.subtitle.toUpperCase(), 206, 104, paper, 800, 0);
  c.restore();
  shoe(c, p);
  for (let i = 0; i < 2; i++) box(c, paper, 70, 1530 + i * 13, 940, 4);
  stats(c, card, 1670, paper, lime);
}

function shoe(c: C, p: number) {
  c.save();
  c.translate(540, 1060);
  c.rotate(-.35);
  // Track lanes and speed lines behind the flying shoe.
  for (let i = -3; i <= 3; i++) {
    box(c, "#ffffff45", -780, i * 91, 1560, 4);
    box(c, [lime,pink,paper][(i+3)%3], 820 - (p * 3200 + (i+3) * 612) % 2100, i * 91 - 8, 380, 19, 10);
  }
  c.translate(-440 - (1 - ease(p * 5)) * 560, -245 + 25 * wave(2*p));
  c.rotate(.045 * wave(2*p));
  shape(c, "M95 156 Q15 50 87 42 L147 130", pink, black, 15);
  shape(c, "M24 339 L83 130 Q94 80 142 121 Q233 193 302 108 L327 48 Q351 10 397 46 L628 238 Q666 266 768 272 Q863 283 870 370 L655 441 L85 419Z", paper, black, 18);
  shape(c, "M74 159 Q194 251 309 147 L453 292 L298 363 L23 345Z", lime, black);
  shape(c, "M40 263 L108 243 L198 341 L72 364 L17 335Z", "#3946ff", black);
  shape(c, "M448 111 L638 245 L738 276 L621 355 L422 286Z", pink, black);
  shape(c, "M122 299 L394 165 L340 259 L563 226 L267 384 L326 285Z", "#ff543b", black, 13);
  shape(c, "M18 333 C191 308 420 432 663 319 Q807 250 865 338 Q926 401 791 455 Q581 533 255 453 L33 430 Q-4 407 18 333Z", paper, black, 18);
  shape(c, "M20 392 Q422 430 563 446 Q810 426 883 361 Q912 442 755 478 Q600 524 272 462 L28 439Z", lime, black, 14);
  for (let i = 0; i < 5; i++) {
    const x = 356 + i * 43, y = 102 + i * 32;
    disc(c, black, x, y, 17);
    c.save();
    c.translate(x, y);
    c.rotate(-.86);
    box(c, black, -11,-17,111,34,17);
    box(c, paper,-4,-9,94,18,9);
    c.restore();
  }
  c.restore();
  star(c, paper, 142, 806, 73 + 12 * wave(3*p));
  star(c, lime, 915, 1260, 100, 4, .2, .15);
  star(c, pink, 855, 1390, 43);
}

function distance(c: C, card: StoryCard, p: number) {
  box(c, gradient(c, 0, 1160, "#140f42", "#52209c", "#e74598", "#ff964d"), 0, 0, 1080, 1920);
  for (let i = 1; i <= 66; i++) {
    const x = i * 233 % 1080, y = i * 167 % 850;
    if (y < 540 && x > 70 && x < 1010) continue;
    star(c, paper, x, y, (i%6 ? 5 : 23) * (1 + .35 * wave(i*.23 + p*2)));
  }
  header(c, paper, card);
  label(c, card.subtitle.toUpperCase(), 266, 70, "#ffc088", 908);
  label(c, card.title, 428, 189, paper);
  sunset(c, p);
  stats(c, card, 1687, paper, "#ffce8b");
}

function sunset(c: C, p: number) {
  const y = 944 + 180 * (1 - ease(3*p));
  c.save();
  c.beginPath();
  c.arc(540, y, 334, 0, tau);
  c.clip();
  const sun = gradient(c, y-334, y+180, "#fff99a", "#ff944d", "#ff406f");
  box(c, sun, 200, y-340, 680, 228);
  for (let i = 0; i < 10; i++) box(c, sun, 200, y-109+i*43, 680, 40-i*3);
  c.restore();
  shape(c, "M0 812 L138 950 L209 911 L416 1092 L593 1070 L813 890 L854 922 L1080 733 V1260 H0Z", "#8c377f");
  shape(c, "M0 894 L214 1028 L275 1000 L478 1119 H616 L780 1013 L846 1046 L1080 901 V1440 H0Z", "#502171");
  shape(c, "M0 1044 L294 1119 L505 1136 L803 1109 L1080 1010 V1920 H0Z", gradient(c, 1060, 1700, "#291659", "#120f33"));
  // Foreshortened bends, with the center line travelling towards the viewer.
  const road = (t: number) => 540 + 135 * Math.sin(t * 8.8) * Math.sin(Math.PI * t);
  const depth = (t: number) => 1135 + 465*t*t;
  for (const [extra, color] of [[1.12,"#ff6296"],[1.06,"#ffd594"],[1,"#352660"]] as const) {
    c.beginPath();
    for (const side of [-1,1]) for (let i = 0; i <= 64; i++) {
      const t = side === -1 ? i/64 : 1-i/64;
      c.lineTo(road(t)+side*extra*(6+346*t*t), depth(t));
    }
    c.fillStyle = color;
    c.fill();
  }
  for (let i = 0; i < 14; i++) {
    const t = ((i + p*10) % 14)/14, to = Math.min(1,t+.035);
    c.lineWidth = 2 + 18*t*t;
    c.strokeStyle = paper;
    c.beginPath();
    c.moveTo(road(t),depth(t));
    c.lineTo(road(to),depth(to));
    c.stroke();
  }
  box(c, gradient(c, 1450, 1600, "#120f3300", "#120f33"), 0, 1450, 1080, 470);
}

function best(c: C, card: StoryCard, p: number) {
  box(c, "#ffcb1a", 0, 0, 1080, 1920);
  star(c, "#ffdf54", 540, 680, 1620, 29, .12, .16*p);
  confetti(c, p, ["#ff6c4e", "#623aff", paper, "#12b58e"]);
  box(c, gold, 0, 0, 1080, 158);
  trophy(c, p);
  ribbon(c, 1152, -.063, black, gold, card.subtitle);
  box(c, paper, 0, 1288, 1080, 632);
  heroHeading(c, card, black, 1440, "#6336ca");
  heroTitle(c, card.title, 1590, 136, black);
}

function trophy(c: C, p: number) {
  c.save();
  c.translate(540, 598 + 35*wave(p));
  const scale = .68 + .32*ease(5*p);
  c.scale(scale,scale);
  c.rotate(.1*wave(p*2)-.07);
  const metal = c.createLinearGradient(-257, 0, 257, 0);
  ["#ff9013","#fff485","#fffde6","#ffc600","#ff9200","#ffeb75"].forEach((v,i)=>metal.addColorStop(i/5,v));
  const handles = "M-208 -199 H-365 Q-384 59 -145 55 M208 -199 H365 Q384 59 145 55";
  shape(c, handles, null, black, 80);
  shape(c, handles, null, paper, 50);
  shape(c, "M-48 85 H48 Q21 220 155 235 L169 271 H-169 L-155 235 Q-21 220 -48 85Z", metal, black, 18);
  shape(c, "M-255 -270 H255 Q241 142 0 142 Q-241 142 -255 -270Z", metal, black, 19);
  box(c, black, -286,-306,572,79,38);
  box(c, metal, -268,-290,536,46,23);
  star(c, black, 0,-66,131,5,.5);
  star(c, "#ff9734", 0,-66,92,5,.5);
  box(c, black,-202,253,404,112,20);
  box(c, gold,-96,274,192,66,8);
  label(c,"#1",307,58,black,135,0);
  c.restore();
  star(c, "#ffffff", 799, 330, 114 + wave(3*p)*28);
  star(c, paper, 185, 909, 73);
}

function month(c: C, card: StoryCard, scene: Extract<Scene,{kind:"month"}>, p: number) {
  box(c, "#ff93c4", 0, 0, 1080, 1920);
  for (let i = -2; i < 13; i++) {
    c.save();
    c.translate(i*145 + p*145, 170);
    c.rotate(.31);
    box(c, "#ffabd1", 0, 0, 66, 1950);
    c.restore();
  }
  heroHeading(c, card, black, 220, "#50209a");
  heroTitle(c, card.title, 347, 146, black);
  calendar(c, scene, p);
  ribbon(c, 1675, .055, "#6024bc", paper, card.subtitle);
}

function calendar(c: C, scene: Extract<Scene,{kind:"month"}>, p: number) {
  c.save();
  c.translate(540, 1014);
  const scale = .89 + .11*ease(p*5);
  c.scale(scale,scale);
  c.rotate(-.09 + .04*wave(p));
  box(c, black,-421,-427,890,926,55);
  box(c, black,-445,-461,890,926,55);
  box(c, paper,-430,-446,860,896,39);
  box(c, "#ff4a4d",-430,-446,860,160,39);
  box(c, "#ff4a4d",-430,-394,860,115);
  for (let i = -3; i <= 3; i++) {
    disc(c, black,i*111,-362,36);
    box(c, black,i*111-22,-512,44,163,22);
    box(c, paper,i*111-12,-502,17,130,9);
  }
  const peak = Math.max(...scene.daily.map(v => v ?? 0));
  const rows = Math.ceil((scene.offset+scene.daily.length)/7);
  scene.daily.forEach((v, i) => {
    const slot = scene.offset+i, x = ((slot%7)-3)*113;
    const y = -251 + (Math.floor(slot/7)+.5)*665/rows;
    const radius = 50 * ease(6*p - i*.058);
    if (v === peak) star(c, gold, x,y,1.28*radius,10,.77,p);
    else if (v != null && v > 0) disc(c, v >= peak*.65 ? "#fa669c" : "#ffd1e1", x,y, radius * (.62+.38*v/peak));
    label(c, String(i+1), y, 44, v == null ? "#a99fa6" : black, 80, x, 730);
  });
  c.restore();
  star(c, paper, 116, 548, 96, 4, .23, .15);
  star(c, gold, 944, 1364, 92, 7, .48, p*.5);
}

const mint = "#67ffc7";
function weekday(c: C, card: StoryCard, scene: Extract<Scene,{kind:"weekday"}>, p: number) {
  box(c, "#081925", 0, 0, 1080, 1920);
  heroHeading(c, card, mint, 216, paper);
  heroTitle(c, card.title, 354, 170, mint);
  label(c, card.subtitle, 512, 75, paper);
  equalizer(c, scene, p);
  stats(c, card, 1680, paper, mint, 48);
}

function equalizer(c: C, scene: Extract<Scene,{kind:"weekday"}>, p: number) {
  const peak = scene.means[scene.top];
  for (let i = 0; i < 7; i++) {
    const x = 144 + i*132;
    const height = (scene.means[i]/Math.max(1,peak))*591*ease(p*4-i*.13);
    const color = i === scene.top ? lime : [mint,"#40b3ff","#9083ff"][i%3];
    for (let j=0;j<17;j++) {
      const h = Math.min(28, Math.max(0, height - j*35));
      box(c, "#163648", x-52, 1280-j*35, 104, 28, 6);
      if (h) box(c, color, x-52, 1308-j*35-h, 104, h, 6);
    }
    if (i === scene.top) {
      star(c, lime, x, 1253-height+9*wave(3*p), 47, 5, .5);
      disc(c, lime,x,1401,54);
    }
    label(c, scene.labels[i], 1401, 53, i === scene.top ? black : paper, 95,x,780);
  }
  for (let i=0;i<96;i++) {
    const h = 18 + 50 * Math.abs(wave(i*.045+p*2)*wave(i*.014+p));
    box(c, mint, 64+i*10, 1540-h/2, 5,h,3);
  }
}

function streak(c: C, card: StoryCard, p: number) {
  box(c, gradient(c, 0, 1920, "#1a1026","#5b1223","#ee3918"), 0,0,1080,1920);
  header(c, paper, card);
  flame(c, p);
  label(c, card.title, 1250, 215, "#601a2b");
  label(c, card.title, 1236, 215, paper);
  label(c, card.subtitle.toUpperCase(), 1426, 78, "#fff889");
  box(c,"#280f20",0,1540,1080,380);
  stats(c, card, 1660, paper, "#ff9955");
}

function flame(c: C, p: number) {
  for (let i=0;i<60;i++) {
    const x = (i*307)%1080 + wave(2*p+i*.1)*36;
    const y = 1220 - (i*413+p*1040)%1040;
    box(c, i%2 ? "#ff6040" : "#ffb740", x,y, 7+i%9, 15+i%34,8);
  }
  c.save();
  c.translate(540,1073);
  c.scale(.95+.04*wave(3*p), .93+.07*wave(4*p+.5));
  shape(c, "M0 0 C-322 0 -511 -257 -310 -574 Q-283 -414 -198 -427 C-272 -673 68 -752 -19 -951 Q244 -864 209 -488 Q342 -536 330 -661 C531 -255 357 0 0 0", "#ff4824", "#ff8251", 14);
  shape(c, "M0 -15 C-270 -10 -365 -268 -206 -384 Q-181 -298 -115 -279 C-199 -557 113 -554 54 -755 Q199 -623 137 -307 Q230 -316 256 -451 C360 -230 249 -22 0 -15", gold);
  shape(c, "M0 -26 Q-228 -53 -130 -263 Q-57 -224 2 -453 Q67 -413 103 -229 Q131 -240 162 -292 Q235 -56 0 -26", "#fff693");
  // A tiny, determined face.
  for (const side of [-1,1]) {
    c.save();
    c.translate(side*103,-248);
    c.rotate(side*.16);
    box(c, black,-23,-44,46,88,23);
    disc(c, paper,-6,-19,9);
    c.restore();
  }
  shape(c, "M-46 -189 Q0 -121 46 -189", null, black, 19);
  c.restore();
}

function workouts(c: C, card: StoryCard, p: number) {
  box(c, "#bc98ff",0,0,1080,1920);
  c.save();
  c.beginPath();
  c.rect(0,163,1080,1330);
  c.clip();
  for (let i=0;i<27;i++) for (let j=0;j<26;j++) {
    disc(c, "#9465ec",i*42,200+j*45,3+j*.25);
  }
  const y = 720;
  star(c, black,540,y,780,15,.46,.15*p);
  star(c, gold,540,y,730,15,.46,.15*p);
  star(c, paper,540,y,545,11,.61,-.19*p);
  c.restore();
  header(c, black, card);
  dumbbell(c, p, card.title);
  ribbon(c, 1321,-.095,black,paper,card.subtitle.toUpperCase());
  stats(c,card,1644,black);
}

function dumbbell(c: C, p: number, value?: string) {
  c.save();
  c.translate(540,720 + 46*wave(2*p));
  c.rotate(-.27 + .11*wave(2*p));
  const scale = .75+.25*ease(5*p);
  c.scale(scale,scale);
  box(c, black,-480,-80,960,160,30);
  box(c, "#a2adff",-465,-60,930,120,19);
  box(c, paper,-461,-52,922,39,12);
  for (const side of [-1,1]) {
    c.save();
    c.scale(side,1);
    for (const [x,h] of [[310,184],[182,252]]) {
      box(c, black,x,-h,134,2*h,40);
      box(c, "#4733cb",x+15,15-h,104,2*h-30,27);
      box(c, "#7760ff",x+15,15-h,77,2*h-67,27);
      box(c, paper,x+27,35-h,30,92,15);
    }
    c.restore();
  }
  box(c, black,-189,-167,378,334,63);
  if (value) label(c, value, -4, 194, paper, 335, 0);
  else star(c, gold, 0, 0, 127, 5, .53);
  c.restore();
  star(c, paper, 186,394,79);
  star(c, paper, 882,1007,90);
}

function time(c: C, card: StoryCard, p: number) {
  box(c, lime,0,0,1080,1920);
  header(c,black,card);
  label(c,card.subtitle.toUpperCase(),290,102,black);
  stopwatch(c, p, card.title);
  stats(c,card,1660,black);
}

function stopwatch(c: C, p: number, value?: string) {
  c.save();
  c.translate(540,997);
  c.rotate(-.17);
  box(c,black,-60,-520,120,144);
  box(c,black,-121,-572,242,108,32);
  box(c,"#7566ff",-104,-556,208,71,17);
  for (const side of [-1,1]) {
    c.save();
    c.rotate(side*.76);
    box(c,black,-78,-494,156,127,25);
    box(c,pink,-60,-476,120,60,12);
    c.restore();
  }
  disc(c,black,0,34,448);
  disc(c,black,0,0,448);
  disc(c,paper,0,0,429);
  disc(c,black,0,0,403);
  for (let i=0;i<60;i++) {
    const major = i%5===0;
    box(c,major ? lime : paper,major ? -8 : -4,-377,major ? 16 : 8,major ? 50 : 23,5);
    c.rotate(tau/60);
  }
  c.rotate(.17);
  c.save();
  c.rotate(tau*(p*2+.12));
  box(c,"#ff614f",-10,-359,20,453,10);
  c.restore();
  if (value) {
    box(c,"#7361ff",-377,-124,754,248,53);
    label(c,value,0,154,paper,713,0);
  } else {
    c.rotate(-.88 + .4*p);
    box(c, "#7361ff", -25, -267, 50, 278, 25);
    disc(c, paper, 0, 0, 53);
    disc(c, "#ff614f", 0, 0, 28);
  }
  c.restore();
}

function energy(c: C, card: StoryCard, p: number) {
  box(c,gradient(c,0,1920,"#241250","#6819cf","#151246"),0,0,1080,1920);
  header(c,paper,card);
  bolt(c, p);
  label(c,card.title,1477,176,paper);
  label(c,card.subtitle,1666,89,gold);
}

function bolt(c: C, p: number) {
  for (let i=0;i<19;i++) {
    c.save();
    c.translate(540,827);
    c.rotate(i*tau/19 + .15*p);
    c.scale(1,.71 + wave(i*.34+p*2)*.14);
    shape(c,"M0 100 L-48 366 L37 331 L-19 649 L81 294 L-12 327Z","#9b7aff");
    c.restore();
  }
  c.save();
  c.translate(0,40*wave(p*2));
  shape(c,"M560 298 L213 906 H491 L347 1314 L875 664 H609 L799 298Z",gold,black,32);
  shape(c,"M579 330 L274 874 H342 L619 330Z",paper);
  c.restore();
  star(c,paper,844,474,85);
  star(c,paper,199,1099,66);
}

function style(c: C, card: StoryCard, scene: Extract<Scene,{kind:"style"}>, p: number) {
  const foil = gradient(c,0,1920,"#9490ff","#96fff6","#fbe3fc","#ff95ce","#a394fa");
  box(c,foil,0,0,1080,1920);
  c.save();
  c.translate(540,878);
  c.rotate(.045*wave(p)-.045);
  box(c,black,-435,-623,922,1324,68);
  box(c,black,-461,-652,922,1324,68);
  box(c,paper,-444,-635,888,1290,53);
  character(c, scene, p);
  c.restore();
  star(c,paper,103,479,98);
  star(c,paper,941,1080,85);
  heroHeading(c, card, black, 1200, "#6336ca", 780);
  heroTitle(c,card.title,1310,106,black,780);
  label(c,card.subtitle,1425,55,black,766,540,620);
  stats(c,card,1680,black);
}

function character(c: C, scene: Extract<Scene,{kind:"style"}>, p: number) {
  box(c,black,-416,-607,832,838,38);
  for (let i=0;i<34;i++) {
    star(c, [pink,paper,"#83f7ff"][i%3], (i*173)%768-384, (i*301)%724-538, 14+10*wave(p*2+i*.35));
  }
  c.translate(0,-188+18*wave(2*p));
  c.scale(.93,.93);
  c.rotate(.12*wave(p));
  switch (scene.style) {
    case "Weekend Warrior":
      for(let i=0;i<12;i++) {
        disc(c,pink,0,-236,115);
        c.rotate(tau/12);
      }
      disc(c,gold,0,0,222);
      break;
    case "Streak Machine":
      box(c,"#bcc7ff",-14,-341,28,153);
      disc(c,pink,0,-358,52);
      box(c,"#7866ff",-358,-90,716,181,62);
      box(c,"#b7eaff",-285,-245,570,508,112);
      break;
    case "Burst Runner":
      star(c,"#ff7856",0,0,384,12,.69);
      break;
    case "Distance Hero":
      star(c,lime,0,0,407,5,.55);
      break;
    case "Steady Strider":
      star(c,gold,0,0,353,20,.8);
      break;
  }
  // A wraparound visor, with reflections that sweep as the card tilts.
  shape(c,"M-229 -83 H229 L207 17 Q198 87 112 83 Q37 82 24 11 L0 -11 L-24 11 Q-37 82 -112 83 Q-198 87 -207 17Z",black);
  for (const x of [-147,92]) {
    c.save();
    c.translate(x+12*wave(p),-56);
    c.transform(1,0,-.42,1,0,0);
    box(c,paper,0,0,21,90);
    box(c,paper,35,0,10,90);
    c.restore();
  }
  shape(c,"M-83 118 Q0 188 87 106",null,black,22);
}

function summary(c: C, card: StoryCard, p: number) {
  box(c,black,0,0,1080,1920);
  c.save();
  c.beginPath();
  c.rect(0,154,1080,540);
  c.clip();
  confetti(c,p,[lime,pink,gold,"#8273ff","#53f5dc"],true);
  c.restore();
  heroHeading(c, card, paper, 220, lime);
  heroTitle(c,card.title,390,222,paper,932);
  ribbon(c,625,-.064,lime,black,card.subtitle);
  tiles(c, card, p);
  for (let i=-1;i<31;i++) {
    box(c,paper,(i+2*p)*36,1760 + (i%2 ? 36 : 0),36,36);
  }
}

function tiles(c: C, card: StoryCard, p: number, width = 936, height = 920, fall = 80) {
  const rows = Math.ceil(card.stats.length/2);
  const h = Math.min(448,height/Math.max(1,rows));
  const cell = (width - 20) / 2;
  const colors = ["#a997ff","#ff93c9","#55e5d8",gold,lime,"#ff835e"];
  card.stats.forEach(({label: name,value},i) => {
    const solo = i%2===0 && i===card.stats.length-1;
    const x = solo ? 540 : 540 + (i%2 ? 1 : -1) * (cell+20)/2;
    const y = 1270 + (Math.floor(i/2) - (rows-1)/2)*h;
    const w = solo ? width : cell;
    c.save();
    c.translate(x,y+fall*(1-ease(5*p-i*.18)));
    box(c,colors[i],-w/2,10-h/2,w,h-20,46);
    label(c,value,-29,Math.min(104, h*.41),black,w-52,0);
    label(c,name,Math.min(67,h*.25),45,black,w-54,0,580);
    c.restore();
  });
}

function invite(c: C, card: StoryCard) {
  box(c,gradient(c,0,1920,"#2726ba","#4b53ff","#201466"),0,0,1080,1920);
  star(c,"#ffffff12",540,1068,1210,24,.32);
  star(c,pink,191,205,96,8,.52,.18);
  star(c,paper,302,127,38);
  star(c,lime,863,160,90,4,.26,.24);
  star(c,gold,764,249,39);
  brandIcon(c,442.5,98,2.5);
  heroTitle(c,card.title,407,158,lime,918);
  heroTitle(c,card.subtitle,551,114,paper,918);

  // Keep the QR and its five-module white margin clear of every decoration.
  box(c,black,114,654,852,870,68);
  box(c,"#ffffff",126,648,828,840,56);
  drawInviteCode(c,540,1068);
  label(c,card.eyebrow,1580,57,paper,888,540,700);
  c.save();
  c.translate(540,1712);
  c.rotate(-.045);
  box(c,lime,-600,-74,1200,148);
  label(c,inviteHost,0,78,black,902,0,800);
  c.restore();
}

// Place a single illustration or type group, never a scaled portrait slide.
// All groups keep their original proportions and share the same animation clock.
function place(c: C, x: number, y: number, scale: number, sourceY: number, paint: () => void) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.translate(-540, -sourceY);
  paint();
  c.restore();
}

function framedTitle(c: C, card: StoryCard, scene: Extract<Scene,{kind:"title"}>, p: number, wide: boolean) {
  const { width, height } = frames[wide ? "16:9" : "1:1"];
  box(c, gradient(c, 0, height, "#1d1467", "#4146ff", "#3722bd", "#18134a"), 0, 0, width, height);
  const x = wide ? 1440 : 720, y = wide ? 507 : 326;
  for (const [color, radius] of [[black, 572], [pink, 552], [black, 502], ["#45edd2", 484], [black, 426]] as const) {
    disc(c, color, x, y, (radius + 12 * wave(p)) * (wide ? 1.12 : .93));
  }
  place(c, x, y, wide ? .92 : .75, 355, () => titleEmblem(c, card, p));
  place(c, wide ? 505 : 720, wide ? 528 : 981, wide ? .80 : .73, 1200, () => titleType(c, scene, p));
}

function framedInvite(c: C, card: StoryCard, wide: boolean) {
  const { width, height } = frames[wide ? "16:9" : "1:1"];
  const x = wide ? 516 : 720, codeX = wide ? 1440 : 720, codeY = wide ? 510 : 750;
  box(c, gradient(c, 0, height, "#2726ba", "#4b53ff", "#201466"), 0, 0, width, height);
  star(c, "#ffffff12", codeX, codeY, 1290, 24, .32);
  star(c, pink, wide ? 167 : 172, wide ? 186 : 655, 87, 8, .52, .18);
  star(c, lime, wide ? 837 : 1272, wide ? 154 : 882, 78, 4, .26, .24);
  star(c, gold, wide ? 760 : 1254, wide ? 238 : 564, 38);
  brandIcon(c, wide ? x - 90 : 64, wide ? 94 : 64, wide ? 180/78 : 1.7);
  const span = wide ? 882 : 1010;
  label(c, card.title, wide ? 418 : 125, fittedSize(c, card.title, 150, span, 76), lime, span, x);
  label(c, card.subtitle, wide ? 563 : 264, fittedSize(c, card.subtitle, 110, span, 70), paper, span, x);
  // Draw directly on the frame grid. Position, module size and quiet zone
  // remain pixel-aligned at both PNG and 2/3-scale movie resolution.
  const r = wide ? 414 : 360;
  box(c, black, codeX-r-12, codeY-r+6, 2*r+24, 2*r+24, 64);
  box(c, "#ffffff", codeX-r, codeY-r, 2*r, 2*r, 54);
  drawInviteCode(c, codeX, codeY, wide ? 21 : 18);
  label(c, card.eyebrow, wide ? 734 : 1191, 54, paper, span, x, 700);
  c.save();
  c.translate(x, wide ? 886 : 1303);
  c.rotate(-.035);
  box(c, lime, -488, -63, 976, 126, 18);
  label(c, inviteHost, 0, 78, black, 910, 0, 800);
  c.restore();
}

function framedSummary(c: C, card: StoryCard, p: number, wide: boolean) {
  const { width, height } = frames[wide ? "16:9" : "1:1"];
  box(c, black, 0, 0, width, height);
  header(c, paper, card);
  const x = wide ? 470 : 720;
  const titleY = wide ? 465 : 324;
  label(c, card.eyebrow, wide ? 285 : 196, 66, lime, wide ? 820 : 1250, x, 750);
  const span = wide ? 825 : 1250;
  label(c, card.title, titleY, fittedSize(c, card.title, wide ? 222 : 160, span, 78), paper, span, x);
  place(c, x, wide ? 721 : 488, wide ? .72 : .77, 0,
    () => ribbon(c, 0, -.045, lime, black, card.subtitle));
  place(c, wide ? 1430 : 720, wide ? 478 : 927, 1, 1270,
    () => tiles(c, card, p, wide ? 860 : 1270, wide ? 840 : 670, 35));
  for (let i=-1; i < width / 36; i++) {
    box(c, paper, (i + 2*p) * 36, height - 138 + (i%2 ? 36 : 0), 36, 36);
  }
}

// The regular metrics use the same two groups in both frames: side by side
// for landscape, illustration above the numbers for square.
const colors = {
  steps: ["#243cff", "#1919a4", paper, lime],
  distance: ["#140f42", "#502171", paper, "#ffce8b"],
  best: ["#ffd635", "#ffad36", black, "#50209a"],
  month: ["#ffabd1", "#ff80bc", black, "#50209a"],
  weekday: ["#163648", "#081925", paper, mint],
  streak: ["#1a1026", "#821f28", paper, "#ffce8b"],
  workouts: ["#d9baff", "#ac82ff", black, "#41218e"],
  time: ["#ebff9a", lime, black, "#4824ab"],
  energy: ["#6819cf", "#151246", paper, gold],
  style: ["#96fff6", "#ff95ce", black, "#50209a"],
};

function reflow(c: C, card: StoryCard, scene: Scene, p: number, wide: boolean) {
  if (scene.kind === "title") return framedTitle(c, card, scene, p, wide);
  if (scene.kind === "invite") return framedInvite(c, card, wide);
  if (scene.kind === "summary") return framedSummary(c, card, p, wide);
  const [from, to, fg, accent] = colors[scene.kind];
  const { width, height } = frames[wide ? "16:9" : "1:1"];
  box(c, gradient(c, 0, height, from, to), 0, 0, width, height);
  const x = wide ? 1440 : 720, y = wide ? 507 : 430;
  const scale = wide ? .82 : .58;
  star(c, "#ffffff21", x, y, scale * 867, 19, .44, p*.2);
  const art = (sourceY: number, paint: () => void, zoom = 1) => place(c, x, y, scale * zoom, sourceY, paint);
  switch (scene.kind) {
    case "steps": art(1060, () => {
      c.beginPath();
      c.roundRect(-20, 550, 1120, 1020, 138);
      c.clip();
      shoe(c, p);
    }); break;
    case "distance":
      art(1075, () => {
        c.beginPath();
        c.roundRect(0, 540, 1080, 1080, 165);
        c.clip();
        box(c, gradient(c, 540, 1170, "#52209c", "#e74598", "#ff964d"), 0, 540, 1080, 1080);
        sunset(c, p);
      });
      break;
    case "best": art(592, () => trophy(c, p)); break;
    case "month": art(1014, () => calendar(c, scene, p), .94); break;
    case "weekday": art(1090, () => equalizer(c, scene, p)); break;
    case "streak": art(613, () => flame(c, p)); break;
    case "workouts": art(720, () => {
      star(c, black, 540, 720, 555, 15, .64, .15*p);
      star(c, gold, 540, 720, 526, 15, .64, .15*p);
      dumbbell(c, p);
    }); break;
    case "time": art(960, () => stopwatch(c, p)); break;
    case "energy": art(810, () => bolt(c, p), .92); break;
    case "style": art(0, () => {
      c.translate(540, 0);
      c.rotate(.045 * wave(p) - .045);
      box(c, paper, -446, -449, 892, 898, 68);
      c.translate(0, 188);
      character(c, scene, p);
    }); break;
  }
  header(c, fg, card);
  const heading = scene.kind === "best" || scene.kind === "weekday" || scene.kind === "month" || scene.kind === "style";
  const center = wide ? 512 : 720;
  const titleY = (wide ? 430 : 936) + (card.stats.length ? 0 : 80);
  const span = wide ? 884 : 1240;
  if (heading) label(c, card.eyebrow, titleY - (wide ? 155 : 125), 62, fg, span, center, 740);
  const size = fittedSize(c, card.title, heading ? 150 : 218, span, 72);
  label(c, card.title, titleY, size, accent, span, center);
  label(c, card.subtitle, titleY + (heading ? 132 : 155), 78, fg, span, center, 770);
  if (card.stats.length) {
    const base = wide ? 842 : 1277;
    box(c, fg+"55", center-span/2, base-113, span, 4);
    place(c, center, base, wide ? .94 : 1.14, 0, () => stats(c, card, 0, fg, accent, 44));
  }
}

/** Draw at a normalized time. The player, still image and video share the same coordinates. */
export function drawScene(c: C, card: StoryCard, scene: Scene, progress: number, ratio: AspectRatio = "9:16") {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  if (ratio !== "9:16") reflow(c, card, scene, progress, ratio === "16:9");
  else switch (scene.kind) {
    case "title": title(c,card,scene,progress); break;
    case "steps": steps(c,card,progress); break;
    case "distance": distance(c,card,progress); break;
    case "best": best(c,card,progress); break;
    case "month": month(c,card,scene,progress); break;
    case "weekday": weekday(c,card,scene,progress); break;
    case "streak": streak(c,card,progress); break;
    case "workouts": workouts(c,card,progress); break;
    case "time": time(c,card,progress); break;
    case "energy": energy(c,card,progress); break;
    case "style": style(c,card,scene,progress); break;
    case "summary": summary(c,card,progress); break;
    case "invite": invite(c,card); break;
  }
  c.restore();
}

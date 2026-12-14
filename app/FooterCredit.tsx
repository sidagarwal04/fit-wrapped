import type { ReactNode } from "react";

const sid = <a href="https://meetsid.dev/" target="_blank" rel="noopener noreferrer">Sid</a>;
const heart = <b className="credit-heart">♥</b>;
const model = "GPT 6.3 Astra";

const credits: Record<string, ReactNode> = {
  en: <>Made with {heart} using {model} for fitness enthusiasts by {sid}</>,
  cs: <>Pro fanoušky fitness vytvořil s {heart} pomocí {model} {sid}</>,
  nl: <>Met {heart} gemaakt door {sid} met behulp van {model} voor fitnessliefhebbers</>,
  fr: <>Créé avec {heart} par {sid} à l’aide de {model} pour les passionnés de fitness</>,
  de: <>Von {sid} mit {heart} und {model} für Fitnessfans entwickelt</>,
  it: <>Creato con {heart} da {sid} usando {model} per gli appassionati di fitness</>,
  ja: <>{sid} が {model} を使い、フィットネスを愛する皆さんのために {heart} を込めて作りました</>,
  ko: <>{sid}가 {model}를 사용해 운동을 사랑하는 분들을 위해 {heart}를 담아 만들었습니다</>,
  pt: <>Criado com {heart} por {sid} usando {model} para quem adora fitness</>,
  ru: <>{sid} создал этот проект с {heart} для любителей фитнеса с помощью {model}</>,
  es: <>Creado con {heart} por {sid} con ayuda de {model} para los amantes del fitness</>,
};

export default function FooterCredit({ locale }: { locale: string }) {
  const language = locale.toLowerCase().split(/[-_]/, 1)[0];
  return <span>{Object.hasOwn(credits, language) ? credits[language] : credits.en}</span>;
}

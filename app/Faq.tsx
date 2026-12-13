import { Plus } from "lucide-react";
import { copy } from "../lib/copy";
import { faq } from "../lib/faq";

export default function Faq({ locale }: { locale: string }) {
  return <section id="faq" aria-labelledby="faq-title" style={{overflowWrap:"anywhere"}}>
    <h2 id="faq-title">{copy(locale).faq}</h2>
    {Object.entries(faq(locale)).map(([topic, [question, answer, link]]) =>
      <details key={topic}>
        <summary><span>{question}</span><Plus aria-hidden="true"/></summary>
        <p>{answer}{link && <> <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a></>}</p>
        {topic === "session" && <p><b>⋯ → {copy(locale).refresh}</b> {copy(locale).refreshHelp}</p>}
      </details>)}
  </section>;
}

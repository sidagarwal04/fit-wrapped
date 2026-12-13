"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import {
  Activity, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Cloud, RefreshCw,
  Download, Dumbbell, Footprints, Pencil, Plus, Route, Target, Timer, Trash2, Upload,
} from "lucide-react";
import type { Day, Source } from "../lib/recap";
import {
  daysInMonth, demoGoals, goalKey, goalValue, isCount, maxFileBytes, maxGoals,
  localGoals, mergeGoals, metrics, parseGoals, restoreGoals, serializeGoals, targets,
  validMonth, validTarget, validToken, validType, type Goal, type Metric, type Pair,
} from "../lib/goals";
import s from "./goals.module.css";

type Props = { days: Day[]; source: Source; locale: string };
const icons = { steps: Footprints, km: Route, miles: Route, hours: Timer, workouts: Dumbbell, runs: Activity, type: Activity };
const suggestions = { steps: 250000, km: 150, miles: 100, hours: 20, workouts: 12, runs: 8, type: 8 };

type Trio = [string, string, string];
function labels(
  [title, add, edit, remove, save, cancel]: [...Trio, ...Trio],
  [month, metric, target, steps, distance, hours, workouts, runs, type]: [...Trio, ...Trio, ...Trio],
  [done, left, ended, upcoming, empty, missing]: [...Trio, ...Trio],
  [transfer, download, upload, note, replace, imported]: [...Trio, ...Trio],
  [invalid, duplicate, storage]: Trio,
) {
  return {
    title, add, edit, remove, save, cancel, month, metric, target, steps,
    km: `${distance} (km)`, miles: `${distance} (mi)`, hours, workouts, runs, type,
    done, left, ended, upcoming, empty, missing, transfer, download, upload, note,
    replace, imported, invalid, duplicate, storage,
  };
}
type Labels = ReturnType<typeof labels>;
const copy: Record<string, Labels> = {
  en: labels(
    ["Monthly goals", "Add goal", "Edit goal", "Delete goal", "Save", "Cancel"],
    ["Month", "Measure", "Target", "Steps", "Distance", "Active hours", "Workouts", "Runs", "Workout type"],
    ["Completed", "Time left", "Month ended", "Upcoming", "No goals for this month yet", "No data this month"],
    ["Transfer goals", "Export", "Import", "Save the JSON file to iCloud Drive or another folder. It contains all your targets, no activity data.", "Update matching goals?", "Goals imported"],
    ["Invalid or oversized goals file.", "You already have this goal for this month.", "Local storage unavailable. Export your goals before leaving."],
  ),
  es: labels(
    ["Objetivos mensuales", "Añadir objetivo", "Editar objetivo", "Eliminar objetivo", "Guardar", "Cancelar"],
    ["Mes", "Medida", "Meta", "Pasos", "Distancia", "Horas activas", "Entrenamientos", "Carreras", "Tipo de entrenamiento"],
    ["Completados", "Tiempo restante", "Mes finalizado", "Próximo", "Aún no hay objetivos para este mes", "Sin datos este mes"],
    ["Transferir objetivos", "Exportar", "Importar", "Guarda el archivo JSON en iCloud Drive u otra carpeta. Solo contiene tus objetivos, sin datos de actividad.", "¿Actualizar los objetivos coincidentes?", "Objetivos importados"],
    ["Archivo no válido o demasiado grande.", "Ya tienes este objetivo para este mes.", "Almacenamiento local no disponible. Exporta tus objetivos antes de salir."],
  ),
  fr: labels(
    ["Objectifs mensuels", "Ajouter un objectif", "Modifier l’objectif", "Supprimer l’objectif", "Enregistrer", "Annuler"],
    ["Mois", "Mesure", "Cible", "Pas", "Distance", "Heures actives", "Entraînements", "Courses", "Type d’entraînement"],
    ["Atteints", "Temps restant", "Mois terminé", "À venir", "Aucun objectif pour ce mois", "Aucune donnée ce mois-ci"],
    ["Transférer les objectifs", "Exporter", "Importer", "Enregistrez le fichier JSON dans iCloud Drive ou un autre dossier. Il contient vos objectifs, sans données d’activité.", "Mettre à jour les objectifs correspondants ?", "Objectifs importés"],
    ["Fichier non valide ou trop volumineux.", "Cet objectif existe déjà pour ce mois.", "Stockage local indisponible. Exportez vos objectifs avant de partir."],
  ),
  de: labels(
    ["Monatsziele", "Ziel hinzufügen", "Ziel bearbeiten", "Ziel löschen", "Speichern", "Abbrechen"],
    ["Monat", "Messgröße", "Zielwert", "Schritte", "Distanz", "Aktive Stunden", "Trainings", "Läufe", "Trainingsart"],
    ["Erreicht", "Verbleibend", "Monat beendet", "Bevorstehend", "Noch keine Ziele für diesen Monat", "Keine Daten für diesen Monat"],
    ["Ziele übertragen", "Exportieren", "Importieren", "Speichere die JSON-Datei in iCloud Drive oder einem anderen Ordner. Sie enthält nur Ziele, keine Aktivitätsdaten.", "Übereinstimmende Ziele aktualisieren?", "Ziele importiert"],
    ["Datei ungültig oder zu groß.", "Dieses Ziel existiert bereits für diesen Monat.", "Lokaler Speicher nicht verfügbar. Exportiere deine Ziele vor dem Verlassen."],
  ),
  cs: labels(
    ["Měsíční cíle", "Přidat cíl", "Upravit cíl", "Smazat cíl", "Uložit", "Zrušit"],
    ["Měsíc", "Metrika", "Cílová hodnota", "Kroky", "Vzdálenost", "Aktivní hodiny", "Tréninky", "Běhy", "Typ tréninku"],
    ["Splněno", "Zbývá", "Měsíc skončil", "Nadcházející", "Pro tento měsíc zatím nemáte cíle", "Tento měsíc bez dat"],
    ["Přenést cíle", "Exportovat", "Importovat", "Uložte soubor JSON na iCloud Drive nebo do jiné složky. Obsahuje pouze cíle bez údajů o aktivitě.", "Aktualizovat odpovídající cíle?", "Cíle importovány"],
    ["Neplatný nebo příliš velký soubor.", "Tento cíl už pro daný měsíc máte.", "Místní úložiště není k dispozici. Před odchodem exportujte cíle."],
  ),
  nl: labels(
    ["Maanddoelen", "Doel toevoegen", "Doel bewerken", "Doel verwijderen", "Opslaan", "Annuleren"],
    ["Maand", "Maatstaf", "Streefwaarde", "Stappen", "Afstand", "Actieve uren", "Trainingen", "Hardloopsessies", "Trainingstype"],
    ["Behaald", "Resterend", "Maand afgelopen", "Binnenkort", "Nog geen doelen voor deze maand", "Geen gegevens deze maand"],
    ["Doelen overzetten", "Exporteren", "Importeren", "Bewaar het JSON-bestand in iCloud Drive of een andere map. Het bevat alleen doelen, geen activiteitsgegevens.", "Overeenkomende doelen bijwerken?", "Doelen geïmporteerd"],
    ["Ongeldig of te groot bestand.", "Je hebt dit doel al voor deze maand.", "Lokale opslag niet beschikbaar. Exporteer je doelen voor je vertrekt."],
  ),
  it: labels(
    ["Obiettivi mensili", "Aggiungi obiettivo", "Modifica obiettivo", "Elimina obiettivo", "Salva", "Annulla"],
    ["Mese", "Misura", "Traguardo", "Passi", "Distanza", "Ore attive", "Allenamenti", "Corse", "Tipo di allenamento"],
    ["Completati", "Tempo rimasto", "Mese concluso", "In arrivo", "Ancora nessun obiettivo per questo mese", "Nessun dato questo mese"],
    ["Trasferisci obiettivi", "Esporta", "Importa", "Salva il file JSON in iCloud Drive o in un’altra cartella. Contiene solo obiettivi, senza dati di attività.", "Aggiornare gli obiettivi corrispondenti?", "Obiettivi importati"],
    ["File non valido o troppo grande.", "Hai già questo obiettivo per il mese.", "Memoria locale non disponibile. Esporta gli obiettivi prima di uscire."],
  ),
  ja: labels(
    ["月間目標", "目標を追加", "目標を編集", "目標を削除", "保存", "キャンセル"],
    ["月", "項目", "目標値", "歩数", "距離", "活動時間（時間）", "ワークアウト", "ランニング", "ワークアウトの種類"],
    ["達成", "残り", "終了", "予定", "この月の目標はまだありません", "この月のデータはありません"],
    ["目標を転送", "書き出す", "読み込む", "JSONファイルをiCloud Driveなどに保存します。目標のみを含み、活動データは含みません。", "一致する目標を更新しますか？", "目標を読み込みました"],
    ["ファイルが無効または大きすぎます。", "この月には同じ目標があります。", "ローカル保存ができません。終了前に目標を書き出してください。"],
  ),
  ko: labels(
    ["월간 목표", "목표 추가", "목표 편집", "목표 삭제", "저장", "취소"],
    ["월", "항목", "목표치", "걸음 수", "거리", "활동 시간", "운동 횟수", "달리기 횟수", "운동 유형"],
    ["달성", "남은 시간", "종료", "예정", "이달의 목표가 없습니다", "이달의 데이터가 없습니다"],
    ["목표 전송", "내보내기", "가져오기", "JSON 파일을 iCloud Drive나 다른 폴더에 저장하세요. 활동 데이터 없이 목표만 포함됩니다.", "일치하는 목표를 업데이트할까요?", "목표를 가져왔습니다"],
    ["파일이 잘못되었거나 너무 큽니다.", "이미 이달에 같은 목표가 있습니다.", "로컬 저장소를 사용할 수 없습니다. 나가기 전에 목표를 내보내세요."],
  ),
  pt: labels(
    ["Metas mensais", "Adicionar meta", "Editar meta", "Excluir meta", "Salvar", "Cancelar"],
    ["Mês", "Medida", "Alvo", "Passos", "Distância", "Horas ativas", "Treinos", "Corridas", "Tipo de treino"],
    ["Concluídas", "Tempo restante", "Mês encerrado", "Em breve", "Ainda não há metas para este mês", "Sem dados neste mês"],
    ["Transferir metas", "Exportar", "Importar", "Salve o arquivo JSON no iCloud Drive ou em outra pasta. Ele só contém metas, sem dados de atividade.", "Atualizar metas correspondentes?", "Metas importadas"],
    ["Arquivo inválido ou muito grande.", "Você já tem esta meta para o mês.", "Armazenamento local indisponível. Exporte suas metas antes de sair."],
  ),
  ru: labels(
    ["Цели на месяц", "Добавить цель", "Изменить цель", "Удалить цель", "Сохранить", "Отмена"],
    ["Месяц", "Показатель", "Цель", "Шаги", "Расстояние", "Часы активности", "Тренировки", "Пробежки", "Тип тренировки"],
    ["Выполнено", "Осталось", "Месяц завершён", "Впереди", "На этот месяц пока нет целей", "Нет данных за месяц"],
    ["Перенос целей", "Экспорт", "Импорт", "Сохраните файл JSON в iCloud Drive или другой папке. Он содержит только цели без данных об активности.", "Обновить совпадающие цели?", "Цели импортированы"],
    ["Файл неверный или слишком большой.", "Такая цель на этот месяц уже есть.", "Локальное хранилище недоступно. Перед выходом экспортируйте цели."],
  ),
};

const syncCopy: Record<string, [...Trio, ...Trio, ...Trio, ...Trio, string]> = {
  en: [
    "Goal sync", "Enable sync", "Link device", "Secret pairing code", "Sync now", "Disconnect this device",
    "Delete server copy", "Copies differ. Choose which list to keep on both devices.", "Use this device", "Use server",
    "Sync failed. Your local goals are unchanged. Try again.", "Pairing code not found. Local goals kept.",
    "Optional. This site stores your targets and workout type labels on its server until deleted, never your activity. This browser saves the code. Anyone with it can read, change or delete synced goals.",
  ],
  es: [
    "Sincronizar objetivos", "Activar", "Vincular dispositivo", "Código secreto", "Sincronizar", "Desconectar este dispositivo",
    "Eliminar copia del servidor", "Las listas difieren. Elige cuál conservar en ambos dispositivos.", "Usar este dispositivo", "Usar servidor",
    "Error de sincronización. Vuelve a intentarlo.", "Código no encontrado. Se conservan los objetivos locales.",
    "Opcional. El servidor guarda los objetivos y tipos de entrenamiento hasta que los elimines, nunca tu actividad. El navegador guarda el código. Quien lo tenga puede ver, cambiar o eliminar tus objetivos.",
  ],
  fr: [
    "Synchroniser les objectifs", "Activer", "Associer un appareil", "Code secret", "Synchroniser", "Déconnecter cet appareil",
    "Supprimer la copie du serveur", "Les listes diffèrent. Choisissez celle à garder sur les deux appareils.", "Cet appareil", "Serveur",
    "Échec de la synchronisation. Réessayez.", "Code introuvable. Objectifs locaux conservés.",
    "Facultatif. Le serveur conserve les objectifs et types d’entraînement jusqu’à leur suppression, jamais votre activité. Ce navigateur garde le code. Quiconque le possède peut lire, modifier ou supprimer vos objectifs.",
  ],
  de: [
    "Zielsynchronisierung", "Aktivieren", "Gerät koppeln", "Geheimer Kopplungscode", "Synchronisieren", "Dieses Gerät trennen",
    "Serverkopie löschen", "Die Listen unterscheiden sich. Welche soll auf beiden Geräten bleiben?", "Dieses Gerät", "Server",
    "Synchronisierung fehlgeschlagen. Erneut versuchen.", "Code nicht gefunden. Lokale Ziele bleiben erhalten.",
    "Optional. Der Server speichert Ziele und Trainingsarten bis zur Löschung, keine Aktivitätsdaten. Dieser Browser speichert den Code. Wer ihn hat, kann Ziele lesen, ändern oder löschen.",
  ],
  cs: [
    "Synchronizace cílů", "Zapnout", "Propojit zařízení", "Tajný párovací kód", "Synchronizovat", "Odpojit zařízení",
    "Smazat kopii na serveru", "Seznamy se liší. Vyberte, který zachovat na obou zařízeních.", "Toto zařízení", "Server",
    "Synchronizace selhala. Zkuste to znovu.", "Kód nenalezen. Místní cíle zůstaly zachovány.",
    "Volitelné. Server uchovává cíle a typy tréninků do smazání, nikoli aktivitu. Prohlížeč uloží kód. Každý, kdo jej má, může cíle číst, měnit či smazat.",
  ],
  nl: [
    "Doelen synchroniseren", "Inschakelen", "Apparaat koppelen", "Geheime koppelcode", "Synchroniseren", "Dit apparaat loskoppelen",
    "Serverkopie verwijderen", "De lijsten verschillen. Kies welke je op beide apparaten wilt behouden.", "Dit apparaat", "Server",
    "Synchronisatie mislukt. Probeer opnieuw.", "Code niet gevonden. Lokale doelen behouden.",
    "Optioneel. De server bewaart doelen en trainingstypen tot verwijdering, nooit je activiteit. De browser bewaart de code. Iedereen met de code kan doelen lezen, wijzigen of verwijderen.",
  ],
  it: [
    "Sincronizzazione obiettivi", "Attiva", "Collega dispositivo", "Codice segreto", "Sincronizza", "Scollega dispositivo",
    "Elimina copia sul server", "Le liste sono diverse. Scegli quale tenere su entrambi i dispositivi.", "Questo dispositivo", "Server",
    "Sincronizzazione non riuscita. Riprova.", "Codice non trovato. Obiettivi locali conservati.",
    "Facoltativo. Il server conserva obiettivi e tipi di allenamento fino all’eliminazione, mai la tua attività. Il browser salva il codice. Chiunque lo abbia può leggere, modificare o eliminare gli obiettivi.",
  ],
  ja: [
    "目標の同期", "同期を有効化", "端末を連携", "秘密のペアリングコード", "今すぐ同期", "この端末の連携を解除",
    "サーバーのコピーを削除", "内容が異なります。両端末で使用するリストを選択してください。", "この端末", "サーバー",
    "同期に失敗しました。もう一度お試しください。", "コードが見つかりません。端末の目標は保持されます。",
    "任意です。削除するまで目標と運動の種類のみをサーバーに保存し、活動データは保存しません。コードはブラウザに保存され、知っている人は誰でも目標を閲覧・変更・削除できます。",
  ],
  ko: [
    "목표 동기화", "동기화 켜기", "기기 연결", "비밀 연결 코드", "지금 동기화", "이 기기 연결 해제",
    "서버 사본 삭제", "목록이 다릅니다. 두 기기에 유지할 목록을 선택하세요.", "이 기기", "서버",
    "동기화 실패. 다시 시도하세요.", "코드를 찾을 수 없습니다. 기기의 목표는 유지됩니다.",
    "선택 사항입니다. 서버는 삭제할 때까지 목표와 운동 유형만 저장하며 활동 기록은 저장하지 않습니다. 브라우저에 저장된 코드를 아는 사람은 누구나 목표를 보거나 변경 또는 삭제할 수 있습니다.",
  ],
  pt: [
    "Sincronização de metas", "Ativar", "Vincular dispositivo", "Código secreto", "Sincronizar", "Desconectar dispositivo",
    "Excluir cópia do servidor", "As listas são diferentes. Escolha qual manter nos dois dispositivos.", "Este dispositivo", "Servidor",
    "Falha ao sincronizar. Tente novamente.", "Código não encontrado. Metas locais mantidas.",
    "Opcional. O servidor guarda metas e tipos de treino até a exclusão, nunca sua atividade. O navegador salva o código. Quem tiver o código pode ler, mudar ou excluir as metas.",
  ],
  ru: [
    "Синхронизация целей", "Включить", "Привязать устройство", "Секретный код", "Синхронизировать", "Отключить устройство",
    "Удалить копию с сервера", "Списки различаются. Выберите, какой оставить на обоих устройствах.", "Это устройство", "Сервер",
    "Сбой синхронизации. Повторите попытку.", "Код не найден. Локальные цели сохранены.",
    "По желанию. Сервер хранит цели и виды тренировок до удаления, без данных активности. Браузер сохраняет код. Любой, кто его знает, может читать, изменять и удалять цели.",
  ],
};

const disconnectNote: Record<string, string> = {
  en: "The server copy will remain. Save your code first: you’ll need it to reconnect or delete that copy.",
  es: "La copia del servidor permanecerá. Guarda el código para volver a conectarte o eliminarla.",
  fr: "La copie du serveur sera conservée. Gardez le code pour vous reconnecter ou la supprimer.",
  de: "Die Serverkopie bleibt bestehen. Speichere den Code, um dich erneut zu verbinden oder sie zu löschen.",
  cs: "Kopie zůstane na serveru. Uložte si kód pro opětovné připojení nebo smazání kopie.",
  nl: "De serverkopie blijft bestaan. Bewaar de code om opnieuw te koppelen of de kopie te verwijderen.",
  it: "La copia resterà sul server. Conserva il codice per ricollegarti o eliminarla.",
  ja: "サーバーのコピーは残ります。再接続や削除にはコードが必要です。先に保存してください。",
  ko: "서버 사본은 유지됩니다. 다시 연결하거나 삭제하려면 먼저 코드를 저장하세요.",
  pt: "A cópia no servidor será mantida. Guarde o código para se reconectar ou excluí-la.",
  ru: "Копия останется на сервере. Сохраните код, чтобы снова подключиться или удалить её.",
};

function shiftMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function monthLabels(month: string, dates: string[], locale: string) {
  const year = Number(month.slice(0, 4));
  const years = new Set([year - 1, year, year + 1, ...dates.map(date => Number(date.slice(0, 4)))]);
  const format = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  return [...years].filter(y => y >= 1000 && y <= 9999).sort().flatMap(y =>
    Array.from({ length: 12 }, (_, i) => {
      const date = new Date(Date.UTC(y, i, 1));
      return { value: date.toISOString().slice(0, 7), label: format.format(date) };
    }),
  );
}

function GoalCard({ goal, value, locale, text, edit }: {
  goal: Goal; value: number | null; locale: string; text: Labels; edit: () => void;
}) {
  const { metric, target } = goal;
  const title = goal.workoutType ?? text[metric];
  const Icon = icons[metric];
  const progress = value === null ? 0 : Math.min(1, value / target);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, roundingMode: "trunc" });
  return <article className={s.card} data-metric={metric}>
    <div className={s.row}>
      <span className={s.badge}><Icon size={21} /></span>
      <h2>{title}</h2>
      <button type="button" className={s.icon} aria-label={`${text.edit}: ${title}`} onClick={edit}><Pencil size={17} /></button>
    </div>
    <div className={s.stats}>
      <div className={s.ring}>
        <svg viewBox="0 0 112 112" aria-hidden="true">
          <circle cx="56" cy="56" r="49" />
          {progress > 0 && <circle className={s.arc} cx="56" cy="56" r="49" pathLength="100"
            strokeDasharray="100" strokeDashoffset={100 * (1 - progress)} />}
        </svg>
        {value === null ? "—" : progress.toLocaleString(locale, { style: "percent", roundingMode: "trunc" })}
      </div>
      <div className={s.amount}>
        <strong>{value === null ? "—" : number.format(value)}</strong>
        <span>/ {number.format(target)}</span>
        {value === null && <small>{text.missing}</small>}
        {progress === 1 && <small className={s.success}><CheckCircle2 size={15} />{text.done}</small>}
      </div>
    </div>
  </article>;
}

function Editor({ original, month, goals, days, locale, text, close, save }: {
  original: Goal | null; month: string; goals: Goal[]; days: Day[]; locale: string; text: Labels;
  close: () => void; save: (goals: Goal[], month: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState(month);
  const [metric, setMetric] = useState<Metric>(original?.metric ??
    metrics.find(m => !goals.some(g => g.month === month && g.metric === m)) ?? "type");
  const [type, setType] = useState(original?.workoutType ?? "");
  const types = new Set(days.flatMap(day => day.workouts?.map(w => w.type.trim()) ?? []).filter(validType));
  const others = goals.filter(g => g !== original);
  const draft = { month: selected, metric, target: 0, ...(metric === "type" && { workoutType: type.trim() }) };
  const duplicate = others.some(g => goalKey(g) === goalKey(draft));
  const valid = !duplicate && (metric !== "type" || validType(type.trim()));
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = Number(new FormData(event.currentTarget).get("target"));
    if (!valid || !validTarget(metric, target)) return;
    const goal = { ...draft, target };
    save(original ? goals.map(g => g === original ? goal : g) : [...goals, goal], selected);
  }

  return <dialog className={s.dialog} ref={dialog} onCancel={close} aria-labelledby="goal-title">
    <form onSubmit={submit}>
      <h2 id="goal-title">{original ? text.edit : text.add}</h2>
      <label>{text.month}
        <select value={selected} onChange={e => select(e.target.value)}>
          {monthLabels(selected, [...goals.map(g => g.month), ...days.map(d => d.date)], locale)
            .map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </label>
      <label>{text.metric}
        <select value={metric} onChange={e => setMetric(e.target.value as Metric)}>
          {metrics.map(m => <option key={m} value={m}>{text[m]}</option>)}
        </select>
      </label>
      {metric === "type" && <label>{text.type}
        <input required list="goal-types" maxLength={80} value={type} onChange={e => setType(e.target.value)} />
        <datalist id="goal-types">{[...types].sort().map(t => <option key={t} value={t} />)}</datalist>
      </label>}
      <label>{text.target}
        <input key={metric} name="target" required type="number" min={isCount(metric) ? 1 : 0.01}
          max={1e9} step={isCount(metric) ? 1 : 0.01} inputMode={isCount(metric) ? "numeric" : "decimal"}
          defaultValue={original?.metric === metric ? original.target : suggestions[metric]} />
      </label>
      {duplicate && <p role="alert">{text.duplicate}</p>}
      <div className={s.actions}>
        {original && <button type="button" className={s.remove} aria-label={text.remove} title={text.remove}
          onClick={() => { if (window.confirm(`${text.remove}?`)) save(others, month); }}><Trash2 size={19} /></button>}
        <button type="button" className={s.secondary} onClick={close}>{text.cancel}</button>
        <button type="submit" className={s.primary} disabled={!valid}>{text.save}</button>
      </div>
    </form>
  </dialog>;
}

function downloadGoals(goals: Goal[]) {
  const url = URL.createObjectURL(new Blob([serializeGoals(goals)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "fit-wrapped-goals.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Goals(props: Props) {
  const scope = props.source === "Demo" ? "demo" : "personal";
  return <MonthlyGoals key={props.source} {...props} storageKey={`fit-wrapped:goals:${scope}`} />;
}

type SyncAction =
  | { action: "create" }
  | { action: "link"; code: string }
  | { action: "refresh" | "delete"; pair: Pair };
type Conflict = { code: string; revision: string; goals: Goal[] };

async function requestSync(payload: object, signal: AbortSignal) {
  const response = await fetch("/api/goals", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    cache: "no-store", credentials: "omit", redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok && response.status !== 409 && response.status !== 404) throw new Error();
  return { status: response.status, data: await response.json() };
}

function MonthlyGoals({ days, source, locale, storageKey }: Props & { storageKey: string }) {
  const language = locale.split("-")[0].toLowerCase();
  const text = copy[language] ?? copy.en;
  const [syncTitle, enable, link, secret, refresh, disconnect, deleteCopy, choose, useDevice, useServer,
    failed, missing, disclosure] = syncCopy[language] ?? syncCopy.en;
  const [goals, setGoals] = useState<Goal[]>([]);
  const [month, setMonth] = useState("");
  const [today, setToday] = useState("");
  const [editing, setEditing] = useState<Goal | null>();
  const [storageIssue, setStorageIssue] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [pair, setPair] = useState<Pair>();
  const [linking, setLinking] = useState(false);
  const [conflict, setConflict] = useState<Conflict>();
  const [syncError, setSyncError] = useState<"failed" | "missing">();
  const [syncing, setSyncing] = useState(false);
  const [stale, setStale] = useState(false);
  const stored = useRef<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const initialDays = useRef(days);
  const busy = syncing || loading || stale;
  const locked = busy || !!conflict;

  function currentTab() {
    try {
      if (localStorage.getItem(storageKey) === stored.current) return true;
      setStale(true);
      return false;
    } catch {
      setStorageIssue(true);
      return true; // Continue in memory, with an export warning.
    }
  }

  function persist(next: Goal[], connection?: Pair) {
    if (!currentTab()) return false;
    try {
      const value = localGoals(next, connection);
      localStorage.setItem(storageKey, value);
      stored.current = value;
      setStorageIssue(false);
    } catch {
      setStorageIssue(true);
      // Don't start uploading if the code can't be kept, or claim to have
      // disconnected if the browser couldn't remove the stored code.
      if (connection?.code !== pair?.code) return false;
    }
    setGoals(next);
    setPair(connection);
    setConflict(undefined);
    setLinking(false);
    setSyncError(undefined);
    return true;
  }

  function accept({ goals: remote, code, revision }: Conflict) {
    if (persist(remote, { code, revision, pending: false })) {
      setMonth(selected => remote.some(g => g.month === selected) ? selected : remote.at(-1)?.month ?? selected);
    }
  }

  function unlink() {
    if (!pair || window.confirm(`${disconnect}? ${disconnectNote[language] ?? disconnectNote.en}`)) persist(goals);
  }

  async function sync(command: SyncAction, local: Goal[]) {
    if (source === "Demo" || !currentTab()) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setSyncing(true);
    setSyncError(undefined);
    try {
      let connection = "pair" in command ? command.pair : undefined;
      if (command.action === "create") {
        // Obtain and save the recovery code before uploading any real targets.
        const { data } = await requestSync({ action: "create", goals: [] }, signal);
        if (!validToken(data.code) || !validToken(data.revision)) throw new Error();
        connection = { code: data.code, revision: data.revision, pending: local.length > 0 };
        if (signal.aborted || !persist(local, connection) || !connection.pending) return;
      }
      const code = command.action === "link" ? command.code : connection?.code;
      if (!validToken(code)) throw new Error();
      const revision = connection?.revision;
      const payload = command.action === "delete" ? { action: "delete", code, revision }
        : connection?.pending ? { action: "write", code, revision, goals: targets(local) }
        : { action: "read", code };
      const { data, status } = await requestSync(payload, signal);
      if (signal.aborted || !currentTab()) return;
      if (status === 404) {
        if (connection) persist(local);
        setSyncError("missing");
        return;
      }
      if (command.action === "delete" && data.deleted === true) {
        persist(local);
        return;
      }
      if (!validToken(data.revision)) throw new Error();
      const remote = parseGoals(JSON.stringify({ version: 1, goals: data.goals }));
      const snapshot = { code, revision: data.revision, goals: remote };
      const different = serializeGoals(local) !== serializeGoals(remote);
      // A retry after a lost write response may return the exact local list.
      if ((status === 409 && (different || command.action === "delete")) ||
          (command.action === "link" && local.length > 0 && different)) {
        setConflict(snapshot);
        setLinking(false);
      } else {
        accept(snapshot);
      }
    } catch {
      if (!signal.aborted) setSyncError("failed");
    } finally {
      if (!signal.aborted) setSyncing(false);
    }
  }

  const resume = useEffectEvent((pair: Pair, local: Goal[]) => {
    void sync({ action: "refresh", pair }, local);
  });

  useEffect(() => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    setToday(local);
    let saved: Goal[] | undefined;
    try {
      const raw = stored.current = localStorage.getItem(storageKey);
      if (raw !== null && source === "Demo") saved = parseGoals(raw);
      else if (raw !== null) {
        const restored = restoreGoals(raw);
        saved = restored.goals;
        setPair(restored.pair);
        if (restored.pair) resume(restored.pair, saved);
      }
    } catch {
      setStorageIssue(true);
    }
    saved ??= source === "Demo" ? demoGoals(initialDays.current) : [];
    setGoals(saved);
    const current = local.slice(0, 7);
    const months = initialDays.current.map(d => d.date.slice(0, 7)).sort();
    const preferred = months.includes(current) ? current : months.at(-1) ?? current;
    setMonth(saved.some(g => g.month === preferred) ? preferred : saved.at(-1)?.month ?? preferred);
    return () => active.current?.abort();
  }, [source, storageKey]);

  function save(next: Goal[], selected: string, connection = pair) {
    const pending = connection && { ...connection, pending: true };
    setEditing(undefined);
    if (!persist(next, pending)) return;
    setMonth(selected);
    setNotice("");
    if (pending) void sync({ action: "refresh", pair: pending }, next);
  }

  async function importGoals(input: File) {
    setNotice("");
    setLoading(true);
    try {
      if (input.size > maxFileBytes) throw new Error();
      const incoming = parseGoals(await input.text());
      const merged = mergeGoals(goals, incoming);
      if (!incoming.length || merged.length > maxGoals) throw new Error();
      if (merged.length < goals.length + incoming.length && !window.confirm(text.replace)) return;
      save(merged, incoming.some(g => g.month === month) ? month : incoming[0].month);
      setNotice(text.imported);
    } catch {
      setNotice(text.invalid);
    } finally {
      setLoading(false);
    }
  }

  if (!month) return <section className={s.page} aria-busy="true"><h1>{text.title}</h1></section>;
  const cards = goals.filter(g => g.month === month).map(goal => ({ goal, value: goalValue(goal, days) }));
  const complete = cards.filter(({ goal, value }) => value !== null && value >= goal.target).length;
  const current = today.slice(0, 7);
  const remaining = daysInMonth(month) - Number(today.slice(8)) + 1;
  const status = month < current ? text.ended : month > current ? text.upcoming :
    `${text.left}: ${remaining.toLocaleString(locale, { style: "unit", unit: "day", unitDisplay: "long" })}`;
  const months = monthLabels(month, [today, ...days.map(d => d.date), ...goals.map(g => g.month),
    ...(conflict?.goals.map(g => g.month) ?? [])], locale);
  const withGoals = new Set(goals.map(g => g.month));
  const prev = shiftMonth(month, -1), next = shiftMonth(month, 1);
  const label = (value: string) => months.find(m => m.value === value)?.label ?? text.month;
  const list = (items: Goal[]) => <ul>{items.map(goal => <li key={goalKey(goal)}>
    {label(goal.month)} · {goal.workoutType ?? text[goal.metric]} · {goal.target.toLocaleString(locale)}
  </li>)}</ul>;

  return <section className={s.page} lang={locale}>
    <div className={s.heading}>
      <h1>{text.title}</h1>
      <button type="button" className={s.primary} onClick={() => setEditing(null)}
        disabled={locked || goals.length >= maxGoals}><Plus size={20} />{text.add}</button>
    </div>
    <div className={s.summary}>
      <div className={s.calendar}>
        <button type="button" className={s.icon} aria-label={label(prev)} disabled={!validMonth(prev)}
          onClick={() => setMonth(prev)}><ChevronLeft size={19} /></button>
        <label>
          <CalendarDays size={18} />
          <select aria-label={text.month} value={month} onChange={e => setMonth(e.target.value)}>
            {months.map(m => <option key={m.value} value={m.value}>{m.label}{withGoals.has(m.value) ? " •" : ""}</option>)}
          </select>
        </label>
        <button type="button" className={s.icon} aria-label={label(next)} disabled={!validMonth(next)}
          onClick={() => setMonth(next)}><ChevronRight size={19} /></button>
      </div>
      <div className={s.status} aria-live="polite">
        <span><Clock3 size={16} />{status}</span>
        {cards.length > 0 && <span><CheckCircle2 size={17} />{text.done}: {complete.toLocaleString(locale)}/{cards.length.toLocaleString(locale)}</span>}
      </div>
    </div>
    {storageIssue && <p role="alert">{text.storage}</p>}
    {stale && <p role="alert">Goals changed in another tab. Reopen Goals to reload them.</p>}
    {conflict && <div className={`${s.transfer} ${s.sync}`}>
      <h2 role="alert">{choose}</h2>
      <div className={s.compare}>
        <div>
          <button type="button" className={s.secondary} disabled={busy}
            onClick={() => save(goals, month, { code: conflict.code, revision: conflict.revision, pending: true })}>
            {useDevice} ({goals.length.toLocaleString(locale)})
          </button>
          {list(goals)}
        </div>
        <div>
          <button type="button" className={s.secondary} disabled={busy} onClick={() => accept(conflict)}>
            {useServer} ({conflict.goals.length.toLocaleString(locale)})
          </button>
          {list(conflict.goals)}
        </div>
      </div>
      {pair && <details><summary>{secret}</summary><code>{pair.code}</code></details>}
      <button type="button" disabled={busy} onClick={unlink}>{pair ? disconnect : text.cancel}</button>
    </div>}
    {cards.length ? <div className={s.grid} inert={locked}>
      {cards.map(({ goal, value }) => <GoalCard key={goalKey(goal)} {...{ goal, value, locale, text }} edit={() => setEditing(goal)} />)}
    </div> : <div className={s.empty}>
      <Target size={42} strokeWidth={1.6} />
      <h2>{text.empty}</h2>
    </div>}
    {source !== "Demo" && !conflict && <div className={`${s.transfer} ${s.sync}`} aria-busy={syncing}>
      <div>
        <h2 className={s.row}><Cloud size={20} />{syncTitle}
          {syncing ? "…" : pair && !syncError && !pair.pending && <CheckCircle2 className={s.success} size={18} />}
        </h2>
        <p>{disclosure}</p>
      </div>
      {syncError && <p role="alert">{syncError === "missing" ? missing : failed}</p>}
      {pair ? <>
        <details>
          <summary>{secret}</summary>
          <code>{pair.code}</code>
        </details>
        <div className={s.actions}>
          <button type="button" className={s.secondary} disabled={busy}
            onClick={() => void sync({ action: "refresh", pair }, goals)}><RefreshCw size={16} />{refresh}</button>
          <button type="button" disabled={busy} onClick={unlink}>{disconnect}</button>
          <button type="button" disabled={busy} className={s.danger} onClick={() => {
            if (window.confirm(`${deleteCopy}?`)) void sync({ action: "delete", pair }, goals);
          }}>{deleteCopy}</button>
        </div>
      </> : linking ? <form method="post" className={s.actions} onSubmit={event => {
        event.preventDefault();
        const input = event.currentTarget.querySelector("input")!;
        void sync({ action: "link", code: input.value.trim() }, goals);
      }}>
        <input aria-label={secret} placeholder={secret} required type="password" autoComplete="off"
          pattern="\s*[a-f0-9]{64}\s*" disabled={busy} />
        <button type="submit" className={s.primary} disabled={busy}>{link}</button>
        <button type="button" disabled={busy} onClick={() => { setLinking(false); setSyncError(undefined); }}>{text.cancel}</button>
      </form> : <div className={s.actions}>
        <button type="button" className={s.secondary} disabled={busy || storageIssue}
          onClick={() => void sync({ action: "create" }, goals)}>{enable}</button>
        <button type="button" className={s.secondary} disabled={busy || storageIssue}
          onClick={() => { setLinking(true); setSyncError(undefined); }}>{link}</button>
      </div>}
    </div>}
    <div className={s.transfer}>
      <div>
        <h2>{text.transfer}</h2>
        <p>{text.note}</p>
      </div>
      <div className={s.actions}>
        <button type="button" className={s.secondary} disabled={!goals.length} onClick={() => downloadGoals(goals)}>
          <Download size={17} />{text.download}
        </button>
        <button type="button" className={s.secondary} disabled={locked} onClick={() => file.current?.click()}>
          <Upload size={17} />{text.upload}
        </button>
        <input type="file" ref={file} hidden accept=".json,application/json" onChange={e => {
          const input = e.target.files?.[0];
          e.target.value = "";
          if (input) void importGoals(input);
        }} />
      </div>
    </div>
    {notice && <p role="status">{notice}</p>}
    {editing !== undefined && <Editor original={editing} {...{ month, goals, days, locale, text, save }} close={() => setEditing(undefined)} />}
  </section>;
}

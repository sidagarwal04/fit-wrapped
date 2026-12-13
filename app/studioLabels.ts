// Layout and color labels follow the Studio layout and artwork palette order.
const labels = {
  en: {
    title: "Share studio", close: "Close share studio", preview: "Preview",
    layout: "Layout", layouts: ["Poster", "Race bib", "Receipt"], color: "Color",
    colors: ["Cobalt", "Emerald", "Coral", "Sunflower", "Violet", "Midnight", "Sky", "Mint", "Rose", "Tangerine", "Lilac", "Lime"],
    add: "Add background photo", opening: "Opening photo…", replace: "Replace photo", remove: "Remove background photo",
    download: "Download PNG", share: "Share",
    apply: "Apply to all slides", restore: "Restore original slides", started: "PNG download started.",
  },
  cs: {
    title: "Studio sdílení", close: "Zavřít studio sdílení", preview: "Náhled",
    layout: "Rozvržení", layouts: ["Plakát", "Startovní číslo", "Účtenka"], color: "Barva",
    colors: ["Kobaltová", "Smaragdová", "Korálová", "Slunečnicová", "Fialová", "Půlnoční modrá", "Nebeská modrá", "Mátová", "Růžová", "Mandarinková", "Šeříková", "Limetková"],
    add: "Přidat fotku na pozadí", opening: "Otevírání fotky…", replace: "Vyměnit fotku", remove: "Odebrat fotku z pozadí",
    download: "Stáhnout PNG", share: "Sdílet",
    apply: "Použít na všechny snímky", restore: "Obnovit původní snímky", started: "Stahování PNG začalo.",
  },
  nl: {
    title: "Deelstudio", close: "Deelstudio sluiten", preview: "Voorbeeld",
    layout: "Indeling", layouts: ["Poster", "Startnummer", "Kassabon"], color: "Kleur",
    colors: ["Kobaltblauw", "Smaragdgroen", "Koraal", "Zonnebloemgeel", "Violet", "Nachtblauw", "Hemelsblauw", "Mintgroen", "Roze", "Mandarijn", "Lila", "Limoengroen"],
    add: "Achtergrondfoto toevoegen", opening: "Foto openen…", replace: "Foto vervangen", remove: "Achtergrondfoto verwijderen",
    download: "PNG downloaden", share: "Delen",
    apply: "Toepassen op alle dia’s", restore: "Oorspronkelijke dia’s herstellen", started: "PNG-download gestart.",
  },
  fr: {
    title: "Studio de partage", close: "Fermer le studio de partage", preview: "Aperçu",
    layout: "Mise en page", layouts: ["Affiche", "Dossard", "Ticket"], color: "Couleur",
    colors: ["Bleu cobalt", "Émeraude", "Corail", "Jaune tournesol", "Violet", "Bleu nuit", "Bleu ciel", "Menthe", "Rose", "Mandarine", "Lilas", "Vert citron"],
    add: "Ajouter une photo de fond", opening: "Ouverture de la photo…", replace: "Changer la photo", remove: "Retirer la photo de fond",
    download: "Télécharger le PNG", share: "Partager",
    apply: "Appliquer à toutes les diapositives", restore: "Rétablir les diapositives d’origine", started: "Téléchargement du PNG lancé.",
  },
  de: {
    title: "Karte teilen", close: "Teilen-Dialog schließen", preview: "Vorschau",
    layout: "Layout", layouts: ["Poster", "Startnummer", "Kassenbon"], color: "Farbe",
    colors: ["Kobaltblau", "Smaragdgrün", "Koralle", "Sonnenblumengelb", "Violett", "Mitternachtsblau", "Himmelblau", "Mint", "Rosa", "Mandarine", "Flieder", "Limettengrün"],
    add: "Hintergrundfoto hinzufügen", opening: "Foto wird geöffnet…", replace: "Foto ersetzen", remove: "Hintergrundfoto entfernen",
    download: "PNG herunterladen", share: "Teilen",
    apply: "Auf alle Folien anwenden", restore: "Originalfolien wiederherstellen", started: "PNG-Download gestartet.",
  },
  it: {
    title: "Studio di condivisione", close: "Chiudi lo studio di condivisione", preview: "Anteprima",
    layout: "Formato", layouts: ["Poster", "Pettorale", "Scontrino"], color: "Colore",
    colors: ["Blu cobalto", "Smeraldo", "Corallo", "Giallo girasole", "Viola", "Blu notte", "Azzurro", "Menta", "Rosa", "Mandarino", "Lilla", "Verde lime"],
    add: "Aggiungi foto di sfondo", opening: "Apertura foto…", replace: "Sostituisci foto", remove: "Rimuovi foto di sfondo",
    download: "Scarica PNG", share: "Condividi",
    apply: "Applica a tutte le diapositive", restore: "Ripristina le diapositive originali", started: "Download del PNG avviato.",
  },
  ja: {
    title: "シェアスタジオ", close: "シェアスタジオを閉じる", preview: "プレビュー",
    layout: "レイアウト", layouts: ["ポスター", "ゼッケン", "レシート"], color: "色",
    colors: ["コバルトブルー", "エメラルド", "コーラル", "ひまわり色", "バイオレット", "ミッドナイトブルー", "空色", "ミント", "ローズ", "みかん色", "ライラック", "ライム"],
    add: "背景写真を追加", opening: "写真を読み込み中…", replace: "写真を変更", remove: "背景写真を削除",
    download: "PNGを保存", share: "シェア",
    apply: "すべてのスライドに適用", restore: "すべてのスライドを元に戻す", started: "PNGのダウンロードを開始しました。",
  },
  ko: {
    title: "공유 스튜디오", close: "공유 스튜디오 닫기", preview: "미리보기",
    layout: "레이아웃", layouts: ["포스터", "배번호표", "영수증"], color: "색상",
    colors: ["코발트 블루", "에메랄드", "코랄", "해바라기색", "바이올렛", "미드나잇 블루", "하늘색", "민트", "로즈", "귤색", "라일락", "라임"],
    add: "배경 사진 추가", opening: "사진을 여는 중…", replace: "사진 교체", remove: "배경 사진 삭제",
    download: "PNG 저장", share: "공유",
    apply: "모든 슬라이드에 적용", restore: "모든 슬라이드를 원래대로 복원", started: "PNG 다운로드를 시작했습니다.",
  },
  pt: {
    title: "Estúdio de compartilhamento", close: "Fechar o estúdio", preview: "Prévia",
    layout: "Layout", layouts: ["Pôster", "Número de peito", "Recibo"], color: "Cor",
    colors: ["Azul cobalto", "Esmeralda", "Coral", "Amarelo girassol", "Violeta", "Azul meia-noite", "Azul céu", "Menta", "Rosa", "Tangerina", "Lilás", "Verde-limão"],
    add: "Adicionar foto de fundo", opening: "Abrindo a foto…", replace: "Trocar foto", remove: "Remover foto de fundo",
    download: "Baixar PNG", share: "Compartilhar",
    apply: "Aplicar a todos os slides", restore: "Restaurar slides originais", started: "Download do PNG iniciado.",
  },
  ru: {
    title: "Поделиться карточкой", close: "Закрыть окно публикации", preview: "Предпросмотр",
    layout: "Макет", layouts: ["Плакат", "Стартовый номер", "Чек"], color: "Цвет",
    colors: ["Кобальтовый", "Изумрудный", "Коралловый", "Подсолнечный", "Фиолетовый", "Полуночно-синий", "Небесный", "Мятный", "Розовый", "Мандариновый", "Сиреневый", "Лаймовый"],
    add: "Добавить фоновое фото", opening: "Открытие фото…", replace: "Заменить фото", remove: "Убрать фоновое фото",
    download: "Скачать PNG", share: "Поделиться",
    apply: "Применить ко всем слайдам", restore: "Восстановить исходные слайды", started: "Скачивание PNG началось.",
  },
  es: {
    title: "Estudio para compartir", close: "Cerrar el estudio", preview: "Vista previa",
    layout: "Diseño", layouts: ["Póster", "Dorsal", "Recibo"], color: "Color",
    colors: ["Azul cobalto", "Esmeralda", "Coral", "Amarillo girasol", "Violeta", "Azul medianoche", "Celeste", "Menta", "Rosa", "Mandarina", "Lila", "Verde lima"],
    add: "Añadir foto de fondo", opening: "Abriendo foto…", replace: "Cambiar foto", remove: "Quitar foto de fondo",
    download: "Descargar PNG", share: "Compartir",
    apply: "Aplicar a todas las diapositivas", restore: "Restaurar diapositivas originales", started: "Se inició la descarga del PNG.",
  },
};

export function studioLabels(lang: string): typeof labels.en {
  const code = lang.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(labels, code) ? labels[code as keyof typeof labels] : labels.en;
}

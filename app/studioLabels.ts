// Layout and color labels follow the Studio layout and artwork palette order.
const labels = {
  en: {
    title: "Share studio", close: "Close share studio", preview: "Preview",
    layout: "Layout", layouts: ["Poster", "Race bib", "Receipt"], color: "Color",
    colors: ["Cobalt", "Emerald", "Coral", "Sunflower", "Violet", "Midnight", "Sky", "Mint", "Rose", "Tangerine", "Lilac", "Lime"],
    add: "Add background photo", opening: "Opening photo…", replace: "Replace photo", remove: "Remove background photo",
    stats: "Stats to show", download: "Download PNG", share: "Share",
    local: "Created on your device", started: "PNG download started.",
  },
  cs: {
    title: "Studio sdílení", close: "Zavřít studio sdílení", preview: "Náhled",
    layout: "Rozvržení", layouts: ["Plakát", "Startovní číslo", "Účtenka"], color: "Barva",
    colors: ["Kobaltová", "Smaragdová", "Korálová", "Slunečnicová", "Fialová", "Půlnoční modrá", "Nebeská modrá", "Mátová", "Růžová", "Mandarinková", "Šeříková", "Limetková"],
    add: "Přidat fotku na pozadí", opening: "Otevírání fotky…", replace: "Vyměnit fotku", remove: "Odebrat fotku z pozadí",
    stats: "Zobrazené statistiky", download: "Stáhnout PNG", share: "Sdílet",
    local: "Vytvořeno na vašem zařízení", started: "Stahování PNG začalo.",
  },
  nl: {
    title: "Deelstudio", close: "Deelstudio sluiten", preview: "Voorbeeld",
    layout: "Indeling", layouts: ["Poster", "Startnummer", "Kassabon"], color: "Kleur",
    colors: ["Kobaltblauw", "Smaragdgroen", "Koraal", "Zonnebloemgeel", "Violet", "Nachtblauw", "Hemelsblauw", "Mintgroen", "Roze", "Mandarijn", "Lila", "Limoengroen"],
    add: "Achtergrondfoto toevoegen", opening: "Foto openen…", replace: "Foto vervangen", remove: "Achtergrondfoto verwijderen",
    stats: "Statistieken om te tonen", download: "PNG downloaden", share: "Delen",
    local: "Gemaakt op je apparaat", started: "PNG-download gestart.",
  },
  fr: {
    title: "Studio de partage", close: "Fermer le studio de partage", preview: "Aperçu",
    layout: "Mise en page", layouts: ["Affiche", "Dossard", "Ticket"], color: "Couleur",
    colors: ["Bleu cobalt", "Émeraude", "Corail", "Jaune tournesol", "Violet", "Bleu nuit", "Bleu ciel", "Menthe", "Rose", "Mandarine", "Lilas", "Vert citron"],
    add: "Ajouter une photo de fond", opening: "Ouverture de la photo…", replace: "Changer la photo", remove: "Retirer la photo de fond",
    stats: "Statistiques à afficher", download: "Télécharger le PNG", share: "Partager",
    local: "Créé sur votre appareil", started: "Téléchargement du PNG lancé.",
  },
  de: {
    title: "Karte teilen", close: "Teilen-Dialog schließen", preview: "Vorschau",
    layout: "Layout", layouts: ["Poster", "Startnummer", "Kassenbon"], color: "Farbe",
    colors: ["Kobaltblau", "Smaragdgrün", "Koralle", "Sonnenblumengelb", "Violett", "Mitternachtsblau", "Himmelblau", "Mint", "Rosa", "Mandarine", "Flieder", "Limettengrün"],
    add: "Hintergrundfoto hinzufügen", opening: "Foto wird geöffnet…", replace: "Foto ersetzen", remove: "Hintergrundfoto entfernen",
    stats: "Angezeigte Werte", download: "PNG herunterladen", share: "Teilen",
    local: "Auf deinem Gerät erstellt", started: "PNG-Download gestartet.",
  },
  it: {
    title: "Studio di condivisione", close: "Chiudi lo studio di condivisione", preview: "Anteprima",
    layout: "Formato", layouts: ["Poster", "Pettorale", "Scontrino"], color: "Colore",
    colors: ["Blu cobalto", "Smeraldo", "Corallo", "Giallo girasole", "Viola", "Blu notte", "Azzurro", "Menta", "Rosa", "Mandarino", "Lilla", "Verde lime"],
    add: "Aggiungi foto di sfondo", opening: "Apertura foto…", replace: "Sostituisci foto", remove: "Rimuovi foto di sfondo",
    stats: "Statistiche da mostrare", download: "Scarica PNG", share: "Condividi",
    local: "Creato sul tuo dispositivo", started: "Download del PNG avviato.",
  },
  ja: {
    title: "シェアスタジオ", close: "シェアスタジオを閉じる", preview: "プレビュー",
    layout: "レイアウト", layouts: ["ポスター", "ゼッケン", "レシート"], color: "色",
    colors: ["コバルトブルー", "エメラルド", "コーラル", "ひまわり色", "バイオレット", "ミッドナイトブルー", "空色", "ミント", "ローズ", "みかん色", "ライラック", "ライム"],
    add: "背景写真を追加", opening: "写真を読み込み中…", replace: "写真を変更", remove: "背景写真を削除",
    stats: "表示するデータ", download: "PNGを保存", share: "シェア",
    local: "この端末で作成", started: "PNGのダウンロードを開始しました。",
  },
  ko: {
    title: "공유 스튜디오", close: "공유 스튜디오 닫기", preview: "미리보기",
    layout: "레이아웃", layouts: ["포스터", "배번호표", "영수증"], color: "색상",
    colors: ["코발트 블루", "에메랄드", "코랄", "해바라기색", "바이올렛", "미드나잇 블루", "하늘색", "민트", "로즈", "귤색", "라일락", "라임"],
    add: "배경 사진 추가", opening: "사진을 여는 중…", replace: "사진 교체", remove: "배경 사진 삭제",
    stats: "표시할 기록", download: "PNG 저장", share: "공유",
    local: "이 기기에서 생성됨", started: "PNG 다운로드를 시작했습니다.",
  },
  pt: {
    title: "Estúdio de compartilhamento", close: "Fechar o estúdio", preview: "Prévia",
    layout: "Layout", layouts: ["Pôster", "Número de peito", "Recibo"], color: "Cor",
    colors: ["Azul cobalto", "Esmeralda", "Coral", "Amarelo girassol", "Violeta", "Azul meia-noite", "Azul céu", "Menta", "Rosa", "Tangerina", "Lilás", "Verde-limão"],
    add: "Adicionar foto de fundo", opening: "Abrindo a foto…", replace: "Trocar foto", remove: "Remover foto de fundo",
    stats: "Estatísticas visíveis", download: "Baixar PNG", share: "Compartilhar",
    local: "Criado no seu dispositivo", started: "Download do PNG iniciado.",
  },
  ru: {
    title: "Поделиться карточкой", close: "Закрыть окно публикации", preview: "Предпросмотр",
    layout: "Макет", layouts: ["Плакат", "Стартовый номер", "Чек"], color: "Цвет",
    colors: ["Кобальтовый", "Изумрудный", "Коралловый", "Подсолнечный", "Фиолетовый", "Полуночно-синий", "Небесный", "Мятный", "Розовый", "Мандариновый", "Сиреневый", "Лаймовый"],
    add: "Добавить фоновое фото", opening: "Открытие фото…", replace: "Заменить фото", remove: "Убрать фоновое фото",
    stats: "Показатели на карточке", download: "Скачать PNG", share: "Поделиться",
    local: "Создано на вашем устройстве", started: "Скачивание PNG началось.",
  },
  es: {
    title: "Estudio para compartir", close: "Cerrar el estudio", preview: "Vista previa",
    layout: "Diseño", layouts: ["Póster", "Dorsal", "Recibo"], color: "Color",
    colors: ["Azul cobalto", "Esmeralda", "Coral", "Amarillo girasol", "Violeta", "Azul medianoche", "Celeste", "Menta", "Rosa", "Mandarina", "Lila", "Verde lima"],
    add: "Añadir foto de fondo", opening: "Abriendo foto…", replace: "Cambiar foto", remove: "Quitar foto de fondo",
    stats: "Estadísticas visibles", download: "Descargar PNG", share: "Compartir",
    local: "Creado en tu dispositivo", started: "Se inició la descarga del PNG.",
  },
};

export function studioLabels(lang: string): typeof labels.en {
  const code = lang.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(labels, code) ? labels[code as keyof typeof labels] : labels.en;
}

const en = {
  label: "Refresh Google Health when I return to this browser",
  policy: "Off by default. With your consent, an encrypted cookie keeps read-only access for up to 30 days. Anyone using this browser profile can reopen your activity. Nothing runs while closed. Turn it off in Privacy or use Exit.",
  disconnect: "Turn off automatic refresh",
  reconnect: "Automatic refresh is unavailable. Sign in again to reconnect.",
};

const translations: Record<string, typeof en> = {
  en,
  cs: {
    label: "Aktualizovat Google Health při návratu v tomto prohlížeči",
    policy: "Ve výchozím nastavení vypnuto. Se souhlasem uchová šifrovaná cookie přístup pro čtení až 30 dní. Aktivity může znovu otevřít kdokoli s tímto profilem prohlížeče. Po zavření se nic nespouští. Vypni v části Soukromí nebo zvol Odejít.",
    disconnect: "Vypnout automatickou aktualizaci",
    reconnect: "Automatická aktualizace není dostupná. Přihlas se znovu.",
  },
  de: {
    label: "Google Health bei meiner Rückkehr in diesem Browser aktualisieren",
    policy: "Standardmäßig aus. Mit deiner Zustimmung speichert ein verschlüsseltes Cookie den Lesezugriff bis zu 30 Tage. Alle mit diesem Browserprofil können deine Aktivitäten öffnen. Bei geschlossener Seite läuft nichts. Unter Datenschutz oder beim Verlassen deaktivieren.",
    disconnect: "Automatische Aktualisierung ausschalten",
    reconnect: "Automatische Aktualisierung nicht verfügbar. Melde dich erneut an.",
  },
  es: {
    label: "Actualizar Google Health cuando vuelva en este navegador",
    policy: "Desactivado por defecto. Si aceptas, una cookie cifrada conserva el acceso de solo lectura hasta 30 días. Cualquiera que use este perfil del navegador puede volver a ver tu actividad. Con la página cerrada no se actualiza. Desactívalo en Privacidad o con Salir.",
    disconnect: "Desactivar la actualización automática",
    reconnect: "La actualización automática no está disponible. Vuelve a iniciar sesión.",
  },
  fr: {
    label: "Actualiser Google Health à mon retour dans ce navigateur",
    policy: "Désactivé par défaut. Avec ton accord, un cookie chiffré conserve un accès en lecture seule pendant 30 jours maximum. Tout utilisateur de ce profil de navigateur peut revoir ton activité. Rien ne se passe quand le site est fermé. Désactive cette option dans Confidentialité ou avec Quitter.",
    disconnect: "Désactiver l’actualisation automatique",
    reconnect: "Actualisation automatique indisponible. Reconnecte-toi.",
  },
  it: {
    label: "Aggiorna Google Health quando torno in questo browser",
    policy: "Disattivato per impostazione predefinita. Se acconsenti, un cookie crittografato mantiene l’accesso in sola lettura fino a 30 giorni. Chi usa questo profilo del browser può rivedere le tue attività. A sito chiuso non avvengono aggiornamenti. Disattiva in Privacy o con Esci.",
    disconnect: "Disattiva aggiornamento automatico",
    reconnect: "Aggiornamento automatico non disponibile. Accedi di nuovo.",
  },
  ja: {
    label: "このブラウザで戻ったときに Google Health を更新する",
    policy: "初期設定はオフです。同意すると暗号化した Cookie で読み取り専用のアクセスを最長30日間保持します。同じブラウザプロファイルを使う人は誰でも活動を再表示できます。閉じている間は更新しません。「プライバシー」または終了ボタンで解除できます。",
    disconnect: "自動更新をオフにする",
    reconnect: "自動更新を利用できません。再度ログインしてください。",
  },
  ko: {
    label: "이 브라우저로 돌아오면 Google Health 새로고침",
    policy: "기본값은 꺼짐이에요. 동의하면 암호화된 쿠키로 읽기 전용 접근 권한을 최대 30일간 유지해요. 이 브라우저 프로필을 쓰는 누구나 활동을 다시 볼 수 있어요. 사이트를 닫으면 업데이트하지 않아요. 개인정보 처리방침 또는 나가기로 해제하세요.",
    disconnect: "자동 새로고침 끄기",
    reconnect: "자동 새로고침을 사용할 수 없어요. 다시 로그인하세요.",
  },
  nl: {
    label: "Google Health vernieuwen als ik terugkom in deze browser",
    policy: "Standaard uit. Met je toestemming bewaart een versleutelde cookie maximaal 30 dagen leestoegang. Iedereen met dit browserprofiel kan je activiteit opnieuw openen. Er gebeurt niets als de site gesloten is. Zet dit uit via Privacy of Afsluiten.",
    disconnect: "Automatisch vernieuwen uitschakelen",
    reconnect: "Automatisch vernieuwen is niet beschikbaar. Log opnieuw in.",
  },
  pt: {
    label: "Atualizar o Google Health quando eu voltar neste navegador",
    policy: "Desativado por padrão. Com sua permissão, um cookie criptografado mantém o acesso somente para leitura por até 30 dias. Quem usar este perfil do navegador poderá rever suas atividades. Nada é atualizado com o site fechado. Desative em Privacidade ou com Sair.",
    disconnect: "Desativar atualização automática",
    reconnect: "Atualização automática indisponível. Entre novamente.",
  },
  ru: {
    label: "Обновлять Google Health при возвращении в этот браузер",
    policy: "По умолчанию выключено. С вашего согласия зашифрованный файл cookie сохраняет доступ только для чтения до 30 дней. Любой пользователь этого профиля браузера может снова открыть ваши данные. Когда сайт закрыт, обновления не выполняются. Отключите функцию в разделе «Конфиденциальность» или нажмите «Выйти».",
    disconnect: "Отключить автообновление",
    reconnect: "Автообновление недоступно. Войдите снова.",
  },
};

export function returnCopy(locale: string) {
  const key = locale.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(translations,key) ? translations[key] : en;
}

const keys = [
  'Få alarmer',
  'Hent BetTracker-appen',
  'Følg os på Telegram',
  'Push-alarmer direkte i Telegram',
  'Unikke surebets, som ikke vises på siden',
  'Følg vores 365 dages challenge',
  'Åbn Telegram-kanalen',
  'Til iPhone og Android',
  'Åbner direkte fra hjemmeskærmen',
  'Fuld skærm uden browserlinje',
  'Gratis – intet App Store',
] as const

type Language = 'en' | 'sv' | 'no' | 'de' | 'es' | 'br' | 'pt' | 'fr' | 'it' | 'pl' | 'fi' | 'nl' | 'tr' | 'cs' | 'el' | 'hu' | 'hr' | 'sk'

const rows: Record<Language, readonly string[]> = {
  en: ['Get alerts', 'Get the BetTracker app', 'Follow us on Telegram', 'Push alerts straight to Telegram', 'Exclusive surebets you won’t see on the site', 'Follow our 365-day challenge', 'Open the Telegram channel', 'For iPhone and Android', 'Opens directly from your home screen', 'Full screen, without browser bars', 'Free – no App Store'],
  sv: ['Få aviseringar', 'Hämta BetTracker-appen', 'Följ oss på Telegram', 'Pushaviseringar direkt i Telegram', 'Unika surebets som inte visas på webbplatsen', 'Följ vår 365-dagarsutmaning', 'Öppna Telegram-kanalen', 'För iPhone och Android', 'Öppnas direkt från hemskärmen', 'Helskärm utan webbläsarfält', 'Gratis – ingen App Store'],
  no: ['Få varsler', 'Hent BetTracker-appen', 'Følg oss på Telegram', 'Pushvarsler rett i Telegram', 'Unike surebets som ikke vises på siden', 'Følg vår 365-dagersutfordring', 'Åpne Telegram-kanalen', 'For iPhone og Android', 'Åpnes direkte fra startskjermen', 'Fullskjerm uten nettleserfelt', 'Gratis – ingen App Store'],
  de: ['Alarme erhalten', 'BetTracker-App herunterladen', 'Folge uns auf Telegram', 'Push-Alarme direkt in Telegram', 'Einzigartige Surebets, die nicht auf der Website angezeigt werden', 'Folge unserer 365-Tage-Challenge', 'Telegram-Kanal öffnen', 'Für iPhone und Android', 'Direkt vom Startbildschirm öffnen', 'Vollbild ohne Browserleiste', 'Kostenlos – kein App Store'],
  es: ['Recibe alertas', 'Descarga la app de BetTracker', 'Síguenos en Telegram', 'Alertas push directamente en Telegram', 'Surebets exclusivos que no aparecen en la web', 'Sigue nuestro reto de 365 días', 'Abrir el canal de Telegram', 'Para iPhone y Android', 'Se abre directamente desde la pantalla de inicio', 'Pantalla completa, sin barra del navegador', 'Gratis: sin App Store'],
  br: ['Receba alertas', 'Baixe o app BetTracker', 'Siga-nos no Telegram', 'Alertas push direto no Telegram', 'Surebets exclusivos que não aparecem no site', 'Acompanhe nosso desafio de 365 dias', 'Abrir o canal do Telegram', 'Para iPhone e Android', 'Abre diretamente pela tela inicial', 'Tela cheia, sem a barra do navegador', 'Grátis – sem App Store'],
  pt: ['Receba alertas', 'Transfira a app BetTracker', 'Siga-nos no Telegram', 'Alertas push diretamente no Telegram', 'Surebets exclusivos que não aparecem no site', 'Acompanhe o nosso desafio de 365 dias', 'Abrir o canal do Telegram', 'Para iPhone e Android', 'Abre diretamente a partir do ecrã principal', 'Ecrã inteiro, sem barra do navegador', 'Grátis – sem App Store'],
  fr: ['Recevoir des alertes', 'Télécharger l’app BetTracker', 'Suivez-nous sur Telegram', 'Alertes push directement sur Telegram', 'Des surebets exclusifs qui n’apparaissent pas sur le site', 'Suivez notre défi de 365 jours', 'Ouvrir le canal Telegram', 'Pour iPhone et Android', 'S’ouvre directement depuis l’écran d’accueil', 'Plein écran, sans barre du navigateur', 'Gratuit – sans App Store'],
  it: ['Ricevi avvisi', 'Scarica l’app BetTracker', 'Seguici su Telegram', 'Avvisi push direttamente su Telegram', 'Surebet esclusive che non trovi sul sito', 'Segui la nostra sfida di 365 giorni', 'Apri il canale Telegram', 'Per iPhone e Android', 'Si apre direttamente dalla schermata Home', 'Schermo intero, senza barra del browser', 'Gratis – senza App Store'],
  pl: ['Otrzymuj alerty', 'Pobierz aplikację BetTracker', 'Obserwuj nas na Telegramie', 'Powiadomienia push prosto na Telegramie', 'Wyjątkowe surebety, których nie ma na stronie', 'Śledź nasze 365-dniowe wyzwanie', 'Otwórz kanał Telegram', 'Na iPhone’a i Androida', 'Otwiera się bezpośrednio z ekranu głównego', 'Pełny ekran bez paska przeglądarki', 'Bezpłatnie – bez App Store'],
  fi: ['Saa hälytyksiä', 'Lataa BetTracker-sovellus', 'Seuraa meitä Telegramissa', 'Push-hälytykset suoraan Telegramiin', 'Ainutlaatuisia surebettejä, joita ei näy sivustolla', 'Seuraa 365 päivän haastettamme', 'Avaa Telegram-kanava', 'iPhonelle ja Androidille', 'Avautuu suoraan aloitusnäytöltä', 'Koko näytön näkymä ilman selaimen palkkia', 'Maksuton – ei App Storea'],
  nl: ['Ontvang meldingen', 'Download de BetTracker-app', 'Volg ons op Telegram', 'Pushmeldingen rechtstreeks in Telegram', 'Exclusieve surebets die je niet op de site ziet', 'Volg onze 365-dagenchallenge', 'Open het Telegram-kanaal', 'Voor iPhone en Android', 'Opent rechtstreeks vanaf het startscherm', 'Volledig scherm zonder browserbalk', 'Gratis – geen App Store'],
  tr: ['Uyarı al', 'BetTracker uygulamasını indir', 'Telegram’da bizi takip et', 'Telegram’a doğrudan anlık bildirimler', 'Sitede görünmeyen özel surebetler', '365 günlük meydan okumamızı takip et', 'Telegram kanalını aç', 'iPhone ve Android için', 'Doğrudan ana ekrandan açılır', 'Tarayıcı çubuğu olmadan tam ekran', 'Ücretsiz – App Store gerekmez'],
  cs: ['Dostávejte upozornění', 'Stáhnout aplikaci BetTracker', 'Sledujte nás na Telegramu', 'Push upozornění přímo do Telegramu', 'Exkluzivní surebety, které na webu nenajdete', 'Sledujte naši 365denní výzvu', 'Otevřít kanál Telegram', 'Pro iPhone a Android', 'Otevírá se přímo z domovské obrazovky', 'Celá obrazovka bez lišty prohlížeče', 'Zdarma – bez App Storu'],
  el: ['Λάβε ειδοποιήσεις', 'Κατέβασε την εφαρμογή BetTracker', 'Ακολούθησέ μας στο Telegram', 'Push ειδοποιήσεις απευθείας στο Telegram', 'Μοναδικά surebets που δεν εμφανίζονται στον ιστότοπο', 'Ακολούθησε την πρόκλησή μας 365 ημερών', 'Άνοιγμα καναλιού Telegram', 'Για iPhone και Android', 'Ανοίγει απευθείας από την αρχική οθόνη', 'Πλήρης οθόνη χωρίς τη γραμμή του προγράμματος περιήγησης', 'Δωρεάν – χωρίς App Store'],
  hu: ['Értesítések kérése', 'BetTracker alkalmazás letöltése', 'Kövess minket Telegramon', 'Push értesítések közvetlenül a Telegramra', 'Egyedi surebetek, amelyek nem jelennek meg az oldalon', 'Kövesd a 365 napos kihívásunkat', 'Telegram-csatorna megnyitása', 'iPhone-ra és Androidra', 'Közvetlenül a kezdőképernyőről nyílik meg', 'Teljes képernyő böngészősáv nélkül', 'Ingyenes – nincs szükség App Store-ra'],
  hr: ['Primajte obavijesti', 'Preuzmite aplikaciju BetTracker', 'Pratite nas na Telegramu', 'Push obavijesti izravno na Telegram', 'Jedinstveni surebeti koji se ne prikazuju na stranici', 'Pratite naš izazov od 365 dana', 'Otvori Telegram kanal', 'Za iPhone i Android', 'Otvara se izravno s početnog zaslona', 'Cijeli zaslon bez trake preglednika', 'Besplatno – bez App Storea'],
  sk: ['Dostávajte upozornenia', 'Stiahnuť aplikáciu BetTracker', 'Sledujte nás na Telegrame', 'Push upozornenia priamo do Telegramu', 'Exkluzívne surebety, ktoré na stránke nenájdete', 'Sledujte našu 365-dňovú výzvu', 'Otvoriť kanál Telegram', 'Pre iPhone a Android', 'Otvára sa priamo z domovskej obrazovky', 'Celá obrazovka bez panela prehliadača', 'Zadarmo – bez App Storu'],
}

const languages = Object.fromEntries(
  Object.entries(rows).map(([locale, values]) => [locale, Object.fromEntries(keys.map((key, index) => [key, values[index]]))]),
) as Record<Language, Record<string, string>>

export const panelCopy: Record<string, Record<string, string>> = {
  ...languages,
  mx: languages.es,
  ar: languages.es,
  ch: languages.de,
  at: languages.de,
  be: languages.nl,
}

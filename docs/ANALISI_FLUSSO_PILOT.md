# Analisi del flusso completo del pilot

Verifica eseguita il 22 settembre 2026. Nessuna modifica al codice applicativo o alla sessione originale.

Il flusso di base funziona: registrazione, rivendicazione, voto, riconoscimento, salvataggio, riavvio ed esportazione. Il flusso richiesto non è però interamente implementato: una rivendicazione riconosciuta non può essere contestata. Inoltre alcune statistiche esportate non rappresentano correttamente gli esiti osservati.

## Metodo e limiti

- Server Node della build di produzione, avviato su `127.0.0.1:43871`, con directory dati temporanea distinta da `data/` del progetto.
- Geometria reale del blocco `mare`, senza sostituire adiacenze o regole con fixture artificiali.
- Fino a sei identità di partecipante e richieste HTTP concorrenti; scenari separati da reset del solo ambiente di prova.
- Due arresti del processo tramite SIGTERM e due avvii sulla medesima directory temporanea.
- Verifica in Chrome di dashboard osservatore, rientro del partecipante, invio di un voto, download dello ZIP e apertura del report HTML.
- Confronto di snapshot pubblici, dati persistiti, eventi e report; verifica dell'integrità del file della sessione originale durante il test.
- Narrativa locale: chiave Anthropic disabilitata nel solo processo di prova.

I sei client HTTP non sono sei telefoni fisici. Questa prova non certifica Wi-Fi, Safari mobile, sospensione dello schermo, gesture 3D, resa su piccoli display o comportamento su reti instabili. Nel browser è stato verificato un singolo partecipante, oltre all'osservatore. I tempi sintetici del test non misurano usabilità o durata di una sessione con persone.

## Esiti degli scenari

| Scenario | Procedura verificata | Esito osservato | Valutazione |
| --- | --- | --- | --- |
| Più partecipanti | Sei registrazioni, sei rivendicazioni, letture concorrenti dello stato, invio concorrente di cinque voti e di un duplicato | Stessa sessione per tutti; cinque voti accettati e duplicato respinto; autovoto respinto | Funziona a livello API |
| Rivendicazione pulita | P1 rivendica A1; P2–P6 rivendicano A2, A3, B1, B2, D1 e confermano A1 | Riconoscimento, forza 1, matrícula presente; completando le altre votazioni si riconoscono tutte e sei le rivendicazioni | Funziona |
| Conflitto semplice | P1 e P2 rivendicano A1; P3–P5 confinanti scelgono 2 volte P1 e 1 volta P2 | P1 riconosciuto, P2 refutato, forza 2/3; le parti non possono votare | Funziona; conteggio dei conflitti aperti errato nel report |
| Parità nella conferma | Due vicini votano rispettivamente vero e falso su A1 | Rivendicazione `tie`, spazio `reclaimable` | Funziona |
| Parità ripetuta | Nuova rivendicazione di A1 e seconda votazione in parità | Spazio `flagged`, non più ordinariamente rivendicabile | Funziona |
| Parità nel conflitto | Due rivendicanti sullo stesso spazio, due vicini divisi 1–1 | Conflitto `unresolved`, spazio `reclaimable`, ma entrambe le rivendicazioni `refuted` | Distinzione semantica insufficiente |
| Tutti bianchi nella conferma | P1 rivendica A1+A2+A3; due vicini inviano risposte bianche su tutti gli spazi | `no-knowledge`, tutti e tre gli spazi `flagged`; quota bianchi nel report pari a 3, cioè 300% | Esito corretto, percentuale errata |
| Tutti bianchi nel conflitto | Due rivendicanti su A1, entrambi i vicini votano bianco | `unresolved-no-support`, A1 `reclaimable`, senza segnalazione esterna al primo episodio | Diverso dalla conferma e dalla tabella III.B.4 della specifica |
| Contestazione dopo riconoscimento | Un nuovo partecipante prova a rivendicare A1 già riconosciuto | HTTP 400: `Tile A1 is already recognised and cannot be claimed.`; nessun evento CONTEST | Flusso non disponibile |
| Riavvio con voto aperto | Un voto su due già registrato; arresto e riavvio; rientro per nome | Identità, sessione e primo voto conservati; duplicato respinto; secondo voto chiude correttamente | Funziona nel riavvio ordinario |
| Riavvio dopo riconoscimento | Arresto e riavvio dopo la chiusura | Dati persistiti identici; riconoscimento e matrícula conservati | Funziona nel riavvio ordinario |
| Esportazioni API | Download log grezzo, report JSON, CSV, testo e narrativa locale | HTTP 200, file leggibili, sequenze del ledger consecutive | Funziona tecnicamente; restano errori analitici |
| Esportazione da interfaccia | Click Export nell'osservatore | ZIP con HTML, JSON e CSV; 27 PNG validi da 1000×680 incorporati nell'HTML | Funziona; log grezzo assente dal pacchetto |

## 1. Più telefoni: cosa è verificato e cosa manca

Il server accetta l'attività di più partecipanti e respinge il doppio voto sullo stesso obiettivo. È stata completata una sessione pulita con sei rivendicazioni riconosciute. Nel browser, rientrando come `Telefono 1`, sono ricomparsi proprietà e matrícula; votando A2, le richieste da soddisfare sono passate da due a una.

La protezione dal duplicato è per identificativo dichiarato, non per dispositivo autenticato. Le API ricevono `participantId` dal chiamante e non verificano una credenziale. Il rientro per nome accorpa chiunque scriva lo stesso nome. Due persone omonime possono quindi condividere l'identità, e un client può presentarsi come un altro partecipante. La prova positiva della concorrenza non dimostra autenticità dei voti.

Il polling ogni secondo può inoltre sovrapporre richieste su reti lente; non esiste un controllo di versione che impedisca a una risposta vecchia di sostituire uno snapshot recente. Questo rischio emerge dalla lettura del codice e non è stato riprodotto con una rete mobile reale.

Riferimenti: `src/routes/api/vote/+server.js:12`, `src/lib/server/session-state.js:193`, `src/lib/client/live-session.js:45`.

## 2. La chiusura dipende anche dall'ordine delle azioni

Il caso pulito passa perché tutti i confinanti sono presenti prima dei voti. Il sistema non ha una fase che chiude l'inserimento delle rivendicazioni: appena tutti gli attuali confinanti votano, lo spazio si chiude. Un vicino che arriva dopo può quindi trovare il riconoscimento già bloccato.

La platea viene ricalcolata in base alle rivendicazioni ancora attive. La perdita di una rivendicazione può eliminare la possibilità di votare sulle altre. Nella revisione precedente è stato riprodotto il caso minimo di due vicini: la prima negazione refuta l'altra rivendicazione e impedisce il voto reciproco.

Occorre decidere esplicitamente se mantenere un procedimento dinamico oppure fissare la platea a inizio turno. Per un esperimento confrontabile, separare raccolta delle rivendicazioni e votazione ridurrebbe gli effetti dell'ordine di arrivo. Non è una modifica da introdurre senza dichiararla nelle regole del pilot.

Riferimento: `src/lib/server/session-state.js:570`.

## 3. Parità, rifiuto e assenza di conoscenza vanno distinti

La conferma distingue correttamente `tie`, `refuted` e `no-knowledge`. Nei conflitti, invece, se non esiste un vincitore e una parte resta senza spazi, la sua rivendicazione riceve comunque `refuted`. Una parità o l'assenza di conoscenza non dimostrano che quella rivendicazione sia falsa.

La distinzione dovrebbe sopravvivere in tre campi separati: decisione del turno, stato attuale della rivendicazione, stato dello spazio. Esempio: decisione `unresolved`, rivendicazione chiusa senza assegnazione, spazio `reclaimable`.

Per i bianchi nel conflitto va inoltre scelta una regola esplicita: attualmente il primo episodio libera lo spazio e solo la ricorrenza lo segnala, mentre la tabella III.B.4 della specifica indica la segnalazione per mancanza di supporto decisivo. Il comportamento della conferma, che segnala subito tutti i bianchi, è diverso.

Riferimenti: `src/lib/server/session-state.js:870`, `src/lib/server/session-state.js:923`, `docs/System_Design_Specification.md:257`.

## 4. La contestazione richiesta è bloccata

Prima del riconoscimento una sovrapposizione apre un conflitto; dopo il riconoscimento la stessa azione viene respinta. Non è disponibile neppure un'azione distinta per depositare una nuova negazione.

Le note iniziali dell'implementazione descrivono il blocco come scelta del pilot, ma la successiva sezione “Implemented exactly as specified” sostiene ancora che la contestazione resti aperta. La specifica, al passo 5.1, richiede un riconoscimento provvisorio e contestabile. Questa incoerenza documentale è rilevante per l'interpretazione dell'esperimento.

Se il test deve includere la contestazione, occorre implementare un nuovo turno di revisione che conservi riconoscimento precedente, motivazione, oggetto, nuova platea e nuovi voti. Non basta rimuovere il controllo che blocca gli spazi riconosciuti: la revisione precedente ha già evidenziato problemi nelle transizioni dei conflitti complessi.

Riferimenti: `src/lib/server/session-state.js:292`, `IMPLEMENTATION_NOTES.md:104`, `docs/System_Design_Specification.md:179`.

## 5. Persistenza: riavvio superato, crash durante scrittura non verificato

Il confronto prima/dopo due riavvii ha preservato tutti i dati persistiti, inclusi voti, identità, proprietà e matrícula. Un voto già espresso non può essere ripetuto dopo il riavvio. Il partecipante è rientrato anche da interfaccia.

Questa prova copre l'arresto ordinario del processo. Non copre interruzione durante la scrittura, disco pieno o file danneggiato. Il codice riscrive direttamente l'unico file della sessione; se il caricamento fallisce, crea una nuova sessione in memoria. Per rendere affidabile il pilot anche in questi casi servono scrittura atomica, backup recuperabile e un errore esplicito in caso di archivio non riuscito.

Riferimenti: `src/lib/server/session-state.js:85`, `src/lib/server/session-state.js:101`, `src/lib/server/session-state.js:999`.

## 6. Esportazione: file prodotti, misure da correggere

Sono stati scaricati e letti log grezzo, JSON, CSV e testo. Lo ZIP prodotto dal browser contiene HTML, JSON e CSV. Il report HTML si apre e incorpora 27 immagini PNG, nove per ciascuno dei tre stati; è stata ispezionata anche una vista 3D estratta. La descrizione nell'HTML parla ancora di cinque angoli.

Problemi confermati:

1. **Quota bianchi del 300%.** Sei risposte bianche su due schede da tre spazi vengono divise per due schede. Il denominatore deve essere il numero di risposte, oppure il numeratore deve contare le schede secondo una definizione dichiarata. Non mescolare schede, persone e risposte per spazio.
2. **Conflitto aperto non contato.** Prima della chiusura del conflitto semplice, `totalConflicts` era zero. Occorrono conteggi distinti per conflitti aperti, conclusi e fusi.
3. **Spazi in attesa dichiarati risolti.** Nel report HTML verificato, tre spazi risultano “settled in a single round”, ma solo A1 è riconosciuto; A2 e B1 sono ancora in attesa. Il codice conta le rivendicazioni sullo spazio, senza richiedere un esito risolutivo.
4. **Log grezzo assente dallo ZIP.** È scaricabile dal relativo endpoint, ma il pulsante Export non lo include. Il pacchetto consegnato al ricercatore non contiene quindi l'intera evidenza necessaria a ricostruire i voti.
5. **Nessun istante comune garantito.** JSON, CSV, narrativa e immagini sono prodotti in momenti diversi, mentre gli utenti possono continuare a votare. Questo difetto è riscontrato nel codice; non è stata forzata una mutazione durante il click Export della prova visiva. Serve una fotografia immutabile identificata da sessione e sequenza finale del ledger.
6. **Metadati incompleti.** Il log non include il blocco della sessione e non congela versione della geometria o delle regole. La ricostruzione delle tile usa la geometria attiva. Un archivio deve invece restare interpretabile dopo un aggiornamento del progetto.
7. **Privacy del log.** Il download contiene associazioni tra votante e scelta ed è accessibile senza credenziali. Va distinto un archivio di ricerca riservato da un report condivisibile. Anche le variazioni delle statistiche live, abbinate a chi ha votato, possono rivelare le scelte individuali.

Riferimenti: `src/lib/server/report.js:230`, `src/lib/server/report.js:222`, `src/lib/server/report.js:694`, `src/routes/observer/+page.svelte:119`, `src/routes/observer/+page.svelte:138`, `src/routes/api/export/log/+server.js:14`, `src/lib/server/report.js:515`.

## Priorità operative

1. Decidere e documentare la regola di contestazione: il flusso richiesto oggi si interrompe in questo punto.
2. Correggere percentuali, conteggi dei conflitti e definizione di spazio risolto; conservare la distinzione tra rifiuto, parità e assenza di conoscenza.
3. Generare un unico pacchetto da uno snapshot congelato, includendo log e metadati, con accesso riservato ai dati individuali.
4. Proteggere identità dei partecipanti e comandi dell'osservatore; rendere atomico il salvataggio.
5. Eseguire la prova su telefoni fisici dopo le correzioni, controllando anche perdita di rete, ritorno dall'app in background e aggiornamento coerente delle schermate.

Per la prova fisica, annotare separatamente: azione richiesta, risposta mostrata, stato sul server, aggiornamento degli altri telefoni, evento registrato e rappresentazione nell'export. Un click riuscito non è sufficiente se questi livelli non concordano.

## Evidenze

- Risultati sintetici delle asserzioni: `ANALISI_FLUSSO_RISULTATI.json`.
- Runner temporaneo: `/tmp/claim-flow-audit.mjs`.
- Snapshot, log e report dei singoli scenari: `/var/folders/6s/2mgpqpvs6xg0y1fp562wcyzh0000gn/T/claim-flow-audit-yHINxU/`.
- ZIP ottenuto dal pulsante Export: `/Users/matteopostinghel/Downloads/claim-record-2026-09-22-1221.zip`.

I risultati sono una verifica funzionale su dati sintetici, non una misura della comprensione della procedura da parte dei partecipanti o della validità sociale del riconoscimento.

# Gestionale Capodanno 2027

App web per inserire ingressi (per fascia e per gruppo), spese/cauzioni e passaggi di soldi, con
il riepilogo dell'evento e il conto di **quanto deve avere ogni organizzatore**.

- Chi ha il link entra, sceglie il proprio nome e può aggiungere/modificare tutto. Niente password.
- Tutto viene salvato in un **Google Sheet** (la "memoria"): le modifiche restano e le vedono tutti,
  l'app si aggiorna da sola ogni 30 secondi.
- Le righe cancellate finiscono nel foglio `Eliminati`, così non si perde niente per sbaglio.
- **⬇ Excel** scarica un .xlsx con Riepilogo, Cassa, Spese e un foglio per ogni fascia.

```
link (GitHub Pages)  ──►  Apps Script  ──►  Google Sheet (i dati)
```

## 1. Google Sheet

Il codice del Google Sheet è in `apps-script/` e **non** va su GitHub (contiene la chiave del link).

1. Nuovo Google Sheet → **Estensioni → Apps Script** → incolla `apps-script/Code.gs` → Salva.
2. **Esegui il deployment → Nuovo deployment** → tipo **App web**
   (Esegui come: **Me** · Chi ha accesso: **Chiunque**) → autorizza con il tuo account.
3. Copia l'URL che finisce con `/exec` in `config.js` → `API_URL`.

Alla prima apertura dell'app i fogli (`Organizzatori`, `Fasce`, `Gruppi`, `Quote`, `Spese`,
`Movimenti`, `Eliminati`) si creano da soli, con organizzatori, fasce e spese già dentro.
La chiave del link è `CHIAVE_LINK` in `Code.gs`.

> Se un giorno modifichi `Code.gs`: *Gestisci deployment → matita → Versione: Nuova versione*,
> così l'URL resta lo stesso.

Fasce, prezzi, date di cambio prezzo, gruppi e organizzatori si cambiano direttamente nei fogli.

## 2. Pubblicazione su GitHub Pages

1. Crea un repository su GitHub e carica i file di questa cartella (tranne `apps-script/`).
2. Settings → Pages → Branch `main`, cartella `/ (root)` → Save.
3. Dopo un minuto il sito è su `https://<utente>.github.io/<repo>/`.
4. **Il link da mandare a tutti** è quello con la chiave in fondo:
   `https://<utente>.github.io/<repo>/#<CHIAVE>`
   Basta aprirlo una volta: il telefono se la ricorda.

### Perché la chiave
Con GitHub gratuito il sito e il codice sono pubblici, compreso l'indirizzo del Google Sheet scritto
in `config.js`. Senza chiave chiunque trovasse il repository potrebbe modificare i dati.
La chiave non è nel codice pubblicato: è solo nel link che mandi tu. Se il link finisce in giro, esegui
`cambiaChiave` in Apps Script (la nuova chiave compare nel registro) e manda il nuovo link.

## Come si usa

- **＋** in *Riepilogo/Ingressi* → nuovo ingresso. La fascia del giorno è già selezionata.
  "Salva e aggiungi altro" per inserire una lista di seguito. Avvisa se una persona è già in lista.
  Il campo **"Soldi presi da"** dice quale organizzatore ha i soldi in mano.
- **＋** in *Spese* → nuova spesa o cauzione. Quando la segni SALDATO indica chi l'ha pagata.
- **＋** in *Cassa* → passaggio di soldi tra organizzatori (es. uno dà 500 € a chi tiene la cassa).
- **Cassa**: per ognuno *incassato − spese pagate − dato ad altri + ricevuto = deve avere*, più un
  controllo che dice se i conti tornano.
- Cambiare nome: tocca 👤 in alto a destra.

Senza `API_URL` l'app gira in **modalità demo** (dati solo nel browser), utile per provarla.

# ABible27

Applicazione Web Progressiva (PWA) per lo studio biblico, basata su **ABible26** e ottimizzata per:
- **Tablet ChromeOS / Desktop**: interfaccia completa con Lettore Biblico, finestra parallela **"Le mie note"** agganciata automaticamente al verso, **Dizionario Online** (ricerca parola/frase), **Commentario Matthew Henry** (con possibilità di importare un sostituto) e **Sottolineatura**.
- **Smartphone Android** (`< 768px`): interfaccia essenziale dedicata esclusivamente alla **lettura della Bibbia** e a **Le mie note**.

## Funzionalità principali
- **Versioni Bibbia**: carica di default il testo base (`data/default_bible.json`) e permette di importare altre versioni in formato JSON (salvate in IndexedDB). *(Nota: pronto per sostituire/importare la Nuova Riveduta 2026 non appena disponibile il file JSON).*
- **Le mie note (Finestra Parallela)**:
  - Aggancio automatico al verso attivo (senza alcuna evidenziazione sul testo biblico).
  - I versetti con note mostrano un simbolo discreto (`📝`) all'inizio del verso.
  - Sincronizzazione cloud su **Google Drive** (`abible27_notes_sync.json`) con Client ID configurabile, più export/import backup JSON locale.
- **Dizionario Online**: ricerca parola/frase collegata a internet (Wikipedia/Wikizionario italiano + link rapidi a Treccani).
- **Commentario**: Matthew Henry completo inserito di default (`data/commentary/mh_*.json`), con possibilità di importare un commentario sostitutivo in JSON.
- **Sottolineatura**: stesse caratteristiche di ABible26 (sottolineatura gialla 3px su selezione testo, persistente per versione/libro/capitolo).

## Avvio locale
```bash
npm start
```
Apri `http://localhost:3027` in Chrome/Edge (o installa come PWA su ChromeOS / Android).

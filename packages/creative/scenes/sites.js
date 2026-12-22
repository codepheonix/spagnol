// Demo websites used inside the device mockups. All of them belong to a fictional company
// ("Ristrutturazioni Esempio") and are labelled as demonstrations in the video. No real business,
// customer, price, review or result appears here.

const OLD_P = [
  "La nostra ditta opera nel settore delle ristrutturazioni da molti anni con serietà e professionalità. Effettuiamo lavori di ogni tipo: bagni, cucine, pavimenti, impianti, cartongesso, tinteggiature interne ed esterne e molto altro ancora.",
  "Per qualsiasi informazione non esitate a contattarci telefonicamente negli orari di ufficio oppure scrivendo all'indirizzo indicato nella sezione contatti, vi risponderemo appena possibile.",
  "I nostri tecnici sono a vostra disposizione per sopralluoghi e preventivi. Visitate la sezione Lavori per vedere alcune foto delle opere realizzate negli anni passati presso i nostri clienti.",
  "Il sito è in continuo aggiornamento, tornate a trovarci per le novità. Grazie per la visita e buona navigazione a tutti!!!",
];

export function oldSite() {
  const p = (i) => `<p>${OLD_P[i % OLD_P.length]}</p>`;
  return `<div class="old">
    <div class="top"><div class="logo">RISTRUTTURAZIONI ESEMPIO</div><div class="wel">Benvenuti nel nostro sito!!!</div></div>
    <div class="nav"><a>Home</a>|<a>Chi siamo</a>|<a>Lavori</a>|<a>News</a>|<a>Dove siamo</a>|<a>Link utili</a>|<a>Contatti</a></div>
    <div class="marq"><span data-marq>*** BENVENUTI *** visitate la sezione News per le ultime novità *** sito in aggiornamento *** BENVENUTI *** visitate la sezione News per le ultime novità ***</span></div>
    <div class="body">
      <div class="side">
        <div class="box"><h4>Menu</h4><ul><li>Home page</li><li>Chi siamo</li><li>I nostri lavori</li><li>Galleria foto</li><li>News ed eventi</li><li>Dove siamo</li><li>Contatti</li></ul></div>
        <div class="box"><h4>Orari ufficio</h4><p>Lunedì - Venerdì<br>mattina e pomeriggio<br>Sabato su appuntamento</p></div>
        <div class="box"><h4>Novità</h4><p>Nuova sezione foto!<br>Aggiornato il listino interno<br>Chiusura estiva: vedi News</p></div>
        <div class="box"><h4>Link utili</h4><ul><li>Pagina 1</li><li>Pagina 2</li><li>Area riservata</li></ul></div>
      </div>
      <div class="main">
        <h1>Chi siamo</h1>
        <div class="pix"></div>
        ${p(0)}${p(1)}${p(2)}
        <div class="construct">PAGINA IN COSTRUZIONE</div>
        <h2>I nostri servizi</h2>
        <table><tr><td>Bagni</td><td>Cucine</td><td>Pavimenti</td></tr><tr><td>Impianti</td><td>Cartongesso</td><td>Tinteggiature</td></tr><tr><td>Infissi</td><td>Facciate</td><td>Altro</td></tr></table>
        ${p(3)}${p(0)}
        <h2>Dove siamo</h2>
        ${p(1)}${p(2)}${p(3)}
        <h2>Galleria foto</h2>
        <div class="pix" style="float:left;margin:0 12px 8px 0"></div>${p(2)}${p(0)}${p(3)}${p(1)}${p(2)}
        <h2>News ed eventi</h2>
        ${p(3)}${p(1)}${p(0)}${p(2)}
        <table><tr><td>Archivio 2007</td><td>Archivio 2008</td><td>Archivio 2009</td></tr></table>
        <h2>Come lavoriamo</h2>
        ${p(0)}${p(1)}${p(2)}${p(3)}${p(0)}${p(1)}
        <h2>Contatti</h2>
        ${p(1)}${p(0)}${p(2)}${p(3)}
      </div>
    </div>
    <div class="foot">© 2009 Ristrutturazioni Esempio - Tutti i diritti riservati - Sito ottimizzato per 1024x768</div>
  </div>`;
}

const STEPS = [
  ["1", "Sopralluogo", "Veniamo a vedere, misuriamo e ascoltiamo cosa ti serve."],
  ["2", "Preventivo chiaro", "Voci separate, materiali scelti insieme, nessun costo nascosto."],
  ["3", "Lavori in tempi certi", "Un solo referente e una data di fine lavori scritta."],
];

export function newSite() {
  return `<div class="new">
    <div class="nav"><div class="brand"><i>E</i>Esempio</div><div class="links"><span>Lavori</span><span>Metodo</span><span>Contatti</span></div><div class="btn" data-cta>Richiedi un sopralluogo</div></div>
    <div class="hero">
      <div><h1>Ristrutturiamo casa tua. Senza sorprese.</h1><div class="lead">Un solo referente, un preventivo chiaro e una data di fine lavori scritta.</div>
        <div style="display:flex;gap:14px"><div class="btn">Prenota il sopralluogo</div><div class="btn ghost">Guarda i lavori</div></div></div>
      <div class="ph tiles" style="height:560px"><div class="mirror"></div><div class="vanity"></div><div class="light"></div></div>
    </div>
    <div class="steps">${STEPS.map(([n, h, p]) => `<div class="step"><b>${n}</b><h3>${h}</h3><p>${p}</p></div>`).join("")}</div>
    <div class="gal"><div class="ph tiles warm"><div class="light"></div></div><div class="ph tiles dark"><div class="light"></div></div><div class="ph tiles"><div class="vanity"></div><div class="light"></div></div></div>
    <div class="band"><h2>Parliamo del tuo progetto questa settimana.</h2><div class="btn">Prenota il sopralluogo</div></div>
  </div>`;
}

export function newMobile() {
  return `<div class="m newm">
    <div class="nav"><div class="brand"><i>E</i>Esempio</div><div class="burger"></div></div>
    <h1>Ristrutturiamo casa tua. Senza sorprese.</h1>
    <div class="lead">Un solo referente, un preventivo chiaro e una data di fine lavori scritta.</div>
    <div class="btn">Prenota il sopralluogo</div>
    <div class="ph tiles"><div class="mirror"></div><div class="vanity"></div><div class="light"></div></div>
    ${STEPS.map(([n, h, p]) => `<div class="step"><b>${n}</b><h3>${h}</h3><p>${p}</p></div>`).join("")}
    <div class="ph tiles warm" style="height:200px"><div class="light"></div></div>
    <div class="spacer"></div>
  </div>`;
}

export function compMobile() {
  return `<div class="m comp">
    <div class="nav"><div class="brand"><i>A</i>Altra impresa</div><div class="burger"></div></div>
    <h1>Il tuo bagno nuovo, prenotato in un minuto.</h1>
    <div class="lead">Scegli il giorno del sopralluogo direttamente da qui.</div>
    <div class="btn">Prenota ora</div>
    <div class="ph tiles dark"><div class="light"></div></div>
    <div class="spacer"></div>
  </div>`;
}

export const SEARCH_RESULTS = [
  { u: "ristrutturazioni-esempio.demo", h: "Ristrutturazioni Esempio - Benvenuti nel nostro sito", p: "La nostra ditta opera nel settore delle ristrutturazioni da molti anni con serietà…" },
  { u: "altra-impresa.demo", h: "Altra impresa · Bagno nuovo, prenota il sopralluogo", p: "Scegli il giorno del sopralluogo online. Preventivo chiaro." },
  { u: "guida-casa.demo", h: "Quanto costa rifare il bagno? Guida 2026", p: "Una guida per capire tempi e fasi di una ristrutturazione." },
];

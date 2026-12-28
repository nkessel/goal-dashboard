// Real UI rebuilds of app screens, by option code, for the decision deck (review-deck.js). Owner, Dec 28:
// "Can you do with actual ui instead?" and "Why not full screens next to one another?".
(function () {
  const I = {
    cage: '<svg viewBox="0 0 24 28"><path d="M12 2v2M5 12a7 7 0 0 1 14 0M4 12h16v13H4zM9 25v-6h6v6"/></svg>',
    bag: '<svg viewBox="0 0 24 24"><path d="M6 8h12l-1 13H7zM9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    gem: '<svg viewBox="0 0 24 24"><path d="M6 4h12l4 6-10 11L2 10zM2 10h20M9 4l3 17 3-17"/></svg>',
    bird: '<svg viewBox="0 0 24 24"><path d="M4 14c0-5 4-8 8-8 3 0 5 2 5 4l4 1-4 2c0 4-3 7-7 7H6l2-3c-2-1-4-1-4-3zM14 9h.01"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>'
  };
  const chev = (up) => `<svg class="chev" viewBox="0 0 14 14"><path d="${up ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4'}"/></svg>`;
  const mk = (on, tag, html) => on ? `<div class="mk"><span class="mk-tag">${tag}</span>${html}</div>` : html;
  const fold = (b, s) => `<div class="fold"><b>${b}</b><small>${s || ''}</small>${chev()}</div>`;
  const choose = (sel) => `<div class="pills" data-pills>${['Full', "The toucan's question", 'Off'].map(t => `<button type="button" class="pill" aria-pressed="${t === sel}">${t}</button>`).join('')}</div>`;

  // The parts of the Settings screen each option changes.
  const P = {
    cageIn: (m) => mk(m, m, `<div class="cage"><span class="ico big">${I.cage}</span><span><b>His cage</b><small>Drag the toucan here to let him rest</small></span></div>`),
    tiles: (cageTile, m) => `<div class="tiles"><div class="pc tile"><span class="ico">${I.bag}</span><span><b>Inventory</b><small>0 items</small></span></div>${cageTile
      ? mk(m, m, `<div class="pc tile"><span class="ico big">${I.cage}</span><span><b>Toucan settings</b><small>Full guide · check-in not set up</small></span></div>`)
      : `<div class="pc tile"><span class="ico">${I.gem}</span><span><b>Rewards</b><small>12 coins</small></span></div>`}</div>`,
    welFold: (m) => mk(m, m, `<div class="fold open"><div class="fh"><b>On the welcome screen</b>${chev(1)}</div><p>Which welcome screen opens</p>${choose("The toucan's question")}</div>`),
    welCard: (m, note) => mk(m, m, `<div class="pc wel"><div class="sp-head"><span class="ico">${I.sun}</span><b>Welcome Screen</b><small>Check-in · greetings</small>${chev(1)}</div><div class="wel-body"><p>Which welcome screen opens${note ? ` <small style="font-weight:400;color:var(--ink-soft)">${note}</small>` : ''}</p>${choose("The toucan's question")}</div></div>`)
  };
  const spirit = (o) => `<div class="pc sp"><div class="sp-head"><span class="ico">${I.bird}</span><b>Toucan Spirit</b><small>0 add-ons</small>${chev(1)}</div>
      ${o.cage === 'in' ? P.cageIn(o.mark1) : ''}
      ${fold('How much he does', 'Full guide')}${fold('How he checks in with you', 'Not set up yet')}${fold('What he says')}
      ${o.wel === 'fold' ? P.welFold(o.mark2) : o.wel === 'none' ? '' : fold('On the welcome screen', 'His question')}
      ${fold('His look')}${fold('His add-ons')}</div>`;
  const screen = (o) => `<div class="app"><div class="app-h">Settings</div><div class="app-search">Search settings…</div>
      ${P.tiles(o.cage === 'tile', o.mark1)}${spirit(o)}${o.welCard ? P.welCard(o.mark2, o.welNote) : ''}</div>`;


  window.REVIEW_UI = Object.assign(window.REVIEW_UI || {}, {
    "TS-1A": () => screen({ cage: 'in', mark1: 'Toucan 1A' }),
    "TS-1B": () => screen({ cage: 'tile', mark1: 'Toucan 1B' }),
    "TS-2A": () => screen({ cage: 'in', wel: 'fold', mark2: 'Toucan 2A', welCard: 1, welNote: '(same setting)' }),
    "TS-2B": () => screen({ cage: 'in', wel: 'none', mark2: 'Toucan 2B', welCard: 1 })
  });
  document.addEventListener('click', (e) => { const pill = e.target.closest('.dk-ui .pill'); if (pill) pill.parentNode.querySelectorAll('.pill').forEach(b => b.setAttribute('aria-pressed', b === pill ? 'true' : 'false')); });
})();

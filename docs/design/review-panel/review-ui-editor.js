// Real UI of the quest editor for the Pills decisions in the decision deck (review-deck.js), drawn from the
// editor-pills mockup page. Owner, Dec 28: "Can you do with actual ui instead?"
(function () {
  const sv = (d, w) => `<svg width="${w || 14}" height="${w || 14}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    axes: sv('<path d="M5 5v14h14M5 5l-1.5 2M5 5l1.5 2M19 19l-2-1.5M19 19l-2 1.5"/><path d="M12 5v14M5 12h14" stroke-opacity=".3"/><circle cx="15.5" cy="8.5" r="2" fill="currentColor" stroke="none"/>'),
    flame: sv('<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 2 0-2-1-3 0-5z"/>'),
    prog: sv('<path d="M4 20l5-6 4 3 7-9M15 8h5v5"/>'),
    tag: sv('<path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/>'),
    clip: sv('<path d="M20 11l-8 8a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7"/>'),
    bolt: sv('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'),
    up: '<svg width="9" height="9" viewBox="0 0 24 24" fill="none"><path d="M5.5 15l6.5-6.5L18.5 15" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
    chev: '<svg width="10" height="10" viewBox="0 0 24 24" fill="none"><path d="M8 5l7 7-7 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    down: '<svg width="10" height="10" viewBox="0 0 24 24" fill="none"><path d="M5 9l7 7 7-7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
  };
  const mk = (tag, html) => tag ? `<div class="mk"><span class="mk-tag">${tag}</span>${html}</div>` : html;
  const pill = (ico, name, o) => { o = o || {}; return `<span class="qp${o.open ? ' open' : ''}">${ico || ''}${name}${o.n ? `<span class="n"> · ${o.n}</span>` : ''}${o.open ? IC.up : ''}${o.line ? `<span class="bl"><i style="width:${o.line}%"></i></span>` : ''}</span>`; };
  const img = (f) => `<img src="img/ui/${f}" alt="" width="16" height="16">`;
  const bar = (v, f, nm) => `<div class="qb"><span class="v">${v}</span><div class="tr"><span class="fl" style="height:calc(${v * 20}% - ${v * 1.2}px)"></span></div><img src="img/ui/${f}" alt=""><span class="nm">${nm}</span></div>`;
  const naRow = (tag) => mk(tag, `<div class="qna"><span class="ring"></span><span>Not actionable yet<small>Keeps it on its board, off Today and the map</small></span></div>`);
  const matrix = (tag) => mk(tag, `<span class="qp big">${img('matrix.png')}Plot on the Priority Matrix</span>`);
  const showsIn = (name, tag, na) => mk(tag, `<div class="qsh"><b>${name}</b><span class="seg"><span class="on">Primary objective</span><span>Secondary</span><span>Backlog</span></span></div>`) + (na ? naRow(na) : '');
  const ed = (title, body) => `<div class="qe"><div class="qe-t">${title}</div>${body}</div>`;

  // Prioritize (Pills 1-5)
  const prio = (o) => {
    const ico = o.flame ? IC.flame : IC.axes;
    const rows = `<div class="qrow">${mk(o.t1, pill(ico, 'Prioritize', { open: !o.progOpen }))}${o.effort ? mk(o.tE, pill(IC.bolt, 'Effort')) : ''}${pill(IC.prog, 'Progress', { open: o.progOpen })}${pill(IC.tag, 'Tags')}${pill(IC.clip, 'Add a file')}</div>`;
    const bars = `<div class="qbars">${bar(4, 'imp.svg', 'Importance')}${bar(3, 'urg.png', 'Urgency')}${o.effort ? '' : bar(2, 'dif.svg', 'Difficulty') + bar(1, 'nrg.png', 'Energy boost')}</div>`;
    const tray = o.progOpen ? progTray({ na: o.tNA }) : `<div class="qtray">${mk(o.t2, bars)}${o.noMatrix ? '' : matrix(o.t3)}${o.naHere ? naRow(o.tNA) : ''}</div>`;
    return ed('Call the plumber', (o.top ? showsIn(o.top, o.t5, o.naTop) : '') + rows + tray + (o.both ? `<p class="qnote">The same switch also sits at the foot of the Progress pill.</p>` : ''));
  };
  // Progress (Pills 6-9)
  const subs = () => `<div class="qh">Sub-quests</div>
    <div class="qs done"><span class="ring on">✓</span>Gather the receipts<em>+20</em></div>
    <div class="qs"><span class="ring"></span>Draft the budget table<em>+20</em></div>
    <div class="qs"><span class="ring"></span>Send it off<em>+10</em></div>
    <div class="qadd">Add a sub-quest, then Enter</div>`;
  const meter = () => `<div class="qh">Progress <small>+24 XP when you close this</small></div>
    <span class="seg"><span class="on">Percent</span><span>Count</span></span>
    <div class="qsl"><span class="slider"><i style="width:40%"></i><b style="left:calc(40% - 9px)"></b></span><strong>40%</strong></div>`;
  const seqLine = (tag) => mk(tag, `<div class="qseq"><b>Sequence</b><span>after Book the venue</span><a>Open the sequence ›</a></div>`);
  const seqFull = (tag) => mk(tag, `<div class="qseqf"><div class="qh">Sequence</div>
      <div class="qs"><span class="ring on">✓</span>Book the venue<small>before</small></div>
      <div class="qs cur"><span class="ring"></span><b>Write the grant report</b><small>this quest</small></div>
      <div class="qs"><span class="ring"></span>Send the thank-you notes<small>after</small></div>
      <div class="qlinks"><a>↑ Add before</a><a>↓ Add after</a><a>Turn sub-quests into quests</a></div></div>`);
  const fold = (b, v, open, inner) => `<div class="qfold${open ? ' open' : ''}"><div class="qfh"><b>${b}</b><span>${v}</span>${open ? IC.down : IC.chev}</div>${open ? `<div class="qfb">${inner}</div>` : ''}</div>`;
  const progTray = (o) => {
    o = o || {};
    let body;
    if (o.way === 'C') body = fold('Progress', '40%', 1, meter().replace('<div class="qh">Progress <small>+24 XP when you close this</small></div>', '')) + fold('Sub-quests', '1 done of 3') + fold('Sequence', 'after Book the venue');
    else if (o.way === 'D') body = meter() + `<div class="qrow in">${pill('', 'Sub-quests', { n: 3, open: 1 })}${pill('', '+ Sequence', { n: 1 })}</div>` + subs();
    else body = meter() + subs() + (o.seqFull ? seqFull(o.t4) : seqLine(o.t4));
    return `<div class="qtray">${mk(o.tW, body)}${o.na ? naRow(o.na) : ''}</div>`;
  };
  const grant = (o) => {
    const p = mk(o.t1, pill(IC.prog, 'Progress', { n: '1 done · 40%', open: 1, line: o.line ? 40 : 0 }));
    const top = `<div class="qrow">${pill('<span class="dot"></span>', 'Primary')}${pill(img('clock.png'), '2 hours')}${o.low ? '' : p}${pill(img('cal.png'), 'Fri')}</div>`;
    const low = `<div class="qrow">${pill(IC.axes, 'Prioritize')}${o.low ? p : ''}${pill(IC.tag, 'Tags')}${pill(IC.clip, 'Add a file')}</div>`;
    return ed('Write the grant report', top + low + progTray(o));
  };

  window.REVIEW_UI = Object.assign(window.REVIEW_UI || {}, {
    'PR-1A': () => prio({ t1: 'Pills 1A', naHere: 1 }),
    'PR-1B': () => prio({ t1: 'Pills 1B', flame: 1, naHere: 1 }),
    'PR-2A': () => prio({ t2: 'Pills 2A', naHere: 1 }),
    'PR-2B': () => prio({ t2: 'Pills 2B', tE: 'Pills 2B', effort: 1, naHere: 1 }),
    'PR-3A': () => prio({ t3: 'Pills 3A', naHere: 1 }),
    'PR-3B': () => prio({ noMatrix: 1, naHere: 1, t2: 'Pills 3B' }),
    'PR-4A': () => prio({ naHere: 1, tNA: 'Pills 4A', top: 'Shows in' }),
    'PR-4B': () => prio({ top: 'Shows in', naTop: 'Pills 4B' }),
    'PR-4C': () => prio({ progOpen: 1, tNA: 'Pills 4C' }),
    'PR-4D': () => prio({ naHere: 1, tNA: 'Pills 4D', both: 1 }),
    'PR-5A': () => prio({ top: 'Priority', t5: 'Pills 5A', naHere: 1 }),
    'PR-5B': () => prio({ top: 'Shows in', t5: 'Pills 5B', naHere: 1 }),
    'CB-1A': () => grant({ t1: 'Pills 6A' }),
    'CB-1B': () => grant({ t1: 'Pills 6B', low: 1 }),
    'CB-3A': () => grant({ t1: 'Pills 7A' }),
    'CB-3B': () => grant({ t1: 'Pills 7B', line: 1 }),
    'CB-4A': () => grant({ t4: 'Pills 8A' }),
    'CB-4B': () => grant({ t4: 'Pills 8B', seqFull: 1 }),
    'CB-2B': () => grant({ tW: 'Pills 9B' }),
    'CB-2C': () => grant({ tW: 'Pills 9C', way: 'C' }),
    'CB-2D': () => grant({ tW: 'Pills 9D', way: 'D' })
  });
})();
(function () {
  const pen = '<svg class="pen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/></svg>';
  const board = (title) => `<div class="bd"><div class="bd-crumb"><span>Quest Boards ›<b>Relational Leadership Academy</b></span><span>⛶ &nbsp;✕</span></div>
    <div class="bd-head"><span class="bd-seal"></span><div class="bd-t">${title}<small>4 quests</small></div><span class="bd-map">Map</span></div>
    <p class="bd-p">Course work and readings</p></div>`;
  const mk = (tag, html) => `<div class="mk"><span class="mk-tag">${tag}</span>${html}</div>`;
  const N = 'Relational Leadership Academy';
  const marks = (k, tag) => mk(tag, `<div class="cmk"><h5>Done</h5><img src="img/ui/cm-${k}-done.webp" alt="A done quest"><h5>Failed, and why</h5><img src="img/ui/cm-${k}-failed.webp" alt="A failed quest"><h5>Skipped</h5><img src="img/ui/cm-${k}-skipped.webp" alt="A skipped quest"></div>`);
  Object.assign(window.REVIEW_UI, {
    'BT-1A': () => mk('Rename 1A', board(N + pen)),
    'BT-1B': () => mk('Rename 1B', board(N)),
    'BT-2A': () => mk('Rename 2A', board(`<span class="ed"><span class="sel">${N}</span></span>`)),
    'BT-2B': () => mk('Rename 2B', board(`<span class="ed">${N}<span class="caret"></span></span>`)),
    'CM-1A': () => marks('a', 'Marks 1A'), 'CM-1B': () => marks('b', 'Marks 1B'),
    'CM-1C': () => marks('c', 'Marks 1C'), 'CM-1D': () => marks('d', 'Marks 1D')
  });
})();

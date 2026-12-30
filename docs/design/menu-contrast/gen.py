import json
from html import escape as e
from PIL import Image
def sz(n): w,h=Image.open(f'/tmp/d30/img/{n}.webp').size; return w//2,h//2
s=dict(id='menu-contrast', word='Contrast', h2='The app menu: easier to read',
 notes=[('Dec 29',"the app menu has very low contrast right now and is hard to read.  my red-night-shift might be contributing, but I'm wondering if you can help mock up ideas to make it less painful/difficult to read")],
 built="Each picture shows the menu by day, and below it with a strong red night shift laid over it (simulated: real night-shift apps vary). The small second lines are the faintest part now: 12.5 to 13.5px in a grey-brown, about 4.4 to 1 contrast on parchment, 3.2 to 1 under the red tint.",
 asks=[
  ('mn-1','MN-1','How should the small second lines read (like "Quick wins" and "Theme · layout · effects")?',
   [('MN-1A','d30-cm-1a','Darker and bigger, same storybook font','dark brown ink at 14.5px; about twice the contrast (8.8 to 1 by day, 4.8 under red)'),
    ('MN-1B','d30-cm-1b','Darker and bigger, in a plain font','the same ink, the second lines in the Calm theme\'s plain font, crisper at small sizes; titles stay in the storybook font')],
   'MN-1A','it doubles the contrast and keeps one font on the menu'),
  ('mn-2','MN-2','How should the menu look at night?',
   [('MN-2A','d30-cm-1a','Parchment day and night','the menu stays as Contrast 1 draws it'),
    ('MN-2B','d30-cm-night','Night menu after dark','when the app turns to its evening side, the cards turn dark forest green with cream words and gold edges, like the menu\'s own frame; parchment by day'),
    ('MN-2C','d30-cm-night','Night menu all the time','the same dark cards all day')],
   'MN-2B','bright parchment is what glares through a red filter at night; light words on dark cards stay as readable and are much gentler, and daytime keeps the parchment')],
 now='d30-cm-now')
css="<style>.d30 .figs{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;margin:12px 0}.d30 figure{margin:0;flex:0 1 260px;text-align:center}.d30 figure img{width:100%;height:auto;border-radius:18px;box-shadow:0 6px 18px rgba(0,0,0,.28)}.d30 figcaption{font:500 13.5px/1.4 var(--ui,system-ui);color:var(--ink-soft,#6b5a3c);margin-top:6px}.d30 .sub{margin:0 0 6px;font:700 12px/1 var(--ui,system-ui);letter-spacing:.06em;color:#e8792b}.d30 .your-notes{margin:8px 0 0;padding:8px 12px;border-left:3px solid #c9a24a;background:rgba(201,162,74,.10);border-radius:0 10px 10px 0;font:500 14px/1.45 var(--ui,system-ui)}.d30 .your-notes p{margin:4px 0;white-space:pre-line}.d30 .your-notes .when{font-weight:700;color:#8a6116;margin-right:6px}.d30 .your-notes .lbl{font-weight:700;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:#8a6116}</style>"
out=css+f'<section class="review d30" id="{s["id"]}" data-word="{s["word"]}"><header><p class="eyebrow">New design · from your message · mockups on the real app, nothing built</p><h2>{e(s["h2"])}</h2>'
out+='<div class="your-notes"><span class="lbl">Your note</span>'+''.join(f'<p><span class="when">{d}</span>“{e(t)}”</p>' for d,t in s['notes'])+'</div>'
w,h=sz('d30-cm-now-tablet'); w2,h2=sz('d30-cm-2b-tablet')
out+=f'<p class="meta">{e(s["built"])} Real app screens on a phone (test account), only the menu\'s colours and text sizes changed. On a tablet the menu is the same panel, centred: now and with my picks below.</p><div class="figs pair wide"><figure class="now"><p class="sub">TABLET · NOW</p><div class="frame"><img src="img/d30-cm-now-tablet.webp" alt="Tablet now" width="{w}" height="{h}" loading="lazy"></div></figure><figure class="now"><p class="sub">TABLET · MY PICKS, AT NIGHT</p><div class="frame"><img src="img/d30-cm-2b-tablet.webp" alt="Tablet with my picks at night" width="{w2}" height="{h2}" loading="lazy"></div></figure></div></header>'
for aid,code,q,opts,pick,why in s['asks']:
    out+='<div class="figs">'
    w,h=sz(s['now'])
    out+=f'<figure class="now"><p class="sub">NOW</p><div class="frame"><img src="img/{s["now"]}.webp" alt="Now" width="{w}" height="{h}" loading="lazy"></div><figcaption><span>Now</span></figcaption></figure>'
    for c,f,l,d in opts:
        w,h=sz(f)
        out+=f'<figure class="shot"><p class="sub">{c}{" · my pick" if c==pick else ""}</p><div class="frame"><img class="img-after" src="img/{f}.webp" alt="{e(l)}" width="{w}" height="{h}" loading="lazy"><a class="mark" href="#{aid}" style="display:none" data-code="{c}"><span class="tag">{c}</span></a></div><figcaption><span>{e(l)}</span></figcaption></figure>'
    body=" ".join(f"<b>{c}</b> {e(l)}: {e(d)}." for c,f,l,d in opts)
    out+=f'</div><div class="ask" id="{aid}"><a class="code" href="#{aid}">{code}</a><div class="ask-body"><p>{e(q)} {body} My pick is <b>{pick}</b>: {e(why)}.</p><span class="st st-q">Question</span></div></div>'
out+='</section>'
js="/* Dec 30 design round: the app menu's contrast (Contrast 1-2). Mockups drawn on the real app (fake test data) with scripts/mock-shot.mjs; each picture by day and under a simulated red night shift. Written in place while the page loads, so review-panel.js sees their questions. */\ndocument.write("+json.dumps(out)+");\n"
open('/tmp/d30/dec30-sections.js','w').write(js); print(len(js))

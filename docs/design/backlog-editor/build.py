import json, os, sys, html
from PIL import Image
SRC='/tmp/qem'; OUT='/home/user/goal-dashboard/docs/design/backlog-editor/page'
os.makedirs(OUT+'/img', exist_ok=True)
def shot(dev, name):
    base=f'{SRC}/{dev}-morning-qemock-{name}'
    im=Image.open(base+'.png').convert('RGB')
    vw = 390 if dev=='phone' else 820
    k = im.width / vw
    marks = json.load(open(base+'.marks.json'))['boxes'] if os.path.exists(base+'.marks.json') else {}
    # crop to the editor dialog area: keep whole screen (context)
    tw = 780 if dev=='phone' else 820
    s = tw/im.width
    im=im.resize((tw, round(im.height*s)))
    # Crop to the editor (the bright parchment rows), with a little of the screen around it.
    import numpy as np
    g=np.asarray(im.convert('L'))[:, int(tw*.3):int(tw*.7)].mean(axis=1)
    rows=np.where(g>150)[0]
    top=max(0,int(rows.min())-24) if len(rows) else 0
    bot=min(im.height,int(rows.max())+24) if len(rows) else im.height
    im=im.crop((0,top,tw,bot))
    off=top
    fn=f'img/{dev}-{name}.webp'
    im.save(f'{OUT}/{fn}', 'WEBP', quality=78)
    W,H=im.size
    boxes=[]
    for code,b in marks.items():
        boxes.append((code, b['x']*k*s/W*100, (b['y']*k*s-off)/H*100, b['w']*k*s/W*100, b['h']*k*s/H*100))
    return fn, W, H, boxes
def fig(dev, name, label, line, mine=False, opt=None):
    fn,W,H,boxes=shot(dev,name)
    marks=''.join(f'<span class="mk" style="left:{x:.2f}%;top:{y:.2f}%;width:{w:.2f}%;height:{h:.2f}%"><b>{c}</b></span>' for c,x,y,w,h in boxes)
    head=f'<p class="ol"><span class="tag">{opt}</span> <strong>{html.escape(label)}</strong>{" <span class=mine>My pick</span>" if mine else ""}</p>' if opt else f'<p class="ol"><strong>{html.escape(label)}</strong></p>'
    return f'<figure class="opt {dev}">{head}<div class="frame"><img src="{fn}" width="{W}" height="{H}" alt="{html.escape(label)}" loading="lazy">{marks}</div><figcaption>{html.escape(line)}</figcaption></figure>'
SECTIONS=[
 dict(id='made', word='Made', notes='Your notes: “name when a quest was made in a way that doesn\'t take up any extra space” and “say when the quest was made somewhere. the user can click it to see the edit date history (if any)”.',
  ask=('md-1','Where should the editor say when the quest was made?',
   [('MD-1A','Made_1A_in_the_more_menu','In the ⋯ menu','“Made Dec 3, 9:40 AM” and “Edited 4 times ›”, which opens the list of edits.'),
    ('MD-1B','Made_1B_in_the_description_s_corner','In the description\'s corner','A faint “Made Dec 3 ›” inside the description box; tap it for the edits.'),
    ('MD-1C','Made_1C_under_the_portrait','Under the portrait','A small “Made Dec 3 ›” under Tiny task.')],
   'MD-1A','It takes no space at all, as you asked, and the history opens from the same line.'),
  now='Now_the_editor'),
 dict(id='links', word='Links', notes='Your note: “Links in description should be clickable. There can be a separate links field if needed to make that work better, but it would be nice to find an elegant solution”.',
  ask=('lk-1','How should links in a description work?',
   [('LK-1A','Links_1A_links_light_up_in_the_description','Links light up in place','A link in the description turns gold and underlined; tap it to open it, tap the words to edit.'),
    ('LK-1B','Links_1B_a_link_pill_under_the_description','A link pill','The description stays plain text, and each link gets a pill under it that opens it.')],
   'LK-1A','No new field: the description just works, which is the elegant way you hoped for.'),
  now='Now_the_editor'),
 dict(id='tentative', word='Tentative', notes='Your note: “we should have the option to make it a tentative quest, with a special display”. The display is the calendar\'s tentative look: dashed until you confirm it, with Confirm beside it.',
  ask=('tn-1','Where do you make a quest tentative?',
   [('TN-1A','Tentative_1A_a_Tentative_pill_under_the_divider','A Tentative pill','A pill with the others under the divider; tap it on or off.'),
    ('TN-1B','Tentative_1B_a_switch_in_the_Due_drawer','A switch in the Due drawer','The gold switch, with the dates, under Due.')],
   'TN-1A','One tap, in the row where the quest\'s other extras live, and you can see at a glance that it is on.'),
  now='Now_the_editor'),
 dict(id='colour', word='Colour', notes='Your notes: “the color picker should be a wheel, not a rectangle with RGB input... there should be a transparency meter for any chosen color, and an option to make a gradient in any direction”, “let\'s make sure there\'s a quest card preview... choose whether the colour applies to the calendar and quest card, or just the calendar card”, and “add custom colours w/wheel picker”.',
  ask=('cl-1','How should the Color drawer look?',
   [('CL-1A','Colour_1A_the_wheel_in_the_drawer','The wheel right in the drawer','A card preview on top, then the wheel with See-through, Gradient and Shows on.'),
    ('CL-1B','Colour_1B_swatches_first_the_wheel_under_More','Swatches first, wheel under More','Today\'s quick swatches stay; the rainbow swatch or More opens the wheel under them.')],
   'CL-1A','One control instead of two, and the wheel you asked for is right there.'),
  now='Now_the_Color_drawer'),
]
secs=[]
for S in SECTIONS:
    aid,q,opts,pick,why=S['ask']
    figs=[fig('phone',S['now'],'Now','How it looks today.')]
    for code,name,label,line in opts:
        figs.append(fig('phone',name,label,line,mine=(code==pick),opt=code))
    tab=[]
    for code,name,label,line in opts:
        if os.path.exists(f'{SRC}/tablet-morning-qemock-{name}.png'):
            tab.append(fig('tablet',name,label,line,mine=(code==pick),opt=code))
    optwords=' '.join(f'<b>{c}</b> {html.escape(l)}.' for c,_,l,_ in opts)
    secs.append(f'''<section class="review" id="{S['id']}" data-word="{S['word']}">
<header><p class="eyebrow">Quest editor · mockup on the real editor · nothing built</p><h2>{html.escape(q)}</h2></header>
<div class="ask" id="{aid}"><a class="code" href="#{aid}">{aid.upper()}</a><div class="ask-body"><p>{optwords} My pick is <b>{pick}</b>.</p><details><summary>Why?</summary><p>{html.escape(why)}</p></details><span class="st st-q">Question</span></div></div>
<div class="opts">{''.join(figs)}</div>
<details class="tab"><summary>On a tablet</summary><div class="opts">{''.join(tab)}</div></details>
<p class="notes">{html.escape(S['notes'])}</p>
</section>''')
page=open('/home/user/gen/template.html').read().replace('%%SECTIONS%%','\n'.join(secs))
open(OUT+'/index.html','w').write(page)
print('ok', len(page))

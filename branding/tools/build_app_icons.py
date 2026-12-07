#!/usr/bin/env python3
"""
Mihrab's alternative app icons (Settings > Appearance > App icon).

One description of every design and colour, and everything made from it:

  branding/app-icons/svg/<id>.svg                       the icon as drawn, in its own shape
  assets/app-icons/<id>.png                             the picker's preview (168 px)
  android/app/src/main/res/mipmap-xxxhdpi/ic_alt_<id>.png      legacy icon (192 px, API 24-25)
  android/app/src/main/res/mipmap-xxxhdpi/ic_alt_<id>_fg.png   adaptive foreground (432 px): the
                                                        ground to the edges, the mark in the safe zone
  android/app/src/main/res/mipmap-anydpi-v26/ic_alt_<id>.xml   the adaptive icon
  src/appIcon/appIcons.generated.ts                     the list the picker reads
  android/app/src/main/AndroidManifest.xml              one <activity-alias> each, between the
                                                        app-icons:begin / app-icons:end marks

  python3 branding/tools/build_app_icons.py            everything (needs rsvg-convert for the PNGs)
  python3 branding/tools/build_app_icons.py --no-png   the text files only

An id is <design>_<n>; ids are kept forever once shipped (a launcher remembers
the alias by name), so a colour is replaced in place, never renumbered.
The designs follow each system's icon STYLE; none uses another company's marks.
"""
import json, math, os, shutil, subprocess, sys
REPO=os.path.abspath(os.path.join(os.path.dirname(__file__),"..","..")) if "__file__" in globals() else os.getcwd()
REPO=os.environ.get("APP_ICONS_OUT",REPO)
OUT="M312 812L312 460Q312 356 408 292L512 212L616 292Q712 356 712 460L712 812Z"
INN="M360 780L360 468Q360 380 444 328L512 276L580 328Q664 380 664 468L664 780Z"
FRAME=OUT+INN
TEAL="#0F4D44"; CREAM="#F2E7D2"; GOLD="#D9B15A"
def star(cx,cy,s,fill,extra=""):
    return f'<g transform="translate({cx} {cy})" fill="{fill}" {extra}><rect x="{-s}" y="{-s}" width="{2*s}" height="{2*s}"/><rect x="{-s}" y="{-s}" width="{2*s}" height="{2*s}" transform="rotate(45)"/></g>'
def shape(kind):
    if kind=="circle": return '<circle cx="512" cy="512" r="512"/>'
    rx={"squircle":310,"round":236,"ios":228,"brand":224}[kind]
    return f'<rect width="1024" height="1024" rx="{rx}"/>'
def lg(i,a,b,diag=False): return f'<linearGradient id="{i}" x1="0" y1="0" x2="{1 if diag else 0}" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'

# geometry for the dot matrix: half computed, mirrored
def qpts(p0,c,p1,n=16):
    return [((1-t)**2*p0[0]+2*(1-t)*t*c[0]+t*t*p1[0],(1-t)**2*p0[1]+2*(1-t)*t*c[1]+t*t*p1[1]) for t in [i/n for i in range(n+1)]]
def archpoly(a):
    (bl,sl,c1,s1,apex,s2,c2,sr,br)=a
    return [bl,sl]+qpts(sl,c1,s1)+[apex]+qpts(s2,c2,sr)+[br]
outer=archpoly(((312,812),(312,460),(312,356),(408,292),(512,212),(616,292),(712,356),(712,460),(712,812)))
inner=archpoly(((360,780),(360,468),(360,380),(444,328),(512,276),(580,328),(664,380),(664,468),(664,780)))
def inside(pt,poly):
    x,y=pt; c=False
    for i in range(len(poly)):
        x1,y1=poly[i]; x2,y2=poly[(i+1)%len(poly)]
        if (y1>y)!=(y2>y) and x < (x2-x1)*(y-y1)/(y2-y1)+x1: c=not c
    return c
def dots(dot,red,faint):
    out=[]; P=40
    for j in range(-9,8):
        y=560+P*j
        for k in range(0,8):
            xr=512+P*k
            dx,dy=P*k,abs(P*j)
            # tested a little inside the outline so an edge column counts on both sides
            tx,ty=512+dx*0.965, y+(6 if j<0 else -6)
            if (dx<=72 and dy<=72) or (dx+dy<=102): kind="s"
            elif inside((tx,ty),outer) and not inside((512+dx*1.02,y),inner): kind="a"
            else: kind="f"
            for x in ([xr] if k==0 else [xr,512-P*k]):
                if kind=="s": out.append(f'<circle cx="{x}" cy="{y}" r="13" fill="{red}"/>')
                elif kind=="a": out.append(f'<circle cx="{x}" cy="{y}" r="13" fill="{dot}"/>')
                elif abs(x-512)<=240 and 200<=y<=840: out.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{faint}"/>')
    return "".join(out)
def tasbih(bead,mark):
    out=[]; n=33; cx,cy,r=512,470,250
    for i in range(n):
        a=math.radians(108+(324/(n-1))*i)
        x,y=cx+r*math.cos(a),cy+r*math.sin(a); big=(i in (10,22))
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{27 if big else 21}" fill="{mark if big else bead}"/>')
    out.append(f'<path d="M435 708Q512 760 589 708" fill="none" stroke="{bead}" stroke-width="8"/><ellipse cx="512" cy="770" rx="26" ry="38" fill="{mark}"/>')
    for dx in (-18,-6,6,18): out.append(f'<path d="M{512+dx/3:.0f} 806L{512+dx} 900" stroke="{bead}" stroke-width="9" stroke-linecap="round"/>')
    return "".join(out)

# each design: kind, and a function of a colourway -> (defs, body)
def pixel(bg,fg): return "", f'<rect width="1024" height="1024" fill="{bg}"/><path d="{FRAME}" fill-rule="evenodd" fill="{fg}" stroke="{fg}" stroke-width="22" stroke-linejoin="round"/>'+star(512,560,78,fg)
def samsung(a,b): return lg("ID_g",a,b), f'<rect width="1024" height="1024" fill="url(#ID_g)"/><path d="{FRAME}" fill-rule="evenodd" fill="#fff" stroke="#fff" stroke-width="30" stroke-linejoin="round"/>'+star(512,562,66,"#fff",'stroke="#fff" stroke-width="24" stroke-linejoin="round"')
def graphene(bg,fg): return "", f'<rect width="1024" height="1024" fill="{bg}"/><path d="{FRAME}" fill-rule="evenodd" fill="{fg}" stroke="{fg}" stroke-width="34" stroke-linejoin="round"/>'+star(512,562,74,fg,f'stroke="{fg}" stroke-width="18" stroke-linejoin="round"')
def china(a,b,s1,s2): return lg("ID_g",a,b,True)+lg("ID_w","#FFFFFF","#E4F1EF")+lg("ID_y",s1,s2), f'<rect width="1024" height="1024" fill="url(#ID_g)"/><ellipse cx="330" cy="150" rx="620" ry="380" fill="#fff" opacity=".16"/><path d="{OUT}" transform="translate(0 18)" fill="#000" opacity=".2"/><path d="{OUT}" fill="url(#ID_w)"/><path d="{INN}" fill="url(#ID_g)"/><path d="{INN}" fill="#000" opacity=".14"/>'+star(512,560,74,"url(#ID_y)")
def nothing(bg,dot,red,faint): return "", f'<rect width="1024" height="1024" fill="{bg}"/>'+dots(dot,red,faint)
def ios(a,b,glass,niche,st): return lg("ID_g",a,b)+f'<linearGradient id="ID_gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{glass}" stop-opacity=".66"/><stop offset="1" stop-color="{glass}" stop-opacity=".26"/></linearGradient>', f'<rect width="1024" height="1024" fill="url(#ID_g)"/><path d="{OUT}" fill="url(#ID_gl)" stroke="{glass}" stroke-opacity=".6" stroke-width="6"/><path d="{INN}" fill="{niche}" opacity=".42"/><path d="{INN}" fill="none" stroke="{glass}" stroke-opacity=".25" stroke-width="5"/>'+star(512,560,72,st)+'<path d="M0 0H1024V330Q512 470 0 330Z" fill="#fff" opacity=".07"/>'
def iosdark(a,b): return lg("ID_t",a,b), f'<rect width="1024" height="1024" fill="#0B1110"/><path d="{FRAME}" fill-rule="evenodd" fill="url(#ID_t)"/>'+star(512,560,72,"url(#ID_t)")
def hilal(bg,fg): return "", f'<rect width="1024" height="1024" fill="{bg}"/><circle cx="486" cy="512" r="262" fill="{fg}"/><circle cx="574" cy="470" r="222" fill="{bg}"/>'+star(640,474,46,fg)
def kaaba(bg,ground): return "", f'<rect width="1024" height="1024" fill="{bg}"/><rect x="286" y="792" width="452" height="14" rx="7" fill="{ground}"/><rect x="302" y="292" width="420" height="500" rx="14" fill="#191919"/><rect x="302" y="392" width="420" height="58" fill="#D0A63A"/><path d="M330 421H694" stroke="#191919" stroke-width="6" stroke-dasharray="26 16"/><rect x="566" y="590" width="96" height="202" fill="none" stroke="#D0A63A" stroke-width="12"/>'
def dome(bg,wall,side,gold):
    arches="".join(f'<path d="M{c-25} 764V702Q{c} 652 {c+25} 702V764Z"/>' for c in (380,468,556,644))
    arches+='<path d="M265 764V716Q283 676 301 716V764Z"/><path d="M723 764V716Q741 676 759 716V764Z"/>'
    arches+="".join(f'<rect x="{c-9}" y="544" width="18" height="42" rx="9"/>' for c in (440,476,512,548,584))
    return "", (f'<rect width="1024" height="1024" fill="{bg}"/>'
      f'<path d="M236 636L330 606V764H236Z" fill="{side}"/><path d="M788 636L694 606V764H788Z" fill="{side}"/>'
      f'<rect x="330" y="606" width="364" height="158" fill="{wall}"/><rect x="404" y="520" width="216" height="88" fill="{wall}"/>'
      f'<rect x="196" y="764" width="632" height="22" rx="8" fill="{wall}"/>'
      f'<g fill="{bg}">{arches}</g>'
      f'<path d="M396 524C376 430 430 348 512 322C594 348 648 430 628 524Z" fill="{gold}"/><rect x="508" y="284" width="8" height="44" fill="{gold}"/><circle cx="512" cy="268" r="19" fill="{gold}"/><circle cx="521" cy="262" r="16" fill="{bg}"/>')
def lantern(bg,gold,glow): return "", f'<rect width="1024" height="1024" fill="{bg}"/><circle cx="512" cy="530" r="330" fill="{glow}" opacity=".14"/><g fill="{gold}"><path d="M512 268m-30 0a30 30 0 1 0 60 0a30 30 0 1 0-60 0M512 252a16 16 0 1 1 0 32a16 16 0 1 1 0-32" fill-rule="evenodd"/><path d="M424 346L512 288L600 346Z"/><path d="M414 346H610L656 530L610 714H414L368 530Z"/><rect x="436" y="714" width="152" height="34"/><path d="M458 748H566L542 800H482Z"/></g><path d="M440 380H584L620 530L584 680H440L404 530Z" fill="#FFF1BF"/><g stroke="{gold}" stroke-width="14"><path d="M512 380V680"/><path d="M404 530H620"/></g>'+star(512,530,34,gold)
def tasb(bg,bead,mark): return "", f'<rect width="1024" height="1024" fill="{bg}"/>'+tasbih(bead,mark)
def quran(bg,page,stand,ink): return "", f'<rect width="1024" height="1024" fill="{bg}"/><g stroke="{stand}" stroke-width="40" stroke-linecap="round"><path d="M356 812L668 596"/><path d="M668 812L356 596"/></g><g fill="{page}"><path d="M512 428Q410 372 280 404V636Q410 604 512 660Z"/><path d="M512 428Q614 372 744 404V636Q614 604 512 660Z"/></g><path d="M512 428V660" stroke="{ink}" stroke-width="10"/><g stroke="{ink}" stroke-opacity=".3" stroke-width="12" stroke-linecap="round" fill="none"><path d="M326 462Q410 446 470 476"/><path d="M326 514Q410 498 470 528"/><path d="M326 566Q410 550 470 580"/><path d="M554 476Q614 446 698 462"/><path d="M554 528Q614 498 698 514"/><path d="M554 580Q614 550 698 566"/></g>'

def svg(kind,db,size,uid):
    d,b=db; d=d.replace("ID_",uid+"_"); b=b.replace("ID_",uid+"_")
    return (f'<svg role="img" aria-label="Mihrab icon" width="{size}" height="{size}" viewBox="0 0 1024 1024" style="flex:none;display:block">'
            f'<defs><clipPath id="{uid}_m">{shape(kind)}</clipPath>{d}</defs><g clip-path="url(#{uid}_m)">{b}</g></svg>')

BOARDS=[
 ("Main","circle","Google Pixel · Material You","Tonal arch","Flat and bold, in Pixel's circle: Mihrab's arch and star in one dark tone on a light tonal ground. It also works as a themed icon that takes the wallpaper's colour, as the lavender option shows.",
  [("Teal",pixel("#CDEBE0",TEAL)),("Lavender",pixel("#E7DEF8","#4A3F73")),("Sand",pixel("#F3E3C3","#6B4A12")),("Rose",pixel("#F8DCDD","#7A2E3A"))],"os"),
 ("Samsung","squircle","Samsung · One UI","Soft arch","One UI's squircle with a bright top-to-bottom gradient. Every corner of the arch and star is rounded, the way Samsung's own icons soften their shapes.",
  [("Teal",samsung("#35C7A6","#0C7F69")),("Blue",samsung("#58A9FF","#1D5FD1")),("Violet",samsung("#9D82FF","#5A3FD0")),("Sunset",samsung("#FFA95A","#E2553A"))],"os"),
 ("GrapheneOS","circle","GrapheneOS","Solid mark","A white circle with the arch and star as one solid black mark, the way GrapheneOS draws its own home-screen icons.",
  [("White",graphene("#FFFFFF","#000000")),("Grey",graphene("#D6D6D6","#000000")),("Black",graphene("#111111","#FFFFFF")),("Teal",graphene("#FFFFFF",TEAL))],"os"),
 ("ChineseBrands","round","Xiaomi · Oppo · Vivo · Honor · Huawei","Glossy arch","A larger rounded square with a diagonal gradient, a soft highlight, a raised white arch and a bright star: the rich, dimensional look these launchers use for their own icons.",
  [("Teal",china("#1CCBA8","#0A5F8C","#FFE58A","#F2B632")),("Emerald",china("#3AD98A","#0B7A4B","#FFE58A","#F2B632")),("Violet",china("#B77BFF","#5B2FD6","#FFE58A","#F2B632")),("Amber",china("#FFB84D","#E8552B","#FFFFFF","#FFE9C7"))],"os"),
 ("Nothing","circle","Nothing OS","Dot matrix","The arch built from dots on an even grid, mirrored left to right, with the star picked out in red. It follows Nothing's dot-matrix look without using any of its marks.",
  [("Black",nothing("#000000","#F4F4F2","#E0312F","#2A2A2A")),("White",nothing("#F2F2EF","#111111","#D3221F","#D4D4D0")),("All white",nothing("#000000","#F4F4F2","#F4F4F2","#2A2A2A")),("All black",nothing("#F2F2EF","#111111","#111111","#D4D4D0"))],"os"),
 ("iOS","ios","iPhone and iPad · iOS","Glass arch","Layered like current iOS icons: a deep ground, a frosted translucent arch with a bright edge, and the star on top. The Dark option is the version for iOS's dark icons.",
  [("Teal",ios("#1F7A6B","#0A3A33","#FFFFFF","#062A25","#F7EFDF")),("Dark",iosdark("#8FE9D5","#2E9E88")),("Midnight",ios("#2F58A6","#0B1C3F","#FFFFFF","#07142E","#F7EFDF")),("Sand",ios("#F6EEDD","#E0CDA6",TEAL,"#FFFFFF",TEAL))],"os"),
 ("AltHilal","brand","Alternative","Hilal","The crescent with a small eight-pointed star.",
  [("Night",hilal("#0B2E36",CREAM)),("Indigo",hilal("#1B1F4B","#E9C46A")),("Cream",hilal(CREAM,TEAL)),("Black",hilal("#0C0C0C","#FFFFFF"))],"alt"),
 ("AltKaaba","brand","Alternative","Kaaba","The Kaaba seen straight on, black with its gold band and door.",
  [("Cream",kaaba(CREAM,"#C9BBA0")),("Teal",kaaba(TEAL,"#0A3A33")),("Sand",kaaba("#E6C795","#C4A36B")),("White",kaaba("#FAFAF7","#D8D8D2"))],"alt"),
 ("AltDome","brand","Alternative","Golden dome","Inspired by the Dome of the Rock: a golden dome on its drum, over an eight-sided arcade.",
  [("Teal",dome(TEAL,CREAM,"#D9CBAD","#E2B74A")),("Tile blue",dome(CREAM,"#2E6F9E","#245A82","#D9A62E")),("Dusk",dome("#2B3563","#F2E7D2","#D9CBAD","#E9BE55")),("Dawn",dome("#F5D9C3","#FFFFFF","#EADFD3","#D9A62E"))],"alt"),
 ("AltLantern","brand","Alternative","Fanous","The Ramadan lantern with a warm lit window. A natural seasonal icon.",
  [("Teal",lantern("#12343B","#E9B949","#F6C65B")),("Plum",lantern("#2E1D4D","#E9B949","#F6C65B")),("Maroon",lantern("#571E22","#EBC062","#F6C65B")),("Cream",lantern(CREAM,"#A97A1F","#E9B949"))],"alt"),
 ("AltTasbih","brand","Alternative","Tasbih","Thirty-three beads with two markers and a tassel.",
  [("Cream",tasb(CREAM,TEAL,"#B8892B")),("Teal",tasb(TEAL,CREAM,"#E2B74A")),("Amber",tasb("#111111","#E0A84B","#F4F4F2")),("Wood",tasb("#FAFAF7","#6B4226","#B8892B"))],"alt"),
 ("AltQuran","brand","Alternative","Qur'an on its stand","An open muṣḥaf resting on a rehal.",
  [("Teal",quran(TEAL,CREAM,GOLD,TEAL)),("Maroon",quran("#5A1E24",CREAM,GOLD,"#5A1E24")),("Navy",quran("#14284B",CREAM,GOLD,"#14284B")),("Sand",quran("#E8D5B0","#FFFDF7","#8A5A2B","#6B4226"))],"alt"),
]

IDS={"Main":"pixel","Samsung":"samsung","GrapheneOS":"graphene","ChineseBrands":"glossy","Nothing":"dots","iOS":"glass",
     "AltHilal":"hilal","AltKaaba":"kaaba","AltDome":"dome","AltLantern":"fanous","AltTasbih":"tasbih","AltQuran":"quran"}
def adaptive(db,uid):
    d,b=db; d=d.replace("ID_",uid+"_"); b=b.replace("ID_",uid+"_")
    end=b.index("/>")+2; ground,rest=b[:end],b[end:]
    # the sheen ends at the icon's own edge; under a launcher's mask it has to run past it
    rest=rest.replace('M0 0H1024V330Q512 470 0 330Z','M-700 -700H1724V330Q512 470 -700 330Z')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>{d}</defs>'
            f'{ground}<g transform="translate(512 512) scale(0.66) translate(-512 -512)">{rest}</g></svg>')
def write(p,text):
    os.makedirs(os.path.dirname(p),exist_ok=True); open(p,"w",encoding="utf-8").write(text)
def png(svgpath,out,size):
    os.makedirs(os.path.dirname(out),exist_ok=True)
    subprocess.run(["rsvg-convert","-w",str(size),"-h",str(size),svgpath,"-o",out],check=True)
def main():
    render="--no-png" not in sys.argv
    if render and not shutil.which("rsvg-convert"): sys.exit("rsvg-convert not found: install librsvg, or run with --no-png")
    res=f"{REPO}/android/app/src/main/res"; designs=[]; aliases=[]; tmp=f"{REPO}/branding/app-icons/.tmp"
    for (name,kind,kicker,title,text,ways,row) in BOARDS:
        d=IDS[name]; designs.append({"id":d,"group":"system" if row=="os" else "more","colours":[n for n,_ in ways]})
        for i,(nm,db) in enumerate(ways):
            iid=f"{d}_{i}"
            shaped=svg(kind,db,1024,iid).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ',1)
            sp=f"{REPO}/branding/app-icons/svg/{iid}.svg"; write(sp,shaped)
            write(f"{res}/mipmap-anydpi-v26/ic_alt_{iid}.xml",
                  '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                  '    <background android:drawable="@color/ic_launcher_background" />\n'
                  f'    <foreground android:drawable="@mipmap/ic_alt_{iid}_fg" />\n</adaptive-icon>\n')
            aliases.append(f'      <activity-alias android:name=".Icon_{iid}" android:enabled="false" android:exported="true"\n'
                           f'        android:icon="@mipmap/ic_alt_{iid}" android:roundIcon="@mipmap/ic_alt_{iid}" android:label="@string/app_name"\n'
                           f'        android:targetActivity=".AppActivity">\n'
                           '        <intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter>\n'
                           '      </activity-alias>\n')
            if render:
                png(sp,f"{REPO}/assets/app-icons/{iid}.png",168)
                png(sp,f"{res}/mipmap-xxxhdpi/ic_alt_{iid}.png",192)
                ap=f"{tmp}/{iid}.svg"; write(ap,adaptive(db,iid)); png(ap,f"{res}/mipmap-xxxhdpi/ic_alt_{iid}_fg.png",432)
    shutil.rmtree(tmp,ignore_errors=True)
    ts=["// Generated by branding/tools/build_app_icons.py — do not edit.\n",
        "export type AppIconDesign = { id: string; group: 'system' | 'more'; colours: readonly string[] };\n",
        "export const APP_ICON_DESIGNS: readonly AppIconDesign[] = "+json.dumps(designs,indent=2)+";\n",
        "export const APP_ICON_IMAGES: Readonly<Record<string, number>> = {\n"]
    for d in designs:
        for i in range(len(d["colours"])): ts.append(f"  {d['id']}_{i}: require('../../assets/app-icons/{d['id']}_{i}.png'),\n")
    ts.append("};\n"); write(f"{REPO}/src/appIcon/appIcons.generated.ts","".join(ts))
    mp=f"{REPO}/android/app/src/main/AndroidManifest.xml"
    if os.path.exists(mp):
        m=open(mp,encoding="utf-8").read(); a,b="<!-- app-icons:begin -->","<!-- app-icons:end -->"
        if a in m and b in m:
            m=m[:m.index(a)+len(a)]+"\n"+"".join(aliases)+"      "+m[m.index(b):]; open(mp,"w",encoding="utf-8").write(m)
        else: print("AndroidManifest.xml has no app-icons marks: aliases not written")
    print(len(aliases),"icons")
if __name__=="__main__": main()

# python3 sheet.py out.png cols width file...
import sys, os
from PIL import Image, ImageDraw
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); fs=[f for f in sys.argv[4:] if os.path.exists(f)]
ims=[]
for f in fs:
    im=Image.open(f).convert('RGB'); im=im.resize((w,int(im.height*w/im.width)),Image.LANCZOS); ims.append((f.split('/')[-1][:-4],im))
rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]
H=sum(max(i.height for _,i in r)+20 for r in rows)
S=Image.new('RGB',(cols*(w+8),H),(90,90,90)); d=ImageDraw.Draw(S); y=0
for r in rows:
    for c,(n,i) in enumerate(r):
        d.text((c*(w+8)+2,y+3),n[:60],fill=(255,255,0)); S.paste(i,(c*(w+8),y+18))
    y+=max(i.height for _,i in r)+20
S.save(out)

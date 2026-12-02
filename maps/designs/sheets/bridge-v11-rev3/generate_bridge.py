import numpy as np, math, json, zipfile, shutil
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
from scipy.ndimage import gaussian_filter, map_coordinates
out=Path('/mnt/data/v11_bridge_revision3');out.mkdir(exist_ok=True)
S=3; A=2**.5*2; B=2**.5; H=math.sqrt(3)*2
rng=np.random.default_rng(71)
# periodic material in world coordinates; 24-world period, no discontinuities at joins
noise=rng.normal(size=(512,192)); fine=gaussian_filter(noise,(.7,.7),mode='wrap'); coarse=gaussian_filter(noise,(8,5),mode='wrap'); fine/=fine.std();coarse/=coarse.std()
manifest={'revision':3,'scale':4,'files':{},'sequence':['start','mid1','midp1','mid2','midp2','mid1','midp1','mid2','end'],'parapet_height_world':5.2,'water_height_world':-10,'notes':'Exact legacy canvases/origins. Shadow offset shortened to fit; verify water compositing in game.'}
for run in 'xy':
 for mod in ['start','mid1','mid2','midp1','midp2','end']:
  end=mod in ('start','end'); L=36 if end else 24; W,C=(350,240) if end else (316,222); ox=124 if run=='x' else (226 if end else 192); oy=80; d=1 if run=='x' else -1
  def p(u,v,z=0):return ((ox+d*A*(u-v))*S,(oy+B*(u+v)-H*z)*S)
  def blank():return Image.new('RGBA',(W*S,C*S))
  def poly(im,coords,col):ImageDraw.Draw(im).polygon([p(*q) for q in coords],fill=col)
  def box(im,u0,u1,v0,v1,z0,z1,top,near,cap):
   poly(im,[(u0,v1,z0),(u1,v1,z0),(u1,v1,z1),(u0,v1,z1)],near)
   poly(im,[(u1,v0,z0),(u1,v1,z0),(u1,v1,z1),(u1,v0,z1)],cap)
   poly(im,[(u0,v0,z0),(u0,v1,z0),(u0,v1,z1),(u0,v0,z1)],cap)
   poly(im,[(u0,v0,z1),(u1,v0,z1),(u1,v1,z1),(u0,v1,z1)],top)
  extra=0 if mod=='end' else 1.4; a=12 if mod=='start' else 0; b=L-12 if mod=='end' else L+extra
  supports=blank(); shadow=blank(); deck=blank(); far=blank(); near=blank()
  # Compact piers extend close to visible fascia, preserving width and foot height.
  if 'midp' in mod:
   box(supports,9,15,-32,36,-12,-3,(122,118,107,255),(111,107,96,255),(75,73,66,255))
   box(supports,8.4,15.6,-32,36.5,-12,-10,(104,103,93,255),(86,86,76,255),(65,65,58,255))
  if end:
   u0,u1=(0,12) if mod=='start' else (24,36)
   box(supports,u0,u1,-39,39,-7,0,(148,143,128,255),(113,108,95,255),(98,94,83,255))
  # Water shade is separate, short enough for legacy canvas; pier faces remain above it in apparent value.
  poly(shadow,[(a,-38,-9),(b,-38,-9),(b,40,-10),(a,40,-10)],(0,0,0,115))
  shadow=shadow.filter(ImageFilter.GaussianBlur(2*S))
  # Deck edge fascia (10.4px) with a second inset dark reveal beneath.
  box(deck,a,b,-40.8,40.8,-3.2,0,(75,75,71,255),(128,124,113,255),(108,104,95,255))
  poly(deck,[(a,40.8,-2.4),(b,40.8,-2.4),(b,40.8,-3.2),(a,40.8,-3.2)],(89,86,79,255))
  # Paint road from shared continuous periodic material using inverse projection.
  yy,xx=np.mgrid[0:C*S,0:W*S]; X=(xx/S-ox)/d/A; Y=(yy/S-oy)/B; u=(Y+X)/2;v=(Y-X)/2
  phase=u-(12 if mod=='start' else 0)
  n=map_coordinates(fine,[((v+40.8)*6)%512,(phase*8)%192],order=1,mode='grid-wrap'); c=map_coordinates(coarse,[((v+40.8)*6)%512,(phase*8)%192],order=1,mode='grid-wrap')
  wear=2*np.sin(v*.42)+2*np.exp(-((abs(v)-18)/5)**2); val=74+3.8*n+2.0*c+wear-5*np.exp(-((v+37)/2.8)**2)
  # subtle variant variation vanishes at joining boundaries
  f=np.sin(np.pi*np.clip((phase%24)/24,0,1))**2; val+= (1 if mod.endswith('2') else -1)*f*1.3*np.sin(v*.27+phase*.3)
  rgb=np.stack([val+1,val,val-4],axis=-1); mask=(u>=a)&(u<=b)&(abs(v)<=40.8)
  line=(abs(v)<.67)&((phase%24)>3)&((phase%24)<21)&mask
  rgb[line]=np.stack([155+2*n[line],132+2*n[line],65+n[line]],axis=-1)
  if end:
   slab=((u>=0)&(u<=12) if mod=='start' else (u>=24)&(u<=36))&(abs(v)<=40.8)
   sv=158+2*n+3*c-9*np.exp(-((v-10)/16)**2); rgb[slab]=np.stack([sv+9,sv+5,sv-8],axis=-1)[slab];mask|=slab
  alpha=mask.astype(float)*255
  if mod=='start':alpha*=np.clip(u/2.5,0,1)
  if mod=='end':alpha*=np.clip((36-u)/2.5,0,1)
  if extra:alpha*=np.clip((L+extra-u)/.65,0,1)
  deck.alpha_composite(Image.fromarray(np.dstack([np.clip(rgb,0,255),alpha]).astype('uint8'),'RGBA'))
  for rail,v0,v1 in [(far,-40.8,-38.8),(near,38.8,40.8)]:
   # same screen-facing light balance, separately projected in X/Y
   box(rail,a,b,v0,v1,0,5.2,(190,186,172,255),(126,123,113,255) if rail is near else (150,146,134,255),(153,149,137,255))
   # narrow bevel and base reveals make structural edge readable
   poly(rail,[(a,v1,4.3),(b,v1,4.3),(b,v1,5.2),(a,v1,5.2)],(173,169,156,255))
   poly(rail,[(a,v1,0),(b,v1,0),(b,v1,.55),(a,v1,.55)],(94,92,84,255))
   if 'midp' in mod:
    poly(rail,[(12,v1,.55),(12.35,v1,.55),(12.35,v1,4.3),(12,v1,4.3)],(103,101,92,255))
  for name,im in [('supports',supports),('shadow',shadow),('deck',deck),('railfar',far),('railnear',near)]:
   im=im.resize((W,C),Image.Resampling.LANCZOS); fn=f'bridge-{run}-{mod}-{name}.png';im.save(out/fn);manifest['files'][fn]={'width':W,'height':C,'origin':[ox,oy],'layer':name}
# assemble per layer for preview
for run in 'xy':
 canvas=Image.new('RGBA',(1020,540),(52,67,96,255)); layers={k:Image.new('RGBA',canvas.size) for k in ['supports','shadow','deck','railfar','railnear']};u=0
 for mod in manifest['sequence']:
  for k,layer in layers.items():
   fn=f'bridge-{run}-{mod}-{k}.png';m=manifest['files'][fn];ox,oy=m['origin']; x=(260 if run=='x' else 760)+(1 if run=='x' else -1)*A*u;y=75+B*u;layer.alpha_composite(Image.open(out/fn),(round(x-ox),round(y-oy)))
  u+=36 if mod in ('start','end') else 24
 for k in layers:canvas.alpha_composite(layers[k])
 canvas.convert('RGB').save(out/f'preview_{run}.png')
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
shutil.copy('/mnt/data/v11-bridge-production-spec.md',out/'original_spec.md')

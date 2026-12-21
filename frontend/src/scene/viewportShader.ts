import {southShader} from './south'
import {northShader} from './north'
// One source of displacement for the mesh, normals and view-only shadow rays.
// Heights in km. Filtering uses pixel centres, including the 0° seam and poles.
const common=northShader+southShader+`
uniform highp sampler2DArray pages;
uniform sampler2D lookup,baseDEM,localDEM[6];
uniform vec3 east[6],north[6],vertical[6];
uniform vec2 extent[6],poles;
uniform float ppd;
uniform int survey;
varying vec3 direction;
const float radius=1737.4;
vec2 angular(vec3 d){
 float a=length(d.xy);
 return vec2(a<1.e-9?0.:mod(degrees(atan(d.y,d.x))+360.,360.),degrees(atan(a,d.z)));
}
vec4 page(vec2 q){
 return floor(texelFetch(lookup,ivec2(clamp(q*.5,vec2(0.),vec2(179.,89.))),0)*255.+.5);
}
vec2 offsetIn(vec2 q,vec4 key){
 return (q-2.*key.ba)*vec2(ppd/key.g,ppd);
}
float sampleAt(vec4 key,vec2 p){
 return texture(pages,vec3((p+1.)/514.,key.r-1.)).r;
}
float globalHeight(vec2 q){
 vec4 key=page(q);
 if(southActive||ppd<=16. || key.r==0.)return texture2D(baseDEM,vec2(q.x/360.+.5,1.-q.y/180.)).r;
 vec2 coord=offsetIn(q,key);
 float cap=min(q.y,180.-q.y)*ppd;
 if(cap<.5)return mix(q.y<90.?poles.x:poles.y,sampleAt(key,vec2(coord.x,clamp(coord.y,.5,511.5))),max(0.,2.*cap));
 float shift=coord.y<.5?-1.:(coord.y>511.5?1.:0.);
 if(shift!=0.){
  vec2 q2=q+vec2(0.,shift/ppd);
  vec4 other=page(q2);
  if(other.r>0.){
   vec2 p2=offsetIn(q2,other);
   float a=sampleAt(key,vec2(coord.x,clamp(coord.y,.5,511.5)));
   float b=sampleAt(other,vec2(p2.x,shift>0.?.5:511.5));
   return mix(a,b,abs(coord.y-256.)-255.5);
  }
 }
 return sampleAt(key,coord);
}
void refine(inout vec2 hs,vec3 d,sampler2D source,vec3 e,vec3 n,vec3 u,vec2 dims){
 float facing=dot(d,u);
 if(facing<.8 || hs.y<=dims.y)return;
 vec2 xy=2.*radius*vec2(dot(d,e),-dot(d,n))/(1.+facing);
 float inside=dims.x-(southActive?length(xy):max(abs(xy.x),abs(xy.y)));
 if(inside<=0.)return;
 float w=smoothstep(0.,southActive?dims.x*.18:min(3.,dims.x*.12),inside);
 float h=texture2D(source,xy/(2.*dims.x)+.5).r;
 hs=mix(hs,vec2(h,dims.y),w);
}
vec2 ground(vec3 d){
 float radial=length(d.xy)*3474.8/max(.01,1.+d.z);
 float h=useNorth&&d.z>.993&&radial<146.?0.:globalHeight(angular(d));
 vec2 hs=southActive?southHeight(d,vec2(h,30.32335/16.)):vec2(capHeight(d,h),30.32335/ppd);
 `+Array.from({length:6},(_,i)=>`if(survey==${i})refine(hs,d,localDEM[${i}],east[${i}],north[${i}],vertical[${i}],extent[${i}]);`).join('\n')+`
 return hs;
}
`
export const vertex=common+`
uniform mat3 meshToMoon;
void main(){
 direction=normalize(meshToMoon*position);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(direction*(radius+ground(direction).x),1.);
}
`
export const fragment=common+`
uniform vec3 sun;
uniform float exposure,fill,growth,traceCount,solarRadius,photoOrigin,hasPhoto;
uniform int mode,audit;
uniform sampler2D photo,photoIndex;
uniform highp sampler2DArray wac;
uniform float amount;
// Keep the SVS hue. WAC is a normalized monochrome browse product.
// This fitted display stretch is not a radiometric calibration.
vec3 detailedPhoto(vec2 q,vec3 rgb){
 if(amount<=0.||abs(q.y-90.)>=60.)return rgb;
 vec2 grid=(q-vec2(0.,30.))/6.;
 ivec2 tile=ivec2(clamp(floor(grid),vec2(0.),vec2(59.,19.)));
 float z=floor(texelFetch(photoIndex,tile,0).r*255.+.5)-1.;
 if(z<0.)return rgb;
 vec2 pixel=(grid-vec2(tile))*1824.+16.;
 float dn=texture(wac,vec3(pixel/1856.,z)).r;
 float brightness=dot(rgb,vec3(.299,.587,.114));
 float relative=sqrt(.03+.69*dn)/max(brightness,.10);
 float blend=amount*(1.-smoothstep(57.,60.,abs(q.y-90.)))*smoothstep(0.,.004,dn);
 return clamp(rgb*mix(1.,relative,blend),0.,1.);
}
vec3 displaced(vec3 d){d=normalize(d);return d*(radius+ground(d).x);}
bool missing(vec3 d){
 if(southActive){
  vec3 axis=normalize(d);
  // Count any neighbour beyond the last fully resident ring.
  return axis.z>=0.||3474.8*length(axis.xy)/(1.-axis.z)>=1474.56*.98;
 }
 return ppd>16.&&page(angular(normalize(d))).r==0.;
}
void main(){
 vec3 d=normalize(direction);
 vec2 hs=ground(d);
 vec3 e=normalize(cross(abs(d.z)<.98?vec3(0.,0.,1.):vec3(0.,1.,0.),d));
 vec3 n=cross(d,e);
 e*=hs.y/radius;n*=hs.y/radius;
 if(audit==2){
  vec2 g=(angular(d)-vec2(0.,30.))/6.;
  bool inside=g.y>=0.&&g.y<20.;
  ivec2 addr=ivec2(clamp(floor(g),vec2(0.),vec2(59.,19.)));
  bool ok=inside&&amount>0.&&texelFetch(photoIndex,addr,0).r>0.;
  gl_FragColor=ok?vec4(0.,1.,0.,1.):vec4(1.,0.,0.,1.);
  return;
 }
 if(audit==1){
  bool fail=missing(d)||missing(d+e)||missing(d-e)||missing(d+n)||missing(d-n);
  gl_FragColor=fail?vec4(1.,0.,0.,1.):(hs.y<.999*30.32335/ppd?vec4(0.,0.,1.,1.):vec4(0.,1.,0.,1.));
  return;
 }
 vec3 normal=normalize(cross(displaced(d+e)-displaced(d-e),displaced(d+n)-displaced(d-n)));
 float light=max(dot(normal,sun),0.);
 float cosSun=dot(sun,d);
 if(cosSun<-.18)light=0.;
 if(light>0.&&cosSun<.75){
  float dist=max(hs.y,.025),clearance=1.;
  vec3 start=d*(radius+hs.x+.003);
  for(int j=0;j<120;j++){
   if(float(j)>=traceCount||dist>300.)break;
   vec3 p=start+dist*sun;
   float r=length(p);
   if(r>radius+12.&&dot(p,sun)>0.)break;
   clearance=min(clearance,(r-radius-ground(p/r).x)/dist);
   if(clearance < -solarRadius)break;
   dist=dist*growth+.001;
  }
  light*=smoothstep(-solarRadius,solarRadius,clearance);
 }
 vec2 q=angular(d);
 vec2 uv=vec2(fract(q.x/360.-photoOrigin/6.28318530718),1.-q.y/180.);
 vec3 albedo=mix(vec3(.4),pow(detailedPhoto(q,texture2D(photo,uv).rgb),vec3(2.2)),hasPhoto*photoWeight(d));
 vec3 colour=vec3(1.)-exp(-albedo*(light*exposure+(fill>.01?fill*exposure:fill)));
 float relief=.45+.55*(1.-exp(-light*6.));
 if(mode==1)colour=mix(vec3(.05,.12,.24),vec3(.9,.78,.5),clamp((hs.x+4.5)/9.,0.,1.))*relief;
 if(mode==2)colour=mix(vec3(.12,.6,.35),vec3(.85,.16,.08),clamp(degrees(acos(clamp(dot(normal,d),-1.,1.)))/25.,0.,1.))*relief;
 gl_FragColor=vec4(pow(max(colour,vec3(0.)),vec3(1./2.2)),1.);
}`

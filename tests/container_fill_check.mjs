import { fill, newProduct, CONTAINERS } from "../frontend/src/lib/containerFill.js";
const P = (l,w,h,qty="",weight="") => ({...newProduct(), l:String(l), w:String(w), h:String(h), qty:String(qty), weight:String(weight)});
const run = (container, products) => fill({container, products, active:0});
// reference cases
const ref = [["20std",[120,80,150],11,"Euro pallets 20ft"],["40std",[120,80,150],25,"Euro pallets 40ft"],["20std",[120,100,150],10,"Std pallets 20ft"],["40std",[120,100,150],21,"Std pallets 40ft"],["20std",[60,40,40],null,"cartons 60x40x40 20ft"],["40hc",[60,40,40],null,"cartons 40HC"]];
for (const [c,d,exp,name] of ref){ const r=run(c,[P(...d)]); console.log(name, r.total, exp?`(published ${exp})`:"", "turned:",r.rows[0].turned); }
// validity + bound checks
let cases=0,bad=0,gapSum=0,worst=0,better=0,tmax=0;
const rnd=(a,b)=>Math.round(a+Math.random()*(b-a));
for(let t=0;t<3000;t++){
  const c=CONTAINERS[rnd(0,8)]; const n=rnd(1,3); const prods=[];
  for(let i=0;i<n;i++) prods.push(P(rnd(8,130),rnd(8,130),rnd(8,160), Math.random()<0.5?"":rnd(1,400), Math.random()<0.3?rnd(1,60):""));
  const t0=performance.now(); const r=run(c.id,prods); tmax=Math.max(tmax,performance.now()-t0);
  const boxes=[];
  r.rows.forEach((row)=>{ let cnt=0; row.blocks.forEach(b=>{ const per=b.ny*row.nz; for(let i=0;i<b.n;i++){ const wx=Math.floor(i/per), rem=i%per, z=Math.floor(rem/b.ny), y=rem%b.ny; boxes.push([row.x0+b.x+wx*b.a, b.z+y*b.b, z*row.h, b.a,b.b,row.h]); cnt++; } }); if(cnt!==row.loaded){bad++; console.log("count mismatch",cnt,row.loaded);} });
  for(const b of boxes){ if(b[0]<-1e-6||b[1]<-1e-6||b[0]+b[3]>c.L-0.05+1e-6||b[1]+b[4]>c.W+1e-6||b[2]+b[5]>c.H+1e-6){bad++; console.log("out of bounds",c.id,b); break;} }
  if(boxes.length<1500){ outer: for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j]; if(a[0]<b[0]+b[3]-1e-6&&b[0]<a[0]+a[3]-1e-6&&a[1]<b[1]+b[4]-1e-6&&b[1]<a[1]+a[4]-1e-6&&a[2]<b[2]+b[5]-1e-6&&b[2]<a[2]+a[5]-1e-6){bad++;console.log("overlap",c.id);break outer;}} }
  if(r.kg>c.payload+1e-6){bad++;console.log("overweight");}
  cases++;
}
// single product, fill max: compare with simple one-direction rows and with floor-area ceiling
for(let t=0;t<3000;t++){
  const c=CONTAINERS[rnd(0,8)]; const l=rnd(10,130)/100,w=rnd(10,130)/100,h=rnd(10,160)/100;
  const r=run(c.id,[P(l*100,w*100,h*100)]); const nz=Math.floor(c.H/h+1e-9);
  const simple=Math.max(Math.floor((c.L-0.05)/l+1e-9)*Math.floor(c.W/w+1e-9),Math.floor((c.L-0.05)/w+1e-9)*Math.floor(c.W/l+1e-9))*nz;
  const ceil=Math.floor((c.L-0.05)*c.W/(l*w)+1e-9)*nz;
  if(r.total<simple||r.total>ceil){bad++;console.log("bound fail",r.total,simple,ceil);}
  if(r.total>simple)better++;
  if(ceil>0){const g=(ceil-r.total)/ceil; gapSum+=g; worst=Math.max(worst,g);}
}
console.log({cases,bad,betterThanSimpleRows:better+"/3000",avgGapToAreaCeiling:(gapSum/3000*100).toFixed(1)+"%",worstGap:(worst*100).toFixed(0)+"%",slowestMs:tmax.toFixed(0)});

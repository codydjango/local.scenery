// Shared by the city build scripts: works out where the bands sit, then writes the scene.
import Graph from 'graphology';import fa2 from 'graphology-layout-forceatlas2';import noverlap from 'graphology-layout-noverlap';import fs from 'fs';
export const NOW=2099;
export function writeScene(file,{town,from,to,checked,sounds,venues,bands,shared,bills,away,gap}){
const g=new Graph();bands.forEach((b,i)=>g.addNode(i,{x:(Math.max(b.a,1994)-2003)*3+(i*7%5),y:(b.g??2)*9+(i*13%11),size:6}));
shared.forEach(([x,y])=>g.mergeEdge(...[x,y].sort((a,b)=>a-b),{weight:2}));
bills.forEach(([x,y])=>{const e=[x,y].sort((a,b)=>a-b);if(!g.hasEdge(...e))g.addEdge(...e,{weight:1})});
fa2.assign(g,{iterations:1500,settings:{gravity:2.2,scalingRatio:16,edgeWeightInfluence:1}});
const c=k=>{const v=g.mapNodes((n,a)=>a[k]),m=v.reduce((a,b)=>a+b)/v.length,s=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length);return x=>Math.sign(x-m)*Math.pow(Math.abs((x-m)/s),.75)*100};const fx=c('x'),fy=c('y');
g.forEachNode((n,a)=>g.mergeNodeAttributes(n,{x:fx(a.x),y:fy(a.y)}));// Even out crowding: blend each position with its rank, so dense clusters open up
for(const k of['x','y']){const o=g.nodes().sort((p,q)=>g.getNodeAttribute(p,k)-g.getNodeAttribute(q,k));o.forEach((n,i)=>g.setNodeAttribute(n,k,g.getNodeAttribute(n,k)*.35+(i/(o.length-1)-.5)*330))}
{const m=Math.max(...g.nodes().map(n=>g.degree(n)));g.forEachNode(n=>g.setNodeAttribute(n,'size',4.2+8*Math.sqrt(g.degree(n)/m)))}
noverlap.assign(g,{maxIterations:800,settings:{margin:15,ratio:1.3}});
// noverlap can leave a few bands on top of each other. With a gap set, push those apart
if(gap)for(let k=0;k<200;k++){let moved=0;g.forEachNode((p,a)=>g.forEachNode((q,b)=>{if(+q<=+p)return;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.01;if(d>=gap)return;const m=(gap-d)/2/d;moved=1;a.x-=dx*m;a.y-=dy*m;b.x+=dx*m;b.y+=dy*m}));if(!moved)break}
bands.forEach((b,i)=>{b.x=Math.round(g.getNodeAttribute(i,'x')*10)/10;b.y=Math.round(g.getNodeAttribute(i,'y')*10)/10});
const L=a=>'[\n'+a.map(x=>JSON.stringify(x)).join(',\n')+'\n]',out=new URL('../site/'+file,import.meta.url);
fs.writeFileSync(out,`{"town":${JSON.stringify(town)},"from":${from},"to":${to},"now":${NOW},"checked":"${checked}",\n"sounds":${JSON.stringify(sounds)},\n"venues":${L(venues)},\n"bands":${L(bands)},\n"shared":${L(shared)},\n"bills":${L(bills)}${away?',\n"away":'+L(away):''}}`);
console.log(town+':',bands.length,'bands',shared.length,'shared-member links',g.size,'links',fs.statSync(out).size);
}

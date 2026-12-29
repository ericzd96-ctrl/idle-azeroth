/* 静态检查: 找出"用到却从未声明"的变量。这类错误只在代码真正执行到时才报错,容易漏掉。
   语法分析器用 Node 内置的 acorn,因此需要以 --expose-internals 重新启动自身。 */
if (!process.execArgv.includes('--expose-internals')) {
  const r = require('child_process').spawnSync(process.execPath, ['--expose-internals', __filename], { stdio: 'inherit' });
  process.exit(r.status);
}
const acorn=require('internal/deps/acorn/acorn/dist/acorn');const fs=require('fs');
const files=[...fs.readFileSync('index.html','utf8').matchAll(/<script src="([\w/]+\.js)/g)].map(m=>m[1]);const asts=files.map(f=>[f,acorn.parse(fs.readFileSync(f,'utf8'),{ecmaVersion:'latest',locations:true})]);
const G=new Set(Object.getOwnPropertyNames(globalThis).concat('window document localStorage navigator location alert confirm prompt requestAnimationFrame cancelAnimationFrame getComputedStyle innerWidth innerHeight AudioContext webkitAudioContext Image HTMLElement Element Node CSS matchMedia MutationObserver module require exports arguments undefined Event CustomEvent addEventListener self btoa atob escape unescape'.split(' ')));
const pat=(p,s)=>{if(!p)return;if(p.type==='Identifier')s.add(p.name);else if(p.type==='ObjectPattern')p.properties.forEach(x=>pat(x.value||x.argument,s));else if(p.type==='ArrayPattern')p.elements.forEach(x=>pat(x,s));else if(p.type==='AssignmentPattern')pat(p.left,s);else if(p.type==='RestElement')pat(p.argument,s)};
const kids=n=>{const o=[];for(const k in n){if(k==='loc'||k==='type')continue;const v=n[k];if(Array.isArray(v))v.forEach(x=>x&&x.type&&o.push(x));else if(v&&v.type)o.push(v)}return o};
const hoist=(n,s,top)=>{if(!n||typeof n!=='object')return;if(n.type==='VariableDeclaration'&&(n.kind==='var'||top))n.declarations.forEach(d=>pat(d.id,s));if(n.type==='FunctionDeclaration'){s.add(n.id.name);return}if(n.type==='ClassDeclaration'){s.add(n.id.name);return}if(/Function/.test(n.type))return;kids(n).forEach(c=>hoist(c,s,false))};
const block=(b,s)=>b.forEach(n=>{if(n.type==='VariableDeclaration')n.declarations.forEach(d=>pat(d.id,s));if(n.type==='FunctionDeclaration'||n.type==='ClassDeclaration')s.add(n.id.name)});
for(const [,a] of asts){hoist(a,G,true);block(a.body,G);(function w(n){if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression'&&['globalThis','window','root'].includes(n.left.object.name)&&!n.left.computed)G.add(n.left.property.name);kids(n).forEach(w)})(a)}
const bad=new Map();
function walk(n,sc,f,guard){if(!n)return;
 if(/Function/.test(n.type)){const s=new Set();if(n.id)s.add(n.id.name);n.params.forEach(p=>pat(p,s));s.add('arguments');if(n.body.type==='BlockStatement'){hoist(n.body,s,false);block(n.body.body,s)}n.params.forEach(p=>walkPat(p,[s,...sc],f));if(n.body.type==='BlockStatement')n.body.body.forEach(x=>walk(x,[s,...sc],f));else walk(n.body,[s,...sc],f);return}
 if(n.type==='BlockStatement'||n.type==='SwitchStatement'){const s=new Set();const b=n.type==='BlockStatement'?n.body:n.cases.flatMap(c=>c.consequent);block(b,s);if(n.discriminant)walk(n.discriminant,sc,f);(n.body||n.cases).forEach(x=>walk(x,[s,...sc],f));return}
 if(/^For/.test(n.type)){const s=new Set();const d=n.init||n.left;if(d&&d.type==='VariableDeclaration')d.declarations.forEach(x=>pat(x.id,s));kids(n).forEach(x=>walk(x,[s,...sc],f));return}
 if(n.type==='CatchClause'){const s=new Set();pat(n.param,s);walk(n.body,[s,...sc],f);return}
 if(n.type==='VariableDeclarator'){walkPat(n.id,sc,f);walk(n.init,sc,f);return}
 if(n.type==='MemberExpression'){walk(n.object,sc,f);if(n.computed)walk(n.property,sc,f);return}
 if(n.type==='Property'||n.type==='MethodDefinition'||n.type==='PropertyDefinition'){if(n.computed)walk(n.key,sc,f);walk(n.value,sc,f);return}
 if(n.type==='UnaryExpression'&&n.operator==='typeof'&&n.argument.type==='Identifier'){return}
 if(n.type==='LabeledStatement'||n.type==='BreakStatement'||n.type==='ContinueStatement'){if(n.body)walk(n.body,sc,f);return}
 if(n.type==='Identifier'){if(!G.has(n.name)&&!sc.some(s=>s.has(n.name))){const k=n.name;if(!bad.has(k))bad.set(k,[]);bad.get(k).push(f+':'+n.loc.start.line)}return}
 kids(n).forEach(x=>walk(x,sc,f))}
function walkPat(p,sc,f){if(!p||p.type==='Identifier')return;if(p.type==='AssignmentPattern'){walkPat(p.left,sc,f);walk(p.right,sc,f)}else if(p.type==='ObjectPattern')p.properties.forEach(x=>walkPat(x.value||x.argument,sc,f));else if(p.type==='ArrayPattern')p.elements.forEach(x=>walkPat(x,sc,f))}
for(const [f,a] of asts)walk(a,[],f);
if (bad.size) {
  for (const [k, v] of bad) console.error(`未声明: ${k}  ${v.slice(0, 5).join(' ')}`);
  process.exit(1);
}
console.log(`Undeclared variable check passed (${files.length} files).`);

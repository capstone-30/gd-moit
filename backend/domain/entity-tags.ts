export function matchesEntityTag(condition:string|null,current:string|null,weak=false) {
  if(!condition||!current) return false;
  if(condition.trim()==='*') return true;
  const entry=/[\t ]*((?:W\/)?"[\x21\x23-\x7e\x80-\xff]*")?[\t ]*(,|$)/y;
  let matched=false;
  while(entry.lastIndex<condition.length) {
    const item=entry.exec(condition);
    if(!item?.[0]) return false;
    const tag=item[1];
    if(tag && (weak?tag.replace(/^W\//,''):tag)===current) matched=true;
  }
  return matched;
}

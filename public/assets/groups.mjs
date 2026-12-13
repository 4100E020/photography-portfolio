export function blocks(photos) {
  const result = [];
  for (const p of photos) {
    const last = result.at(-1);
    if (p.group && last?.[0].group === p.group) last.push(p);
    else result.push([p]);
  }
  return result;
}
export function ungroup(photos, ids) {
  const groups = new Set(photos.filter((p) => ids.has(p._id) && p.group).map((p) => p.group));
  for (const p of photos)
    if (groups.has(p.group)) {
      delete p.group;
      delete p.pattern;
    }
}
export function groupPhotos(photos, ids, pattern) {
  const count = pattern === 'pair' ? 2 : 4;
  const members = photos.filter((p) => ids.has(p._id));
  if (members.length !== count) throw Error('請選取 ' + count + ' 張照片');
  ungroup(photos, ids);
  const start = photos.indexOf(members[0]),
    others = photos.filter((p) => !ids.has(p._id));
  const group = crypto.randomUUID();
  members.forEach((p) => Object.assign(p, { group, pattern }));
  others.splice(start, 0, ...members);
  return others;
}
export function moveBlock(photos, from, to) {
  const units = blocks(photos);
  const a = units.findIndex((u) => u.includes(photos[from])),
    b = units.findIndex((u) => u.includes(photos[to]));
  if (a === b) {
    if (photos[from]?.group && from !== to) {
      const [p] = photos.splice(from, 1);
      photos.splice(to, 0, p);
    }
    return photos;
  }
  const [unit] = units.splice(a, 1);
  units.splice(b, 0, unit);
  return units.flat();
}

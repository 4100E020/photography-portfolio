export const RATIOS={original:'auto',square:'1 / 1',landscape:'3 / 2',portrait:'2 / 3',cinema:'16 / 9'};
export function galleryOptions(album={}) {
 return {layout:album.galleryLayout||'editorial',columns:album.galleryColumns??2,gap:album.galleryGap??24,background:album.galleryBackground||'paper'};
}
export function validateGallery(album) {
 const o=galleryOptions(album);
 if(!['editorial','grid','stack'].includes(o.layout))throw new Error('Invalid gallery layout');
 if(!Number.isInteger(o.columns)||o.columns<1||o.columns>4)throw new Error('Gallery columns must be 1–4');
 if(!Number.isInteger(o.gap)||o.gap<0||o.gap>64)throw new Error('Gallery gap must be 0–64');
 if(!['paper','dark','sand'].includes(o.background))throw new Error('Invalid gallery background');
 for(const photo of album.photos||[]){
  if(photo.ratio&&!Object.hasOwn(RATIOS,photo.ratio))throw new Error('Invalid photo ratio');
  if(photo.position&&!/^(100|[0-9]{1,2})% (100|[0-9]{1,2})%$/.test(photo.position))throw new Error('Invalid photo position');
 }
 return o;
}
export function photoStyle(photo){return `--photo-ratio:${RATIOS[photo.ratio]||'auto'};--photo-fit:${photo.ratio&&photo.ratio!=='original'?'cover':'contain'};--photo-position:${/^(100|[0-9]{1,2})% (100|[0-9]{1,2})%$/.test(photo.position||'')?photo.position:'50% 50%'}`;}

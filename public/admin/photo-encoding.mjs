const TYPES={'image/webp':'webp','image/jpeg':'jpg','image/png':'png'};
export function imageExtension(type){const extension=TYPES[type];if(!extension)throw new Error('瀏覽器傳回無法儲存的圖片格式');return extension;}
export function uploadedImageType(path){const match=/^public\/uploads\/[a-z0-9-]+\.(webp|jpe?g|png)$/.exec(path);if(!match)throw new Error('備份圖片格式不正確');return {webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'}[match[1]];}
function encode(canvas,type){return new Promise(resolve=>{try{canvas.toBlob(blob=>resolve(blob),type,.87);}catch{resolve(null);}});}
export async function encodePhotoCanvas(canvas,{preserveAlpha=true}={}){
 // Browsers may silently return PNG when the requested WebP encoder is absent.
 // Trust the actual Blob MIME type, rather than the requested one.
 let result=await encode(canvas,'image/webp');
 if(result&&TYPES[result.type])return result;
 for(const type of preserveAlpha?['image/png']:['image/jpeg','image/png']){
  result=await encode(canvas,type);
  if(result&&TYPES[result.type])return result;
 }
 throw new Error('無法將照片轉成可儲存的圖片，請改用 JPG 或 PNG 後重試。');
}

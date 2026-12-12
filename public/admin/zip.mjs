const encoder=new TextEncoder();
const table=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function header(size){const bytes=new Uint8Array(size);return {bytes,view:new DataView(bytes.buffer)};}
export async function createZip(entries){
 const chunks=[],central=[];let offset=0,centralSize=0;
 if(entries.length>65535)throw new Error('檔案數量超過 ZIP 上限');
 for(const entry of entries){
  if(!entry.name||entry.name.startsWith('/')||entry.name.includes('\\')||entry.name.split('/').includes('..'))throw new Error('Invalid ZIP path');
  const name=encoder.encode(entry.name);
  const bytes=typeof entry.data==='string'?encoder.encode(entry.data):entry.data instanceof Blob?new Uint8Array(await entry.data.arrayBuffer()):entry.data;
  if(bytes.byteLength>0xffffffff||name.length>65535)throw new Error('ZIP entry is too large');
  const crc=crc32(bytes),local=header(30),directory=header(46);
  local.view.setUint32(0,0x04034b50,true);local.view.setUint16(4,20,true);local.view.setUint16(6,0x800,true);local.view.setUint16(12,33,true);local.view.setUint32(14,crc,true);local.view.setUint32(18,bytes.length,true);local.view.setUint32(22,bytes.length,true);local.view.setUint16(26,name.length,true);
  directory.view.setUint32(0,0x02014b50,true);directory.view.setUint16(4,20,true);directory.view.setUint16(6,20,true);directory.view.setUint16(8,0x800,true);directory.view.setUint16(14,33,true);directory.view.setUint32(16,crc,true);directory.view.setUint32(20,bytes.length,true);directory.view.setUint32(24,bytes.length,true);directory.view.setUint16(28,name.length,true);directory.view.setUint32(42,offset,true);
  chunks.push(local.bytes,name,bytes);central.push(directory.bytes,name);offset+=30+name.length+bytes.length;centralSize+=46+name.length;
 }
 if(offset+centralSize>0xffffffff)throw new Error('ZIP exceeds 4 GB');
 const end=header(22);end.view.setUint32(0,0x06054b50,true);end.view.setUint16(8,entries.length,true);end.view.setUint16(10,entries.length,true);end.view.setUint32(12,centralSize,true);end.view.setUint32(16,offset,true);
 return new Blob([...chunks,...central,end.bytes],{type:'application/zip'});
}
export async function readZip(blob){
 if(blob.size>250*1024*1024)throw new Error('備份檔超過 250 MB');
 const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer),entries=[];let pos=0;
 while(pos+4<=bytes.length){
  const signature=view.getUint32(pos,true);if(signature===0x02014b50||signature===0x06054b50)break;
  if(signature!==0x04034b50||pos+30>bytes.length)throw new Error('不是可讀取的工作室備份');
  const flags=view.getUint16(pos+6,true),method=view.getUint16(pos+8,true),crc=view.getUint32(pos+14,true),size=view.getUint32(pos+18,true),nameSize=view.getUint16(pos+26,true),extraSize=view.getUint16(pos+28,true);
  if(method!==0||(flags&9))throw new Error('請直接匯入工作室匯出的 ZIP，勿重新壓縮或加密');
  const start=pos+30+nameSize+extraSize,end=start+size;if(end>bytes.length)throw new Error('備份檔已損毀');
  const name=new TextDecoder().decode(bytes.slice(pos+30,pos+30+nameSize));
  if(name.startsWith('/')||name.includes('\\')||name.split('/').includes('..'))throw new Error('備份含不安全的檔案路徑');
  const data=bytes.slice(start,end);if(crc32(data)!==crc)throw new Error('備份檔校驗失敗');
  entries.push({name,data});if(entries.length>5000)throw new Error('備份包含太多檔案');pos=end;
 }
 if(!entries.length)throw new Error('備份沒有內容');return entries;
}

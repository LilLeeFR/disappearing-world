// Safe spawn selection shared by gameplay and regression tests.
// A destination must be an intact tile inside the arena's player-safe radius.
export function findSafeSpawn({cells,radius,floorStatus='intact',grid=60,tileSize=1.8,origin=-54,random=Math.random}={}){
  if(floorStatus!=='intact'||!Array.isArray(cells)||cells.length<grid*grid||!Number.isFinite(radius)||radius<=2)return null;
  let chosen=-1,candidates=0;
  const maxRadius=radius-2;
  for(let id=0;id<grid*grid;id++){
    if(cells[id]?.status!=='intact')continue;
    const x=origin+((id%grid)+.5)*tileSize;
    const z=origin+(Math.floor(id/grid)+.5)*tileSize;
    if(Math.hypot(x,z)>maxRadius)continue;
    candidates++;
    if(random()<1/candidates)chosen=id;
  }
  if(chosen<0)return null;
  return{x:origin+((chosen%grid)+.5)*tileSize,z:origin+(Math.floor(chosen/grid)+.5)*tileSize,tileId:chosen};
}


// Validate a grapple/teleport landing point without treating cracked or repairing tiles as safe.
export function isSafeLanding({x,z,cells,radius,floorStatus='intact',grid=60,tileSize=1.8,origin=-54}={}){
  if(floorStatus!=='intact'||!Array.isArray(cells)||cells.length<grid*grid||!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radius)||!Number.isFinite(tileSize)||tileSize<=0||radius<=2)return false;
  if(Math.hypot(x,z)>radius-2)return false;
  const gx=Math.floor((x-origin)/tileSize),gz=Math.floor((z-origin)/tileSize);
  if(gx<0||gz<0||gx>=grid||gz>=grid)return false;
  return cells[gz*grid+gx]?.status==='intact';
}


// Skip floors that have already collapsed or have no safe intact landing tile.
export function findNextSafeSpawn({floors,radii,startLevel,random=Math.random}={}){
  if(!Array.isArray(floors)||!Array.isArray(radii)||!Number.isInteger(startLevel))return null;
  for(let level=startLevel+1;level<=floors.length;level++){
    const floor=floors[level-1];
    const spawn=findSafeSpawn({cells:floor?.cells,radius:radii[level-1],floorStatus:floor?.status,random});
    if(spawn)return{...spawn,level};
  }
  return null;
}

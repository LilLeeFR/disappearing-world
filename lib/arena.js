// Safe spawn selection shared by gameplay and regression tests.
// A destination must be an intact tile inside the arena's player-safe radius.
export function findSafeSpawn({cells,radius,floorStatus='intact',grid=60,tileSize=1,origin=-30,random=Math.random}={}){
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

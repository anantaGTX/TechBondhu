import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Millimetres in a concept scene. +X is the nose, +Y up, +Z the removable side.
export const mounts = {
  board: [-79, 31, -36], graphics: [-47, -67, 40],
  radiator: [0, 207, 35], psu: [-145, -162, -91],
} as const;

function texture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = 512;
  draw(surface.getContext("2d")!);
  const map = new T.CanvasTexture(surface);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function buildPhantom() {
  const root = new T.Group();
  const sections: {group:T.Group; delta:T.Vector3}[] = [];
  const paint = new T.MeshStandardMaterial({color:0xe5e8ee, roughness:.46, metalness:.18});
  const inset = new T.MeshStandardMaterial({color:0xb4bac6, roughness:.65});
  const trim = new T.MeshStandardMaterial({color:0x343840, roughness:.5});
  const metal = new T.MeshStandardMaterial({color:0x777e8d, metalness:.35});
  const rubber = new T.MeshStandardMaterial({color:0x15171f});
  const led = new T.MeshBasicMaterial({color:0xff243f});
  const white = new T.MeshBasicMaterial({color:0xffeff0});
  const mesh = new T.MeshStandardMaterial({map:texture(ctx=>{
    ctx.fillStyle="#9ba3af"; ctx.fillRect(0,0,512,512);
    ctx.fillStyle="#171920";
    for(let x=0;x<512;x+=8) for(let y=0;y<512;y+=8){
      ctx.beginPath(); ctx.arc(x+4,y+4,3,0,Math.PI*2); ctx.fill();
    }
  })});
  const glass = new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,
    map:texture(ctx=>{
      const g=ctx.createLinearGradient(0,0,512,240);
      for(const [offset,alpha] of [[0,.24],[.13,.12],[.131,.035],[.31,.02],[.64,.05],[.641,.12],[.74,.07],[.741,.015],[1,.09]]){
        g.addColorStop(offset,`rgba(209,235,255,${alpha})`);
      }
      ctx.fillStyle=g; ctx.fillRect(0,0,512,512);
      ctx.lineWidth=3; ctx.strokeStyle="rgba(204,237,246,.72)"; ctx.strokeRect(0,0,512,512);
    })});
  const glow = new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    map:texture(ctx=>{
      const g=ctx.createRadialGradient(256,256,0,256,256,256);
      g.addColorStop(0,"#ff001100");g.addColorStop(.52,"#ff001136");
      g.addColorStop(.74,"#ff1532cc");g.addColorStop(1,"#ff003300");
      ctx.fillStyle=g;ctx.fillRect(0,0,512,512);
    })});
  const badge = new T.MeshBasicMaterial({transparent:true,map:texture(ctx=>{
    ctx.fillStyle="#858999";ctx.font="italic bold 67px sans-serif";ctx.textAlign="center";
    ctx.fillText("TECHBONDHU",256,310,500);
  })});

  // Batch fixed details within each removable section into one draw per material.
  function section(name:string, delta:[number,number,number], draw:()=>void) {
    const group=new T.Group();
    group.name=name;
    root.add(group);
    sections.push({group,delta:new T.Vector3(...delta)});
    draw();
    for(const [material,parts] of batches) {
      const geo=mergeGeometries(parts);
      const part=new T.Mesh(geo,material);
      part.castShadow=part.receiveShadow=material instanceof T.MeshStandardMaterial;
      group.add(part);
      parts.forEach(part=>part.dispose());
    }
    batches.clear();
    return group;
  }
  type Material=T.MeshStandardMaterial|T.MeshBasicMaterial;
  const batches=new Map<Material,T.BufferGeometry[]>();
  function piece(geo:T.BufferGeometry,mat:Material,x:number,y:number,z:number,rx=0,ry=0,rz=0){
    const data=geo.index?geo.toNonIndexed():geo;
    if(data!==geo)geo.dispose();
    data.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x,y,z);
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat)!.push(data);
  }
  function box(w:number,h:number,d:number,x:number,y:number,z:number,mat:Material=paint,r=0){
    piece(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),mat,x,y,z);
  }
  function disc(r:number,d:number,x:number,y:number,z:number,mat:Material){
    piece(new T.CylinderGeometry(r,r,d,48),mat,x,y,z,Math.PI/2);
  }
  function screw(x:number,y:number,z:number){
    disc(2.8,1.6,x,y,z,metal); disc(1.25,2,x,y,z,rubber);
  }
  function fan(){
    box(118,118,6,0,0,-9,inset,3);
    disc(55,3,0,0,-4,trim);
    for(let i=0;i<9;i++){
      const blade=new T.Shape();
      blade.moveTo(8,8);blade.bezierCurveTo(12,24,2,35,-8,48);
      blade.quadraticCurveTo(8,54,20,44);blade.quadraticCurveTo(30,25,9,6);
      piece(new T.ExtrudeGeometry(blade,{depth:2,bevelEnabled:false,curveSegments:8}),inset,0,0,0,0,0,i*Math.PI*2/9);
    }
    disc(17,10,0,0,3,paint);disc(13,1,0,0,8.3,metal);
    for(const x of [-52,52])for(const y of [-52,52])screw(x,y,6);
    piece(new T.TorusGeometry(54,4,10,80),paint,0,0,4);
    piece(new T.TorusGeometry(51,2.1,8,80),led,0,0,7);
    piece(new T.TorusGeometry(51,.8,6,80),white,0,0,9);
    piece(new T.PlaneGeometry(138,138),glow,0,0,10);
  }
  section("Frame",[0,0,0],()=>{
    box(460,17,280,0,-212,0,paint,3);
    for(const z of [-133,133]) box(460,10,14,0,215,z,paint,2);
    for(const x of [-223,223]) box(14,10,252,x,215,0,paint,2);
    for(const x of [-211,211])for(const z of [-117,117]){
      box(33,14,35,x,-227,z,paint,3);box(29,3,30,x,-235,z,rubber);
    }
    for(const x of [-222,222])box(15,416,99,x,3,-90);
    box(10,416,182,-225,3,49);
    box(9,124,119,-220,135,64,mesh);
    for(let j=0;j<14;j++)box(2,3,102,-215,85+j*8,64,trim);
    for(const y of [81,189])for(const z of [10,118])
      piece(new T.CylinderGeometry(3,3,3,12),metal,-214,y,z,0,0,Math.PI/2);
    box(9,162,48,-220,113,-12,rubber);
    for(let i=0;i<7;i++){
      box(12,18,139,-219,-8-i*21,49,inset);
      for(let j=0;j<15;j++)box(14,9,4,-219,-8-i*21,j*8-7,trim);
    }
    box(8,80,151,-227,-154,-86,trim);
    // Tray with a recessed service opening, cable passages and ATX standoffs.
    box(298,408,6,-67,3,-44);
    box(142,135,4,-91,87,-40,metal,2);
    box(134,127,4,-91,87,-39,rubber,2);
    for(const x of [-190,-60,54])for(const y of [184,0,-114])screw(x,y,-38);
    for(const y of [113,-11]){
      box(29,93,6,33,y,-40,trim,3);
      box(2,78,2,33,y,-36,rubber);
      for(let i=-3;i<=3;i++)box(21,1,2,33,y+i*10,-36,rubber);
    }
    for(const y of [186,-158])for(const x of [-130,-25])box(68,13,4,x,y,-40,trim,2);
    for(const x of [84,217])box(8,410,6,x,3,-47);
    box(140,410,4,151,3,-66,mesh);
    box(428,2,165,0,-203,47,mesh);
    piece(new T.PlaneGeometry(90,51),badge,0,-212,140.2);
    for(const x of [112,131,150])box(13,5,2,x,-212,140,trim,1);
    disc(4,2,175,-212,140,led);
  });
  section("Rear cover",[0,0,-95],()=>{
    box(457,416,5,0,3,-139,paint,2);
    box(141,372,2,148,3,-142,mesh);
    box(150,85,2,-133,-147,-142,mesh);
  });
  section("Roof",[0,95,0],()=>{
    box(460,9,280,0,225,0,paint,3);
    box(415,2,156,0,230,40,mesh);
    box(415,2,156,0,220,40,mesh);
    for(const x of [-215,215])for(const z of [-110,110])
      piece(new T.CylinderGeometry(3,3,2,12),metal,x,230,z);
  });
  section("Side glass",[0,0,175],()=>piece(new T.PlaneGeometry(454,413),glass,1,3,141));
  section("Front glass",[130,0,0],()=>piece(new T.PlaneGeometry(181,413),glass,230,3,50,0,Math.PI/2));
  const bank=section("Side intake",[55,0,40],fan);
  bank.position.set(150,3,-31);
  for(const y of [-121,121]){
    const copy=bank.clone();
    copy.position.y+=y;
    root.add(copy);sections.push({group:copy,delta:new T.Vector3(55,y*.12,40)});
  }
  for(const x of [-121,0,121]){
    const bottom=bank.clone();
    bottom.name="Floor intake";
    bottom.rotation.x=-Math.PI/2;bottom.position.set(x,-187,48);
    root.add(bottom);sections.push({group:bottom,delta:new T.Vector3(x*.1,45,165)});
  }
  const positions=sections.map(({group})=>group.position.clone());
  return {
    root,
    finish(dark:boolean,lit:boolean){
      paint.color.setHex(dark?0x292d37:0xe5e8ee);
      inset.color.setHex(dark?0x474e5c:0xb4bac6);
      led.color.setHex(lit?0xff243f:0x414654);
      white.color.setHex(lit?0xffeff0:0x656b76);
      glow.visible=lit;
    },
    expand(amount:number,open:boolean){
      sections.forEach(({group,delta},i)=>{
        group.position.copy(positions[i]).addScaledVector(delta,amount);
        if(group.name==="Side glass")group.visible=!open;
      });
    },
    dispose(){
      const geometries=new Set<T.BufferGeometry>();
      root.traverse(obj=>{if(obj instanceof T.Mesh)geometries.add(obj.geometry)});
      geometries.forEach(g=>g.dispose());
      for(const mat of [paint,inset,trim,metal,rubber,led,white,mesh,glass,glow,badge]){
        mat.map?.dispose();mat.dispose();
      }
    }
  };
}

import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildPhantom } from "./phantom-model";

export function mountPhantom(canvas:HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(29,1,10,4800);
  const model = buildPhantom();
  scene.add(model.root,new T.HemisphereLight(0xf4f7ff,0x9faac0,1.05));
  for(const [x,y,z,intensity] of [[-2,3,6,2.15],[3,1,2,.85],[1,4,-3,1.6]]){
    const light = new T.DirectionalLight(0xffffff,intensity);
    light.position.set(x,y,z);
    if(x<0){
      light.position.multiplyScalar(160);
      light.castShadow=true;
      light.shadow.mapSize.set(1024,1024);
      Object.assign(light.shadow.camera,{top:420,bottom:-420,left:-420,right:420,near:100,far:1800});
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.normalBias=1;
      light.shadow.bias=-.00025;
    }
    scene.add(light);
  }
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;
  controls.minPolarAngle=.18;
  controls.maxPolarAngle=Math.PI-.18;
  controls.zoomToCursor=false;
  const home=new T.Vector3(.53,.24,1).normalize();
  let distance=1300, expansion=0, frame=0, open=false;
  camera.position.copy(home).multiplyScalar(distance);
  function render(){
    model.expand(expansion,open);
    renderer.render(scene,camera);
  }
  controls.addEventListener("change",render);
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    const next= Math.max(1300,1230/camera.aspect);
    camera.position.multiplyScalar(next/distance);
    distance=next;
    controls.minDistance=distance*.49;
    controls.maxDistance=distance*1.7;
    controls.update();
    render();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  renderer.shadowMap.needsUpdate=true;
  resize();
  function command(action:string){
    const pos=new T.Spherical().setFromVector3(camera.position);
    switch(action){
      case "ArrowLeft":pos.theta-=.22;break;
      case "ArrowRight":pos.theta+=.22;break;
      case "ArrowUp":pos.phi-=.16;break;
      case "ArrowDown":pos.phi+=.16;break;
      case "+":case "=":pos.radius*=.85;break;
      case "-":pos.radius/=.85;break;
      case "Home":pos.setFromVector3(home.clone().multiplyScalar(distance));break;
      default:return false;
    }
    camera.position.setFromSpherical(pos);
    controls.update();
    return true;
  }
  return {
    command,
    update(dark:boolean,lit:boolean,explode:boolean,removeGlass:boolean){
      model.finish(dark,lit);
      open=removeGlass;
      cancelAnimationFrame(frame);
      const from=expansion,target=Number(explode);
      const start=performance.now();
      const animate=from!==target&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
      function tick(){
        const t=animate?Math.min(1,(performance.now()-start)/420):1;
        expansion=from+(target-from)*t*t*(3-2*t);
        renderer.shadowMap.needsUpdate=true;
        model.root.scale.setScalar(1-.25*expansion);
        render();
        if(t<1)frame=requestAnimationFrame(tick);
      }
      tick();
    },
    dispose(){
      observer.disconnect();cancelAnimationFrame(frame);
      controls.removeEventListener("change",render);
      scene.children.forEach(obj=>{if(obj instanceof T.DirectionalLight)obj.dispose()});
      controls.dispose();model.dispose();renderer.dispose();
    }
  };
}

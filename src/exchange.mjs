import { decode, embed, limit } from "./exchange-png.mjs";
import { activeChart, commit, host, isReadOnly, isSelected, replaceSelectionState, revealLayer, selectedKeys, selectItem, viewLayers } from "./state.mjs";
import { canvas, context, showToast } from "./dom.mjs";
import { makeId, sanitizeChart } from "./model.mjs";
import { paintBrush } from "./brushes.mjs";
import { drawChart, fitData, resizeCanvas } from "./render.mjs";
import { eventPoint, screenToWorld } from "./viewport.mjs";
import { importChartText } from "./files.mjs";
import { setMode } from "./interaction.mjs";

const el = id => document.getElementById(id);
const selected = () => activeChart().strokes.filter(s => isSelected("stroke",s.id));
function group(split) {
  const parts = selected();
  if (!parts.length || parts.some(s => s.locked) || (!split && parts.length < 2)) return;
  const id = makeId("drawing"), name = parts.find(p => p.name)?.name || "Drawing";
  // A drawing is one row in the chart items list: hidden there only when all its strokes were.
  const unlisted = parts.every(p => p.unlisted);
  const chartHidden = parts.every(p => p.chartHidden);
  commit(() => {
    for (const part of parts) {
      if (split) { delete part.name; delete part.groupId; }
      else {
        part.groupId = id; part.name = name;
        if (!unlisted) delete part.unlisted;
        if (!chartHidden) delete part.chartHidden;
      }
    }
    replaceSelectionState("stroke",parts[0].id);
  });
}

function drawingSnapshot() {
  const strokes = selected().map(({lat,lon,points,pressures,brush,color,opacity,width,baseZoom},i) =>
    ({ id:"stroke-"+i, lat,lon,points,pressures,brush,color,opacity,width,baseZoom }));
  if (!strokes.length) throw Error("Select a drawing first.");
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
  for (const s of strokes) {
    const pad = s.width/s.baseZoom;
    for (let i=0; i<s.points.length; i+=2) {
      const x=s.lon+s.points[i], y=s.lat+s.points[i+1];
      l=Math.min(l,x-pad); r=Math.max(r,x+pad); b=Math.min(b,y-pad); t=Math.max(t,y+pad);
    }
  }
  const image = document.createElement("canvas");
  const z = 2048/Math.max(r-l,t-b);
  image.width = Math.ceil((r-l)*z)+16;
  image.height = Math.ceil((t-b)*z)+16;
  const ctx = image.getContext("2d");
  for (const s of strokes) {
    ctx.save();
    paintBrush(ctx,s,{x:8+(s.lon-l)*z,y:8+(t-s.lat)*z},z,s.width*z/s.baseZoom);
    ctx.restore();
    s.lon -= (l+r)/2; s.lat -= (t+b)/2;
  }
  const pixels = ctx.getImageData(0,0,image.width,image.height).data;
  let x0=image.width,x1=-1,y0=image.height,y1=-1;
  for (let i=0; i<pixels.length/4; i++) if (pixels[4*i+3]) {
    const x=i%image.width, y=Math.floor(i/image.width);
    x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
  }
  if (x1<0) throw Error("No visible strokes.");
  const crop=document.createElement("canvas");
  crop.width=x1-x0+17; crop.height=y1-y0+17;
  crop.getContext("2d").drawImage(image,8-x0,8-y0);
  return { image: crop.toDataURL(), data:{ strokes } };
}

function chartSnapshot() {
  const chart = activeChart();
  const { id, gameRef, recording, folderId, followLive, followStartOffset, ...data } = structuredClone(chart);
  data.layers = { ...viewLayers(chart) };
  const view = chart.view, keys = [...selectedKeys];
  try {
    selectedKeys.clear();
    fitData(true);
    const { width, height } = canvas.getBoundingClientRect();
    const scale = 3072/Math.max(width,height);
    canvas.width=Math.round(width*scale); canvas.height=Math.round(height*scale);
    context.setTransform(scale,0,0,scale,0,0);
    drawChart(true);
    return { image:canvas.toDataURL(), data };
  } finally {
    chart.view=view;
    for (const key of keys) selectedKeys.add(key);
    resizeCanvas();
  }
}

function validate(data, kind) {
  if (data.strokes.length>20000) throw Error("Too many strokes.");
  const chart = sanitizeChart(data);
  const ids = new Set();
  for (const key of ["features","measures","segments","route","savedRoutes","winds","searches","drPositions","notes","strokes","artwork","imageAssets","track","navigatorFixes","navigatorTrack","comparisons"]) {
    if ((data[key]?.length ?? 0) !== chart[key].length) throw Error("Incomplete chart data.");
    for (const item of data[key] ?? []) {
      if (!item.id && key === "track") continue;
      if (!item.id || ids.has(item.id)) throw Error("Missing or duplicate item ID.");
      ids.add(item.id);
    }
  }
  for (const [i,route] of (data.savedRoutes ?? []).entries()) {
    if (route.points?.length !== chart.savedRoutes[i].points.length) throw Error("Incomplete saved route.");
    for (const point of route.points) {
      if (!point.id || ids.has(point.id)) throw Error("Missing or duplicate waypoint.");
      ids.add(point.id);
    }
  }
  for (const s of data.searches ?? []) if (s.anchor && !ids.has(s.anchor.id)) throw Error("Missing search anchor.");
  let count=0;
  for (const s of data.strokes) {
    count += s.points.length;
    if (count>2000000 || !Number.isFinite(s.baseZoom) || s.baseZoom<1 || s.baseZoom>100000 ||
        !Number.isFinite(s.width) || s.width<1 || s.width>40 ||
        (s.pressures && s.pressures.length*2!==s.points.length)) throw Error("Invalid drawing.");
  }
  chart.gameRef=null; chart.recording=null;
  if (kind==="drawing" && !chart.strokes.length) throw Error("Empty drawing.");
  return chart;
}

function place(strokes, name) {
  const chart=activeChart();
  if (isReadOnly(chart)) throw Error("This chart is read-only.");
  setMode("select");
  selectItem(null,null);
  const controller=new AbortController();
  const options={ capture:true, signal:controller.signal };
  let scale=1, cursor=null;
  function cancel() { controller.abort(); drawChart(); }
  function preview() {
    drawChart();
    if (!cursor || chart!==activeChart()) return cancel();
    const z=chart.view.zoom*scale;
    for (const s of strokes) {
      context.save();
      paintBrush(context,s,{x:cursor.x+s.lon*z,y:cursor.y-s.lat*z},z,s.width*z/s.baseZoom);
      context.restore();
    }
  }
  canvas.addEventListener("pointermove", e => { e.stopImmediatePropagation(); cursor=eventPoint(e); preview(); },options);
  canvas.addEventListener("wheel", e => {
    e.preventDefault(); e.stopImmediatePropagation();
    cursor=eventPoint(e);
    scale=Math.max(.001,Math.min(1000,scale*(e.deltaY>0 ? 1/1.2 : 1.2)));
    preview();
  },{...options, passive:false});
  window.addEventListener("keydown", e => { if (e.key==="Escape") { e.stopImmediatePropagation(); cancel(); } },options);
  window.addEventListener("pointerdown", e => {
    if (e.target!==canvas || chart!==activeChart()) return cancel();
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.button!==0) return cancel();
    const {x,y}=eventPoint(e), at=screenToWorld(x,y), groupId=makeId("drawing");
    const parts=strokes.map(s => ({ ...s, groupId,name,locked:false,unlisted:false,chartHidden:false,id:makeId("stroke"),
      lon:at.lon+s.lon*scale,lat:at.lat+s.lat*scale,points:s.points.map(p=>p*scale),baseZoom:s.baseZoom/scale }));
    if (parts.some(s=>Math.abs(s.lat)>90 || Math.abs(s.lon)>180 || s.baseZoom<1 || s.baseZoom>100000 || s.points.some(p=>Math.abs(p)>720))) {
      showToast("Drawing outside chart or size limits.",true); return;
    }
    cancel();
    commit(() => {
      for (const part of parts) chart.strokes.push(part);
      revealLayer(chart,"stroke",parts[0]);
      replaceSelectionState("stroke",parts[0].id);
    });
  },options);
  showToast("Scroll to resize. Click to place. Escape cancels.");
}

function dialog(kind, image, name, saving, accept) {
  const box=el("exchange-dialog"), input=el("exchange-name"), editable=el("exchange-editable");
  el("exchange-title").textContent=(saving?"Export ":"Import ")+kind;
  el("exchange-preview").src=image;
  el("exchange-option").hidden=!saving;
  editable.checked=true;
  input.value=name; input.readOnly=!saving;
  el("exchange-hint").textContent=saving ? kind==="chart" ? "Editable charts include hidden items, notes and voyage data." : "Only selected strokes are included." :
    kind==="chart" ? "Opens as a new chart." : "Place this drawing on the current chart.";
  el("exchange-accept").textContent=saving?"Export":"Import";
  box.returnValue="";
  box.onclose=() => {
    box.onclose=null;
    el("exchange-preview").removeAttribute("src");
    if (box.returnValue==="accept") {
      try { accept(input.value.trim() || name,editable.checked); }
      catch (error) { showToast(error.message,true); }
    }
  };
  box.showModal();
}

function save(kind) {
  const drawing=kind==="drawing";
  const name=drawing ? selected()[0]?.name || "Drawing" : activeChart().name;
  const { image,data }=drawing ? drawingSnapshot() : chartSnapshot();
  dialog(kind,image,name,true,(name,editable)=>{
    let url=image;
    if (editable) {
      validate(data,kind);
      const png=Uint8Array.from(atob(image.split(",")[1]), c=>c.charCodeAt(0));
      const bytes=embed(png,{version:1,kind,name,data});
      const chunks=[];
      for (let i=0;i<bytes.length;i+=24576) chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
      url="data:image/png;base64,"+chunks.join("");
    }
    host.exportFile(name.replace(/[<>:"/\\|?*]/g,"-")+"."+kind+".png",url,"image/png");
  });
}

export function initExchange() {
  const picker=el("exchange-file");
  for (const kind of ["drawing","chart"]) {
    const key=kind==="drawing" ? kind : "chart-png";
    el("export-"+key).onclick=()=>{ try { save(kind); } catch (error) { showToast(error.message,true); } };
    el("import-"+key).onclick=()=>{ picker.dataset.kind=kind; picker.click(); };
  }
  picker.onchange=async()=>{
    const file=picker.files[0], kind=picker.dataset.kind;
    picker.value="";
    if (!file) return;
    try {
      if (file.size>limit) throw Error("File too large.");
      const payload=decode(new Uint8Array(await file.arrayBuffer()),kind);
      const chart=validate(payload.data,kind);
      const name=String(payload.name || kind).slice(0,100);
      const url=URL.createObjectURL(file);
      dialog(kind,url,name,false,()=>kind==="drawing" ? place(chart.strokes,name) : importChartText(JSON.stringify({...chart,name})));
      el("exchange-dialog").addEventListener("close",()=>URL.revokeObjectURL(url),{once:true});
    } catch(error) { showToast(error.message,true); }
  };
  el("group-drawing").onclick=()=>group(false);
  el("ungroup-drawing").onclick=()=>group(true);
}

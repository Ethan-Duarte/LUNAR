// Run the actual browser terrain stack on the retained, fixed comparison sites.
import {createRequire} from "node:module";
import {readFileSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {join} from "node:path";

const root = fileURLToPath(new URL("../../../frontend/", import.meta.url));
const require = createRequire(join(root, "package.json"));
const {createServer} = require("vite");
const dest = process.argv[2];
if (!dest) throw Error("Provide a scratch directory");
// Optional in-memory local terrain control. This uses the exact Float32 grid
// in PGDA projection. No reprojection, re-encoding or writes to app assets.
function nativeGrid() {
    const name = "LDEM_80S_20MPP_ADJ.TIF";
    const info = JSON.parse(readFileSync(join(dest, name + ".json"), "utf8"));
    const raw = readFileSync(join(dest, name + ".npy"));
    if (info.dtype !== "float32" || info.affine.slice(0,6).join() !== "20,0,-32000,0,-20,4000"
            || raw[6] !== 1 || !raw.toString("ascii",10,10+raw.readUInt16LE(8)).includes("'<f4'")) {
        throw Error("Unexpected adjusted grid or NPY format");
    }
    const values = raw.subarray(10+raw.readUInt16LE(8));
    if (values.length !== 1700*1500*4 ||
            createHash("sha256").update(values).digest("hex") !== info.nativeWindowDataSha256) {
        throw Error("Invalid adjusted grid");
    }
    return new Float32Array(Uint8Array.from(values).buffer);
}
const grid = process.argv.includes("--adjusted") ? nativeGrid() : null;
const baseline = JSON.parse(readFileSync(new URL("../../evidence/run44/polar-illumination.json", import.meta.url), "utf8"));
const server = await createServer({root, configFile: false, appType: "custom", logLevel: "error",
    server: {middlewareMode:true, hmr:false, watch:null}, optimizeDeps: {noDiscovery:true}});
try {
    const lib = name => server.ssrLoadModule("/src/lib/" + name + ".ts");
    const data = await lib("testData");
    const {sourceHeight, patchesCovering} = await lib("terrain");
    const {computeHorizon,discVisibleFraction} = await lib("horizon");
    const {upVector,spProject,spUnproject} = await lib("geo");
    const {skyAt} = await lib("ephem");
    const index = data.readPatchIndex(), polar = data.readPolarTerrain(), global = data.readCurrentGlobalDem();
    const raw = readFileSync(join(dest,"ephem.bin"));
    if(createHash("sha256").update(raw).digest("hex") !== baseline.ephemSha256) throw Error("Unexpected sky table");
    const ephem = {t0Ms:Date.parse(baseline.startUtc),stepS:3600,count:baseline.hours+1,
        kernels:Object.keys(baseline.kernelSha256),data:new Float32Array(Uint8Array.from(raw).buffer)};
    function stats(horizon, ground) {
        let sum=0, any=0, dark=0, max=0;
        for(let i=0;i<baseline.hours;i++) {
            const sun = skyAt(ephem,ephem.t0Ms+i*3600000,horizon.lat,horizon.lon,ground+horizon.observerHeightM).sun;
            const f = discVisibleFraction(horizon,sun.az,sun.el,sun.radius);
            if (!Number.isFinite(f) || f<0 || f>1) throw Error("Invalid solar fraction");
            sum+=f;
            if (f>0) { any++; dark=0; }
            else { max=Math.max(max,++dark); }
        }
        return [100*sum/baseline.hours,100*any/baseline.hours,max];
    }
    const rows = baseline.rows.slice(0, 2).map(({name,lat,lon,contactSamples,groundM}) => {
        const patches = patchesCovering(index,lat,lon).map(p => data.readPatch(index,p.id));
        const source = {terrains:[...patches,polar],global};
        const ground = sourceHeight(source,...upVector(lat,lon));
        const horizon = computeHorizon(source,lat,lon,baseline.options);
        const knots = contactSamples.flatMap(c => c.knots);
        const changed = knots.filter(k => horizon.elevDeg[k.azDeg / horizon.azStepDeg] !== k.horizonDeg);
        if (Math.abs(ground - groundM) > 1e-6 || changed.length) throw Error("Baseline mismatch at " + name);
        const row = {name,lat,lon,groundM:ground,stats:stats(horizon,ground),azStepDeg:horizon.azStepDeg,patches:patches.map(p=>p.id),
            horizonDeg:[...horizon.elevDeg],distanceKm:[...horizon.distKm]};
        if (grid) {
            const [x,y] = spProject(lat,lon,polar.radiusM);
            const pixel=20, size=512;
            const col = Math.round((x+32000)/pixel)-size/2;
            const top = Math.round((4000-y)/pixel)-size/2;
            if(col<0 || col+size>1700 || top<0 || top+size>1500) throw Error("Window too small");
            const h = new Float32Array(size*size);
            for(let j=0;j<size;j++) {
                const pos = (j+top)*1700+col;
                h.set(grid.subarray(pos,pos+size),j*size);
            }
            const xMin = col*pixel-32000, yMax = 4000-top*pixel;
            const level = {pixel,size,xMin,xMax:xMin+size*pixel,yMax,yMin:yMax-size*pixel};
            const patch = {radiusM:polar.radiusM,frame:polar.frame,levels:[{...level,h}]};
            const local = {terrains:[patch,...source.terrains],global};
            const fine = computeHorizon(local,lat,lon,baseline.options);
            const patchedGround = sourceHeight(local,...upVector(lat,lon));
            row.nativePatch = {level,groundM:patchedGround,stats:stats(fine,patchedGround),
                horizonDeg:[...fine.elevDeg],distanceKm:[...fine.distKm]};
            // All four one-pixel neighbours. Fixed footprint, no best-point selection.
            row.neighbours = [[-20,0],[20,0],[0,-20],[0,20]].map(([dx,dy]) => {
                const p = spUnproject(x+dx,y+dy,polar.radiusM);
                const groundM = sourceHeight(local,...upVector(p.lat,p.lon));
                const horizon = computeHorizon(local,p.lat,p.lon,baseline.options);
                return {dx,dy,lat:p.lat,lon:p.lon,groundM,stats:stats(horizon,groundM)};
            });
        }
        return row;
    });
    writeFileSync(join(dest,"browser.json"), JSON.stringify(rows) + "\n");
    console.log("Browser horizon contact knots and observer ground match Run 44 at C1, C2.");
} finally {
    await server.close();
}

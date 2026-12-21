// From frontend, run "node ../development/run50/schedule/example.mjs" after installing frontend dependencies.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const fromFrontend = createRequire(resolve('package.json'));
const {createServer} = await import(pathToFileURL(fromFrontend.resolve('vite')).href);
const server = await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},logLevel:'error',appType:'custom'});
try {
  const {previewTask,findNextStart} = await server.ssrLoadModule('/src/lunar/poweredTask.ts');
  const filename = '../development/evidence/run14/alternate-window/report-5min.json';
  const raw = readFileSync(filename);
  const report = JSON.parse(raw);
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const before = hash(JSON.stringify(report));
  const utc = i=>i===null ? null : new Date(report.start+i*report.timeGrid.stepMs).toISOString();
  function summarize(p) {
    if(p.status !== 'computed') throw Error(p.reason);
    return {
      startIndex:p.startIndex, startUTC:utc(p.startIndex), exclusiveEndUTC:utc(p.end),
      batteryAtCompletionKWh:p.trial.socKWh[p.end], minimumFromStartKWh:Math.min(...p.trial.socKWh.slice(p.startIndex)),
      firstAdditionalBelowReserveUTC:utc(p.firstNewBreach), addedUnmetKWh:p.addedUnmetKWh,
      solarReturnAfterNextGapUTC:utc(p.recoveryIndex), finalKWh:p.trial.finalKWh,
      baselineFailures:p.baselineFailures.length, earth:p.earth, dsn:p.dsn,
      exactBaselineReplay: JSON.stringify(p.baseline.socKWh)===JSON.stringify(report.result.power.socKWh) &&
        JSON.stringify(p.baseline.unmetKW)===JSON.stringify(report.result.power.unmetKW),
    };
  }
  const task = {startIndex:2000,durationMinutes:60,extraW:300};
  const withEarth = findNextStart(report,{...task,requireEarth:true});
  const original = previewTask(report,task), later = findNextStart(report,task);
  console.log(JSON.stringify({
    filename, sha256:hash(raw), task, original:summarize(original),
    next:later.status==='found' ? summarize(later.preview) : later,
    nextWithEarth:withEarth.status==="found" ? summarize(withEarth.preview) : withEarth,
    reportUnchanged:before===hash(JSON.stringify(report)),
  },null,2));
} finally { await server.close(); }

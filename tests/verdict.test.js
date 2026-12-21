import test from 'node:test';
import assert from 'node:assert/strict';
import {demoCollection} from '../src/science.js';
import {projectVerdict} from '../src/verdict.js';
import {GAIA_CATALOGUE} from '../src/catalog-demo.js';

test('verdict summary puts the candidate count and class in one cell',()=>{
 const demos=demoCollection();
 const labels=['1 PMS','1 EB','1 EB–PMS'];
 demos.forEach((dataset,index)=>{
  const summary=projectVerdict([dataset],dataset);
  assert.equal(summary.label,labels[index]);
  assert.equal(summary.status,'Illustrative candidate');
  assert.equal(summary.samples,dataset.points.length);
  assert.equal(summary.observations,dataset.points.filter(p=>p.quality===0).length);
  assert.equal(summary.qualityFlags,summary.samples-summary.observations);
 });
});

test('uploaded and empty projects never inherit demonstration verdicts',()=>{
 const demo=demoCollection()[0];
 const upload={...demo,id:'uploaded',demo:false,demoType:'EB'};
 const uploaded=projectVerdict([upload],upload);
 assert.equal(uploaded.label,'Not classified');
 assert.equal(uploaded.status,'Classifier not run');
 const empty=projectVerdict([],null);
 assert.equal(empty.label,'Awaiting data');
 assert.equal(empty.samples,0);
 assert.equal(empty.qualityFlags,null);
});

test('Gaia catalog counts stay distinct from light-curve measurements',()=>{
 const summary=projectVerdict([],null,GAIA_CATALOGUE);
 assert.equal(summary.label,'21,375 PMS');
 assert.match(summary.status,/127 EB–PMS candidates/);
 assert.equal(summary.samples,1291929);
 assert.equal(summary.observations,null);
 assert.equal(summary.qualityFlags,null);
});

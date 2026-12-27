import test from 'node:test';
import assert from 'node:assert/strict';
import {lower} from '../src/farmhouse-render.js';

test('lower keeps acronyms and brand names, and lower-cases ordinary words',()=>{
  for(const same of ['IT Help Desk','SaaS License Management','VoIP Phones','FinOps','Microsoft 365','AI Consulting','DevOps','ITSM'])assert.equal(lower(same),same);
  assert.equal(lower('Managed IT'),'managed IT');
  assert.equal(lower('Cloud Spend Optimisation'),'cloud Spend Optimisation');
  assert.equal(lower('Co-Managed IT'),'co-managed IT');
  assert.equal(lower(''),'');
});

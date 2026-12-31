import test from 'node:test'
import assert from 'node:assert/strict'
import {checkServiceGrants,controller,worker} from '../fly/owner.mjs'

test('only the named judge service accepts a single inbound grant from this demo',()=>{
  const empty={source:[],target:[]}
  for(const name of [controller,worker])checkServiceGrants(name,empty)
  const link={id:'patchmas-demo-to-judge',service_name:'judge',
    source:{labels_all:['sprite.cluster:default','sprite.sprite:patchmas-demo']},
    target:{labels_all:['sprite.cluster:default','sprite.sprite:patchmas-rudy']}}
  const check=grant=>checkServiceGrants(controller,{source:[],target:[grant]})
  check(link)
  for(const edit of [{service_name:'rudy'},{id:'other'},{source:{labels_all:['sprite_public_internet']}},
    {target:{labels_all:['sprite.cluster:default']}},{source:{labels_all:[]}}]){
    assert.throws(()=>check({...link,...edit}))
  }
  assert.throws(()=>checkServiceGrants(worker,{source:[],target:[link]}))
  assert.throws(()=>checkServiceGrants(controller,{source:[link],target:[link]}))
  assert.throws(()=>checkServiceGrants(controller,{source:[],target:[link,link]}))
})

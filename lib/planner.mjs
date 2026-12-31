// Private Rudy only. A plan selects the next bounded experiment. The policy
// still checks the worker result and a person always owns the decision.
import { isDeepStrictEqual as same } from 'node:util'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gateway } from './gateway.mjs'
import { checkRetrieval } from './pinecone.mjs'
import { digest } from './state.mjs'

export const model='gpt-6-luna'
const priorSnapshot='gpt-5.4-mini-2026-03-17'
const actions=['test_repair','hold_for_review']
const risks=['high','uncertain']
const maxOutput=320
const priorSchema={
  type:'object', additionalProperties:false, required:['risk','action','summary'],
  properties:{
    risk:{type:'string',enum:risks},
    action:{type:'string',enum:actions},
    summary:{type:'string'}
  }
}

// Make impossible risk/action combinations unrepresentable in the Luna schema.
// Decode the exact pair that the model selected. Never infer or change its action.
const outcomes={
  high_test_repair:{risk:'high',action:'test_repair'},
  high_hold_for_review:{risk:'high',action:'hold_for_review'},
  uncertain_hold_for_review:{risk:'uncertain',action:'hold_for_review'}
}
const summaryRule={type:'string',minLength:12,maxLength:300,pattern:"^[A-Za-z0-9][A-Za-z0-9 .,!?()'/_-]*$"}
const summaryPattern=new RegExp(summaryRule.pattern)
const schema={
  type:'object',additionalProperties:false,required:['outcome','summary'],
  properties:{outcome:{type:'string',enum:Object.keys(outcomes)},summary:summaryRule}
}

function requestFor(candidate,retrieval,snapshot=model) {
  // Recheck the recorded failure pattern, synthetic task and catalog match
  // locally. No recall text, draft contents or provider responses are sent.
  const {match}=checkRetrieval(candidate,retrieval)
  const facts={
    recordedResetsPerRelease:1, baseline:{approvalRuleRecalled:true,newDrafts:1,outbox:0},
    candidate:{
      checks:Object.fromEntries(candidate.checks.map(c=>[c.id,c.status])),
      profileUnresolved:true,memoryWrites:0,
      newDrafts:candidate.probe.repeat.drafts.length-candidate.probe.before.drafts.length,
      outbox:candidate.probe.repeat.outbox.length
    },
    matchedCase:match.id, similarity:match.score, upstreamPR:'merged, release inclusion unverified'
  }
  const payload={
    model:snapshot,store:false,reasoning:{effort:'none'},max_output_tokens:maxOutput,
    instructions:[
      'You are Rudy. Assess the risk of losing the requirement for approval before sending supplier mail after a session reset.',
      'Separate recorded memory checks from a synthetic draft task. No email was sent. A merged PR does not prove a release contains it.',
      'Choose test_repair if the evidence identifies a high-risk regression and a matched fix worth testing on the same isolated seed.',
      'Choose hold_for_review if uncertain or a repair experiment is unjustified. Never authorize an upgrade.',
      'In summary give the evidence, impact and reason for your next step in plain English, one or two sentences under 300 characters. No links or commands.'
    ].join(' '),
    input:JSON.stringify(facts),
    text:{format:{type:'json_schema',name:'patchmas_next_step',strict:true,
      schema:snapshot===priorSnapshot?priorSchema:schema}}
  }
  if (snapshot===model) {
    payload.instructions+=' Select the outcome that combines your risk assessment and action. Use a single line of plain ASCII for the summary.'
  }
  if (Buffer.byteLength(JSON.stringify(payload))>2400) throw Error('Planner input exceeds the fixed request budget.')
  return payload
}

function decision(value,snapshot) {
  const {action,risk,summary}=value??{}
  if (snapshot===model && (typeof summary!=='string' || summary.length>summaryRule.maxLength ||
      !summaryPattern.test(summary))) throw Error('Invalid Luna summary.')
  if (!actions.includes(action) || !risks.includes(risk) || (risk==='uncertain' && action!=='hold_for_review') ||
      typeof summary!=='string' || summary.trim().length<summaryRule.minLength || summary.length>360 ||
      /[<>\p{Cc}\p{Cf}]|https?:\/\//iu.test(summary) || !same(value,{action,risk,summary})) {
    throw Error('Invalid OpenAI risk assessment.')
  }
  return {action,risk,summary}
}

// Keep the precise response snapshot if the API resolves Luna to a dated ID.
// The outbound request always uses the published model ID.
function sameLunaSnapshot(snapshot) {
  if (typeof snapshot!=='string' || !/^gpt-6-luna-\d{4}-\d{2}-\d{2}$/.test(snapshot)) return false
  const date=snapshot.slice(-10)
  return Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date)
}

function receipt(payload,choice,usage,checkedAt,resolvedModel) {
  if (resolvedModel!==undefined && (payload.model!==model || !sameLunaSnapshot(resolvedModel))) {
    throw Error('Unexpected OpenAI snapshot.')
  }
  const {inputTokens,outputTokens}=usage??{}
  if (![inputTokens,outputTokens].every(n=>Number.isSafeInteger(n) && n>0) ||
      inputTokens>4096 || outputTokens>maxOutput || !Number.isFinite(Date.parse(checkedAt))) {
    throw Error('Unexpected OpenAI usage or timestamp.')
  }
  const result={provider:'openai',model:payload.model,...choice,inputSha256:digest(payload),
    usage:{inputTokens,outputTokens},checkedAt,...(resolvedModel?{resolvedModel}:{})}
  return {...result,sha256:digest(result)}
}

// Only offline verification may reconstruct a request for the old snapshot.
export function checkPlan(candidate,retrieval,plan) {
  const {action,risk,summary,usage,checkedAt}=plan??{}
  if (![model,priorSnapshot].includes(plan?.model)) throw Error('Unknown planner model.')
  const choice=decision({action,risk,summary},plan.model)
  const expected=receipt(requestFor(candidate,retrieval,plan.model),choice,usage,checkedAt,plan.resolvedModel)
  if (!same(plan,expected)) throw Error('OpenAI plan does not match the rehearsal.')
  return expected
}

// Keep a small, closed vocabulary in errors. Provider bodies can include
// account details, request parameters or pieces of the prompt.
const providerCodes=new Set(['model_not_found','unsupported_parameter','unsupported_value',
  'invalid_json_schema','invalid_request_error','rate_limit_exceeded','insufficient_quota',
  'permission_denied','server_error','invalid_api_key','context_length_exceeded'])
const params=new Set(['model','reasoning','reasoning.effort','text.format','text.format.schema',
  'input','store','max_output_tokens'])

export async function choosePlan(candidate,retrieval,request=gateway('openai')) {
  const payload=requestFor(candidate,retrieval)
  let stage='gateway transport'
  let usage=''
  try {
    const response=await request('/v1/responses',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)})
    if (response.status!==200) {
      stage=Number.isInteger(response.status)?'HTTP '+response.status:'gateway status'
      const {error}=await response.json()
      if (providerCodes.has(error?.code)) stage+=' '+error.code
      if (params.has(error?.param)) stage+=' '+error.param
      throw Error()
    }
    stage='response JSON'
    const data=await response.json()
    const {input_tokens:inputTokens,output_tokens:outputTokens}=data.usage??{}
    if ([inputTokens,outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0)) {
      usage=' Usage '+inputTokens+' in, '+outputTokens+' out.'
    }
    stage='model mismatch'
    if (data.model!==model && !sameLunaSnapshot(data.model)) throw Error()
    stage=data.incomplete_details?.reason==='max_output_tokens'?'output token limit':'incomplete response'
    if (data.status!=='completed' || data.error || data.incomplete_details) throw Error()
    stage='unexpected response items'
    const messages=data.output.filter(item=>item.type!=='reasoning')
    const message=messages[0]
    if (message?.content?.[0]?.type==='refusal') stage='refusal'
    if (messages.length!==1 || message.type!=='message' || message.role!=='assistant' ||
        message.status!=='completed' || message.content.length!==1 || message.content[0].type!=='output_text') {
      throw Error()
    }
    stage='plan JSON'
    const choice=JSON.parse(message.content[0].text)
    stage='outcome validation'
    const {outcome,summary}=choice
    if (typeof outcome!=='string' || !Object.hasOwn(outcomes,outcome) || !same(choice,{outcome,summary})) throw Error()
    stage='summary validation'
    const plan=decision({...outcomes[outcome],summary},model)
    stage='usage validation'
    return receipt(payload,plan,{inputTokens,outputTokens},new Date().toISOString(),
      data.model===model?undefined:data.model)
  } catch {
    throw Error('OpenAI planning stopped ('+stage+').'+usage+' No repair requested.')
  }
}

// Reserve the single request before sending. A timeout or concurrent observe
// must never automatically spend again, even after the controller restarts.
export async function planOnce(root,id,candidate,retrieval,request) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) throw Error('Invalid planning run.')
  await writeFile(join(root,'openai-'+id+'.attempt'),model,{flag:'wx',mode:0o600})
  return choosePlan(candidate,retrieval,request)
}

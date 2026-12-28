import { isDeepStrictEqual } from 'node:util';
import { assertFixture } from './state.mjs';

export const API_VERSION = '2026-12-01';
export const FILE = '/home/sprite/lab-state.json';
const BASE = 'https://api.sprites.dev/v1/sprites';
const DENY = { rules: [{ domain: '*', action: 'deny' }] };
const LIMIT = 1024 * 1024;

function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

function resource(name) {
  check(typeof name === 'string' && /^acl-[a-f0-9]{10}-(seed|a|b)$/.test(name), 'Invalid lab name');
  return '/' + name;
}

const empty = list => Array.isArray(list) && list.length === 0;

// Keep only public event names in diagnostics. Never log raw control messages,
// file contents, authorization, or the VM metadata returned on restore.
const eventTypes = new Set(['info', 'complete', 'checkpoint', 'sprite_status', 'image_status',
  'sprite_suspended', 'sprite_stopped', 'restore', 'exec', 'exec_status', 'stdout', 'stderr', 'error']);
function streamSummary(events) {
  return events.slice(-8).map(e => eventTypes.has(e?.type) ? e.type : 'unknown').join(', ');
}

function noServices(services) {
  if (isDeepStrictEqual(services, {})) return true;
  // Sprites 2 can report the default private HTTP URL even with no process.
  const http = services?.http;
  return http && Object.keys(services).length === 1 && http.process == null &&
    http.endpoint?.port === 8080 && http.endpoint.protocol === 'http' &&
    http.exposure === 'authenticated' && empty(http.grants);
}

// The caller supplies a fetch-compatible transport, including any authorization.
export class Sprites {
  #fetch;
  #org;
  #created = new Map();
  #snapshots = new Map();

  constructor({ fetch, organization }) {
    check(typeof fetch === 'function', 'A transport is required');
    check(typeof organization === 'string' && organization.trim(), 'An organization is required');
    this.#fetch = fetch;
    this.#org = organization;
  }

  async #request(path, method = 'GET', body, terminal) {
    const headers = { 'Sprites-Api-Version': API_VERSION };
    if (body !== undefined) {
      const binary = Buffer.isBuffer(body);
      headers['Content-Type'] = binary ? 'application/octet-stream' : 'application/json';
      if (!binary) body = JSON.stringify(body);
    }
    const res = await this.#fetch(BASE + path, { method, headers, body, redirect: 'error' });
    const expected = method === 'DELETE' ? 204 : path === '' ? 201 : 200;
    check(res.status === expected, `${method} ${path} returned HTTP ${res.status}`);
    if (expected === 204) return;
    const raw = await res.text();
    if (!terminal) return JSON.parse(raw);
    // A 200 response can still contain a failure or an unfinished operation.
    let events;
    try {
      events = raw.trim().split(/\r?\n/).map(line => JSON.parse(line));
    } catch {
      throw new Error(`Invalid ${terminal} event encoding`);
    }
    const summary = streamSummary(events);
    check(events.every(e => typeof e?.type === 'string' && !e.error && !e.code &&
      !/error|fail|denied|refused/i.test(e.type)), `Failed or incomplete ${terminal} stream (${summary})`);
    // Checkpoint progress is not a receipt. Confirm the newly listed ID and
    // its metadata independently after reaching EOF, including on 'complete'.
    if (terminal === 'checkpoint') {
      check(events.every(e => ['info','complete','checkpoint','sprite_status','image_status',
        'sprite_suspended'].includes(e.type)), `Unexpected checkpoint event (${summary})`);
      const final = events.at(-1);
      check(final.type === 'complete' ||
        (final.type === 'info' && events.some(e=>e.type==='info' && e.data?.trim() === 'ID: v1')) ||
        final.type === 'checkpoint',
        `Missing checkpoint completion (${summary})`);
      for (const event of events) {
        const reported = [event.data?.match?.(/^\s*ID:\s*(\S+)/)?.[1], event.id,
          event.checkpoint?.id, event.checkpoint_id];
        check(reported.every(id=>id===undefined || id==='v1'), 'Conflicting checkpoint receipt');
      }
    } else check(events.at(-1).type === terminal, `Failed or incomplete ${terminal} stream (${summary})`);
    return events.at(-1);
  }

  async #identity(name) {
    const path = resource(name);
    const id = this.#created.get(name);
    check(id, 'Unowned Sprite');
    const s = await this.#request(path);
    check(s.id === id && s.name === name && s.organization === this.#org &&
      s.backend === 'sprites_2', 'Sprite identity mismatch');
    return s;
  }

  async #guard(name, fresh = false) {
    const s = await this.#identity(name);
    check(fresh ? s.status === 'cold' : ['running', 'warm', 'cold', 'suspended'].includes(s.status),
      'Unexpected Sprite status');
    check(s.config?.ephemeral_disk !== true, 'Expected a persistent disk');
    check(empty(s.labels) && noServices(s.services), 'Unexpected Sprite labels or services');
    const url = s.url_settings;
    check(url?.auth === 'sprite' && (url.private_access ?? 'admins') === 'admins' &&
      Object.values(url.services ?? {}).every(v => v.auth === 'sprite'), 'Unsafe Sprite URL');
    const [policy, jobs, grants] = await Promise.all(
      ['/policy/network', '/automations', '/service-grants'].map(p => this.#request(resource(name) + p))
    );
    check(isDeepStrictEqual(policy, DENY), 'Expected deny-all egress');
    check(empty(jobs.data), 'Unexpected automations');
    check(empty(grants.data?.source) && empty(grants.data?.target), 'Unexpected service grants');
    return s;
  }

  #remember(name, receipt) {
    check(receipt?.name === name && typeof receipt.id === 'string' && receipt.id &&
      (receipt.organization === undefined || receipt.organization === this.#org) &&
      ![...this.#created.values()].includes(receipt.id), 'Invalid creation receipt');
    this.#created.set(name, receipt.id);
  }

  async create(name) {
    const path = resource(name);
    check(name.endsWith('-seed') && this.#created.size===0, 'Only one fresh seed per run');
    const s = await this.#request('', 'POST', {
      name, start: false, labels: [], url_settings: { auth: 'sprite', private_access: 'admins' },
      config: { max_cpus: 1, max_ram_gb: 2, auto_idle: 'warm', idle_timeout_ms: 30000 }
    });
    check(s.organization === this.#org && s.backend === 'sprites_2', 'Unexpected organization or backend');
    this.#remember(name, s);
    check(s.status === 'cold', 'Template did not start cold');
    await this.#request(path + '/policy/network', 'POST', DENY);
    return this.#guard(name, true);
  }

  async write(name, object) {
    const fixture = structuredClone(object);
    assertFixture(fixture);
    const bytes = Buffer.from(JSON.stringify(fixture));
    check(bytes.length <= LIMIT, 'State exceeds read limit');
    await this.#guard(name);
    const path = resource(name) + '/fs/write?path=' + encodeURIComponent(FILE) + '&mode=0644';
    const saved = await this.#request(path, 'PUT', bytes);
    check(saved.path === FILE && saved.size === bytes.length && saved.mode === '0644', 'Invalid write receipt');
    return saved;
  }

  async read(name) {
    await this.#guard(name);
    const e = await this.#request(resource(name) + '/exec', 'POST', {
      argv: ['/bin/cat', '--', FILE], stream: false, output_encoding: 'base64',
      max_output_bytes: LIMIT, timeout_ms: 30000
    }, 'exec');
    check(e.exit_status === 0 && !e.lossy && !e.truncated && e.encoding === 'base64' &&
      typeof e.stdout === 'string', 'Failed or incomplete state read');
    const bytes = Buffer.from(e.stdout, 'base64');
    check(bytes.length <= LIMIT && bytes.toString('base64') === e.stdout, 'Invalid encoded state');
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    assertFixture(value);
    check(bytes.equals(Buffer.from(JSON.stringify(value))), 'State bytes changed');
    return value;
  }

  async checkpoint(name, id) {
    check(id === 'v1' && resource(name).endsWith('-seed'), 'Invalid checkpoint ID');
    await this.#guard(name);
    const path = resource(name);
    check(empty(await this.#request(path + '/checkpoints')), 'Expected a fresh checkpoint list');
    await this.#request(path + '/checkpoint', 'POST', { id }, 'checkpoint');
    const listed = await this.#request(path + '/checkpoints');
    check(Array.isArray(listed) && listed.length === 1 && listed[0].id === id,
      'Checkpoint not confirmed in list');
    const saved = await this.#request(path + '/checkpoints/v1');
    check(saved.id === id && typeof saved.create_time === 'string' &&
      Number.isFinite(Date.parse(saved.create_time)) && saved.create_time === listed[0].create_time,
      'Checkpoint metadata mismatch');
    this.#snapshots.set(name, saved.create_time);
    return saved;
  }

  async coldStop(name) {
    await this.#guard(name);
    const end = await this.#request(resource(name) + '/stop', 'POST', { cold: true }, 'sprite_stopped');
    check(!end.name || end.name === name, 'Unexpected stop target');
    const s = await this.#identity(name);
    check(s.status === 'cold', 'Cold stop unconfirmed');
    return s.status;
  }

  async #snapshot(name, id) {
    check(this.#snapshots.has(name) && id === 'v1', 'Unowned checkpoint');
    await this.#guard(name);
    const path = resource(name);
    const saved = await this.#request(path + '/checkpoints/v1');
    check(saved.id === id && saved.create_time === this.#snapshots.get(name),
      'Checkpoint identity changed');
    return path;
  }

  async restore(name, id) {
    const path = await this.#snapshot(name, id);
    await this.#request(path + '/restore', 'POST', { id }, 'restore');
  }

  async removeCheckpoint(name, id) {
    const path = await this.#snapshot(name, id);
    await this.#request(path + '/checkpoints/v1', 'DELETE');
    this.#snapshots.delete(name);
    check(empty(await this.#request(path + '/checkpoints')), 'Expected no checkpoints left');
  }

  async fork(name, id, child) {
    resource(child);
    check(id === 'v1' && resource(name).endsWith('-seed') &&
      child.replace(/-[ab]$/, '-seed') === name && !this.#created.has(child), 'Invalid fork target');
    await this.#guard(name);
    const end = await this.#request(resource(name) + '/fork', 'POST',
      { id, new_sprite_name: child }, 'fork');
    check(!end.sprite_name || end.sprite_name === child, 'Fork name mismatch');
    this.#remember(child, end.sprite);
    return this.#guard(child, true);
  }

  async cleanup() {
    const deleted = [];
    const errors = [];
    for (const name of [...this.#created.keys()].reverse()) {
      try {
        await this.#identity(name);
        await this.#request(resource(name), 'DELETE');
        this.#created.delete(name);
        this.#snapshots.delete(name);
        deleted.push(name);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Some lab Sprites could not be safely deleted');
    return deleted;
  }
}

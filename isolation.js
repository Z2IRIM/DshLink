/**
 * Workspace-level isolation helpers for DshLink.
 *
 * The plugin supports three deployment modes:
 *   shared  - legacy single DSH Host (all users share one process)
 *   gateway - authentication/administration live here; data API requests are
 *             proxied to a per-user DSH runtime
 *   runtime - this plugin is loaded inside a per-user DSH runtime; it trusts
 *             only the gateway token and restricts workspaces to allowedRoot
 *
 * This module keeps the mode-independent pieces small and testable: config
 * normalization, token comparison, path containment, and the persistent
 * workspace/assignment/runtime registry used by gateway mode.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

export const ISOLATION_MODES = ['shared', 'gateway', 'runtime']
export const WORKSPACE_ROLES = ['viewer', 'editor']
export const SANDBOX_NETWORKS = ['disabled', 'model-only', 'unrestricted']
const MIN_RUNTIME_TOKEN_LENGTH = 24

export function normalizeWorkspaceSandbox(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const enabled = source.enabled === undefined ? true : source.enabled
  const readOnly = source.readOnly === undefined ? false : source.readOnly
  const network = source.network === undefined ? 'model-only' : source.network
  if (typeof enabled !== 'boolean') throw new Error('sandbox.enabled must be a boolean')
  if (typeof readOnly !== 'boolean') throw new Error('sandbox.readOnly must be a boolean')
  if (!SANDBOX_NETWORKS.includes(network)) {
    throw new Error(`sandbox.network must be one of ${SANDBOX_NETWORKS.join(', ')}`)
  }
  return { enabled, readOnly, network }
}

export function pathWithinDirectory(parent, child) {
  const relative = path.relative(parent, child)
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
}

export function createWorkspaceId() {
  return `w_${randomUUID().replaceAll('-', '').slice(0, 12)}`
}

export function createRuntimeToken() {
  return randomBytes(32).toString('base64url')
}

export function tokenMatches(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || provided.length === 0 || expected.length === 0) return false
  const left = Buffer.from(provided)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

export function normalizeIsolationConfig(raw) {
  if (raw === undefined || raw === null) return { mode: 'shared' }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('lan-remote: config.isolation must be an object')
  }
  const mode = raw.mode ?? 'shared'
  if (!ISOLATION_MODES.includes(mode)) {
    throw new Error(`lan-remote: config.isolation.mode must be one of ${ISOLATION_MODES.join(', ')}`)
  }
  if (mode === 'shared') return { mode }

  if (mode === 'gateway') {
    let managedRoot = null
    if (raw.managedRoot !== undefined && raw.managedRoot !== null) {
      if (typeof raw.managedRoot !== 'string' || raw.managedRoot.trim() === '' || !path.isAbsolute(raw.managedRoot)) {
        throw new Error('lan-remote: config.isolation.managedRoot must be an absolute path')
      }
      managedRoot = path.resolve(raw.managedRoot.trim())
    }
    return { mode, managedRoot }
  }

  if (typeof raw.runtimeToken !== 'string' || raw.runtimeToken.length < MIN_RUNTIME_TOKEN_LENGTH) {
    throw new Error(`lan-remote: config.isolation.runtimeToken must be at least ${MIN_RUNTIME_TOKEN_LENGTH} characters`)
  }
  if (typeof raw.allowedRoot !== 'string' || raw.allowedRoot.trim() === '' || !path.isAbsolute(raw.allowedRoot)) {
    throw new Error('lan-remote: config.isolation.allowedRoot must be an absolute path')
  }
  return {
    mode,
    runtimeToken: raw.runtimeToken,
    allowedRoot: path.resolve(raw.allowedRoot.trim()),
    readOnly: raw.readOnly === true,
  }
}

function emptyState() {
  return {
    version: 1,
    workspaces: [],
    assignments: [],
    runtimes: [],
    revisions: {},
  }
}

function normalizeState(value) {
  const state = emptyState()
  if (!value || typeof value !== 'object') return state
  if (Array.isArray(value.workspaces)) {
    state.workspaces = value.workspaces
      .filter((item) => item && typeof item.id === 'string' && typeof item.path === 'string')
      .map((item) => ({
        id: item.id,
        name: typeof item.name === 'string' && item.name !== '' ? item.name : path.basename(item.path),
        path: item.path,
        sandbox: (() => {
          try { return normalizeWorkspaceSandbox(item.sandbox) } catch { return normalizeWorkspaceSandbox(undefined) }
        })(),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      }))
  }
  if (Array.isArray(value.assignments)) {
    state.assignments = value.assignments
      .filter((item) => item && typeof item.userId === 'string'
        && typeof item.workspaceId === 'string' && WORKSPACE_ROLES.includes(item.role))
      .map((item) => ({ userId: item.userId, workspaceId: item.workspaceId, role: item.role }))
  }
  if (Array.isArray(value.runtimes)) {
    state.runtimes = value.runtimes
      .filter((item) => item && typeof item.userId === 'string' && typeof item.url === 'string'
        && typeof item.token === 'string')
      .map((item) => ({
        userId: item.userId,
        url: item.url,
        token: item.token,
        revision: Number.isInteger(item.revision) ? item.revision : 0,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : 0,
      }))
  }
  if (value.revisions && typeof value.revisions === 'object') {
    for (const [userId, revision] of Object.entries(value.revisions)) {
      if (typeof userId === 'string' && Number.isInteger(revision) && revision >= 0) state.revisions[userId] = revision
    }
  }
  return state
}

async function writeAtomicJson(file, value) {
  const temporary = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  await fsp.writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 })
  await fsp.rename(temporary, file)
}

export async function createIsolationStore({ file, managedRoot, logger }) {
  let state = emptyState()
  try {
    state = normalizeState(JSON.parse(await fsp.readFile(file, 'utf8')))
  } catch (error) {
    if (error?.code !== 'ENOENT') throw new Error(`lan-remote: read isolation state ${file}: ${error?.message ?? error}`)
  }
  let persistChain = Promise.resolve()

  function persist() {
    const snapshot = JSON.parse(JSON.stringify(state))
    persistChain = persistChain
      .then(() => writeAtomicJson(file, snapshot))
      .catch((error) => {
        if (logger?.warn) logger.warn(`lan-remote: persist isolation state failed: ${error?.message ?? error}`)
      })
    return persistChain
  }

  function workspaceById(workspaceId) {
    return state.workspaces.find((item) => item.id === workspaceId)
  }

  function revisionFor(userId) {
    return state.revisions[userId] ?? 0
  }

  function bumpRevision(userId) {
    state.revisions[userId] = revisionFor(userId) + 1
  }

  function listWorkspaces() {
    return state.workspaces.map((item) => ({ ...item }))
  }

  function listAssignments() {
    return state.assignments.map((item) => ({ ...item }))
  }

  function workspacesForUser(userId) {
    return state.assignments
      .filter((item) => item.userId === userId)
      .map((item) => {
        const workspace = workspaceById(item.workspaceId)
        return workspace ? { ...workspace, role: item.role } : null
      })
      .filter(Boolean)
  }

  function assignmentFor(userId, workspaceId) {
    return state.assignments.find((item) => item.userId === userId && item.workspaceId === workspaceId)
  }

  async function addWorkspace({ id, name, workspacePath, sandbox }) {
    if (workspaceById(id)) throw new Error('workspace already exists')
    const candidate = path.resolve(workspacePath)
    for (const existing of state.workspaces) {
      if (pathWithinDirectory(existing.path, candidate) || pathWithinDirectory(candidate, existing.path)) {
        throw new Error('workspace paths must not overlap')
      }
    }
    const workspace = {
      id,
      name: typeof name === 'string' && name.trim() !== '' ? name.trim() : path.basename(candidate),
      path: candidate,
      sandbox: normalizeWorkspaceSandbox(sandbox),
      createdAt: Date.now(),
    }
    state.workspaces.push(workspace)
    await persist()
    return { ...workspace, sandbox: { ...workspace.sandbox } }
  }

  async function updateWorkspace(workspaceId, patch) {
    const workspace = workspaceById(workspaceId)
    if (!workspace) throw new Error('workspace not found')
    let changed = false
    let sandboxChanged = false
    if (patch?.name !== undefined) {
      if (typeof patch.name !== 'string' || patch.name.trim() === '' || patch.name.trim().length > 80) {
        throw new Error('workspace name must be 1-80 characters')
      }
      const nextName = patch.name.trim()
      if (nextName !== workspace.name) {
        workspace.name = nextName
        changed = true
      }
    }
    if (patch?.sandbox !== undefined) {
      const nextSandbox = normalizeWorkspaceSandbox({ ...workspace.sandbox, ...patch.sandbox })
      if (nextSandbox.enabled !== workspace.sandbox.enabled
        || nextSandbox.readOnly !== workspace.sandbox.readOnly
        || nextSandbox.network !== workspace.sandbox.network) {
        workspace.sandbox = nextSandbox
        changed = true
        sandboxChanged = true
      }
    }
    if (!changed) return { workspace: { ...workspace, sandbox: { ...workspace.sandbox } }, userIds: [] }
    const userIds = sandboxChanged
      ? [...new Set(state.assignments.filter((item) => item.workspaceId === workspaceId).map((item) => item.userId))]
      : []
    for (const userId of userIds) bumpRevision(userId)
    await persist()
    return { workspace: { ...workspace, sandbox: { ...workspace.sandbox } }, userIds }
  }

  async function removeWorkspace(workspaceId) {
    const workspace = workspaceById(workspaceId)
    if (!workspace) return { removed: false, userIds: [] }
    const userIds = [...new Set(state.assignments.filter((item) => item.workspaceId === workspaceId).map((item) => item.userId))]
    state.workspaces = state.workspaces.filter((item) => item.id !== workspaceId)
    state.assignments = state.assignments.filter((item) => item.workspaceId !== workspaceId)
    for (const userId of userIds) bumpRevision(userId)
    await persist()
    return { removed: true, userIds }
  }

  async function setAssignment(userId, workspaceId, role) {
    if (!workspaceById(workspaceId)) throw new Error('workspace not found')
    if (!WORKSPACE_ROLES.includes(role)) throw new Error('role must be viewer or editor')
    const existing = assignmentFor(userId, workspaceId)
    if (existing) existing.role = role
    else state.assignments.push({ userId, workspaceId, role })
    bumpRevision(userId)
    await persist()
    return { userId, workspaceId, role }
  }

  async function setUserAssignments(userId, assignments) {
    if (!Array.isArray(assignments)) throw new Error('assignments must be an array')
    const normalized = new Map()
    for (const item of assignments) {
      const workspaceId = item?.workspaceId
      const role = item?.role
      if (typeof workspaceId !== 'string' || !workspaceById(workspaceId)) {
        throw new Error(`workspace not found: ${String(workspaceId)}`)
      }
      if (!WORKSPACE_ROLES.includes(role)) throw new Error('role must be viewer or editor')
      normalized.set(workspaceId, role)
    }
    state.assignments = state.assignments.filter((item) => item.userId !== userId)
    for (const [workspaceId, role] of normalized) state.assignments.push({ userId, workspaceId, role })
    bumpRevision(userId)
    await persist()
    return listAssignments().filter((item) => item.userId === userId)
  }

  async function setAssignmentsForUser(userId, workspaceIds, role) {
    return setUserAssignments(userId, workspaceIds.map((workspaceId) => ({ workspaceId, role })))
  }

  async function removeAssignment(userId, workspaceId) {
    const before = state.assignments.length
    state.assignments = state.assignments.filter((item) => !(item.userId === userId && item.workspaceId === workspaceId))
    if (state.assignments.length !== before) {
      bumpRevision(userId)
      await persist()
      return true
    }
    return false
  }

  function runtimeForUser(userId) {
    const runtime = state.runtimes.find((item) => item.userId === userId)
    return runtime ? { ...runtime } : null
  }

  function runtimeIsFresh(userId) {
    const runtime = runtimeForUser(userId)
    return runtime !== null && runtime.revision === revisionFor(userId)
  }

  async function setRuntime(userId, { url, token }) {
    const normalizedUrl = String(url ?? '').trim()
    let parsed
    try {
      parsed = new URL(normalizedUrl)
    } catch {
      throw new Error('runtime url is invalid')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('runtime url must use http or https')
    if (parsed.username !== '' || parsed.password !== '') throw new Error('runtime url must not contain credentials')
    if (typeof token !== 'string' || token.length < MIN_RUNTIME_TOKEN_LENGTH) {
      throw new Error(`runtime token must be at least ${MIN_RUNTIME_TOKEN_LENGTH} characters`)
    }
    const runtime = {
      userId,
      url: parsed.href.replace(/\/$/, ''),
      token,
      revision: revisionFor(userId),
      updatedAt: Date.now(),
    }
    state.runtimes = state.runtimes.filter((item) => item.userId !== userId)
    state.runtimes.push(runtime)
    await persist()
    return { ...runtime }
  }

  async function removeRuntime(userId) {
    const before = state.runtimes.length
    state.runtimes = state.runtimes.filter((item) => item.userId !== userId)
    if (state.runtimes.length !== before) {
      await persist()
      return true
    }
    return false
  }

  async function removeUser(userId) {
    const hadAssignments = state.assignments.some((item) => item.userId === userId)
    const hadRuntime = state.runtimes.some((item) => item.userId === userId)
    state.assignments = state.assignments.filter((item) => item.userId !== userId)
    state.runtimes = state.runtimes.filter((item) => item.userId !== userId)
    delete state.revisions[userId]
    if (hadAssignments || hadRuntime) await persist()
    return hadAssignments || hadRuntime
  }

  function adminSnapshot() {
    return {
      managedRoot,
      workspaces: listWorkspaces(),
      assignments: listAssignments(),
      revisions: { ...state.revisions },
      runtimes: state.runtimes.map((item) => ({
        userId: item.userId,
        url: item.url,
        hasToken: item.token.length > 0,
        revision: item.revision,
        currentRevision: revisionFor(item.userId),
        fresh: item.revision === revisionFor(item.userId),
        updatedAt: item.updatedAt,
      })),
    }
  }

  return {
    file,
    managedRoot,
    listWorkspaces,
    listAssignments,
    workspacesForUser,
    assignmentFor,
    addWorkspace,
    updateWorkspace,
    removeWorkspace,
    setAssignment,
    setUserAssignments,
    setAssignmentsForUser,
    removeAssignment,
    runtimeForUser,
    runtimeIsFresh,
    setRuntime,
    removeRuntime,
    removeUser,
    revisionFor,
    adminSnapshot,
  }
}

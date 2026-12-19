/**
 * dsh-ollama-local — host plugin.
 * Registers the DSH LLM adapter, manages an auto-started Ollama service, and
 * mounts the same-origin management API consumed by the Web settings page.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ConfigStore, DATA_HOME, PROVIDER_ID } from './config.js'
import { RuntimeManager } from './runtime.js'
import { OllamaAdapter } from './adapter.js'
import { EngineInstaller } from './engine-installer.js'
import { SelfUpdater } from './self-update.js'
import { createApi, API_PREFIX } from './http-api.js'
import { ModelProvisioner } from './model-prepare.js'

export const name = 'dsh-ollama-local'
export const inject = ['llm']

const PLUGIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, 'package.json'), 'utf8'))

function logError(ctx, ...args) {
  try {
    const logger = typeof ctx.logger === 'function' ? ctx.logger('dsh-ollama-local') : ctx.logger
    if (logger?.warn) logger.warn(...args)
    else console.warn('[dsh-ollama-local]', ...args)
  } catch {
    console.warn('[dsh-ollama-local]', ...args)
  }
}

export function apply(ctx) {
  const store = new ConfigStore()
  let configError = null
  try {
    store.loadSync()
  } catch (error) {
    configError = String(error?.message || error)
    logError(ctx, 'config load failed; using defaults:', error)
  }
  const runtime = new RuntimeManager(store)
  const adapter = new OllamaAdapter(store)
  const installer = new EngineInstaller(store, runtime)
  const provisioner = new ModelProvisioner({ store, runtime })
  const updater = new SelfUpdater(store, { pluginDir: PLUGIN_DIR, currentVersion: PACKAGE.version, dataDir: DATA_HOME })
  let registration = null
  const api = createApi({
    store, runtime, adapter, installer, updater, provisioner,
    version: PACKAGE.version,
    dataDir: DATA_HOME,
    onCatalogChanged: () => {
      try {
        // Replacing routes with the same provider emits llm/adapters-updated,
        // prompting catalog observers to re-read the now-changed local tags.
        registration?.replace([PROVIDER_ID])
      } catch (error) {
        logError(ctx, 'catalog refresh notification failed:', error)
      }
    },
  })
  if (configError) store.lastError = configError

  registration = ctx.llm.registerAdapter([PROVIDER_ID], adapter)

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'prefix',
      path: API_PREFIX,
      handler: api.handler,
    }))
  })

  ctx.effect(() => {
    // Boot the service after apply returns so plugin loading never blocks DSH's
    // own startup. Each start waits only up to 20 seconds in the background.
    const timer = setTimeout(() => {
      if (!store.config.autoStart) return
      runtime.start()
        .then(() => {
          if (store.config.autoPrepare) return provisioner.prepare()
          return undefined
        })
        .catch((error) => {
          runtime.lastError = String(error?.message || error)
          logError(ctx, 'auto-start failed:', runtime.lastError)
        })
    }, 60)
    timer.unref?.()
    return () => {
      clearTimeout(timer)
      api.dispose()
      installer.cancel()
      provisioner.dispose()
      void runtime.dispose()
    }
  })
}
